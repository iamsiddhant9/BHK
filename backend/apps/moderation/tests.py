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


@pytest.mark.django_db
def test_page_visit_telemetry_and_admin_bi_dashboard(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create_user(email="bi_owner@example.com", password="StrongPassword!123", role="owner")
    seeker = User.objects.create_user(email="bi_seeker@example.com", password="StrongPassword!123", role="seeker")
    admin = User.objects.create_user(email="bi_admin@example.com", password="StrongPassword!123", role="admin")

    prop = Property.objects.create(
        owner=owner,
        title="BI Test Nerul 2BHK",
        description="Close to station",
        bhk_type="2bhk",
        furnishing_status="semi_furnished",
        monthly_rent=19000,
        locality=nerul,
        address_line="Sector 15 Nerul",
        location=nerul.center_point,
    )

    # 1. Track anonymous visit then authenticated heartbeat/exit duration growth
    enter_resp = client.post(
        reverse("telemetry-page-visit"),
        data={
            "session_id": "sess-bi-001",
            "path": "/flats",
            "page_name": "Flats Discovery",
            "referrer_path": "/",
            "device_type": "desktop",
            "event_type": "enter",
            "duration_seconds": 0,
        },
        content_type="application/json",
    )
    assert enter_resp.status_code == 201
    visit_id = enter_resp.json()["visit_id"]

    hb_resp = client.post(
        reverse("telemetry-page-visit"),
        data={
            "visit_id": visit_id,
            "session_id": "sess-bi-001",
            "path": "/flats",
            "page_name": "Flats Discovery",
            "device_type": "desktop",
            "event_type": "exit",
            "duration_seconds": 95,
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(seeker),
    )
    assert hb_resp.status_code == 200
    assert hb_resp.json()["duration_seconds"] == 95

    # Non-admin blocked from BI overview and admin management routes
    assert (
        client.get(reverse("moderation-admin-overview"), HTTP_AUTHORIZATION=_auth(seeker)).status_code
        == 403
    )

    # 2. Admin fetches complete BI overview
    overview = client.get(
        reverse("moderation-admin-overview"),
        {"days": 14},
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert overview.status_code == 200
    data = overview.json()
    assert data["summary"]["total_page_views"] >= 1
    assert data["summary"]["unique_visitors"] >= 1
    assert data["summary"]["all_time_visitors"] >= 1
    assert "signed_in_accounts" in data["summary"]
    assert len(data["trends"]) == 14
    assert any(p["page_name"] == "Flats Discovery" and p["avg_seconds"] == 95 for p in data["page_stats"])
    assert any(j["email"] == "bi_seeker@example.com" and j["total_stay_seconds"] == 95 for j in data["user_journeys"])
    assert "strengths" in data["swot"]
    assert "weaknesses" in data["swot"]
    assert len(data["funnel"]) == 6

    # 3. Admin user & property CRUD controls
    users_resp = client.get(
        reverse("moderation-admin-users"),
        {"q": "bi_seeker"},
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert users_resp.status_code == 200
    assert len(users_resp.json()["results"]) == 1

    user_patch = client.patch(
        reverse("moderation-admin-user-manage", kwargs={"user_id": seeker.id}),
        data={"is_active": False, "role": "owner"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert user_patch.status_code == 200
    seeker.refresh_from_db()
    assert seeker.is_active is False
    assert seeker.role == "owner"

    # Admin cannot suspend self
    self_suspend = client.patch(
        reverse("moderation-admin-user-manage", kwargs={"user_id": admin.id}),
        data={"is_active": False},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert self_suspend.status_code == 400

    # Admin verifies and reconfirms property directly
    prop_list = client.get(reverse("moderation-admin-properties"), HTTP_AUTHORIZATION=_auth(admin))
    assert prop_list.status_code == 200
    assert any(item["id"] == str(prop.id) for item in prop_list.json()["results"])

    prop_patch = client.patch(
        reverse("moderation-admin-property-manage", kwargs={"property_id": prop.id}),
        data={"is_verified": True, "reconfirm": True},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(admin),
    )
    assert prop_patch.status_code == 200
    prop.refresh_from_db()
    assert prop.is_verified is True

    feed = client.get(reverse("moderation-admin-operations-feed"), HTTP_AUTHORIZATION=_auth(admin))
    assert feed.status_code == 200
    assert set(feed.json().keys()) == {"enquiries", "groups", "matches", "ai_queries"}
