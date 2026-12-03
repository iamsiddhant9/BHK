import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User


@pytest.mark.django_db
def test_protected_endpoints_reject_unauthenticated_requests(client):
    protected_gets = [
        reverse("users-me"),
        reverse("users-me-lifestyle"),
        reverse("properties-mine"),
        reverse("properties-saved-list"),
        reverse("properties-enquiries-list"),
        reverse("flatmates-discover"),
        reverse("flatmates-requests"),
        reverse("matches-list"),
        reverse("groups-list-create"),
        reverse("messages-conversations"),
        reverse("notifications-list"),
        reverse("moderation-admin-activity"),
        reverse("moderation-admin-reports"),
        reverse("moderation-admin-verifications"),
    ]
    for url in protected_gets:
        resp = client.get(url)
        assert resp.status_code == 401, f"Expected 401 on {url}, got {resp.status_code}"


@pytest.mark.django_db
def test_sensitive_fields_never_leaked_in_auth_or_profile_responses(client):
    call_command("seed_reference_data")
    reg = client.post(
        reverse("auth-register"),
        data={
            "email": "sec@example.com",
            "password": "StrongPassword!123",
            "full_name": "Security Check",
            "role": "seeker",
        },
        content_type="application/json",
    )
    assert reg.status_code == 201
    user_payload = reg.json()["user"]
    assert "password" not in user_payload
    assert "is_superuser" not in user_payload

    db_user = User.objects.get(email="sec@example.com")
    assert db_user.password != "StrongPassword!123"
    assert db_user.check_password("StrongPassword!123")
