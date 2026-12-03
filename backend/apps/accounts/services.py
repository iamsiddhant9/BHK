import base64
import hashlib
import json
import logging
import re
import secrets
import threading
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .models import AuthOTP, User

logger = logging.getLogger(__name__)

OTP_TTL_MINUTES = 10
MAX_OTP_ATTEMPTS = 5


def issue_jwt_tokens_for_user(user: User) -> dict[str, str]:
    """Return a fresh access and refresh token pair for the given user."""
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
        _dispatch_email_otp(normalized_target, raw_code)
    else:
        _dispatch_sms_otp(normalized_target, raw_code)

    logger.info("OTP challenge created for target=%s purpose=%s id=%s", normalized_target, purpose, otp.id)
    return otp, raw_code


def _dispatch_email_otp(target: str, raw_code: str) -> None:
    """Dispatch email OTP over HTTPS API (Resend) or Django EMAIL_BACKEND."""
    subject = "Your BHK verification code"
    text_body = (
        f"Your BHK verification code is {raw_code}.\n"
        f"It expires in {OTP_TTL_MINUTES} minutes."
    )
    html_body = (
        '<div style="font-family:sans-serif;background:#F7F1EB;padding:24px;border-radius:12px;">'
        '<h2 style="color:#0F2442;margin:0 0 12px;">bhk. verification code</h2>'
        '<p style="color:#252326;font-size:15px;">Your 6-digit verification code is:</p>'
        f'<p style="font-size:28px;font-weight:700;letter-spacing:4px;color:#E65A24;margin:12px 0;">{raw_code}</p>'
        f'<p style="color:#6F686B;font-size:13px;">This code expires in {OTP_TTL_MINUTES} minutes.</p>'
        "</div>"
    )
    from_email = (
        getattr(settings, "RESEND_FROM_EMAIL", "").strip()
        or getattr(settings, "DEFAULT_FROM_EMAIL", "").strip()
        or "BHK <onboarding@resend.dev>"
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
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8):
                return
        except Exception as exc:  # pragma: no cover - external HTTP API failure
            logger.warning("Resend email OTP delivery failed for %s: %s", target, exc)
            return

    def _send_via_django() -> None:
        try:
            send_mail(
                subject=subject,
                message=text_body,
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@bhk.local"),
                recipient_list=[target],
                html_message=html_body,
                fail_silently=False,
            )
        except Exception as exc:  # pragma: no cover - external SMTP network failure
            logger.warning("Email OTP delivery failed for %s: %s", target, exc)

    # Avoid blocking web workers on platforms (such as Render Free Tier) that block SMTP ports.
    email_backend = getattr(settings, "EMAIL_BACKEND", "")
    if email_backend.endswith("smtp.EmailBackend"):
        threading.Thread(target=_send_via_django, daemon=True).start()
    else:
        _send_via_django()


def _dispatch_sms_otp(target: str, raw_code: str) -> None:
    """Send an SMS OTP via Twilio or a configured webhook, logging gracefully in dev."""
    sid = getattr(settings, "TWILIO_ACCOUNT_SID", "")
    token = getattr(settings, "TWILIO_AUTH_TOKEN", "")
    from_number = getattr(settings, "TWILIO_FROM_NUMBER", "")
    webhook_url = getattr(settings, "OTP_SMS_WEBHOOK_URL", "")
    message_text = f"Your BHK verification code is {raw_code}. Valid for {OTP_TTL_MINUTES} minutes."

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
            logger.warning("SMS webhook OTP HTTP %s for %s: %s", exc.code, target, body)
            return
        except Exception as exc:  # pragma: no cover - external HTTP failure
            logger.warning("SMS webhook OTP failed for %s: %s", target, exc)
            return

    if settings.DEBUG:
        logger.info("DEV SMS OTP for %s: %s", target, raw_code)


def verify_otp_challenge(
    *,
    target: str,
    raw_code: str,
    purpose: str = AuthOTP.Purpose.LOGIN,
) -> tuple[bool, str, AuthOTP | None]:
    """Verify an OTP code, enforcing expiry and maximum attempt limits."""
    normalized_target = normalize_otp_target(target)
    otp = (
        AuthOTP.objects.filter(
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
        otp.attempts += 1
        otp.save(update_fields=["attempts", "updated_at"])
        return False, "Invalid OTP code.", None

    otp.consumed_at = timezone.now()
    otp.save(update_fields=["consumed_at", "updated_at"])
    return True, "OTP verified.", otp
