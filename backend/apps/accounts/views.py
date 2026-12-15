from django.conf import settings
from django.contrib.auth.password_validation import validate_password as django_validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.permissions import AuthRateThrottle, IsAdminRole
from apps.core.validators import sanitize_uploaded_image

from .models import AuthOTP, User, UserProfile
from .serializers import (
    AccountAndProfileUpdateSerializer,
    AvatarUploadSerializer,
    ChangePasswordSerializer,
    GoogleAuthSerializer,
    LoginSerializer,
    LogoutSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserProfileSerializer,
    UserSerializer,
)
from .services import (
    create_otp_challenge,
    has_live_otp_provider,
    issue_jwt_tokens_for_user,
    normalize_otp_target,
    verify_google_oauth_credential,
    verify_otp_challenge,
)


class RegisterView(APIView):
    """Register a new Flat Seeker or Property Owner account."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=RegisterSerializer, responses={201: UserSerializer})
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate with email and password and issue JWT tokens."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=LoginSerializer, responses={200: UserSerializer})
    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """Blacklist the provided refresh token to log out."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=LogoutSerializer, responses={205: None})
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_205_RESET_CONTENT)


class ChangePasswordView(APIView):
    """Update password for the currently authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=ChangePasswordSerializer, responses={200: dict})
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


class AuthConfigView(APIView):
    """Expose public auth capabilities (Google OAuth client ID, OTP availability)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        has_resend = bool(getattr(settings, "RESEND_API_KEY", "").strip())
        has_smtp = bool(
            getattr(settings, "EMAIL_HOST", "").strip()
            and getattr(settings, "EMAIL_HOST_USER", "").strip()
            and getattr(settings, "EMAIL_HOST_PASSWORD", "").strip()
        )
        return Response(
            {
                "google_client_id": getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", ""),
                "email_otp_enabled": bool(has_resend or has_smtp or settings.DEBUG),
                "phone_otp_enabled": False,
            }
        )


class GoogleAuthView(APIView):
    """Verify Google Sign-In credentials and return BHK JWT tokens."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=GoogleAuthSerializer, responses={200: UserSerializer})
    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            identity = verify_google_oauth_credential(
                id_token_str=serializer.validated_data.get("id_token", ""),
                access_token_str=serializer.validated_data.get("access_token", ""),
            )
        except ValueError as exc:
            status_code = (
                status.HTTP_503_SERVICE_UNAVAILABLE
                if "not configured" in str(exc).lower()
                else status.HTTP_400_BAD_REQUEST
            )
            return Response({"detail": str(exc)}, status=status_code)

        email = identity["email"]
        user = User.objects.filter(email__iexact=email).first()
        is_new_user = False

        if user:
            if not user.is_active:
                return Response(
                    {"detail": "This account is disabled."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            UserProfile.objects.get_or_create(
                user=user,
                defaults={"full_name": identity["full_name"] or email.split("@")[0]},
            )
        else:
            is_new_user = True
            user = User.objects.create_user(
                email=email,
                password=None,
                role=serializer.validated_data.get("role", User.Role.SEEKER),
            )
            UserProfile.objects.create(
                user=user,
                full_name=identity["full_name"] or email.split("@")[0],
                gender=UserProfile.Gender.UNSPECIFIED,
            )

        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                "tokens": tokens,
                "is_new_user": is_new_user,
            },
            status=status.HTTP_200_OK,
        )


class OTPRequestView(APIView):
    """OTP challenge request endpoint with email delivery validation."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=OTPRequestSerializer, responses={202: dict})
    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = normalize_otp_target(serializer.validated_data["target"])
        purpose = serializer.validated_data["purpose"]
        user = request.user if request.user.is_authenticated else None

        if "@" not in target:
            if not has_live_otp_provider(target):
                return Response(
                    {
                        "detail": "Phone SMS OTP is not enabled yet. Please sign in with Google, email, or password."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not user:
                user = User.objects.filter(phone_number=target, is_active=True).first()
        else:
            email_backend = getattr(settings, "EMAIL_BACKEND", "")
            has_email_delivery = has_live_otp_provider(target) or email_backend.endswith(
                "locmem.EmailBackend"
            )
            if not settings.DEBUG and not has_email_delivery:
                return Response(
                    {
                        "detail": "Email OTP delivery is not configured on the server yet. Please sign in with Google or password."
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if not user:
                user = User.objects.filter(email__iexact=target, is_active=True).first()

        try:
            otp, raw_code = create_otp_challenge(
                target=target, purpose=purpose, user=user, raise_on_failure=True
            )
        except RuntimeError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        payload = {
            "detail": "OTP verification code sent.",
            "challenge_id": str(otp.id),
            "expires_at": otp.expires_at,
        }
        if settings.DEBUG and not has_live_otp_provider(target):
            payload["dev_code"] = raw_code
        return Response(payload, status=status.HTTP_202_ACCEPTED)


class PasswordResetRequestView(APIView):
    """Send a 6-digit password reset email code without exposing account existence."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=PasswordResetRequestSerializer, responses={202: dict})
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]

        email_backend = getattr(settings, "EMAIL_BACKEND", "")
        has_email_delivery = has_live_otp_provider(email) or email_backend.endswith(
            "locmem.EmailBackend"
        )
        if not settings.DEBUG and not has_email_delivery:
            return Response(
                {
                    "detail": "Password reset email is not configured on the server yet. Please sign in with Google."
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        payload: dict[str, object] = {
            "detail": "If an account exists for this email, a 6-digit reset code has been sent."
        }
        if user:
            try:
                _, raw_code = create_otp_challenge(
                    target=email,
                    purpose=AuthOTP.Purpose.PASSWORD_RESET,
                    user=user,
                    raise_on_failure=True,
                )
            except RuntimeError as exc:
                return Response(
                    {"detail": str(exc)},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            if settings.DEBUG and not has_live_otp_provider(email):
                payload["dev_code"] = raw_code

        return Response(payload, status=status.HTTP_202_ACCEPTED)


class PasswordResetConfirmView(APIView):
    """Verify the email reset code, update password, and sign the user in."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=PasswordResetConfirmSerializer, responses={200: UserSerializer})
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        code = serializer.validated_data["code"]
        new_password = serializer.validated_data["new_password"]

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        ok, message, _ = verify_otp_challenge(
            target=email,
            raw_code=code,
            purpose=AuthOTP.Purpose.PASSWORD_RESET,
        )
        if not ok or not user:
            return Response(
                {"detail": message if not ok else "Invalid or expired reset code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            django_validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response({"detail": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save(update_fields=["password", "updated_at"])
        UserProfile.objects.get_or_create(
            user=user,
            defaults={"full_name": user.email.split("@")[0]},
        )
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "detail": "Password reset successfully.",
                "user": UserSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_200_OK,
        )


class OTPVerifyView(APIView):
    """Verify an OTP challenge code, marking phone verified or issuing login JWTs."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    @extend_schema(request=OTPVerifySerializer, responses={200: dict})
    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = normalize_otp_target(serializer.validated_data["target"])
        purpose = serializer.validated_data["purpose"]
        ok, message, otp = verify_otp_challenge(
            target=target,
            raw_code=serializer.validated_data["code"],
            purpose=purpose,
        )
        if not ok:
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

        if otp and otp.purpose == AuthOTP.Purpose.PHONE_VERIFY and otp.user:
            otp.user.phone_verified = True
            otp.user.save(update_fields=["phone_verified", "updated_at"])

        response_data: dict[str, object] = {"detail": message, "verified": True}
        if otp and otp.purpose == AuthOTP.Purpose.LOGIN:
            user = otp.user
            if not user:
                user = (
                    User.objects.filter(email__iexact=target, is_active=True).first()
                    if "@" in target
                    else User.objects.filter(phone_number=target, is_active=True).first()
                )
            if not user:
                return Response(
                    {"detail": "No active account found for this email or phone number."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if "@" not in target and not user.phone_verified:
                user.phone_verified = True
                user.save(update_fields=["phone_verified", "updated_at"])
            response_data["user"] = UserSerializer(user, context={"request": request}).data
            response_data["tokens"] = issue_jwt_tokens_for_user(user)

        return Response(response_data, status=status.HTTP_200_OK)


class CurrentUserMeView(APIView):
    """Retrieve or update the authenticated user's account settings and profile."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={200: UserSerializer})
    def get(self, request):
        UserProfile.objects.get_or_create(
            user=request.user,
            defaults={"full_name": request.user.email.split("@")[0]},
        )
        return Response(UserSerializer(request.user, context={"request": request}).data)

    @extend_schema(request=AccountAndProfileUpdateSerializer, responses={200: UserSerializer})
    def patch(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user,
            defaults={"full_name": request.user.email.split("@")[0]},
        )
        payload = (
            request.data
            if ("profile" in request.data or "phone_number" in request.data)
            else {"profile": request.data}
        )

        if "phone_number" in payload:
            account_serializer = AccountAndProfileUpdateSerializer(
                data={"phone_number": payload["phone_number"]},
                context={"request": request},
            )
            account_serializer.is_valid(raise_exception=True)
            new_phone = account_serializer.validated_data.get("phone_number")
            if new_phone != request.user.phone_number:
                request.user.phone_number = new_phone
                request.user.phone_verified = False
                request.user.save(update_fields=["phone_number", "phone_verified", "updated_at"])

        if "profile" in payload:
            profile_serializer = UserProfileSerializer(
                profile,
                data=payload["profile"],
                partial=True,
                context={"request": request},
            )
            profile_serializer.is_valid(raise_exception=True)
            profile_serializer.save()

        request.user.refresh_from_db()
        return Response(UserSerializer(request.user, context={"request": request}).data)


class AvatarUploadView(APIView):
    """Upload and validate profile avatar image."""

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=AvatarUploadSerializer, responses={200: UserProfileSerializer})
    def post(self, request):
        serializer = AvatarUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded = serializer.validated_data["avatar"]

        try:
            safe_filename, clean_bytes = sanitize_uploaded_image(uploaded, max_dimension=512)
        except DjangoValidationError as exc:
            return Response({"detail": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

        profile, _ = UserProfile.objects.get_or_create(
            user=request.user,
            defaults={"full_name": request.user.email.split("@")[0]},
        )
        if profile.avatar:
            profile.avatar.delete(save=False)
        profile.avatar.save(safe_filename, ContentFile(clean_bytes), save=True)
        return Response(UserProfileSerializer(profile, context={"request": request}).data)


class AdminOnlySampleView(APIView):
    """Role-protected endpoint verifying admin RBAC checks (expanded in Milestone 7)."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response({"status": "ok", "role": request.user.role})
