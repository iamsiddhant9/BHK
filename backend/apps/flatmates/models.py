from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class FlatmateInterest(UUIDTimeStampedModel):
    """Directional interest or pass expressed by one flat seeker toward another."""

    class Status(models.TextChoices):
        LIKED = "liked", "Liked"
        PASSED = "passed", "Passed"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"
        WITHDRAWN = "withdrawn", "Withdrawn"

    from_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_interests"
    )
    to_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="received_interests"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.LIKED)
    compatibility_score_snapshot = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["from_user", "to_user"], name="uniq_flatmate_interest_pair"
            ),
            models.CheckConstraint(
                condition=~Q(from_user=F("to_user")), name="chk_flatmate_interest_not_self"
            ),
        ]
        indexes = [models.Index(fields=["to_user", "status"])]


class FlatmateMatch(TimeStampedModel):
    """Mutual flatmate match enabling direct chat and group invitations."""

    user_a = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="matches_as_a"
    )
    user_b = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="matches_as_b"
    )
    compatibility_score = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_a", "user_b"], name="uniq_flatmate_match_pair"),
            models.CheckConstraint(
                condition=~Q(user_a=F("user_b")), name="chk_flatmate_match_not_self"
            ),
        ]
