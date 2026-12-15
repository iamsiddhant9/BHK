import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User


@pytest.mark.django_db
def test_protected_endpoints_reject_unauthenticated_requests(client):
    protected_gets = [
        reverse("users-me"),
        reverse("users-me-lifestyle"),
        reverse("properties-mine"),
        reverse("properties-saved-list"),
        reverse("properties-enquiries-list"),
        reverse("flatmates-discover"),
        reverse("flatmates-requests"),
        reverse("matches-list"),
        reverse("groups-list-create"),
        reverse("messages-conversations"),
        reverse("notifications-list"),
        reverse("moderation-admin-activity"),
        reverse("moderation-admin-reports"),
        reverse("moderation-admin-verifications"),
    ]
    for url in protected_gets:
        resp = client.get(url)
        assert resp.status_code == 401, f"Expected 401 on {url}, got {resp.status_code}"


@pytest.mark.django_db
def test_sensitive_fields_never_leaked_in_auth_or_profile_responses(client):
    call_command("seed_reference_data")
    reg = client.post(
        reverse("auth-register"),
        data={
            "email": "sec@example.com",
            "password": "StrongPassword!123",
            "full_name": "Security Check",
            "role": "seeker",
        },
        content_type="application/json",
    )
    assert reg.status_code == 201
    user_payload = reg.json()["user"]
    assert "password" not in user_payload
    assert "is_superuser" not in user_payload

    db_user = User.objects.get(email="sec@example.com")
    assert db_user.password != "StrongPassword!123"
    assert db_user.check_password("StrongPassword!123")


@pytest.mark.django_db
def test_auth_throttle_applies_to_authenticated_and_anonymous_requests(rf):
    from apps.core.permissions import AuthRateThrottle

    user = User.objects.create_user(
        email="throttle@example.com", password="StrongPassword!123", role="seeker"
    )
    throttle = AuthRateThrottle()

    anon_req = rf.post("/api/v1/auth/otp/request/")
    anon_req.user = None
    anon_key = throttle.get_cache_key(anon_req, view=None)

    authed_req = rf.post("/api/v1/auth/otp/request/")
    authed_req.user = user
    authed_key = throttle.get_cache_key(authed_req, view=None)

    assert anon_key is not None
    assert authed_key is not None
    assert anon_key != authed_key


def test_sanitize_uploaded_image_strips_exif_and_resizes():
    from io import BytesIO

    from django.core.files.uploadedfile import SimpleUploadedFile
    from PIL import Image

    from apps.core.validators import sanitize_uploaded_image

    buf = BytesIO()
    img = Image.new("RGB", (2400, 1200), color=(40, 90, 140))
    exif = Image.Exif()
    exif[0x010F] = "CameraMaker"
    img.save(buf, format="JPEG", exif=exif.tobytes())

    uploaded = SimpleUploadedFile("photo.jpg", buf.getvalue(), content_type="image/jpeg")
    filename, clean_bytes = sanitize_uploaded_image(uploaded, max_dimension=1200)

    assert filename.endswith(".webp")
    with Image.open(BytesIO(clean_bytes)) as out_img:
        assert out_img.format == "WEBP"
        assert max(out_img.size) <= 1200
        assert not out_img.getexif()


@pytest.mark.django_db(transaction=True)
def test_websocket_rejects_invalid_attachment_property_id():
    import asyncio

    from asgiref.sync import sync_to_async
    from channels.testing import WebsocketCommunicator

    from apps.accounts.services import issue_jwt_tokens_for_user
    from apps.messaging.models import Conversation, ConversationParticipant
    from config.asgi import application

    async def _run():
        def _setup():
            u1 = User.objects.create_user(email="wsatt1@example.com", password="StrongPassword!123", role="seeker")
            u2 = User.objects.create_user(email="wsatt2@example.com", password="StrongPassword!123", role="seeker")
            conv = Conversation.objects.create(type=Conversation.Type.DIRECT_MATCH)
            ConversationParticipant.objects.create(conversation=conv, user=u1)
            ConversationParticipant.objects.create(conversation=conv, user=u2)
            return conv.id, issue_jwt_tokens_for_user(u1)["access"]

        conv_id, tok1 = await sync_to_async(_setup)()
        comm = WebsocketCommunicator(application, f"/ws/chats/{conv_id}/?token={tok1}")
        ok, _ = await comm.connect()
        assert ok

        await comm.send_json_to(
            {"type": "message", "body": "Checking flat", "attachment_property_id": "not-a-uuid"}
        )
        err_ev = await comm.receive_json_from()
        assert err_ev["type"] == "error"
        assert "Invalid attachment" in err_ev["detail"]
        await comm.disconnect()

    asyncio.run(_run())
