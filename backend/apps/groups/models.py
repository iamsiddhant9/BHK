from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class FlatGroup(UUIDTimeStampedModel):
    """Group of flat seekers pooling budgets to rent a shared property."""

    class Status(models.TextChoices):
        FORMING = "forming", "Forming"
        SEARCHING = "searching", "Searching"
        PROPERTY_SELECTED = "property_selected", "Property Selected"
        CLOSED = "closed", "Closed"

    name = models.CharField(max_length=120)
    description = models.TextField(max_length=500, blank=True)
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="created_groups"
    )
    target_city = models.CharField(max_length=80, default="Navi Mumbai")
    target_localities = models.JSONField(default=list, blank=True)
    target_bhk = models.CharField(max_length=16, default="3bhk")
    target_size = models.PositiveSmallIntegerField(default=3, validators=[MinValueValidator(2)])
    combined_budget_min = models.PositiveIntegerField(default=0)
    combined_budget_max = models.PositiveIntegerField(default=0)
    move_in_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.FORMING)
    is_private = models.BooleanField(default=True)

    def __str__(self) -> str:
        return self.name


class FlatGroupMember(TimeStampedModel):
    """Membership and permission record for a FlatGroup."""

    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        MEMBER = "member", "Member"

    class Status(models.TextChoices):
        INVITED = "invited", "Invited"
        REQUESTED = "requested", "Requested"
        ACTIVE = "active", "Active"
        LEFT = "left", "Left"
        REMOVED = "removed", "Removed"

    group = models.ForeignKey(FlatGroup, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="group_memberships"
    )
    role = models.CharField(max_length=12, choices=Role.choices, default=Role.MEMBER)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.INVITED)
    budget_contribution = models.PositiveIntegerField(null=True, blank=True)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_group_invites",
    )
    joined_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["group", "user"], name="uniq_group_user_membership")
        ]


class FlatGroupShortlist(TimeStampedModel):
    """Properties shortlisted by a group for shared discussion."""

    group = models.ForeignKey(FlatGroup, on_delete=models.CASCADE, related_name="shortlisted_properties")
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="group_shortlists"
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    notes = models.CharField(max_length=255, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["group", "property"], name="uniq_group_shortlist_property")
        ]
