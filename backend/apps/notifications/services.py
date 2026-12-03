import json
import logging
from pathlib import Path

from celery import shared_task
from django.conf import settings

from .models import DeviceToken, Notification

logger = logging.getLogger(__name__)


def create_and_dispatch_notification(
    *,
    user,
    notification_type: str,
    title: str,
    body: str,
    data: dict | None = None,
) -> Notification:
    """Persist an in-app Notification and queue FCM push delivery."""
    notif = Notification.objects.create(
        user=user,
        type=notification_type,
        title=title,
        body=body,
        data=data or {},
    )
    try:
        dispatch_fcm_notification.delay(str(notif.id))
    except Exception:
        # In environments without a running broker, in-app notification stays persisted.
        logger.debug("Celery broker unavailable; skipping async FCM dispatch for %s", notif.id)
    return notif


@shared_task
def dispatch_fcm_notification(notification_id: str) -> dict:
    """Send FCM push notification to active user device tokens when configured."""
    notif = Notification.objects.filter(pk=notification_id).first()
    if notif is None:
        return {"status": "missing"}

    tokens = list(
        DeviceToken.objects.filter(user=notif.user, is_active=True).values_list("token", flat=True)
    )
    if not tokens:
        return {"status": "no_devices"}

    creds_path = (getattr(settings, "FCM_CREDENTIALS_JSON_PATH", "") or "").strip()
    if not creds_path or not Path(creds_path).exists():
        logger.info("FCM credentials not configured; skipped push for %d devices", len(tokens))
        return {"status": "skipped_unconfigured", "tokens": len(tokens)}

    try:
        import requests
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account

        creds_data = json.loads(Path(creds_path).read_text(encoding="utf-8"))
        project_id = creds_data.get("project_id", "")
        credentials = service_account.Credentials.from_service_account_info(
            creds_data,
            scopes=["https://www.googleapis.com/auth/firebase.messaging"],
        )
        credentials.refresh(Request())

        sent = 0
        url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
        headers = {
            "Authorization": f"Bearer {credentials.token}",
            "Content-Type": "application/json",
        }
        for token in tokens:
            resp = requests.post(
                url,
                headers=headers,
                json={
                    "message": {
                        "token": token,
                        "notification": {"title": notif.title, "body": notif.body},
                        "data": {str(k): str(v) for k, v in (notif.data or {}).items()},
                    }
                },
                timeout=5,
            )
            if resp.ok:
                sent += 1
        return {"status": "sent", "sent_count": sent}
    except Exception as exc:
        logger.warning("FCM dispatch error for notification %s: %s", notification_id, exc)
        return {"status": "error", "detail": str(exc)}
