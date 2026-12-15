import base64
import hashlib
import json
import logging
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from google.auth.transport import requests as google_auth_requests
from google.oauth2 import id_token as google_id_token
from rest_framework_simplejwt.tokens import RefreshToken

from .models import AuthOTP, User

logger = logging.getLogger(__name__)

OTP_TTL_MINUTES = 10
MAX_OTP_ATTEMPTS = 5


def issue_jwt_tokens_for_user(user: User) -> dict[str, str]:
    """Return a fresh access and refresh token pair and record login timestamp."""
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def normalize_otp_target(target: str) -> str:
    """Normalize an email or international phone number consistently."""
    cleaned = target.strip()
    if "@" in cleaned:
        return cleaned.lower()
    return re.sub(r"[\s-]+", "", cleaned)


def _mask_target(target: str) -> str:
    """Redact PII before writing OTP targets to application logs."""
    cleaned = normalize_otp_target(target)
    if "@" in cleaned:
        local, domain = cleaned.split("@", 1)
        prefix = local[:2] if len(local) > 2 else local[:1]
        return f"{prefix}***@{domain}"
    if len(cleaned) > 4:
        return f"***{cleaned[-4:]}"
    return "***"


def hash_otp_code(target: str, raw_code: str) -> str:
    """Compute a deterministic salted SHA-256 digest for an OTP challenge."""
    material = f"{settings.SECRET_KEY}:{normalize_otp_target(target)}:{raw_code.strip()}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def has_live_otp_provider(target: str) -> bool:
    """Return True if a live SMTP, HTTPS email, or SMS gateway is configured."""
    normalized = normalize_otp_target(target)
    if "@" in normalized:
        has_resend = bool(getattr(settings, "RESEND_API_KEY", "").strip())
        has_smtp = bool(
            getattr(settings, "EMAIL_HOST", "").strip()
            and getattr(settings, "EMAIL_HOST_USER", "").strip()
            and getattr(settings, "EMAIL_HOST_PASSWORD", "").strip()
        )
        return has_resend or has_smtp
    has_twilio = bool(
        getattr(settings, "TWILIO_ACCOUNT_SID", "").strip()
        and getattr(settings, "TWILIO_AUTH_TOKEN", "").strip()
        and getattr(settings, "TWILIO_FROM_NUMBER", "").strip()
    )
    return has_twilio or bool(getattr(settings, "OTP_SMS_WEBHOOK_URL", "").strip())


def create_otp_challenge(
    *,
    target: str,
    purpose: str = AuthOTP.Purpose.LOGIN,
    user: User | None = None,
    raise_on_failure: bool = False,
) -> tuple[AuthOTP, str]:
    """Create an AuthOTP record and dispatch via the configured delivery hook."""
    normalized_target = normalize_otp_target(target)
    raw_code = f"{secrets.randbelow(900000) + 100000}"

    AuthOTP.objects.filter(
        target=normalized_target,
        purpose=purpose,
        consumed_at__isnull=True,
    ).update(expires_at=timezone.now())

    otp = AuthOTP.objects.create(
        user=user,
        target=normalized_target,
        code_hash=hash_otp_code(normalized_target, raw_code),
        purpose=purpose,
        expires_at=timezone.now() + timedelta(minutes=OTP_TTL_MINUTES),
    )

    if "@" in normalized_target:
        ok, err = _dispatch_email_otp(normalized_target, raw_code, purpose=purpose)
        if not ok and raise_on_failure:
            otp.delete()
            raise RuntimeError(err or "Could not send verification email.")
    else:
        _dispatch_sms_otp(normalized_target, raw_code)

    logger.info(
        "OTP challenge created for target=%s purpose=%s id=%s",
        _mask_target(normalized_target),
        purpose,
        otp.id,
    )
    return otp, raw_code


def _dispatch_email_otp(
    target: str,
    raw_code: str,
    *,
    purpose: str = AuthOTP.Purpose.LOGIN,
) -> tuple[bool, str | None]:
    """Dispatch email OTP over HTTPS API (Resend) or Django EMAIL_BACKEND."""
    if purpose == AuthOTP.Purpose.PASSWORD_RESET:
        subject = "Reset your findmeflats password"
        text_body = (
            f"Use this 6-digit code to reset your findmeflats password: {raw_code}.\n"
            f"It expires in {OTP_TTL_MINUTES} minutes. If you did not request this, you can ignore this email."
        )
        heading_text = "Reset your findmeflats. password"
        lead_text = "Your 6-digit password reset code is:"
    else:
        subject = "Your findmeflats verification code"
        text_body = (
            f"Your findmeflats verification code is {raw_code}.\n"
            f"It expires in {OTP_TTL_MINUTES} minutes."
        )
        heading_text = "findmeflats. verification code"
        lead_text = "Your 6-digit verification code is:"

    html_body = (
        '<div style="font-family:sans-serif;background:#F7F1EB;padding:24px;border-radius:12px;">'
        f'<h2 style="color:#0F2442;margin:0 0 12px;">{heading_text}</h2>'
        f'<p style="color:#252326;font-size:15px;">{lead_text}</p>'
        f'<p style="font-size:28px;font-weight:700;letter-spacing:4px;color:#E65A24;margin:12px 0;">{raw_code}</p>'
        f'<p style="color:#6F686B;font-size:13px;">This code expires in {OTP_TTL_MINUTES} minutes.</p>'
        "</div>"
    )
    from_email = (
        getattr(settings, "RESEND_FROM_EMAIL", "").strip()
        or getattr(settings, "DEFAULT_FROM_EMAIL", "").strip()
        or "findmeflats <onboarding@resend.dev>"
    )

    resend_key = getattr(settings, "RESEND_API_KEY", "").strip()
    if resend_key:
        try:
            body = json.dumps(
                {
                    "from": from_email,
                    "to": [target],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                }
            ).encode("utf-8")
            req = urllib.request.Request(
                "https://api.resend.com/emails",
                data=body,
                headers={
                    "Authorization": f"Bearer {resend_key}",
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "User-Agent": "findmeflats-Backend/1.0",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8):
                return True, None
        except urllib.error.HTTPError as exc:  # pragma: no cover - external HTTP error
            detail = exc.read().decode("utf-8", errors="replace")
            logger.warning(
                "Resend email OTP HTTP %s for %s: %s",
                exc.code,
                _mask_target(target),
                detail,
            )
            return False, "Email delivery failed. Please verify provider configuration or try again shortly."
        except Exception as exc:  # pragma: no cover - external HTTP API failure
            logger.warning("Resend email OTP delivery failed for %s: %s", _mask_target(target), exc)
            return False, "Could not reach email provider."

    def _send_via_django() -> str | None:
        try:
            send_mail(
                subject=subject,
                message=text_body,
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@bhk.local"),
                recipient_list=[target],
                html_message=html_body,
                fail_silently=False,
            )
            return None
        except Exception as exc:  # pragma: no cover - external SMTP network failure
            logger.warning("Email OTP delivery failed for %s: %s", _mask_target(target), exc)
            return "Email delivery failed."

    email_backend = getattr(settings, "EMAIL_BACKEND", "")
    if email_backend.endswith("smtp.EmailBackend"):
        # Synchronously surface SMTP failures when called in request so user isn't misled.
        err = _send_via_django()
        return (err is None, err)
    err = _send_via_django()
    return (err is None, err)


def verify_google_oauth_credential(
    *,
    id_token_str: str = "",
    access_token_str: str = "",
) -> dict[str, str]:
    """Verify a Google Sign-In ID token or OAuth access token and return verified identity."""
    allowed_audiences = list(getattr(settings, "GOOGLE_OAUTH_CLIENT_IDS", []) or [])
    if not allowed_audiences and not settings.DEBUG:
        raise ValueError("Google Sign-In is not configured on the server yet.")

    if id_token_str.strip():
        request_adapter = google_auth_requests.Request()
        try:
            if allowed_audiences:
                claims = google_id_token.verify_oauth2_token(
                    id_token_str.strip(), request_adapter, audience=None
                )
                if claims.get("aud") not in allowed_audiences:
                    raise ValueError("Google token audience does not match this app.")
            else:
                claims = google_id_token.verify_oauth2_token(id_token_str.strip(), request_adapter)
        except ValueError as exc:
            raise ValueError(f"Invalid Google sign-in token: {exc}") from exc

        if not claims.get("email") or not claims.get("email_verified"):
            raise ValueError("Your Google account does not have a verified email.")
        return {
            "email": str(claims["email"]).strip().lower(),
            "full_name": str(claims.get("name") or claims["email"].split("@")[0]).strip()[:120],
        }

    if access_token_str.strip():
        token = access_token_str.strip()
        if allowed_audiences:
            tokeninfo_url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode(
                {"access_token": token}
            )
            try:
                with urllib.request.urlopen(urllib.request.Request(tokeninfo_url), timeout=8) as resp:
                    tinfo = json.loads(resp.read().decode("utf-8"))
            except Exception as exc:
                raise ValueError("Could not validate Google access token.") from exc
            if tinfo.get("aud") not in allowed_audiences and tinfo.get("azp") not in allowed_audiences:
                raise ValueError("Google access token client does not match this app.")

        userinfo_req = urllib.request.Request(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {token}"},
        )
        try:
            with urllib.request.urlopen(userinfo_req, timeout=8) as resp:
                info = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            raise ValueError("Could not fetch verified Google profile.") from exc

        if not info.get("email") or not info.get("email_verified"):
            raise ValueError("Your Google account does not have a verified email.")
        return {
            "email": str(info["email"]).strip().lower(),
            "full_name": str(info.get("name") or info["email"].split("@")[0]).strip()[:120],
        }

    raise ValueError("Provide a Google id_token or access_token.")


def _dispatch_sms_otp(target: str, raw_code: str) -> None:
    """Send an SMS OTP via Twilio or a configured webhook, logging gracefully in dev."""
    sid = getattr(settings, "TWILIO_ACCOUNT_SID", "")
    token = getattr(settings, "TWILIO_AUTH_TOKEN", "")
    from_number = getattr(settings, "TWILIO_FROM_NUMBER", "")
    webhook_url = getattr(settings, "OTP_SMS_WEBHOOK_URL", "")
    message_text = f"Your findmeflats verification code is {raw_code}. Valid for {OTP_TTL_MINUTES} minutes."

    if sid and token and from_number:
        try:
            payload = urllib.parse.urlencode(
                {"To": target, "From": from_number, "Body": message_text}
            ).encode("utf-8")
            auth = base64.b64encode(f"{sid}:{token}".encode()).decode("ascii")
            req = urllib.request.Request(
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                data=payload,
                headers={"Authorization": f"Basic {auth}"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8):
                return
        except urllib.error.HTTPError as exc:  # pragma: no cover - external HTTP error
            body = exc.read().decode("utf-8", errors="replace")
            logger.warning("Twilio SMS OTP HTTP %s for %s: %s", exc.code, target, body)
            return
        except Exception as exc:  # pragma: no cover - external HTTP failure
            logger.warning("Twilio SMS OTP failed for %s: %s", target, exc)
            return

    if webhook_url:
        try:
            headers = {"Content-Type": "application/json"}
            webhook_token = getattr(settings, "OTP_SMS_WEBHOOK_TOKEN", "").strip()
            webhook_user = getattr(settings, "OTP_SMS_WEBHOOK_USER", "").strip()
            webhook_password = getattr(settings, "OTP_SMS_WEBHOOK_PASSWORD", "").strip()

            if webhook_user and webhook_password:
                creds = base64.b64encode(f"{webhook_user}:{webhook_password}".encode()).decode("ascii")
                headers["Authorization"] = f"Basic {creds}"
            elif webhook_token:
                headers["Authorization"] = webhook_token

            clean_url = webhook_url.rstrip("/")
            if clean_url.endswith("/message") or clean_url.endswith("/messages"):
                # Android SMS Gateway (capcom6/android-sms-gateway) format
                body_obj = {
                    "phoneNumbers": [target],
                    "textMessage": {"text": message_text},
                }
            else:
                # Traccar SMS Gateway ("to", "message") + generic relay fields ("target", "code")
                body_obj = {
                    "to": target,
                    "target": target,
                    "code": raw_code,
                    "message": message_text,
                }

            req = urllib.request.Request(
                webhook_url,
                data=json.dumps(body_obj).encode("utf-8"),
                headers=headers,
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8):
                return
        except urllib.error.HTTPError as exc:  # pragma: no cover - external HTTP error
            body = exc.read().decode("utf-8", errors="replace")
            logger.warning("SMS webhook OTP HTTP %s for %s: %s", exc.code, _mask_target(target), body)
            return
        except Exception as exc:  # pragma: no cover - external HTTP failure
            logger.warning("SMS webhook OTP failed for %s: %s", _mask_target(target), exc)
            return

    if settings.DEBUG:
        logger.info("DEV SMS OTP created for %s", _mask_target(target))


def verify_otp_challenge(
    *,
    target: str,
    raw_code: str,
    purpose: str = AuthOTP.Purpose.LOGIN,
) -> tuple[bool, str, AuthOTP | None]:
    """Verify an OTP code atomically with row-level locking to prevent concurrent brute-force."""
    normalized_target = normalize_otp_target(target)
    with transaction.atomic():
        otp = (
            AuthOTP.objects.select_for_update()
            .filter(
                target=normalized_target,
                purpose=purpose,
                consumed_at__isnull=True,
            )
            .order_by("-created_at")
            .first()
        )

        if otp is None:
            return False, "No active OTP challenge found.", None

        if otp.expires_at <= timezone.now():
            return False, "OTP has expired. Request a new code.", None

        if otp.attempts >= MAX_OTP_ATTEMPTS:
            return False, "Maximum OTP verification attempts exceeded.", None

        expected_hash = hash_otp_code(normalized_target, raw_code)
        if not secrets.compare_digest(otp.code_hash, expected_hash):
            AuthOTP.objects.filter(pk=otp.pk).update(
                attempts=F("attempts") + 1,
                updated_at=timezone.now(),
            )
            return False, "Invalid OTP code.", None

        otp.consumed_at = timezone.now()
        otp.save(update_fields=["consumed_at", "updated_at"])
        return True, "OTP verified.", otp
