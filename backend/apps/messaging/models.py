from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class Conversation(UUIDTimeStampedModel):
    """Real-time conversation scoped to a flatmate match, property enquiry, or group."""

    class Type(models.TextChoices):
        DIRECT_MATCH = "direct_match", "Direct Match"
        PROPERTY_ENQUIRY = "property_enquiry", "Property Enquiry"
        GROUP = "group", "Group Chat"

    type = models.CharField(max_length=24, choices=Type.choices)
    property = models.ForeignKey(
        "properties.Property", on_delete=models.SET_NULL, null=True, blank=True, related_name="conversations"
    )
    group = models.OneToOneField(
        "groups.FlatGroup", on_delete=models.CASCADE, null=True, blank=True, related_name="conversation"
    )
    enquiry = models.OneToOneField(
        "properties.PropertyEnquiry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="conversation",
    )
    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)


class ConversationParticipant(TimeStampedModel):
    """Participant state and read watermark within a conversation."""

    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="participants"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="conversation_memberships"
    )
    last_read_at = models.DateTimeField(null=True, blank=True)
    is_muted = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "user"], name="uniq_conversation_participant"
            )
        ]


class Message(UUIDTimeStampedModel):
    """Persisted message sent in a conversation."""

    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_messages"
    )
    body = models.TextField(max_length=2000)
    attachment_property = models.ForeignKey(
        "properties.Property", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["conversation", "created_at"])]


class UserBlock(TimeStampedModel):
    """User-level block preventing messaging and discovery interactions."""

    blocker = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="blocked_users"
    )
    blocked = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="blocked_by_users"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["blocker", "blocked"], name="uniq_user_block"),
            models.CheckConstraint(
                condition=~Q(blocker=F("blocked")), name="chk_user_block_not_self"
            ),
        ]
