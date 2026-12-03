from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.flatmates.models import FlatmateMatch
from apps.properties.models import Property

from .models import Conversation, ConversationParticipant, Message, UserBlock
from .serializers import (
    ConversationCreateSerializer,
    ConversationSummarySerializer,
    MessageCreateSerializer,
    MessageSerializer,
    UserBlockSerializer,
)


def _has_block_between(u1_id, u2_id) -> bool:
    return UserBlock.objects.filter(
        Q(blocker_id=u1_id, blocked_id=u2_id) | Q(blocker_id=u2_id, blocked_id=u1_id)
    ).exists()


def _conversation_has_block_with_user(conv: Conversation, user: User) -> bool:
    if conv.type == Conversation.Type.GROUP:
        return False
    other_ids = list(
        conv.participants.exclude(user=user).values_list("user_id", flat=True)
    )
    if not other_ids:
        return False
    return UserBlock.objects.filter(
        Q(blocker=user, blocked_id__in=other_ids)
        | Q(blocker_id__in=other_ids, blocked=user)
    ).exists()


def _broadcast_chat_event(conversation_id, event_type: str, payload: dict) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            f"chat_{conversation_id}",
            {"type": event_type, "payload": payload},
        )
    except Exception:
        # WebSocket broadcast failure should not break persisted REST writes
        pass


class ConversationListCreateView(APIView):
    """List user conversations or create/open a direct_match conversation."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        convs = (
            Conversation.objects.filter(participants__user=request.user)
            .select_related("property", "group")
            .prefetch_related("participants__user__profile", "messages")
            .order_by("-last_message_at", "-created_at")
            .distinct()
        )
        serializer = ConversationSummarySerializer(convs, many=True, context={"request": request})
        return Response({"count": len(serializer.data), "results": serializer.data})

    @extend_schema(request=ConversationCreateSerializer, responses={200: ConversationSummarySerializer})
    @transaction.atomic
    def post(self, request):
        serializer = ConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        peer_id = serializer.validated_data["peer_user_id"]
        if str(peer_id) == str(request.user.id):
            return Response(
                {"detail": "Cannot create a conversation with yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        peer = get_object_or_404(User, pk=peer_id, is_active=True)
        if _has_block_between(request.user.id, peer.id):
            return Response(
                {"detail": "Conversation unavailable due to block settings."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user_a, user_b = (
            (request.user, peer) if str(request.user.id) < str(peer.id) else (peer, request.user)
        )
        is_matched = FlatmateMatch.objects.filter(
            user_a=user_a, user_b=user_b, is_active=True
        ).exists()
        if not is_matched:
            return Response(
                {"detail": "Direct messaging requires a mutual flatmate match."},
                status=status.HTTP_403_FORBIDDEN,
            )

        existing = (
            Conversation.objects.filter(
                type=Conversation.Type.DIRECT_MATCH,
                participants__user=request.user,
            )
            .filter(participants__user=peer)
            .first()
        )
        created = False
        if existing is None:
            existing = Conversation.objects.create(type=Conversation.Type.DIRECT_MATCH)
            ConversationParticipant.objects.create(conversation=existing, user=request.user)
            ConversationParticipant.objects.create(conversation=existing, user=peer)
            created = True

        output = ConversationSummarySerializer(existing, context={"request": request}).data
        return Response(output, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class ConversationMessagesView(APIView):
    """Retrieve message history or send a persisted + WebSocket-broadcasted message."""

    permission_classes = [permissions.IsAuthenticated]

    def _get_authorized_conversation(self, pk, user):
        conv = get_object_or_404(Conversation, pk=pk)
        if not conv.participants.filter(user=user).exists():
            return None, Response(
                {"detail": "You are not a participant in this conversation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return conv, None

    def get(self, request, pk):
        conv, err = self._get_authorized_conversation(pk, request.user)
        if err:
            return err
        messages = conv.messages.select_related("sender__profile").order_by("created_at")
        return Response({"count": messages.count(), "results": MessageSerializer(messages, many=True).data})

    @extend_schema(request=MessageCreateSerializer, responses={201: MessageSerializer})
    @transaction.atomic
    def post(self, request, pk):
        conv, err = self._get_authorized_conversation(pk, request.user)
        if err:
            return err
        if _conversation_has_block_with_user(conv, request.user):
            return Response(
                {"detail": "Messaging is blocked between participants."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        attachment = None
        prop_id = serializer.validated_data.get("attachment_property_id")
        if prop_id:
            attachment = get_object_or_404(
                Property, pk=prop_id, availability_status=Property.AvailabilityStatus.ACTIVE
            )

        msg = Message.objects.create(
            conversation=conv,
            sender=request.user,
            body=serializer.validated_data["body"],
            attachment_property=attachment,
        )
        now = timezone.now()
        conv.last_message_at = now
        conv.save(update_fields=["last_message_at", "updated_at"])
        ConversationParticipant.objects.filter(conversation=conv, user=request.user).update(
            last_read_at=now
        )

        serialized = MessageSerializer(msg).data
        _broadcast_chat_event(
            conv.id,
            "chat.message",
            {
                "id": str(serialized["id"]),
                "conversation": str(serialized["conversation"]),
                "sender": str(serialized["sender"]),
                "sender_name": serialized["sender_name"],
                "body": serialized["body"],
                "attachment_property": str(serialized["attachment_property"])
                if serialized["attachment_property"]
                else None,
                "is_read": serialized["is_read"],
                "created_at": serialized["created_at"],
            },
        )
        return Response(serialized, status=status.HTTP_201_CREATED)


class ConversationReadView(APIView):
    """Mark messages in a conversation as read by the authenticated participant."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        conv = get_object_or_404(Conversation, pk=pk)
        participant = conv.participants.filter(user=request.user).first()
        if not participant:
            return Response(
                {"detail": "You are not a participant in this conversation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        now = timezone.now()
        participant.last_read_at = now
        participant.save(update_fields=["last_read_at", "updated_at"])
        conv.messages.exclude(sender=request.user).filter(is_read=False).update(is_read=True)
        _broadcast_chat_event(
            conv.id,
            "chat.read",
            {"user_id": str(request.user.id), "read_at": now.isoformat()},
        )
        return Response({"conversation_id": str(conv.id), "read_at": now.isoformat()})


class UserBlockListView(APIView):
    """List users blocked by the authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        blocks = UserBlock.objects.filter(blocker=request.user).select_related("blocked__profile")
        return Response({"results": UserBlockSerializer(blocks, many=True).data})


class UserBlockActionView(APIView):
    """Block or unblock another user."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        if str(user_id) == str(request.user.id):
            return Response({"detail": "Cannot block yourself."}, status=status.HTTP_400_BAD_REQUEST)
        target = get_object_or_404(User, pk=user_id)
        block, created = UserBlock.objects.get_or_create(blocker=request.user, blocked=target)
        return Response(
            UserBlockSerializer(block).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, user_id):
        UserBlock.objects.filter(blocker=request.user, blocked_id=user_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
