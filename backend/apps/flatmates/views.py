from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.compatibility.services import compute_compatibility, load_active_weights
from apps.core.permissions import IsSeeker
from apps.messaging.models import UserBlock

from .models import FlatmateInterest, FlatmateMatch
from .serializers import (
    InterestActionSerializer,
    RequestResponseSerializer,
    serialize_seeker_card,
)
from .services import is_gender_compatible_for_flatmate


def _blocked_user_ids(user: User) -> set:
    blocked_by_me = UserBlock.objects.filter(blocker=user).values_list("blocked_id", flat=True)
    blocked_me = UserBlock.objects.filter(blocked=user).values_list("blocker_id", flat=True)
    return set(blocked_by_me) | set(blocked_me)


def _ordered_pair(u1: User, u2: User) -> tuple[User, User]:
    return (u1, u2) if str(u1.id) < str(u2.id) else (u2, u1)


class FlatmateDiscoverView(APIView):
    """Discover compatible flat seekers sorted deterministically by compatibility score."""

    permission_classes = [IsSeeker]

    def get(self, request):
        me = (
            User.objects.select_related("profile", "lifestyle")
            .get(pk=request.user.pk)
        )
        blocked_ids = _blocked_user_ids(me)
        acted_ids = set(
            FlatmateInterest.objects.filter(from_user=me).values_list("to_user_id", flat=True)
        )
        rejected_me_ids = set(
            FlatmateInterest.objects.filter(
                to_user=me, status=FlatmateInterest.Status.REJECTED
            ).values_list("from_user_id", flat=True)
        )
        matched_ids = set()
        for m in FlatmateMatch.objects.filter(Q(user_a=me) | Q(user_b=me), is_active=True):
            matched_ids.add(m.user_b_id if m.user_a_id == me.id else m.user_a_id)

        excluded_ids = {me.id} | blocked_ids | acted_ids | rejected_me_ids | matched_ids

        candidates = (
            User.objects.filter(role=User.Role.SEEKER, is_active=True)
            .exclude(id__in=excluded_ids)
            .select_related("profile", "lifestyle")
        )

        locality_filter = (request.query_params.get("locality") or "").strip().lower()
        occupation_filter = (request.query_params.get("occupation") or "").strip()
        max_budget = request.query_params.get("max_budget")
        min_score = request.query_params.get("min_score")

        my_gender = getattr(getattr(me, "profile", None), "gender", "")
        if my_gender == "female":
            candidates = candidates.filter(profile__gender="female")
        elif my_gender == "male":
            candidates = candidates.exclude(profile__gender="female")

        if occupation_filter:
            candidates = candidates.filter(profile__occupation=occupation_filter)
        if max_budget and str(max_budget).isdigit():
            candidates = candidates.filter(
                Q(profile__monthly_budget_min__isnull=True)
                | Q(profile__monthly_budget_min__lte=int(max_budget))
            )

        weights = load_active_weights()
        results = []
        for candidate in candidates[:250]:
            if not is_gender_compatible_for_flatmate(me, candidate):
                continue
            profile = getattr(candidate, "profile", None)
            if locality_filter and (
                not profile or locality_filter not in (profile.preferred_localities or [])
            ):
                continue

            compat = compute_compatibility(me, candidate, weights=weights)
            if min_score and str(min_score).isdigit() and compat.score < int(min_score):
                continue
            results.append(serialize_seeker_card(candidate, compat, request=request))

        results.sort(key=lambda item: item["compatibility"]["score"], reverse=True)
        total = len(results)
        raw_limit = request.query_params.get("limit")
        raw_offset = request.query_params.get("offset")
        if raw_limit and str(raw_limit).isdigit():
            limit = max(1, min(100, int(raw_limit)))
            offset = int(raw_offset) if raw_offset and str(raw_offset).isdigit() else 0
            results = results[offset : offset + limit]
        return Response({"count": total, "results": results})


class FlatmateProfileDetailView(APIView):
    """Retrieve a single seeker's privacy-safe profile and compatibility breakdown."""

    permission_classes = [IsSeeker]

    def get(self, request, user_id):
        if str(user_id) == str(request.user.id):
            return Response(
                {"detail": "Use /api/v1/users/me/ for your own profile."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if user_id in _blocked_user_ids(request.user):
            return Response({"detail": "Profile unavailable."}, status=status.HTTP_404_NOT_FOUND)

        me = User.objects.select_related("profile", "lifestyle").get(pk=request.user.pk)
        target = get_object_or_404(
            User.objects.select_related("profile", "lifestyle"),
            pk=user_id,
            role=User.Role.SEEKER,
            is_active=True,
        )
        if not is_gender_compatible_for_flatmate(me, target):
            return Response({"detail": "Profile unavailable."}, status=status.HTTP_404_NOT_FOUND)
        compat = compute_compatibility(me, target)
        payload = serialize_seeker_card(target, compat, request=request)
        payload["compatibility"]["breakdown"] = compat.breakdown
        return Response(payload)


class FlatmateInterestView(APIView):
    """Express interest (like) or pass on another flat seeker."""

    permission_classes = [IsSeeker]

    @extend_schema(request=InterestActionSerializer, responses={200: dict})
    @transaction.atomic
    def post(self, request, user_id):
        if str(user_id) == str(request.user.id):
            return Response(
                {"detail": "You cannot express interest in yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if user_id in _blocked_user_ids(request.user):
            return Response(
                {"detail": "Interaction not permitted."},
                status=status.HTTP_403_FORBIDDEN,
            )

        me = User.objects.select_related("profile", "lifestyle").get(pk=request.user.pk)
        target = get_object_or_404(
            User.objects.select_related("profile", "lifestyle"),
            pk=user_id,
            role=User.Role.SEEKER,
            is_active=True,
        )
        if not is_gender_compatible_for_flatmate(me, target):
            return Response(
                {"detail": "Flatmate matching is restricted to compatible gender preferences."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = InterestActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        compat = compute_compatibility(me, target)
        desired_status = (
            FlatmateInterest.Status.LIKED if action == "like" else FlatmateInterest.Status.PASSED
        )

        interest, _ = FlatmateInterest.objects.update_or_create(
            from_user=me,
            to_user=target,
            defaults={
                "status": desired_status,
                "compatibility_score_snapshot": compat.score,
            },
        )

        matched = False
        match_id = None
        if action == "like":
            reciprocal = FlatmateInterest.objects.filter(
                from_user=target,
                to_user=me,
                status=FlatmateInterest.Status.LIKED,
            ).first()
            if reciprocal:
                interest.status = FlatmateInterest.Status.ACCEPTED
                interest.save(update_fields=["status", "updated_at"])
                reciprocal.status = FlatmateInterest.Status.ACCEPTED
                reciprocal.save(update_fields=["status", "updated_at"])

                user_a, user_b = _ordered_pair(me, target)
                match, _ = FlatmateMatch.objects.update_or_create(
                    user_a=user_a,
                    user_b=user_b,
                    defaults={"compatibility_score": compat.score, "is_active": True},
                )
                matched = True
                match_id = match.id

        return Response(
            {
                "interest_id": str(interest.id),
                "status": interest.status,
                "matched": matched,
                "match_id": match_id,
                "compatibility_score": compat.score,
            },
            status=status.HTTP_200_OK,
        )


class FlatmateRequestsListView(APIView):
    """List pending incoming and outgoing flatmate interest requests."""

    permission_classes = [IsSeeker]

    def get(self, request):
        me = User.objects.select_related("profile", "lifestyle").get(pk=request.user.pk)
        weights = load_active_weights()

        incoming_qs = (
            FlatmateInterest.objects.filter(to_user=me, status=FlatmateInterest.Status.LIKED)
            .select_related("from_user__profile", "from_user__lifestyle")
            .order_by("-created_at")
        )
        outgoing_qs = (
            FlatmateInterest.objects.filter(from_user=me, status=FlatmateInterest.Status.LIKED)
            .select_related("to_user__profile", "to_user__lifestyle")
            .order_by("-created_at")
        )

        incoming = []
        for req in incoming_qs:
            if not is_gender_compatible_for_flatmate(me, req.from_user):
                continue
            compat = compute_compatibility(me, req.from_user, weights=weights)
            incoming.append(
                {
                    "interest_id": str(req.id),
                    "created_at": req.created_at,
                    "user": serialize_seeker_card(req.from_user, compat, request=request),
                }
            )

        outgoing = []
        for req in outgoing_qs:
            if not is_gender_compatible_for_flatmate(me, req.to_user):
                continue
            compat = compute_compatibility(me, req.to_user, weights=weights)
            outgoing.append(
                {
                    "interest_id": str(req.id),
                    "created_at": req.created_at,
                    "user": serialize_seeker_card(req.to_user, compat, request=request),
                }
            )

        return Response({"incoming": incoming, "outgoing": outgoing})


class FlatmateRequestRespondView(APIView):
    """Accept or reject an incoming flatmate interest request."""

    permission_classes = [IsSeeker]

    @extend_schema(request=RequestResponseSerializer, responses={200: dict})
    @transaction.atomic
    def post(self, request, interest_id):
        interest = get_object_or_404(
            FlatmateInterest.objects.select_related("from_user__profile", "from_user__lifestyle"),
            pk=interest_id,
        )
        if interest.to_user_id != request.user.id:
            return Response(
                {"detail": "You can only respond to requests sent to you."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if interest.status != FlatmateInterest.Status.LIKED:
            return Response(
                {"detail": "This request has already been handled."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = RequestResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        me = User.objects.select_related("profile", "lifestyle").get(pk=request.user.pk)
        if action == "accept" and not is_gender_compatible_for_flatmate(me, interest.from_user):
            return Response(
                {"detail": "Flatmate matching is restricted to compatible gender preferences."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if action == "reject":
            interest.status = FlatmateInterest.Status.REJECTED
            interest.save(update_fields=["status", "updated_at"])
            return Response({"status": interest.status, "matched": False})

        compat = compute_compatibility(me, interest.from_user)
        interest.status = FlatmateInterest.Status.ACCEPTED
        interest.save(update_fields=["status", "updated_at"])

        user_a, user_b = _ordered_pair(me, interest.from_user)
        match, _ = FlatmateMatch.objects.update_or_create(
            user_a=user_a,
            user_b=user_b,
            defaults={"compatibility_score": compat.score, "is_active": True},
        )
        return Response(
            {
                "status": interest.status,
                "matched": True,
                "match_id": match.id,
                "compatibility_score": compat.score,
            }
        )


class MatchListView(APIView):
    """List active mutual flatmate matches."""

    permission_classes = [IsSeeker]

    def get(self, request):
        me = User.objects.select_related("profile", "lifestyle").get(pk=request.user.pk)
        weights = load_active_weights()

        matches = (
            FlatmateMatch.objects.filter(Q(user_a=me) | Q(user_b=me), is_active=True)
            .select_related("user_a__profile", "user_a__lifestyle", "user_b__profile", "user_b__lifestyle")
            .order_by("-created_at")
        )

        items = []
        for match in matches:
            peer = match.user_b if match.user_a_id == me.id else match.user_a
            if not is_gender_compatible_for_flatmate(me, peer):
                continue
            compat = compute_compatibility(me, peer, weights=weights)
            items.append(
                {
                    "match_id": match.id,
                    "matched_at": match.created_at,
                    "user": serialize_seeker_card(peer, compat, request=request),
                }
            )
        return Response({"count": len(items), "results": items})


class UnmatchView(APIView):
    """Deactivate an existing flatmate match."""

    permission_classes = [IsSeeker]

    def post(self, request, match_id):
        match = get_object_or_404(FlatmateMatch, pk=match_id, is_active=True)
        if request.user.id not in {match.user_a_id, match.user_b_id}:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        match.is_active = False
        match.save(update_fields=["is_active", "updated_at"])
        return Response({"match_id": match.id, "is_active": False})
