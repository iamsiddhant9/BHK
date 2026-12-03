from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.permissions import IsSeeker
from apps.messaging.models import Conversation, ConversationParticipant, UserBlock
from apps.properties.filters import filter_and_sort_properties
from apps.properties.models import Property
from apps.properties.serializers import PropertyListSerializer

from .models import FlatGroup, FlatGroupMember, FlatGroupShortlist
from .serializers import (
    FlatGroupSerializer,
    FlatGroupShortlistSerializer,
    FlatGroupWriteSerializer,
    GroupInviteSerializer,
    GroupRespondSerializer,
    GroupShortlistWriteSerializer,
)


def _recalculate_group_budget(group: FlatGroup) -> None:
    """Update combined_budget_max when active members specify individual contributions."""
    contributions = [
        m.budget_contribution
        for m in group.memberships.filter(status=FlatGroupMember.Status.ACTIVE)
        if m.budget_contribution is not None
    ]
    if contributions:
        total = sum(contributions)
        if total > group.combined_budget_max or group.combined_budget_max == 0:
            group.combined_budget_max = total
            group.save(update_fields=["combined_budget_max", "updated_at"])


def _get_group_with_member_access(group_id, user: User, *, require_active: bool = False):
    group = get_object_or_404(
        FlatGroup.objects.select_related("conversation").prefetch_related(
            "memberships__user__profile",
            "shortlisted_properties__property__locality",
            "shortlisted_properties__property__owner__profile",
            "shortlisted_properties__property__amenities",
            "shortlisted_properties__property__images",
        ),
        pk=group_id,
    )
    membership = group.memberships.filter(user=user).first()

    if require_active:
        if not membership or membership.status != FlatGroupMember.Status.ACTIVE:
            return None, None, Response(
                {"detail": "Active group membership required."},
                status=status.HTTP_403_FORBIDDEN,
            )
    elif group.is_private:
        if not membership or membership.status not in {
            FlatGroupMember.Status.ACTIVE,
            FlatGroupMember.Status.INVITED,
            FlatGroupMember.Status.REQUESTED,
        }:
            return None, None, Response(
                {"detail": "You do not have access to this private group."},
                status=status.HTTP_403_FORBIDDEN,
            )

    return group, membership, None


def _ensure_group_conversation_participant(group: FlatGroup, user: User) -> None:
    conv, _ = Conversation.objects.get_or_create(
        group=group,
        defaults={"type": Conversation.Type.GROUP},
    )
    ConversationParticipant.objects.get_or_create(conversation=conv, user=user)


class FlatGroupListCreateView(APIView):
    """List visible/joined groups or create a new shared housing group."""

    permission_classes = [IsSeeker]

    def get(self, request):
        user = request.user
        groups = (
            FlatGroup.objects.filter(
                Q(
                    memberships__user=user,
                    memberships__status__in=[
                        FlatGroupMember.Status.ACTIVE,
                        FlatGroupMember.Status.INVITED,
                        FlatGroupMember.Status.REQUESTED,
                    ],
                )
                | Q(
                    is_private=False,
                    status__in=[FlatGroup.Status.FORMING, FlatGroup.Status.SEARCHING],
                )
            )
            .distinct()
            .select_related("conversation")
            .prefetch_related(
                "memberships__user__profile",
                "shortlisted_properties__property__locality",
                "shortlisted_properties__property__owner__profile",
                "shortlisted_properties__property__amenities",
                "shortlisted_properties__property__images",
            )
            .order_by("-created_at")
        )
        serializer = FlatGroupSerializer(groups, many=True, context={"request": request})
        return Response({"count": len(serializer.data), "results": serializer.data})

    @extend_schema(request=FlatGroupWriteSerializer, responses={201: FlatGroupSerializer})
    @transaction.atomic
    def post(self, request):
        serializer = FlatGroupWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        creator_budget = data.pop("creator_budget_contribution", None)

        if creator_budget and not data.get("combined_budget_max"):
            data["combined_budget_max"] = creator_budget

        group = FlatGroup.objects.create(creator=request.user, **data)
        FlatGroupMember.objects.create(
            group=group,
            user=request.user,
            role=FlatGroupMember.Role.ADMIN,
            status=FlatGroupMember.Status.ACTIVE,
            budget_contribution=creator_budget,
            joined_at=timezone.now(),
        )
        _ensure_group_conversation_participant(group, request.user)
        return Response(
            FlatGroupSerializer(group, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class FlatGroupDetailView(APIView):
    """Retrieve group details (private-enforced) or update group settings (group admin only)."""

    permission_classes = [IsSeeker]

    def get(self, request, pk):
        group, _, err = _get_group_with_member_access(pk, request.user, require_active=False)
        if err:
            return err
        return Response(FlatGroupSerializer(group, context={"request": request}).data)

    @extend_schema(request=FlatGroupWriteSerializer, responses={200: FlatGroupSerializer})
    def patch(self, request, pk):
        group, membership, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err
        if membership.role != FlatGroupMember.Role.ADMIN:
            return Response(
                {"detail": "Only group admins can update group settings."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = FlatGroupWriteSerializer(group, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for field, val in serializer.validated_data.items():
            if field != "creator_budget_contribution":
                setattr(group, field, val)
        group.save()
        return Response(FlatGroupSerializer(group, context={"request": request}).data)


class FlatGroupInviteView(APIView):
    """Invite another flat seeker into a group."""

    permission_classes = [IsSeeker]

    @extend_schema(request=GroupInviteSerializer, responses={200: FlatGroupSerializer})
    def post(self, request, pk):
        group, membership, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err
        if membership.role != FlatGroupMember.Role.ADMIN:
            return Response(
                {"detail": "Only group admins can invite users."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = GroupInviteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = get_object_or_404(
            User,
            pk=serializer.validated_data["user_id"],
            role=User.Role.SEEKER,
            is_active=True,
        )
        if target.id == request.user.id:
            return Response({"detail": "You are already in this group."}, status=status.HTTP_400_BAD_REQUEST)

        blocked = UserBlock.objects.filter(
            Q(blocker=request.user, blocked=target) | Q(blocker=target, blocked=request.user)
        ).exists()
        if blocked:
            return Response({"detail": "Cannot invite this user."}, status=status.HTTP_403_FORBIDDEN)

        existing = group.memberships.filter(user=target).first()
        if existing and existing.status == FlatGroupMember.Status.ACTIVE:
            return Response({"detail": "User is already an active member."}, status=status.HTTP_400_BAD_REQUEST)

        FlatGroupMember.objects.update_or_create(
            group=group,
            user=target,
            defaults={
                "role": FlatGroupMember.Role.MEMBER,
                "status": FlatGroupMember.Status.INVITED,
                "budget_contribution": serializer.validated_data.get("budget_contribution"),
                "invited_by": request.user,
            },
        )
        return Response(FlatGroupSerializer(group, context={"request": request}).data)


class FlatGroupJoinView(APIView):
    """Accept an invite or request to join a discoverable group."""

    permission_classes = [IsSeeker]

    @transaction.atomic
    def post(self, request, pk):
        group = get_object_or_404(FlatGroup, pk=pk)
        membership = group.memberships.filter(user=request.user).first()
        budget_contribution = request.data.get("budget_contribution")
        if budget_contribution is not None:
            try:
                budget_contribution = int(budget_contribution)
            except (TypeError, ValueError):
                return Response(
                    {"detail": "budget_contribution must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if membership and membership.status == FlatGroupMember.Status.ACTIVE:
            return Response({"detail": "Already an active member."}, status=status.HTTP_400_BAD_REQUEST)

        active_count = group.memberships.filter(status=FlatGroupMember.Status.ACTIVE).count()
        if membership and membership.status == FlatGroupMember.Status.INVITED:
            if active_count >= group.target_size:
                return Response({"detail": "Group is already full."}, status=status.HTTP_400_BAD_REQUEST)
            membership.status = FlatGroupMember.Status.ACTIVE
            membership.joined_at = timezone.now()
            if budget_contribution is not None:
                membership.budget_contribution = budget_contribution
            membership.save()
            _ensure_group_conversation_participant(group, request.user)
            _recalculate_group_budget(group)
            return Response(FlatGroupSerializer(group, context={"request": request}).data)

        if group.is_private:
            return Response(
                {"detail": "This group is private and requires an invitation."},
                status=status.HTTP_403_FORBIDDEN,
            )

        FlatGroupMember.objects.update_or_create(
            group=group,
            user=request.user,
            defaults={
                "role": FlatGroupMember.Role.MEMBER,
                "status": FlatGroupMember.Status.REQUESTED,
                "budget_contribution": budget_contribution,
            },
        )
        return Response(FlatGroupSerializer(group, context={"request": request}).data)


class FlatGroupRespondView(APIView):
    """Handle invitation response (by invitee) or join-request approval (by group admin)."""

    permission_classes = [IsSeeker]

    @extend_schema(request=GroupRespondSerializer, responses={200: FlatGroupSerializer})
    @transaction.atomic
    def post(self, request, pk):
        group = get_object_or_404(FlatGroup, pk=pk)
        serializer = GroupRespondSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]
        target_user_id = serializer.validated_data.get("member_user_id")
        budget_contribution = serializer.validated_data.get("budget_contribution")

        if target_user_id and str(target_user_id) != str(request.user.id):
            admin_membership = group.memberships.filter(
                user=request.user,
                role=FlatGroupMember.Role.ADMIN,
                status=FlatGroupMember.Status.ACTIVE,
            ).first()
            if not admin_membership:
                return Response(
                    {"detail": "Only group admins can approve or reject join requests."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            target_membership = get_object_or_404(
                FlatGroupMember,
                group=group,
                user_id=target_user_id,
                status=FlatGroupMember.Status.REQUESTED,
            )
            if action == "accept":
                if (
                    group.memberships.filter(status=FlatGroupMember.Status.ACTIVE).count()
                    >= group.target_size
                ):
                    return Response(
                        {"detail": "Group is already full."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                target_membership.status = FlatGroupMember.Status.ACTIVE
                target_membership.joined_at = timezone.now()
                target_membership.save(update_fields=["status", "joined_at", "updated_at"])
                _ensure_group_conversation_participant(group, target_membership.user)
                _recalculate_group_budget(group)
            else:
                target_membership.status = FlatGroupMember.Status.REMOVED
                target_membership.save(update_fields=["status", "updated_at"])
        else:
            my_invite = get_object_or_404(
                FlatGroupMember,
                group=group,
                user=request.user,
                status=FlatGroupMember.Status.INVITED,
            )
            if action == "accept":
                if (
                    group.memberships.filter(status=FlatGroupMember.Status.ACTIVE).count()
                    >= group.target_size
                ):
                    return Response(
                        {"detail": "Group is already full."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                my_invite.status = FlatGroupMember.Status.ACTIVE
                my_invite.joined_at = timezone.now()
                if budget_contribution is not None:
                    my_invite.budget_contribution = budget_contribution
                my_invite.save()
                _ensure_group_conversation_participant(group, request.user)
                _recalculate_group_budget(group)
            else:
                my_invite.status = FlatGroupMember.Status.LEFT
                my_invite.save(update_fields=["status", "updated_at"])

        return Response(FlatGroupSerializer(group, context={"request": request}).data)


class FlatGroupLeaveView(APIView):
    """Leave a group as an active member."""

    permission_classes = [IsSeeker]

    def post(self, request, pk):
        group, membership, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err
        membership.status = FlatGroupMember.Status.LEFT
        membership.save(update_fields=["status", "updated_at"])
        if hasattr(group, "conversation"):
            ConversationParticipant.objects.filter(
                conversation=group.conversation, user=request.user
            ).delete()
        _recalculate_group_budget(group)
        return Response({"status": "left", "group_id": str(group.id)})


class FlatGroupShortlistView(APIView):
    """View or add shortlisted properties inside a group."""

    permission_classes = [IsSeeker]

    def get(self, request, pk):
        group, _, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err
        items = group.shortlisted_properties.select_related("property__locality").all()
        return Response(FlatGroupShortlistSerializer(items, many=True, context={"request": request}).data)

    @extend_schema(request=GroupShortlistWriteSerializer, responses={201: FlatGroupShortlistSerializer})
    def post(self, request, pk):
        group, _, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err
        serializer = GroupShortlistWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item, _ = FlatGroupShortlist.objects.update_or_create(
            group=group,
            property_id=serializer.validated_data["property_id"],
            defaults={
                "added_by": request.user,
                "notes": serializer.validated_data["notes"],
            },
        )
        return Response(
            FlatGroupShortlistSerializer(item, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class FlatGroupRecommendedPropertiesView(APIView):
    """Search active properties suited to the group's BHK, localities, and combined budget."""

    permission_classes = [IsSeeker]

    def get(self, request, pk):
        group, _, err = _get_group_with_member_access(pk, request.user, require_active=True)
        if err:
            return err

        active_members = group.memberships.filter(status=FlatGroupMember.Status.ACTIVE).count()
        filter_params = {
            "bhk_type": group.target_bhk,
        }
        if group.target_localities:
            filter_params["locality"] = ",".join(group.target_localities)
        if group.combined_budget_max > 0:
            filter_params["max_rent"] = str(group.combined_budget_max)

        qs = (
            Property.objects.select_related("locality", "owner", "owner__profile")
            .prefetch_related("amenities", "images")
            .filter(max_occupants__gte=max(active_members, 1))
        )
        qs = filter_and_sort_properties(qs, filter_params, active_only=True)
        serializer = PropertyListSerializer(qs[:20], many=True, context={"request": request})
        return Response({"count": len(serializer.data), "results": serializer.data})
