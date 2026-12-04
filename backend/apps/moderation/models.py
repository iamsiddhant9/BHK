from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import UUIDTimeStampedModel


class ListingVerification(UUIDTimeStampedModel):
    """Formal verification workflow gating Property.is_verified."""

    class VerificationType(models.TextChoices):
        DOCUMENT = "document", "Ownership / Agreement Document"
        VIDEO_WALKTHROUGH = "video_walkthrough", "Live Video Walkthrough"
        FIELD_CHECK = "field_check", "In-Person Field Check"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="verifications"
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="verification_requests"
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_verifications",
    )
    verification_type = models.CharField(
        max_length=24, choices=VerificationType.choices, default=VerificationType.DOCUMENT
    )
    evidence_notes = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    rejection_reason = models.TextField(blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class Report(UUIDTimeStampedModel):
    """Moderation report against a property, user, or message."""

    class TargetType(models.TextChoices):
        PROPERTY = "property", "Property"
        USER = "user", "User"
        MESSAGE = "message", "Message"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        UNDER_REVIEW = "under_review", "Under Review"
        RESOLVED_ACTION_TAKEN = "resolved_action_taken", "Resolved (Action Taken)"
        DISMISSED = "dismissed", "Dismissed"

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="filed_reports"
    )
    target_type = models.CharField(max_length=16, choices=TargetType.choices)
    target_property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, null=True, blank=True, related_name="reports"
    )
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="reports_against",
    )
    target_message = models.ForeignKey(
        "messaging.Message", on_delete=models.CASCADE, null=True, blank=True, related_name="reports"
    )
    reason = models.CharField(max_length=120)
    details = models.TextField(blank=True)
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.OPEN)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_reports",
    )
    resolution_notes = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class PageVisitEvent(UUIDTimeStampedModel):
    """Per-page dwell time and navigation event for user journey & BI analytics."""

    class DeviceType(models.TextChoices):
        DESKTOP = "desktop", "Desktop"
        MOBILE = "mobile", "Mobile"
        TABLET = "tablet", "Tablet"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="page_visits",
    )
    session_id = models.CharField(max_length=64, db_index=True)
    path = models.CharField(max_length=255, db_index=True)
    page_name = models.CharField(max_length=80, db_index=True)
    referrer_path = models.CharField(max_length=255, blank=True)
    device_type = models.CharField(
        max_length=24, choices=DeviceType.choices, default=DeviceType.DESKTOP
    )
    duration_seconds = models.PositiveIntegerField(default=0)
    entered_at = models.DateTimeField(default=timezone.now, db_index=True)
    last_heartbeat_at = models.DateTimeField(default=timezone.now, db_index=True)
    exited_at = models.DateTimeField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-entered_at"]
        indexes = [
            models.Index(fields=["path", "entered_at"]),
            models.Index(fields=["user", "last_heartbeat_at"]),
            models.Index(fields=["session_id", "entered_at"]),
        ]
