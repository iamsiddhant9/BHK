from rest_framework import serializers

from .models import Conversation, Message, UserBlock


class MessageSerializer(serializers.ModelSerializer):
    """Serialized message with sender name and timestamp."""

    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            "id",
            "conversation",
            "sender",
            "sender_name",
            "body",
            "attachment_property",
            "is_read",
            "created_at",
        ]
        read_only_fields = ["id", "conversation", "sender", "sender_name", "is_read", "created_at"]

    def get_sender_name(self, obj: Message) -> str:
        prof = getattr(obj.sender, "profile", None)
        return prof.full_name if prof and prof.full_name else "findmeflats User"


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000)
    attachment_property_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_body(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Message body cannot be empty.")
        return cleaned


class ConversationCreateSerializer(serializers.Serializer):
    peer_user_id = serializers.UUIDField()


class ConversationSummarySerializer(serializers.ModelSerializer):
    """Conversation list item with title, last message preview, and unread count."""

    title = serializers.SerializerMethodField()
    subtitle = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    peer_user_id = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "type",
            "property",
            "group",
            "title",
            "subtitle",
            "peer_user_id",
            "last_message",
            "unread_count",
            "last_message_at",
            "created_at",
        ]

    def _peer(self, obj: Conversation):
        request = self.context.get("request")
        if not request:
            return None
        for part in obj.participants.all():
            if part.user_id != request.user.id:
                return part.user
        return None

    def get_peer_user_id(self, obj: Conversation) -> str | None:
        if obj.type == Conversation.Type.GROUP:
            return None
        peer = self._peer(obj)
        return str(peer.id) if peer else None

    def get_title(self, obj: Conversation) -> str:
        if obj.type == Conversation.Type.GROUP and obj.group:
            return obj.group.name
        peer = self._peer(obj)
        if peer:
            prof = getattr(peer, "profile", None)
            if prof and prof.full_name:
                return prof.full_name
        if obj.property:
            return obj.property.title
        return "Conversation"

    def get_subtitle(self, obj: Conversation) -> str:
        if obj.type == Conversation.Type.GROUP and obj.group:
            return f"Group • {obj.group.target_bhk.upper()}"
        if obj.type == Conversation.Type.PROPERTY_ENQUIRY and obj.property:
            return f"Property enquiry • {obj.property.title}"
        return "Flatmate match"

    def get_last_message(self, obj: Conversation) -> dict | None:
        msgs = list(obj.messages.all())
        if not msgs:
            return None
        msg = max(msgs, key=lambda m: m.created_at)
        return {
            "id": str(msg.id),
            "body": msg.body,
            "sender": str(msg.sender_id),
            "created_at": msg.created_at,
        }

    def get_unread_count(self, obj: Conversation) -> int:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        participant = next(
            (p for p in obj.participants.all() if p.user_id == request.user.id),
            None,
        )
        last_read = participant.last_read_at if participant else None
        return sum(
            1
            for m in obj.messages.all()
            if m.sender_id != request.user.id and (last_read is None or m.created_at > last_read)
        )


class UserBlockSerializer(serializers.ModelSerializer):
    blocked_name = serializers.SerializerMethodField()

    class Meta:
        model = UserBlock
        fields = ["id", "blocked", "blocked_name", "created_at"]

    def get_blocked_name(self, obj: UserBlock) -> str:
        prof = getattr(obj.blocked, "profile", None)
        return prof.full_name if prof and prof.full_name else "findmeflats User"
