from datetime import timedelta

from celery import shared_task
from django.db.models import Q
from django.utils import timezone

from apps.notifications.services import create_and_dispatch_notification

from .models import Property

LISTING_FRESHNESS_DAYS = 30


@shared_task
def expire_stale_listings() -> int:
    """Expire active listings past expires_at or unconfirmed for >30 days."""
    now = timezone.now()
    stale_cutoff = now - timedelta(days=LISTING_FRESHNESS_DAYS)

    stale_qs = Property.objects.filter(
        availability_status=Property.AvailabilityStatus.ACTIVE
    ).filter(Q(expires_at__lte=now) | Q(last_confirmed_at__lt=stale_cutoff))

    stale_list = list(stale_qs.select_related("owner"))
    for prop in stale_list:
        prop.availability_status = Property.AvailabilityStatus.EXPIRED
        prop.save(update_fields=["availability_status", "updated_at"])
        create_and_dispatch_notification(
            user=prop.owner,
            notification_type="listing_expired",
            title="Listing expired due to inactivity",
            body=f'Your listing "{prop.title}" has expired. Reconfirm availability to reactivate it.',
            data={"property_id": str(prop.id)},
        )

    return len(stale_list)


@shared_task
def send_reconfirmation_reminders() -> int:
    """Notify owners whose listings will expire within the next 3 days."""
    now = timezone.now()
    window_end = now + timedelta(days=3)
    soon_expiring = Property.objects.filter(
        availability_status=Property.AvailabilityStatus.ACTIVE,
        expires_at__gt=now,
        expires_at__lte=window_end,
    ).select_related("owner")

    count = 0
    for prop in soon_expiring:
        create_and_dispatch_notification(
            user=prop.owner,
            notification_type="reconfirmation_reminder",
            title="Confirm listing availability",
            body=f'Please confirm that "{prop.title}" is still available so it stays active.',
            data={"property_id": str(prop.id)},
        )
        count += 1
    return count
