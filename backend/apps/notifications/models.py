from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class DeviceToken(TimeStampedModel):
    """Firebase Cloud Messaging (FCM) device token registration."""

    class Platform(models.TextChoices):
        WEB = "web", "Web"
        ANDROID = "android", "Android"
        IOS = "ios", "iOS"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="device_tokens"
    )
    token = models.CharField(max_length=512, unique=True)
    platform = models.CharField(max_length=16, choices=Platform.choices, default=Platform.WEB)
    is_active = models.BooleanField(default=True)


class Notification(UUIDTimeStampedModel):
    """In-app notification synchronized with FCM push notifications."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    type = models.CharField(max_length=48)
    title = models.CharField(max_length=140)
    body = models.TextField(max_length=500)
    data = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["-created_at"]
