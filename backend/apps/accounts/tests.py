from datetime import timedelta
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone
from PIL import Image

from apps.accounts.models import AuthOTP, User, UserProfile
from apps.accounts.services import create_otp_challenge


def _make_test_png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (12, 12), color=(110, 42, 60)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.django_db
def test_register_seeker_and_prevent_admin_escalation(client):
    register_url = reverse("auth-register")

    # Attempting to register as admin must fail validation
    bad_resp = client.post(
        register_url,
        data={
            "email": "attacker@example.com",
            "password": "StrongPassword!123",
            "full_name": "Attacker",
            "role": "admin",
        },
        content_type="application/json",
    )
    assert bad_resp.status_code == 400

    # Valid seeker registration
    resp = client.post(
        register_url,
        data={
            "email": "aarav@example.com",
            "password": "StrongPassword!123",
            "full_name": "Aarav Mehta",
            "role": "seeker",
            "phone_number": "+919876543210",
        },
        content_type="application/json",
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["email"] == "aarav@example.com"
    assert data["user"]["role"] == "seeker"
    assert data["user"]["profile"]["full_name"] == "Aarav Mehta"
    assert "access" in data["tokens"]
    assert "refresh" in data["tokens"]

    # Duplicate email rejected
    dup_resp = client.post(
        register_url,
        data={
            "email": "aarav@example.com",
            "password": "StrongPassword!123",
            "full_name": "Aarav Duplicate",
            "role": "seeker",
        },
        content_type="application/json",
    )
    assert dup_resp.status_code == 400


@pytest.mark.django_db
def test_login_refresh_and_logout_blacklist(client):
    User.objects.create_user(email="owner@example.com", password="StrongPassword!123", role="owner")

    # Wrong password
    bad_login = client.post(
        reverse("auth-login"),
        data={"email": "owner@example.com", "password": "wrong-password"},
        content_type="application/json",
    )
    assert bad_login.status_code == 400

    # Successful login
    login_resp = client.post(
        reverse("auth-login"),
        data={"email": "owner@example.com", "password": "StrongPassword!123"},
        content_type="application/json",
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()["tokens"]

    # Refresh token works
    refresh_resp = client.post(
        reverse("auth-token-refresh"),
        data={"refresh": tokens["refresh"]},
        content_type="application/json",
    )
    assert refresh_resp.status_code == 200
    rotated_refresh = refresh_resp.json()["refresh"]

    # Logout blacklists rotated refresh token
    logout_resp = client.post(
        reverse("auth-logout"),
        data={"refresh": rotated_refresh},
        content_type="application/json",
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
    )
    assert logout_resp.status_code == 205

    # Using blacklisted refresh token fails
    reused_resp = client.post(
        reverse("auth-token-refresh"),
        data={"refresh": rotated_refresh},
        content_type="application/json",
    )
    assert reused_resp.status_code == 401


@pytest.mark.django_db
def test_protected_profile_update_validation_and_avatar_upload(client):
    call_command("seed_reference_data")

    # Unauthenticated access blocked
    assert client.get(reverse("users-me")).status_code == 401

    reg = client.post(
        reverse("auth-register"),
        data={
            "email": "priya@example.com",
            "password": "StrongPassword!123",
            "full_name": "Priya Nair",
            "role": "seeker",
        },
        content_type="application/json",
    ).json()
    auth_header = f"Bearer {reg['tokens']['access']}"

    # Invalid budget range rejected
    bad_budget = client.patch(
        reverse("users-me"),
        data={
            "profile": {
                "monthly_budget_min": 18000,
                "monthly_budget_max": 10000,
            }
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=auth_header,
    )
    assert bad_budget.status_code == 400

    # Unknown locality slug rejected
    bad_locality = client.patch(
        reverse("users-me"),
        data={"profile": {"preferred_localities": ["atlantis"]}},
        content_type="application/json",
        HTTP_AUTHORIZATION=auth_header,
    )
    assert bad_locality.status_code == 400

    # Valid update succeeds and ignores attempts to self-verify or change role
    good_update = client.patch(
        reverse("users-me"),
        data={
            "phone_number": "+919811122233",
            "profile": {
                "age": 23,
                "occupation": "working_professional",
                "organization_name": "Reliance Corporate Park",
                "preferred_localities": ["nerul", "seawoods"],
                "monthly_budget_min": 9000,
                "monthly_budget_max": 14000,
                "bio": "Quiet, tidy product designer looking near Seawoods.",
                "is_verified": True,
            },
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=auth_header,
    )
    assert good_update.status_code == 200
    user_data = good_update.json()
    assert user_data["phone_number"] == "+919811122233"
    assert user_data["profile"]["preferred_localities"] == ["nerul", "seawoods"]
    assert user_data["profile"]["is_verified"] is False

    # Spoofed non-image upload rejected
    bad_avatar = SimpleUploadedFile("fake.png", b"not-an-image", content_type="image/png")
    bad_upload = client.post(
        reverse("users-me-avatar"),
        data={"avatar": bad_avatar},
        HTTP_AUTHORIZATION=auth_header,
    )
    assert bad_upload.status_code == 400

    # Valid PNG upload succeeds
    good_avatar = SimpleUploadedFile("avatar.png", _make_test_png_bytes(), content_type="image/png")
    good_upload = client.post(
        reverse("users-me-avatar"),
        data={"avatar": good_avatar},
        HTTP_AUTHORIZATION=auth_header,
    )
    assert good_upload.status_code == 200
    assert good_upload.json()["avatar_url"] is not None


@pytest.mark.django_db
def test_role_based_admin_permission(client):
    seeker = User.objects.create_user(
        email="seeker1@example.com", password="StrongPassword!123", role="seeker"
    )
    admin = User.objects.create_user(
        email="admin1@example.com", password="StrongPassword!123", role="admin"
    )

    seeker_tokens = client.post(
        reverse("auth-login"),
        data={"email": seeker.email, "password": "StrongPassword!123"},
        content_type="application/json",
    ).json()["tokens"]
    admin_tokens = client.post(
        reverse("auth-login"),
        data={"email": admin.email, "password": "StrongPassword!123"},
        content_type="application/json",
    ).json()["tokens"]

    assert (
        client.get(
            reverse("users-admin-check"),
            HTTP_AUTHORIZATION=f"Bearer {seeker_tokens['access']}",
        ).status_code
        == 403
    )
    assert (
        client.get(
            reverse("users-admin-check"),
            HTTP_AUTHORIZATION=f"Bearer {admin_tokens['access']}",
        ).status_code
        == 200
    )


@pytest.mark.django_db
def test_otp_challenge_verification_and_expiry(client):
    user = User.objects.create_user(
        email="otp@example.com",
        password="StrongPassword!123",
        phone_number="+919900011122",
    )
    otp, raw_code = create_otp_challenge(
        target="+919900011122", purpose=AuthOTP.Purpose.PHONE_VERIFY, user=user
    )

    # Wrong code fails and increments attempts
    wrong_resp = client.post(
        reverse("auth-otp-verify"),
        data={"target": "+919900011122", "code": "000000", "purpose": AuthOTP.Purpose.PHONE_VERIFY},
        content_type="application/json",
    )
    assert wrong_resp.status_code == 400
    otp.refresh_from_db()
    assert otp.attempts == 1

    # Valid code verifies and marks phone_verified
    ok_resp = client.post(
        reverse("auth-otp-verify"),
        data={"target": "+919900011122", "code": raw_code, "purpose": AuthOTP.Purpose.PHONE_VERIFY},
        content_type="application/json",
    )
    assert ok_resp.status_code == 200
    user.refresh_from_db()
    assert user.phone_verified is True

    # Expired OTP rejected
    otp2, raw_code2 = create_otp_challenge(target="otp@example.com", purpose=AuthOTP.Purpose.LOGIN)
    AuthOTP.objects.filter(pk=otp2.pk).update(expires_at=timezone.now() - timedelta(minutes=1))
    expired_resp = client.post(
        reverse("auth-otp-verify"),
        data={"target": "otp@example.com", "code": raw_code2, "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert expired_resp.status_code == 400


@pytest.mark.django_db
def test_otp_login_issues_jwt_tokens(client, mailoutbox, settings):
    import re

    settings.RESEND_API_KEY = ""
    user = User.objects.create_user(
        email="otplogin@example.com",
        password="StrongPassword!123",
    )
    req_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": user.email, "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert req_resp.status_code == 202
    assert "dev_code" not in req_resp.json()
    assert len(mailoutbox) == 1
    match = re.search(r"\b(\d{6})\b", mailoutbox[0].body)
    assert match is not None
    raw_code = match.group(1)

    verify_resp = client.post(
        reverse("auth-otp-verify"),
        data={"target": user.email, "code": raw_code, "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert verify_resp.status_code == 200
    body = verify_resp.json()
    assert body["verified"] is True
    assert "access" in body["tokens"]
    assert body["user"]["email"] == user.email


@pytest.mark.django_db
def test_twilio_sms_otp_dispatch(client, settings, monkeypatch):
    import urllib.parse
    import urllib.request
    from io import BytesIO

    settings.DEBUG = True
    settings.TWILIO_ACCOUNT_SID = "ACtest123456"
    settings.TWILIO_AUTH_TOKEN = "twilio-secret-token"
    settings.TWILIO_FROM_NUMBER = "+15005550006"

    captured: dict[str, object] = {}

    class FakeResponse(BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=8):
        captured["url"] = req.full_url
        captured["auth"] = req.get_header("Authorization")
        captured["body"] = urllib.parse.parse_qs(req.data.decode("utf-8"))
        return FakeResponse(b'{"sid":"SM123"}')

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    user = User.objects.create_user(
        email="sms@example.com",
        password="StrongPassword!123",
        phone_number="+919820099999",
    )
    req_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": "+91 98200-99999", "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert req_resp.status_code == 202
    assert "dev_code" not in req_resp.json()
    assert captured["url"] == "https://api.twilio.com/2010-04-01/Accounts/ACtest123456/Messages.json"
    assert captured["body"]["To"] == ["+919820099999"]
    assert captured["body"]["From"] == ["+15005550006"]
    sms_text = captured["body"]["Body"][0]
    code = sms_text.split("is ")[1].split(".")[0]

    verify_resp = client.post(
        reverse("auth-otp-verify"),
        data={"target": "+919820099999", "code": code, "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["user"]["id"] == str(user.id)
    assert verify_resp.json()["user"]["phone_verified"] is True


@pytest.mark.django_db
def test_android_sms_gateway_webhook_dispatch(client, settings, monkeypatch):
    import json
    import urllib.request
    from io import BytesIO

    settings.DEBUG = True
    settings.TWILIO_ACCOUNT_SID = ""
    settings.OTP_SMS_WEBHOOK_URL = "http://192.168.1.50:8080/messages"
    settings.OTP_SMS_WEBHOOK_USER = "sms"
    settings.OTP_SMS_WEBHOOK_PASSWORD = "secret"

    captured: dict[str, object] = {}

    class FakeResponse(BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=8):
        captured["url"] = req.full_url
        captured["auth"] = req.get_header("Authorization")
        captured["payload"] = json.loads(req.data.decode("utf-8"))
        return FakeResponse(b'{"id":"msg-1"}')

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    req_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": "+919820022001", "purpose": AuthOTP.Purpose.PHONE_VERIFY},
        content_type="application/json",
    )
    assert req_resp.status_code == 202
    assert "dev_code" not in req_resp.json()
    assert captured["url"] == "http://192.168.1.50:8080/messages"
    assert str(captured["auth"]).startswith("Basic ")
    assert captured["payload"]["phoneNumbers"] == ["+919820022001"]
    assert "verification code" in captured["payload"]["textMessage"]["text"]


@pytest.mark.django_db
def test_resend_email_otp_dispatch(client, settings, monkeypatch):
    import json
    import urllib.request
    from io import BytesIO

    settings.DEBUG = True
    settings.RESEND_API_KEY = "re_test_key"
    settings.RESEND_FROM_EMAIL = "findmeflats <onboarding@resend.dev>"

    captured: dict[str, object] = {}

    class FakeResponse(BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=8):
        captured["url"] = req.full_url
        captured["auth"] = req.get_header("Authorization")
        captured["user_agent"] = req.get_header("User-agent")
        captured["payload"] = json.loads(req.data.decode("utf-8"))
        return FakeResponse(b'{"id":"email-1"}')

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    req_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": "otpresend@example.com", "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert req_resp.status_code == 202
    assert "dev_code" not in req_resp.json()
    assert captured["url"] == "https://api.resend.com/emails"
    assert captured["auth"] == "Bearer re_test_key"
    assert captured["user_agent"] == "findmeflats-Backend/1.0"
    assert captured["payload"]["to"] == ["otpresend@example.com"]
    assert "verification code" in captured["payload"]["text"]


@pytest.mark.django_db
def test_auth_config_and_unconfigured_otp_truthfulness(client, settings):
    settings.DEBUG = False
    settings.RESEND_API_KEY = ""
    settings.EMAIL_HOST = ""
    settings.EMAIL_HOST_USER = ""
    settings.EMAIL_HOST_PASSWORD = ""
    settings.EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
    settings.TWILIO_ACCOUNT_SID = ""
    settings.OTP_SMS_WEBHOOK_URL = ""
    settings.GOOGLE_OAUTH_CLIENT_ID = "123456-web.apps.googleusercontent.com"
    settings.GOOGLE_OAUTH_CLIENT_IDS = ["123456-web.apps.googleusercontent.com"]

    cfg_resp = client.get(reverse("auth-config"))
    assert cfg_resp.status_code == 200
    assert cfg_resp.json() == {
        "google_client_id": "123456-web.apps.googleusercontent.com",
        "email_otp_enabled": False,
        "phone_otp_enabled": False,
    }

    phone_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": "+919876543210", "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert phone_resp.status_code == 400

    email_resp = client.post(
        reverse("auth-otp-request"),
        data={"target": "seeker@example.com", "purpose": AuthOTP.Purpose.LOGIN},
        content_type="application/json",
    )
    assert email_resp.status_code == 503


@pytest.mark.django_db
def test_google_oauth_creates_minimal_profile_and_reuses_user(client, settings, monkeypatch):
    from google.oauth2 import id_token as google_id_token

    settings.GOOGLE_OAUTH_CLIENT_ID = "123456-web.apps.googleusercontent.com"
    settings.GOOGLE_OAUTH_CLIENT_IDS = ["123456-web.apps.googleusercontent.com"]

    def fake_verify(token, request, audience=None):
        assert token == "fake-google-id-token"
        return {
            "aud": "123456-web.apps.googleusercontent.com",
            "email": "Riya.Sharma@example.com",
            "email_verified": True,
            "name": "Riya Sharma",
        }

    monkeypatch.setattr(google_id_token, "verify_oauth2_token", fake_verify)

    resp1 = client.post(
        reverse("auth-google"),
        data={"id_token": "fake-google-id-token"},
        content_type="application/json",
    )
    assert resp1.status_code == 200
    body1 = resp1.json()
    assert body1["is_new_user"] is True
    assert body1["user"]["email"] == "riya.sharma@example.com"
    assert body1["user"]["profile"]["full_name"] == "Riya Sharma"
    assert body1["user"]["profile"]["gender"] == "unspecified"
    assert "access" in body1["tokens"]

    resp2 = client.post(
        reverse("auth-google"),
        data={"id_token": "fake-google-id-token"},
        content_type="application/json",
    )
    assert resp2.status_code == 200
    assert resp2.json()["is_new_user"] is False
    assert User.objects.filter(email="riya.sharma@example.com").count() == 1


@pytest.mark.django_db
def test_forgot_password_request_and_confirm_resets_password(client, settings, mailoutbox):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.RESEND_API_KEY = ""
    settings.EMAIL_HOST = ""
    settings.EMAIL_HOST_USER = ""
    settings.EMAIL_HOST_PASSWORD = ""
    settings.DEBUG = True

    user = User.objects.create_user(
        email="forgot@example.com",
        password="OldPassword!123",
        role="seeker",
    )
    UserProfile.objects.create(user=user, full_name="Forgot Tester")

    # Unknown email still returns generic 202 without sending email or dev_code
    unknown_resp = client.post(
        reverse("auth-password-reset-request"),
        data={"email": "nobody@example.com"},
        content_type="application/json",
    )
    assert unknown_resp.status_code == 202
    assert "dev_code" not in unknown_resp.json()
    assert len(mailoutbox) == 0

    req_resp = client.post(
        reverse("auth-password-reset-request"),
        data={"email": "FORGOT@example.com"},
        content_type="application/json",
    )
    assert req_resp.status_code == 202
    code = req_resp.json()["dev_code"]
    assert len(mailoutbox) == 1
    assert mailoutbox[0].subject == "Reset your findmeflats password"
    assert code in mailoutbox[0].body

    # Wrong code fails
    bad_confirm = client.post(
        reverse("auth-password-reset-confirm"),
        data={
            "email": "forgot@example.com",
            "code": "000000" if code != "000000" else "999999",
            "new_password": "NewStrongPassword!456",
        },
        content_type="application/json",
    )
    assert bad_confirm.status_code == 400

    # Valid code resets password and issues tokens
    ok_confirm = client.post(
        reverse("auth-password-reset-confirm"),
        data={
            "email": "forgot@example.com",
            "code": code,
            "new_password": "NewStrongPassword!456",
        },
        content_type="application/json",
    )
    assert ok_confirm.status_code == 200
    assert "access" in ok_confirm.json()["tokens"]

    # Old password fails, new password succeeds
    old_login = client.post(
        reverse("auth-login"),
        data={"email": "forgot@example.com", "password": "OldPassword!123"},
        content_type="application/json",
    )
    assert old_login.status_code == 400

    new_login = client.post(
        reverse("auth-login"),
        data={"email": "forgot@example.com", "password": "NewStrongPassword!456"},
        content_type="application/json",
    )
    assert new_login.status_code == 200
