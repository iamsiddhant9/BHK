import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User, UserProfile
from apps.accounts.services import issue_jwt_tokens_for_user
from apps.properties.models import Locality, Property


def _auth(user: User) -> str:
    return f"Bearer {issue_jwt_tokens_for_user(user)['access']}"


@pytest.mark.django_db
def test_private_group_permissions_invites_and_recommendations(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")

    owner = User.objects.create_user(email="g_owner@example.com", password="StrongPassword!123", role="owner")
    s1 = User.objects.create_user(email="g1@example.com", password="StrongPassword!123", role="seeker")
    s2 = User.objects.create_user(email="g2@example.com", password="StrongPassword!123", role="seeker")
    outsider = User.objects.create_user(email="g_out@example.com", password="StrongPassword!123", role="seeker")

    UserProfile.objects.create(user=s1, full_name="Aarav")
    UserProfile.objects.create(user=s2, full_name="Rohan")
    UserProfile.objects.create(user=outsider, full_name="Outsider")

    prop = Property.objects.create(
        owner=owner,
        title="Nerul 3BHK Co-living",
        description="Ideal for 3 flatmates.",
        bhk_type="3bhk",
        furnishing_status="fully_furnished",
        monthly_rent=28000,
        max_occupants=3,
        available_rooms=3,
        total_rooms=3,
        locality=nerul,
        address_line="Sector 15 Nerul",
        location=nerul.center_point,
    )

    create_resp = client.post(
        reverse("groups-list-create"),
        data={
            "name": "Nerul 3BHK Trio",
            "target_localities": ["nerul"],
            "target_bhk": "3bhk",
            "target_size": 3,
            "creator_budget_contribution": 10000,
            "is_private": True,
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert create_resp.status_code == 201
    group_id = create_resp.json()["id"]
    assert create_resp.json()["combined_budget_max"] == 10000

    # Outsider cannot view private group or shortlist
    assert (
        client.get(reverse("groups-detail", kwargs={"pk": group_id}), HTTP_AUTHORIZATION=_auth(outsider)).status_code
        == 403
    )
    assert (
        client.post(
            reverse("groups-join", kwargs={"pk": group_id}),
            HTTP_AUTHORIZATION=_auth(outsider),
        ).status_code
        == 403
    )

    # Admin s1 invites s2 with 10000 contribution
    invite_resp = client.post(
        reverse("groups-invite", kwargs={"pk": group_id}),
        data={"user_id": str(s2.id), "budget_contribution": 10000},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert invite_resp.status_code == 200

    # s2 accepts invite -> becomes active, budget recalculated to 20000 (and update max to 30000)
    join_resp = client.post(
        reverse("groups-respond", kwargs={"pk": group_id}),
        data={"action": "accept", "budget_contribution": 20000},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s2),
    )
    assert join_resp.status_code == 200
    assert join_resp.json()["active_member_count"] == 2
    assert join_resp.json()["combined_budget_max"] == 30000

    # Regular member s2 cannot patch group settings
    assert (
        client.patch(
            reverse("groups-detail", kwargs={"pk": group_id}),
            data={"name": "Hijacked"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(s2),
        ).status_code
        == 403
    )

    # Recommended properties returns matching 3BHK in Nerul under 30000
    recs = client.get(
        reverse("groups-recommended-properties", kwargs={"pk": group_id}),
        HTTP_AUTHORIZATION=_auth(s2),
    )
    assert recs.status_code == 200
    assert [p["id"] for p in recs.json()["results"]] == [str(prop.id)]

    # Member s2 shortlists property
    shortlist_resp = client.post(
        reverse("groups-shortlist", kwargs={"pk": group_id}),
        data={"property_id": str(prop.id), "notes": "Great proximity to station"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s2),
    )
    assert shortlist_resp.status_code == 201


@pytest.mark.django_db
def test_public_group_join_request_and_admin_approval(client):
    creator = User.objects.create_user(email="pub1@example.com", password="StrongPassword!123", role="seeker")
    joiner = User.objects.create_user(email="pub2@example.com", password="StrongPassword!123", role="seeker")
    UserProfile.objects.create(user=creator, full_name="Creator")
    UserProfile.objects.create(user=joiner, full_name="Joiner")

    group_id = client.post(
        reverse("groups-list-create"),
        data={"name": "Open Seawoods Group", "target_bhk": "2bhk", "target_size": 2, "is_private": False},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(creator),
    ).json()["id"]

    req_join = client.post(
        reverse("groups-join", kwargs={"pk": group_id}),
        data={"budget_contribution": 12000},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(joiner),
    )
    assert req_join.status_code == 200
    assert req_join.json()["my_membership_status"] == "requested"

    approve = client.post(
        reverse("groups-respond", kwargs={"pk": group_id}),
        data={"action": "accept", "member_user_id": str(joiner.id)},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(creator),
    )
    assert approve.status_code == 200
    assert approve.json()["active_member_count"] == 2
