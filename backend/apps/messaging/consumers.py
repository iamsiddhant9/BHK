import uuid

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.core.cache import cache
from django.db.models import Q
from django.utils import timezone

from apps.properties.models import Property

from .models import Conversation, ConversationParticipant, Message, UserBlock

WS_RATE_LIMIT_MAX_MESSAGES = 30
WS_RATE_LIMIT_WINDOW_SECONDS = 60


class ChatConsumer(AsyncJsonWebsocketConsumer):
    """Real-time WebSocket consumer for authenticated conversation participants."""

    async def connect(self):
        self.conversation_id = str(self.scope["url_route"]["kwargs"]["conversation_id"])
        self.room_group_name = f"chat_{self.conversation_id}"
        user = self.scope.get("user")

        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        allowed = await self._can_access_conversation(self.conversation_id, user.id)
        if not allowed:
            await self.close(code=4403)
            return

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        msg_type = content.get("type", "message")
        if msg_type == "read":
            read_at = await self._mark_read(self.conversation_id, user.id)
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "chat.read",
                    "payload": {"user_id": str(user.id), "read_at": read_at},
                },
            )
            return

        if not await self._check_ws_rate_limit(user.id):
            await self.send_json({"type": "error", "detail": "Too many messages sent. Please slow down."})
            return

        body = (content.get("body") or "").strip()
        if not body:
            await self.send_json({"type": "error", "detail": "Message body cannot be empty."})
            return

        payload, err = await self._persist_message(
            self.conversation_id,
            user.id,
            body[:2000],
            content.get("attachment_property_id"),
        )
        if err:
            await self.send_json({"type": "error", "detail": err})
            return

        await self.channel_layer.group_send(
            self.room_group_name,
            {"type": "chat.message", "payload": payload},
        )

    async def chat_message(self, event):
        await self.send_json({"type": "message", "message": event["payload"]})

    async def chat_read(self, event):
        await self.send_json({"type": "read", "data": event["payload"]})

    @database_sync_to_async
    def _can_access_conversation(self, conv_id: str, user_id) -> bool:
        return ConversationParticipant.objects.filter(
            conversation_id=conv_id, user_id=user_id
        ).exists()

    @database_sync_to_async
    def _mark_read(self, conv_id: str, user_id) -> str:
        now = timezone.now()
        ConversationParticipant.objects.filter(
            conversation_id=conv_id, user_id=user_id
        ).update(last_read_at=now)
        Message.objects.filter(conversation_id=conv_id, is_read=False).exclude(
            sender_id=user_id
        ).update(is_read=True)
        return now.isoformat()

    @database_sync_to_async
    def _check_ws_rate_limit(self, user_id) -> bool:
        key = f"ws_msg_rate:{user_id}"
        count = cache.get(key)
        if count is None:
            cache.set(key, 1, timeout=WS_RATE_LIMIT_WINDOW_SECONDS)
            return True
        if int(count) >= WS_RATE_LIMIT_MAX_MESSAGES:
            return False
        try:
            cache.incr(key)
        except ValueError:
            cache.set(key, 1, timeout=WS_RATE_LIMIT_WINDOW_SECONDS)
        return True

    @database_sync_to_async
    def _persist_message(self, conv_id: str, user_id, body: str, attachment_id):
        conv = Conversation.objects.filter(pk=conv_id).first()
        if not conv:
            return None, "Conversation not found."

        validated_attachment_id = None
        if attachment_id:
            try:
                parsed_prop_id = uuid.UUID(str(attachment_id))
            except (ValueError, TypeError):
                return None, "Invalid attachment property ID."
            if not Property.objects.filter(
                pk=parsed_prop_id, availability_status=Property.AvailabilityStatus.ACTIVE
            ).exists():
                return None, "Attached property listing is unavailable."
            validated_attachment_id = parsed_prop_id

        if conv.type != Conversation.Type.GROUP:
            other_ids = list(
                conv.participants.exclude(user_id=user_id).values_list("user_id", flat=True)
            )
            blocked = UserBlock.objects.filter(
                Q(blocker_id=user_id, blocked_id__in=other_ids)
                | Q(blocker_id__in=other_ids, blocked_id=user_id)
            ).exists()
            if blocked:
                return None, "Messaging is blocked between participants."

        msg = Message.objects.create(
            conversation=conv,
            sender_id=user_id,
            body=body,
            attachment_property_id=validated_attachment_id,
        )
        now = timezone.now()
        conv.last_message_at = now
        conv.save(update_fields=["last_message_at", "updated_at"])
        ConversationParticipant.objects.filter(conversation=conv, user_id=user_id).update(
            last_read_at=now
        )
        prof = getattr(msg.sender, "profile", None)
        sender_name = prof.full_name if prof and prof.full_name else "findmeflats User"
        return (
            {
                "id": str(msg.id),
                "conversation": str(conv.id),
                "sender": str(msg.sender_id),
                "sender_name": sender_name,
                "body": msg.body,
                "attachment_property": str(msg.attachment_property_id)
                if msg.attachment_property_id
                else None,
                "is_read": msg.is_read,
                "created_at": msg.created_at.isoformat(),
            },
            None,
        )
