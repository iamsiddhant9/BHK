from django.conf import settings
from django.db import models

from apps.core.models import UUIDTimeStampedModel


class AISearchQuery(UUIDTimeStampedModel):
    """Stores natural-language AI Flat Hunter queries and validated structured criteria."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ai_queries",
    )
    raw_query = models.TextField(max_length=1000)
    extracted_criteria = models.JSONField(default=dict)
    result_count = models.PositiveIntegerField(default=0)
    used_fallback = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
