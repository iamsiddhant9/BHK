from datetime import timedelta

import pytest
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.services import issue_jwt_tokens_for_user
from apps.notifications.models import DeviceToken, Notification
from apps.properties.models import Locality, Property
from apps.properties.tasks import expire_stale_listings


def _auth(user: User) -> str:
    return f"Bearer {issue_jwt_tokens_for_user(user)['access']}"


@pytest.mark.django_db
def test_listing_expiry_and_owner_reconfirmation(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create_user(email="fresh_owner@example.com", password="StrongPassword!123", role="owner")
    other = User.objects.create_user(email="other_owner@example.com", password="StrongPassword!123", role="owner")

    stale_prop = Property.objects.create(
        owner=owner,
        title="Stale Nerul 2BHK",
        description="Needs reconfirmation.",
        bhk_type="2bhk",
        furnishing_status="semi_furnished",
        monthly_rent=18000,
        locality=nerul,
        address_line="Nerul",
        location=nerul.center_point,
        expires_at=timezone.now() - timedelta(days=1),
    )

    expired_count = expire_stale_listings()
    assert expired_count == 1
    stale_prop.refresh_from_db()
    assert stale_prop.availability_status == Property.AvailabilityStatus.EXPIRED
    assert Notification.objects.filter(user=owner, type="listing_expired").exists()

    # Other owner cannot reconfirm
    assert (
        client.post(
            reverse("properties-reconfirm", kwargs={"pk": stale_prop.id}),
            HTTP_AUTHORIZATION=_auth(other),
        ).status_code
        == 403
    )

    # Owner reconfirms -> reactivates listing and extends expires_at
    reconf = client.post(
        reverse("properties-reconfirm", kwargs={"pk": stale_prop.id}),
        HTTP_AUTHORIZATION=_auth(owner),
    )
    assert reconf.status_code == 200
    assert reconf.json()["availability_status"] == "active"


@pytest.mark.django_db
def test_verification_workflow_and_admin_moderation(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create_user(email="ver_owner@example.com", password="StrongPassword!123", role="owner")
    seeker = User.objects.create_user(email="ver_seeker@example.com", password="StrongPassword!123", role="seeker")
    admin = User.objects.create_user(email="ver_admin@example.com", password="StrongPassword!123", role="admin")

    prop = Property.objects.create(
        owner=owner,
        title="Palm Grove Verified Candidate",
        description="2BHK",
        bhk_type="2bhk",
        furnishing_status="fully_furnished",
        monthly_rent=20000,
        locality=nerul,
        address_line="Sector 15 Nerul",
        location=nerul.center_point,
    )
    assert prop.is_verified is False

    # Owner requests verification
    ver_req = client.post(
        reverse("moderation-verification-request"),
        data={
            "property_id": str(prop.id),
            "verification_type": "document",
            "evidence_notes": "Society NOC and electricity bill attached.",
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(owner),
    )
    assert ver_req.status_code == 201
    ver_id = ver_req.json()["id"]

    # Non-admin cannot approve verification
    assert (
        client.post(
            reverse("moderation-admin-verification-review", kwargs={"pk": ver_id}),
            data={"action": "approve"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(owner),
        ).status_code
        == 403
    )

    # Admin approves verification -> Property.is_verified flips to True
    approve = client.post(
        reverse("moderation-admin-verification-review", kwargs={"pk": ver_id}),
        data={"action": "approve"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert approve.status_code == 200
    prop.refresh_from_db()
    assert prop.is_verified is True

    # Seeker files report -> Admin resolves and removes fraudulent property
    rep_resp = client.post(
        reverse("moderation-report-create"),
        data={
            "target_type": "property",
            "target_id": str(prop.id),
            "reason": "Duplicate or misleading listing",
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(seeker),
    )
    assert rep_resp.status_code == 201
    rep_id = rep_resp.json()["id"]

    resolve = client.post(
        reverse("moderation-admin-report-resolve", kwargs={"pk": rep_id}),
        data={
            "status": "resolved_action_taken",
            "resolution_notes": "Confirmed misleading photos.",
            "remove_property": True,
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert resolve.status_code == 200
    prop.refresh_from_db()
    assert prop.availability_status == Property.AvailabilityStatus.REMOVED
    assert prop.is_verified is False

    # Admin activity summary works for admin, forbidden for seeker
    assert (
        client.get(reverse("moderation-admin-activity"), HTTP_AUTHORIZATION=_auth(seeker)).status_code
        == 403
    )
    act = client.get(reverse("moderation-admin-activity"), HTTP_AUTHORIZATION=_auth(admin))
    assert act.status_code == 200
    assert "total_users" in act.json()


@pytest.mark.django_db
def test_notifications_and_device_token_registration(client):
    user = User.objects.create_user(email="notif@example.com", password="StrongPassword!123", role="seeker")
    Notification.objects.create(user=user, type="match", title="New match", body="You matched!")

    dev_resp = client.post(
        reverse("notifications-device-register"),
        data={"token": "fcm-sample-token-123", "platform": "android"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(user),
    )
    assert dev_resp.status_code == 200
    assert DeviceToken.objects.filter(user=user, platform="android").exists()

    list_resp = client.get(reverse("notifications-list"), HTTP_AUTHORIZATION=_auth(user))
    assert list_resp.status_code == 200
    assert list_resp.json()["unread_count"] == 1

    read_all = client.post(reverse("notifications-read-all"), HTTP_AUTHORIZATION=_auth(user))
    assert read_all.status_code == 200
    assert read_all.json()["marked_read"] == 1
