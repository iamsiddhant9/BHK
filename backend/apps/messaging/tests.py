import asyncio

import pytest
from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User, UserProfile
from apps.accounts.services import issue_jwt_tokens_for_user
from apps.flatmates.models import FlatmateMatch
from apps.properties.models import Locality, Property
from config.asgi import application


def _auth(user: User) -> str:
    return f"Bearer {issue_jwt_tokens_for_user(user)['access']}"


@pytest.mark.django_db
def test_property_enquiry_and_owner_status_update(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create_user(email="enq_owner@example.com", password="StrongPassword!123", role="owner")
    seeker = User.objects.create_user(email="enq_seeker@example.com", password="StrongPassword!123", role="seeker")
    UserProfile.objects.create(user=owner, full_name="Rajesh")
    UserProfile.objects.create(user=seeker, full_name="Aarav")

    prop = Property.objects.create(
        owner=owner,
        title="Palm Grove",
        description="2BHK",
        bhk_type="2bhk",
        furnishing_status="fully_furnished",
        monthly_rent=20000,
        locality=nerul,
        address_line="Sector 15 Nerul",
        location=nerul.center_point,
    )

    enq_resp = client.post(
        reverse("properties-enquiry-create", kwargs={"pk": prop.id}),
        data={"message": "Hi, can I visit this Saturday?"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(seeker),
    )
    assert enq_resp.status_code == 201
    data = enq_resp.json()
    assert data["conversation_id"] is not None

    # Seeker cannot update enquiry status
    assert (
        client.patch(
            reverse("properties-enquiry-update", kwargs={"enquiry_id": data["id"]}),
            data={"status": "visit_scheduled"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(seeker),
        ).status_code
        == 403
    )

    # Owner schedules visit
    owner_update = client.patch(
        reverse("properties-enquiry-update", kwargs={"enquiry_id": data["id"]}),
        data={"status": "visit_scheduled"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(owner),
    )
    assert owner_update.status_code == 200
    assert owner_update.json()["status"] == "visit_scheduled"


@pytest.mark.django_db
def test_direct_messaging_permissions_read_receipts_and_blocking(client):
    s1 = User.objects.create_user(email="c1@example.com", password="StrongPassword!123", role="seeker")
    s2 = User.objects.create_user(email="c2@example.com", password="StrongPassword!123", role="seeker")
    outsider = User.objects.create_user(email="c3@example.com", password="StrongPassword!123", role="seeker")
    UserProfile.objects.create(user=s1, full_name="User One")
    UserProfile.objects.create(user=s2, full_name="User Two")
    UserProfile.objects.create(user=outsider, full_name="Outsider")

    # Cannot message unmatched user
    unmatched = client.post(
        reverse("messages-conversations"),
        data={"peer_user_id": str(s2.id)},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert unmatched.status_code == 403

    # Create mutual match
    ua, ub = (s1, s2) if str(s1.id) < str(s2.id) else (s2, s1)
    FlatmateMatch.objects.create(user_a=ua, user_b=ub, compatibility_score=90, is_active=True)

    conv_resp = client.post(
        reverse("messages-conversations"),
        data={"peer_user_id": str(s2.id)},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert conv_resp.status_code == 201
    conv_id = conv_resp.json()["id"]

    # Send message
    msg_resp = client.post(
        reverse("messages-list-create", kwargs={"pk": conv_id}),
        data={"body": "Hey! Are you looking near Nerul?"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert msg_resp.status_code == 201

    # Outsider cannot read messages
    assert (
        client.get(
            reverse("messages-list-create", kwargs={"pk": conv_id}),
            HTTP_AUTHORIZATION=_auth(outsider),
        ).status_code
        == 403
    )

    # s2 sees unread_count == 1, then marks read -> unread_count == 0
    s2_convs = client.get(reverse("messages-conversations"), HTTP_AUTHORIZATION=_auth(s2)).json()
    assert s2_convs["results"][0]["unread_count"] == 1

    client.post(reverse("messages-read", kwargs={"pk": conv_id}), HTTP_AUTHORIZATION=_auth(s2))
    s2_convs_after = client.get(
        reverse("messages-conversations"), HTTP_AUTHORIZATION=_auth(s2)
    ).json()
    assert s2_convs_after["results"][0]["unread_count"] == 0

    # Blocking prevents sending messages
    client.post(
        reverse("messages-block-action", kwargs={"user_id": s1.id}),
        HTTP_AUTHORIZATION=_auth(s2),
    )
    blocked_send = client.post(
        reverse("messages-list-create", kwargs={"pk": conv_id}),
        data={"body": "Still there?"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert blocked_send.status_code == 403


@pytest.mark.django_db(transaction=True)
def test_websocket_chat_consumer_auth_and_broadcast(settings):
    settings.CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    }

    async def _run():
        def _setup():
            u1 = User.objects.create_user(email="ws1@example.com", password="StrongPassword!123", role="seeker")
            u2 = User.objects.create_user(email="ws2@example.com", password="StrongPassword!123", role="seeker")
            outsider = User.objects.create_user(email="ws3@example.com", password="StrongPassword!123", role="seeker")
            UserProfile.objects.create(user=u1, full_name="WS One")
            UserProfile.objects.create(user=u2, full_name="WS Two")
            from apps.messaging.models import Conversation, ConversationParticipant

            conv = Conversation.objects.create(type=Conversation.Type.DIRECT_MATCH)
            ConversationParticipant.objects.create(conversation=conv, user=u1)
            ConversationParticipant.objects.create(conversation=conv, user=u2)
            return (
                conv.id,
                issue_jwt_tokens_for_user(u1)["access"],
                issue_jwt_tokens_for_user(u2)["access"],
                issue_jwt_tokens_for_user(outsider)["access"],
            )

        conv_id, tok1, tok2, tok_out = await sync_to_async(_setup)()

        # Outsider rejected
        bad_comm = WebsocketCommunicator(application, f"/ws/chats/{conv_id}/?token={tok_out}")
        connected, _ = await bad_comm.connect()
        assert connected is False

        # Participants connect and exchange live message
        c1 = WebsocketCommunicator(application, f"/ws/chats/{conv_id}/?token={tok1}")
        c2 = WebsocketCommunicator(application, f"/ws/chats/{conv_id}/?token={tok2}")
        ok1, _ = await c1.connect()
        ok2, _ = await c2.connect()
        assert ok1 and ok2

        await c1.send_json_to({"type": "message", "body": "Live WebSocket check!"})
        ev1 = await c1.receive_json_from()
        ev2 = await c2.receive_json_from()
        assert ev1["message"]["body"] == "Live WebSocket check!"
        assert ev2["message"]["body"] == "Live WebSocket check!"

        await c1.disconnect()
        await c2.disconnect()

    asyncio.run(_run())
