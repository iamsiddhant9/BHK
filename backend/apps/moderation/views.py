from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Max, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.ai_hunter.models import AISearchQuery
from apps.core.permissions import IsAdminRole, IsOwnerOrAdmin
from apps.flatmates.models import FlatmateMatch
from apps.groups.models import FlatGroup
from apps.notifications.services import create_and_dispatch_notification
from apps.properties.models import Property, PropertyEnquiry

from .analytics import build_admin_overview
from .models import ListingVerification, PageVisitEvent, Report
from .serializers import (
    AdminPropertyManageSerializer,
    AdminUserManageSerializer,
    ListingVerificationSerializer,
    PageVisitTelemetrySerializer,
    ReportCreateSerializer,
    ReportResolveSerializer,
    ReportSerializer,
    VerificationRequestCreateSerializer,
    VerificationReviewSerializer,
)


class TelemetryRateThrottle(AnonRateThrottle):
    rate = "240/minute"


class OwnerVerificationRequestView(APIView):
    """Owner submits a formal verification request for their property."""

    permission_classes = [IsOwnerOrAdmin]

    @extend_schema(
        request=VerificationRequestCreateSerializer,
        responses={201: ListingVerificationSerializer},
    )
    def post(self, request):
        serializer = VerificationRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = get_object_or_404(Property, pk=serializer.validated_data["property_id"])
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response(
                {"detail": "You can only request verification for your own property."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if prop.verifications.filter(status=ListingVerification.Status.PENDING).exists():
            return Response(
                {"detail": "A verification request is already pending for this property."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        verification = ListingVerification.objects.create(
            property=prop,
            requested_by=request.user,
            verification_type=serializer.validated_data["verification_type"],
            evidence_notes=serializer.validated_data["evidence_notes"],
        )
        return Response(
            ListingVerificationSerializer(verification).data,
            status=status.HTTP_201_CREATED,
        )


class OwnerVerificationListView(APIView):
    """List verification requests submitted by the authenticated owner."""

    permission_classes = [IsOwnerOrAdmin]

    def get(self, request):
        qs = (
            ListingVerification.objects.filter(requested_by=request.user)
            .select_related("property", "requested_by")
            .order_by("-created_at")
        )
        return Response({"results": ListingVerificationSerializer(qs, many=True).data})


class ReportCreateView(APIView):
    """Allow any authenticated user to report a property, user, or message."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=ReportCreateSerializer, responses={201: ReportSerializer})
    def post(self, request):
        serializer = ReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        kwargs = {
            "reporter": request.user,
            "target_type": data["target_type"],
            "reason": data["reason"].strip(),
            "details": data["details"].strip(),
        }
        if data["target_type"] == Report.TargetType.PROPERTY:
            kwargs["target_property_id"] = data["target_id"]
        elif data["target_type"] == Report.TargetType.USER:
            if str(data["target_id"]) == str(request.user.id):
                return Response(
                    {"detail": "You cannot report yourself."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            kwargs["target_user_id"] = data["target_id"]
        else:
            kwargs["target_message_id"] = data["target_id"]

        report = Report.objects.create(**kwargs)
        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)


class AdminVerificationListView(APIView):
    """Admin view listing property verification requests."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        status_filter = request.query_params.get("status")
        qs = ListingVerification.objects.select_related("property", "requested_by").order_by(
            "-created_at"
        )
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response({"results": ListingVerificationSerializer(qs, many=True).data})


class AdminVerificationReviewView(APIView):
    """Admin approval/rejection governing Property.is_verified."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=VerificationReviewSerializer, responses={200: ListingVerificationSerializer})
    @transaction.atomic
    def post(self, request, pk):
        verification = get_object_or_404(
            ListingVerification.objects.select_related("property", "requested_by"),
            pk=pk,
        )
        serializer = VerificationReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        verification.reviewed_by = request.user
        prop = verification.property

        if action == "approve":
            verification.status = ListingVerification.Status.APPROVED
            verification.verified_at = timezone.now()
            verification.rejection_reason = ""
            prop.is_verified = True
            prop.save(update_fields=["is_verified", "updated_at"])
            create_and_dispatch_notification(
                user=prop.owner,
                notification_type="verification_approved",
                title="Property verified",
                body=f'"{prop.title}" passed verification and now displays the Verified badge.',
                data={"property_id": str(prop.id)},
            )
        else:
            verification.status = ListingVerification.Status.REJECTED
            verification.rejection_reason = serializer.validated_data["rejection_reason"]
            prop.is_verified = False
            prop.save(update_fields=["is_verified", "updated_at"])
            create_and_dispatch_notification(
                user=prop.owner,
                notification_type="verification_rejected",
                title="Verification update",
                body=f'Verification for "{prop.title}" was not approved. {verification.rejection_reason}'.strip(),
                data={"property_id": str(prop.id)},
            )

        verification.save()
        return Response(ListingVerificationSerializer(verification).data)


class AdminReportListView(APIView):
    """Admin view listing submitted moderation reports."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        status_filter = request.query_params.get("status")
        qs = Report.objects.select_related(
            "reporter", "target_property", "target_user", "target_message"
        ).order_by("-created_at")
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response({"results": ReportSerializer(qs, many=True).data})


class AdminReportResolveView(APIView):
    """Admin resolves a report and optionally removes fraudulent listings or deactivates users."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=ReportResolveSerializer, responses={200: ReportSerializer})
    @transaction.atomic
    def post(self, request, pk):
        report = get_object_or_404(Report, pk=pk)
        serializer = ReportResolveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        report.status = data["status"]
        report.reviewed_by = request.user
        report.resolution_notes = data["resolution_notes"]
        report.resolved_at = timezone.now()
        report.save()

        if data["status"] == Report.Status.RESOLVED_ACTION_TAKEN:
            if data["remove_property"] and report.target_property:
                report.target_property.availability_status = Property.AvailabilityStatus.REMOVED
                report.target_property.is_verified = False
                report.target_property.save(
                    update_fields=["availability_status", "is_verified", "updated_at"]
                )
            if data["deactivate_user"] and report.target_user:
                report.target_user.is_active = False
                report.target_user.save(update_fields=["is_active", "updated_at"])

        return Response(ReportSerializer(report).data)


class AdminRemovePropertyView(APIView):
    """Admin directly removes a fraudulent or policy-violating property."""

    permission_classes = [IsAdminRole]

    def post(self, request, property_id):
        prop = get_object_or_404(Property, pk=property_id)
        prop.availability_status = Property.AvailabilityStatus.REMOVED
        prop.is_verified = False
        prop.save(update_fields=["availability_status", "is_verified", "updated_at"])
        return Response({"property_id": str(prop.id), "availability_status": prop.availability_status})


class AdminActivitySummaryView(APIView):
    """Admin platform activity overview."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        all_time_visitors = len(
            {
                f"u:{uid}" if uid else f"g:{sid}"
                for uid, sid in PageVisitEvent.objects.values_list("user_id", "session_id").distinct()
            }
        )
        return Response(
            {
                "total_users": User.objects.count(),
                "signed_in_accounts": User.objects.filter(last_login__isnull=False).count(),
                "all_time_visitors": all_time_visitors,
                "total_page_views": PageVisitEvent.objects.count(),
                "active_properties": Property.objects.filter(
                    availability_status=Property.AvailabilityStatus.ACTIVE
                ).count(),
                "expired_properties": Property.objects.filter(
                    availability_status=Property.AvailabilityStatus.EXPIRED
                ).count(),
                "verified_properties": Property.objects.filter(
                    availability_status=Property.AvailabilityStatus.ACTIVE,
                    is_verified=True,
                ).count(),
                "pending_verifications": ListingVerification.objects.filter(
                    status=ListingVerification.Status.PENDING
                ).count(),
                "open_reports": Report.objects.filter(status=Report.Status.OPEN).count(),
                "active_matches": FlatmateMatch.objects.filter(is_active=True).count(),
                "total_groups": FlatGroup.objects.count(),
            }
        )


class PageVisitTelemetryView(APIView):
    """Capture page enter, heartbeat dwell-time updates, and page exit events."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [TelemetryRateThrottle]

    @extend_schema(request=PageVisitTelemetrySerializer, responses={200: dict})
    def post(self, request):
        serializer = PageVisitTelemetrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        now = timezone.now()
        auth_user = request.user if request.user and request.user.is_authenticated else None
        visit_id = data.get("visit_id")
        session_id = data["session_id"].strip()
        incoming_duration = int(data.get("duration_seconds") or 0)
        event_type = data["event_type"]
        safe_meta = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}

        visit = None
        if visit_id:
            visit = PageVisitEvent.objects.filter(pk=visit_id, session_id=session_id).first()

        if visit is None:
            visit = PageVisitEvent.objects.create(
                user=auth_user,
                session_id=session_id,
                path=data["path"][:255],
                page_name=(data.get("page_name") or "")[:80],
                referrer_path=(data.get("referrer_path") or "")[:255],
                device_type=data["device_type"],
                duration_seconds=incoming_duration,
                entered_at=now,
                last_heartbeat_at=now,
                exited_at=now if event_type == "exit" else None,
                metadata=safe_meta,
            )
            return Response(
                {"visit_id": str(visit.id), "duration_seconds": visit.duration_seconds},
                status=status.HTTP_201_CREATED,
            )

        update_fields = ["last_heartbeat_at", "updated_at"]
        visit.last_heartbeat_at = now
        if auth_user and visit.user_id is None:
            visit.user = auth_user
            update_fields.append("user")
        if incoming_duration > visit.duration_seconds:
            visit.duration_seconds = incoming_duration
            update_fields.append("duration_seconds")
        if event_type == "exit":
            visit.exited_at = now
            update_fields.append("exited_at")
        visit.save(update_fields=update_fields)
        return Response({"visit_id": str(visit.id), "duration_seconds": visit.duration_seconds})


class AdminAnalyticsOverviewView(APIView):
    """Comprehensive BI dashboard payload: trends, dwell stats, journeys, funnel, SWOT."""

    permission_classes = [IsAdminRole]

    @extend_schema(responses={200: dict})
    def get(self, request):
        try:
            days = int(request.query_params.get("days", "14"))
        except ValueError:
            days = 14
        return Response(build_admin_overview(days=days))


class AdminUserListView(APIView):
    """Admin user directory with role, status, habit readiness, and dwell telemetry."""

    permission_classes = [IsAdminRole]

    @extend_schema(responses={200: dict})
    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        role = (request.query_params.get("role") or "").strip()
        active_param = (request.query_params.get("active") or "").strip().lower()

        qs = User.objects.select_related("profile", "lifestyle").annotate(
            listings_count=Count("properties", distinct=True),
            enquiries_count=Count("property_enquiries", distinct=True),
            total_visits=Count("page_visits", distinct=True),
            total_stay_seconds=Sum("page_visits__duration_seconds"),
            last_seen_at=Max("page_visits__last_heartbeat_at"),
        )
        if q:
            qs = qs.filter(
                Q(email__icontains=q)
                | Q(phone_number__icontains=q)
                | Q(profile__full_name__icontains=q)
            )
        if role in {User.Role.SEEKER, User.Role.OWNER, User.Role.ADMIN}:
            qs = qs.filter(role=role)
        if active_param in {"true", "false"}:
            qs = qs.filter(is_active=(active_param == "true"))

        users = list(qs.order_by(F("last_login").desc(nulls_last=True), "-created_at")[:150])
        user_ids = [u.id for u in users]
        latest_page_by_user: dict[str, str] = {}
        for visit in (
            PageVisitEvent.objects.filter(user_id__in=user_ids)
            .order_by("user_id", "-last_heartbeat_at")
            .values("user_id", "path", "page_name")
        ):
            uid = str(visit["user_id"])
            if uid not in latest_page_by_user:
                latest_page_by_user[uid] = visit["page_name"] or visit["path"]

        results = []
        for u in users:
            profile = getattr(u, "profile", None)
            has_habits = hasattr(u, "lifestyle")
            results.append(
                {
                    "id": str(u.id),
                    "email": u.email,
                    "full_name": profile.full_name if profile and profile.full_name else u.email.split("@")[0],
                    "phone_number": u.phone_number,
                    "phone_verified": u.phone_verified,
                    "role": u.role,
                    "is_active": u.is_active,
                    "has_habits": has_habits,
                    "auth_method": "Password" if u.has_usable_password() else "Google Sign-In",
                    "last_login": u.last_login.isoformat() if u.last_login else None,
                    "listings_count": u.listings_count,
                    "enquiries_count": u.enquiries_count,
                    "total_visits": u.total_visits,
                    "total_stay_seconds": int(u.total_stay_seconds or 0),
                    "last_page": latest_page_by_user.get(str(u.id), "—"),
                    "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None,
                    "created_at": u.created_at.isoformat(),
                }
            )
        return Response({"results": results})


class AdminUserManageView(APIView):
    """Admin role promotion, suspension/reactivation, and verification toggle."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=AdminUserManageSerializer, responses={200: dict})
    def patch(self, request, user_id):
        target = get_object_or_404(User.objects.select_related("profile"), pk=user_id)
        serializer = AdminUserManageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if str(target.id) == str(request.user.id):
            if data.get("is_active") is False:
                return Response(
                    {"detail": "You cannot suspend your own admin account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if "role" in data and data["role"] != User.Role.ADMIN:
                return Response(
                    {"detail": "You cannot remove your own admin role."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        update_fields = ["updated_at"]
        for field in ("role", "is_active", "phone_verified"):
            if field in data:
                setattr(target, field, data[field])
                update_fields.append(field)
        target.save(update_fields=update_fields)

        profile = getattr(target, "profile", None)
        return Response(
            {
                "id": str(target.id),
                "email": target.email,
                "full_name": profile.full_name if profile and profile.full_name else target.email.split("@")[0],
                "role": target.role,
                "is_active": target.is_active,
                "phone_verified": target.phone_verified,
            }
        )


class AdminPropertyListView(APIView):
    """Admin full listing inventory across active, expired, and removed statuses."""

    permission_classes = [IsAdminRole]

    @extend_schema(responses={200: dict})
    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        avail = (request.query_params.get("status") or "").strip()
        verified = (request.query_params.get("verified") or "").strip().lower()

        qs = Property.objects.select_related("owner", "owner__profile", "locality").annotate(
            enquiries_count=Count("enquiries", distinct=True),
            saved_count=Count("saved_by", distinct=True),
        )
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(owner__email__icontains=q)
                | Q(owner__phone_number__icontains=q)
                | Q(owner__profile__full_name__icontains=q)
                | Q(locality__name__icontains=q)
            )
        if avail in set(Property.AvailabilityStatus.values):
            qs = qs.filter(availability_status=avail)
        if verified in {"true", "false"}:
            qs = qs.filter(is_verified=(verified == "true"))

        results = []
        for prop in qs.order_by("-created_at")[:150]:
            profile = getattr(prop.owner, "profile", None)
            owner_name = (profile.full_name if profile and profile.full_name else "").strip()
            results.append(
                {
                    "id": str(prop.id),
                    "title": prop.title,
                    "owner_email": prop.owner.email,
                    "owner_name": owner_name or prop.owner.email.split("@")[0],
                    "owner_phone": prop.owner.phone_number,
                    "locality_name": prop.locality.name,
                    "bhk_type": prop.bhk_type,
                    "monthly_rent": prop.monthly_rent,
                    "availability_status": prop.availability_status,
                    "is_verified": prop.is_verified,
                    "enquiries_count": prop.enquiries_count,
                    "saved_count": prop.saved_count,
                    "expires_at": prop.expires_at.isoformat() if prop.expires_at else None,
                    "created_at": prop.created_at.isoformat(),
                }
            )
        return Response({"results": results})


class AdminPropertyManageView(APIView):
    """Admin property status, verification badge, and freshness override."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=AdminPropertyManageSerializer, responses={200: dict})
    def patch(self, request, property_id):
        prop = get_object_or_404(
            Property.objects.select_related("owner", "owner__profile", "locality"),
            pk=property_id,
        )
        serializer = AdminPropertyManageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        update_fields = ["updated_at"]
        if "is_verified" in data:
            prop.is_verified = data["is_verified"]
            update_fields.append("is_verified")
        if "availability_status" in data:
            prop.availability_status = data["availability_status"]
            update_fields.append("availability_status")
        if data.get("reconfirm"):
            prop.availability_status = Property.AvailabilityStatus.ACTIVE
            prop.last_confirmed_at = timezone.now()
            prop.expires_at = timezone.now() + timedelta(days=30)
            update_fields.extend(["availability_status", "last_confirmed_at", "expires_at"])

        prop.save(update_fields=list(dict.fromkeys(update_fields)))
        profile = getattr(prop.owner, "profile", None)
        owner_name = (profile.full_name if profile and profile.full_name else "").strip()
        return Response(
            {
                "id": str(prop.id),
                "title": prop.title,
                "owner_email": prop.owner.email,
                "owner_name": owner_name or prop.owner.email.split("@")[0],
                "owner_phone": prop.owner.phone_number,
                "locality_name": prop.locality.name,
                "bhk_type": prop.bhk_type,
                "monthly_rent": prop.monthly_rent,
                "availability_status": prop.availability_status,
                "is_verified": prop.is_verified,
                "expires_at": prop.expires_at.isoformat() if prop.expires_at else None,
            }
        )


class AdminOperationsFeedView(APIView):
    """Live feed of enquiries, AI queries, flat groups, and flatmate matches for admin."""

    permission_classes = [IsAdminRole]

    @extend_schema(responses={200: dict})
    def get(self, request):
        enquiries = [
            {
                "id": str(enq.id),
                "property_title": enq.property.title,
                "seeker_email": enq.seeker.email,
                "status": enq.status,
                "message": enq.message[:140],
                "created_at": enq.created_at.isoformat(),
            }
            for enq in PropertyEnquiry.objects.select_related("property", "seeker").order_by("-created_at")[:15]
        ]
        groups = [
            {
                "id": str(grp.id),
                "name": grp.name,
                "locality_name": ", ".join(grp.target_localities[:2]) if grp.target_localities else grp.target_city,
                "target_bhk": grp.target_bhk,
                "member_count": grp.member_count,
                "target_size": grp.target_size,
                "is_private": grp.is_private,
                "status": grp.status,
                "created_at": grp.created_at.isoformat(),
            }
            for grp in FlatGroup.objects.annotate(member_count=Count("memberships"))
            .order_by("-created_at")[:15]
        ]
        matches = [
            {
                "id": str(m.id),
                "user_a": m.user_a.email,
                "user_b": m.user_b.email,
                "compatibility_score": m.compatibility_score,
                "is_active": m.is_active,
                "created_at": m.created_at.isoformat(),
            }
            for m in FlatmateMatch.objects.select_related("user_a", "user_b").order_by("-created_at")[:15]
        ]
        ai_queries = [
            {
                "id": str(q.id),
                "user_email": q.user.email if q.user else "Guest",
                "raw_query": q.raw_query[:140],
                "result_count": q.result_count,
                "used_fallback": q.used_fallback,
                "created_at": q.created_at.isoformat(),
            }
            for q in AISearchQuery.objects.select_related("user").order_by("-created_at")[:15]
        ]
        return Response(
            {
                "enquiries": enquiries,
                "groups": groups,
                "matches": matches,
                "ai_queries": ai_queries,
            }
        )
