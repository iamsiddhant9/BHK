from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.permissions import IsAdminRole, IsOwnerOrAdmin
from apps.flatmates.models import FlatmateMatch
from apps.groups.models import FlatGroup
from apps.notifications.services import create_and_dispatch_notification
from apps.properties.models import Property

from .models import ListingVerification, Report
from .serializers import (
    ListingVerificationSerializer,
    ReportCreateSerializer,
    ReportResolveSerializer,
    ReportSerializer,
    VerificationRequestCreateSerializer,
    VerificationReviewSerializer,
)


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
        return Response(
            {
                "total_users": User.objects.count(),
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
