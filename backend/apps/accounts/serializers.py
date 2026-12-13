import re

from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from apps.properties.models import Locality

from .models import AuthOTP, User, UserProfile

PHONE_RE = re.compile(r"^\+?[1-9]\d{7,14}$")


class UserProfileSerializer(serializers.ModelSerializer):
    """Serializer for reading and updating the authenticated user's profile."""

    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = UserProfile
        fields = [
            "full_name",
            "avatar_url",
            "gender",
            "age",
            "occupation",
            "organization_name",
            "preferred_city",
            "preferred_localities",
            "monthly_budget_min",
            "monthly_budget_max",
            "move_in_date",
            "bio",
            "is_verified",
            "updated_at",
        ]
        read_only_fields = ["avatar_url", "is_verified", "updated_at"]

    def get_avatar_url(self, obj: UserProfile) -> str | None:
        if not obj.avatar:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.avatar.url)
        return obj.avatar.url

    def validate_preferred_localities(self, value: list[str]) -> list[str]:
        if not isinstance(value, list):
            raise serializers.ValidationError("preferred_localities must be a list of locality slugs.")
        cleaned = [str(item).strip().lower() for item in value if str(item).strip()]
        if cleaned:
            valid_slugs = set(
                Locality.objects.filter(is_active=True, slug__in=cleaned).values_list("slug", flat=True)
            )
            unknown = [slug for slug in cleaned if slug not in valid_slugs]
            if unknown:
                raise serializers.ValidationError(
                    f"Unknown or inactive localities: {', '.join(unknown)}"
                )
        return list(dict.fromkeys(cleaned))

    def validate(self, attrs: dict) -> dict:
        budget_min = attrs.get(
            "monthly_budget_min",
            getattr(self.instance, "monthly_budget_min", None),
        )
        budget_max = attrs.get(
            "monthly_budget_max",
            getattr(self.instance, "monthly_budget_max", None),
        )
        if budget_min is not None and budget_max is not None and budget_min > budget_max:
            raise serializers.ValidationError(
                {"monthly_budget_max": "Maximum budget must be greater than or equal to minimum budget."}
            )
        return attrs


class UserSerializer(serializers.ModelSerializer):
    """Safe representation of the authenticated user and nested profile."""

    profile = UserProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone_number",
            "phone_verified",
            "role",
            "created_at",
            "profile",
        ]
        read_only_fields = ["id", "email", "phone_verified", "role", "created_at", "profile"]


class RegisterSerializer(serializers.Serializer):
    """Public registration for Flat Seekers and Property Owners."""

    ALLOWED_PUBLIC_ROLES = (User.Role.SEEKER, User.Role.OWNER)

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    full_name = serializers.CharField(max_length=120)
    role = serializers.ChoiceField(choices=ALLOWED_PUBLIC_ROLES, default=User.Role.SEEKER)
    gender = serializers.ChoiceField(
        choices=UserProfile.Gender.choices,
        default=UserProfile.Gender.UNSPECIFIED,
        required=False,
    )
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True, allow_null=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_phone_number(self, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = re.sub(r"[\s-]+", "", value.strip())
        if not PHONE_RE.match(cleaned):
            raise serializers.ValidationError(
                "Enter a valid phone number in international format (e.g. +919876543210)."
            )
        if User.objects.filter(phone_number=cleaned).exists():
            raise serializers.ValidationError("This phone number is already registered.")
        return cleaned

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    @transaction.atomic
    def create(self, validated_data: dict) -> User:
        full_name = validated_data.pop("full_name")
        password = validated_data.pop("password")
        gender = validated_data.pop("gender", UserProfile.Gender.UNSPECIFIED)
        user = User.objects.create_user(password=password, **validated_data)
        UserProfile.objects.create(user=user, full_name=full_name, gender=gender)
        return user


class LoginSerializer(serializers.Serializer):
    """Email and password login validator."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs: dict) -> dict:
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        user = authenticate(request=self.context.get("request"), username=email, password=password)
        if user is None:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is disabled.")
        attrs["user"] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    """Refresh token blacklist payload for logout."""

    refresh = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    """Authenticated password update."""

    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_current_password(self, value: str) -> str:
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value: str) -> str:
        validate_password(value, user=self.context["request"].user)
        return value


class OTPRequestSerializer(serializers.Serializer):
    """Request an OTP challenge for phone/email verification or login."""

    target = serializers.CharField(max_length=255)
    purpose = serializers.ChoiceField(choices=AuthOTP.Purpose.choices, default=AuthOTP.Purpose.LOGIN)


class OTPVerifySerializer(serializers.Serializer):
    """Verify an OTP challenge code."""

    target = serializers.CharField(max_length=255)
    code = serializers.CharField(min_length=6, max_length=6)
    purpose = serializers.ChoiceField(choices=AuthOTP.Purpose.choices, default=AuthOTP.Purpose.LOGIN)


class PasswordResetRequestSerializer(serializers.Serializer):
    """Request a 6-digit password reset code via email."""

    email = serializers.EmailField()

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Verify a password reset OTP code and set a new password."""

    email = serializers.EmailField()
    code = serializers.CharField(min_length=6, max_length=6)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate_code(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.isdigit() or len(cleaned) != 6:
            raise serializers.ValidationError("Enter the 6-digit reset code.")
        return cleaned

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value


class AccountAndProfileUpdateSerializer(serializers.Serializer):
    """Combined PATCH serializer for user phone_number and UserProfile fields."""

    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True, allow_null=True)

    def validate_phone_number(self, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = re.sub(r"[\s-]+", "", value.strip())
        if not PHONE_RE.match(cleaned):
            raise serializers.ValidationError(
                "Enter a valid phone number in international format (e.g. +919876543210)."
            )
        user = self.context["request"].user
        if User.objects.filter(phone_number=cleaned).exclude(pk=user.pk).exists():
            raise serializers.ValidationError("This phone number is already in use.")
        return cleaned


class AvatarUploadSerializer(serializers.Serializer):
    """Multipart avatar upload payload."""

    avatar = serializers.ImageField()


class GoogleAuthSerializer(serializers.Serializer):
    """Authenticate or register a user with a Google OAuth credential."""

    id_token = serializers.CharField(required=False, allow_blank=True, default="")
    access_token = serializers.CharField(required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(
        choices=RegisterSerializer.ALLOWED_PUBLIC_ROLES,
        default=User.Role.SEEKER,
        required=False,
    )

    def validate(self, attrs: dict) -> dict:
        if not attrs.get("id_token", "").strip() and not attrs.get("access_token", "").strip():
            raise serializers.ValidationError("Either id_token or access_token is required.")
        return attrs
