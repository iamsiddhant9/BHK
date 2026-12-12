from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.groups.models import FlatGroup, FlatGroupMember
from apps.messaging.models import Conversation, ConversationParticipant, Message, UserBlock

from .models import Property, PropertyEnquiry


class PropertyEnquiryCreateSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=1000)
    preferred_visit_date = serializers.DateField(required=False, allow_null=True)
    group_id = serializers.UUIDField(required=False, allow_null=True)


class PropertyEnquiryUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            PropertyEnquiry.Status.RESPONDED,
            PropertyEnquiry.Status.VISIT_SCHEDULED,
            PropertyEnquiry.Status.DECLINED,
            PropertyEnquiry.Status.CLOSED,
        ]
    )


class PropertyEnquirySerializer(serializers.ModelSerializer):
    property_title = serializers.CharField(source="property.title", read_only=True)
    seeker_name = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()
    conversation_id = serializers.SerializerMethodField()

    class Meta:
        model = PropertyEnquiry
        fields = [
            "id",
            "property",
            "property_title",
            "seeker",
            "seeker_name",
            "owner_name",
            "group",
            "message",
            "preferred_visit_date",
            "status",
            "conversation_id",
            "created_at",
            "updated_at",
        ]

    def get_seeker_name(self, obj: PropertyEnquiry) -> str:
        prof = getattr(obj.seeker, "profile", None)
        return prof.full_name if prof and prof.full_name else "Flat Seeker"

    def get_owner_name(self, obj: PropertyEnquiry) -> str:
        prof = getattr(obj.property.owner, "profile", None)
        return "Verified property owner" if prof and prof.is_verified else "Property owner"

    def get_conversation_id(self, obj: PropertyEnquiry) -> str | None:
        conv = getattr(obj, "conversation", None)
        return str(conv.id) if conv else None


class PropertyEnquiryCreateView(APIView):
    """Send an enquiry to a property owner and open a property enquiry conversation."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=PropertyEnquiryCreateSerializer, responses={201: PropertyEnquirySerializer})
    @transaction.atomic
    def post(self, request, pk):
        prop = get_object_or_404(
            Property.objects.select_related("owner__profile"),
            pk=pk,
            availability_status=Property.AvailabilityStatus.ACTIVE,
        )
        if prop.owner_id == request.user.id:
            return Response(
                {"detail": "You cannot send an enquiry on your own listing."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        blocked = UserBlock.objects.filter(
            Q(blocker=request.user, blocked=prop.owner)
            | Q(blocker=prop.owner, blocked=request.user)
        ).exists()
        if blocked:
            return Response(
                {"detail": "Cannot contact this property owner."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = PropertyEnquiryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        group = None
        group_id = serializer.validated_data.get("group_id")
        if group_id:
            group = get_object_or_404(FlatGroup, pk=group_id)
            is_member = group.memberships.filter(
                user=request.user, status=FlatGroupMember.Status.ACTIVE
            ).exists()
            if not is_member:
                return Response(
                    {"detail": "You must be an active member of the specified group."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        enquiry = PropertyEnquiry.objects.create(
            property=prop,
            seeker=request.user,
            group=group,
            message=serializer.validated_data["message"].strip(),
            preferred_visit_date=serializer.validated_data.get("preferred_visit_date"),
        )

        # Reuse or create property enquiry conversation between seeker and owner
        conv = (
            Conversation.objects.filter(
                type=Conversation.Type.PROPERTY_ENQUIRY,
                property=prop,
                participants__user=request.user,
            )
            .filter(participants__user=prop.owner)
            .first()
        )
        if conv is None:
            conv = Conversation.objects.create(
                type=Conversation.Type.PROPERTY_ENQUIRY,
                property=prop,
                enquiry=enquiry,
                last_message_at=timezone.now(),
            )
            ConversationParticipant.objects.create(
                conversation=conv, user=request.user, last_read_at=timezone.now()
            )
            ConversationParticipant.objects.create(conversation=conv, user=prop.owner)
        else:
            conv.enquiry = enquiry
            conv.last_message_at = timezone.now()
            conv.save(update_fields=["enquiry", "last_message_at", "updated_at"])

        Message.objects.create(
            conversation=conv,
            sender=request.user,
            body=enquiry.message,
            attachment_property=prop,
        )

        enquiry.refresh_from_db()
        return Response(
            PropertyEnquirySerializer(enquiry).data,
            status=status.HTTP_201_CREATED,
        )


class PropertyEnquiryListView(APIView):
    """List enquiries sent by the user or received on properties they own."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            PropertyEnquiry.objects.filter(
                Q(seeker=request.user) | Q(property__owner=request.user)
            )
            .select_related("property__owner__profile", "seeker__profile", "conversation")
            .order_by("-created_at")
        )
        return Response({"count": qs.count(), "results": PropertyEnquirySerializer(qs, many=True).data})


class PropertyEnquiryDetailUpdateView(APIView):
    """Allow property owner to update enquiry status."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=PropertyEnquiryUpdateSerializer, responses={200: PropertyEnquirySerializer})
    def patch(self, request, enquiry_id):
        enquiry = get_object_or_404(
            PropertyEnquiry.objects.select_related("property__owner__profile", "seeker__profile", "conversation"),
            pk=enquiry_id,
        )
        if enquiry.property.owner_id != request.user.id and request.user.role != "admin":
            return Response(
                {"detail": "Only the property owner can update enquiry status."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = PropertyEnquiryUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enquiry.status = serializer.validated_data["status"]
        enquiry.save(update_fields=["status", "updated_at"])
        return Response(PropertyEnquirySerializer(enquiry).data)
