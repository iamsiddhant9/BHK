import pytest
from django.urls import reverse

from apps.accounts.models import User, UserProfile
from apps.accounts.services import issue_jwt_tokens_for_user
from apps.compatibility.models import LifestylePreference
from apps.messaging.models import UserBlock


def _auth(user: User) -> str:
    return f"Bearer {issue_jwt_tokens_for_user(user)['access']}"


@pytest.mark.django_db
def test_flatmate_discovery_privacy_and_role_guards(client):
    owner = User.objects.create_user(email="owner@example.com", password="StrongPassword!123", role="owner")
    seeker1 = User.objects.create_user(
        email="s1@example.com",
        password="StrongPassword!123",
        role="seeker",
        phone_number="+919800000001",
    )
    seeker2 = User.objects.create_user(
        email="s2@example.com",
        password="StrongPassword!123",
        role="seeker",
        phone_number="+919800000002",
    )
    blocked_seeker = User.objects.create_user(
        email="blocked@example.com", password="StrongPassword!123", role="seeker"
    )

    UserProfile.objects.create(user=seeker1, full_name="Aarav", preferred_localities=["nerul"])
    UserProfile.objects.create(
        user=seeker2,
        full_name="Kabir",
        preferred_localities=["nerul"],
        organization_name="Terna Engineering College",
    )
    UserProfile.objects.create(user=blocked_seeker, full_name="Blocked User")
    UserBlock.objects.create(blocker=seeker1, blocked=blocked_seeker)

    LifestylePreference.objects.create(user=seeker1, smoking="never", cleanliness_level=4)
    LifestylePreference.objects.create(user=seeker2, smoking="never", cleanliness_level=4)

    # Owner cannot access flatmate discovery
    assert (
        client.get(reverse("flatmates-discover"), HTTP_AUTHORIZATION=_auth(owner)).status_code
        == 403
    )

    # Seeker sees compatible seeker2, excludes self, owner, and blocked user, and never exposes private fields
    resp = client.get(reverse("flatmates-discover"), HTTP_AUTHORIZATION=_auth(seeker1))
    assert resp.status_code == 200
    results = resp.json()["results"]
    assert [item["id"] for item in results] == [str(seeker2.id)]
    assert "email" not in results[0]
    assert "phone_number" not in results[0]
    assert results[0]["compatibility"]["score"] >= 85


@pytest.mark.django_db
def test_flatmate_mutual_interest_and_request_respond(client):
    s1 = User.objects.create_user(email="m1@example.com", password="StrongPassword!123", role="seeker")
    s2 = User.objects.create_user(email="m2@example.com", password="StrongPassword!123", role="seeker")
    s3 = User.objects.create_user(email="m3@example.com", password="StrongPassword!123", role="seeker")

    UserProfile.objects.create(user=s1, full_name="Seeker One")
    UserProfile.objects.create(user=s2, full_name="Seeker Two")
    UserProfile.objects.create(user=s3, full_name="Seeker Three")

    # s1 likes s2 -> pending request
    like1 = client.post(
        reverse("flatmates-interest", kwargs={"user_id": s2.id}),
        data={"action": "like"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert like1.status_code == 200
    assert like1.json()["matched"] is False

    # s2 sees incoming request and accepts via respond endpoint
    reqs = client.get(reverse("flatmates-requests"), HTTP_AUTHORIZATION=_auth(s2))
    assert reqs.status_code == 200
    assert len(reqs.json()["incoming"]) == 1
    interest_id = reqs.json()["incoming"][0]["interest_id"]

    # s3 cannot respond to s2's incoming request
    forbidden_respond = client.post(
        reverse("flatmates-request-respond", kwargs={"interest_id": interest_id}),
        data={"action": "accept"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s3),
    )
    assert forbidden_respond.status_code == 403

    accept_resp = client.post(
        reverse("flatmates-request-respond", kwargs={"interest_id": interest_id}),
        data={"action": "accept"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s2),
    )
    assert accept_resp.status_code == 200
    assert accept_resp.json()["matched"] is True
    match_id = accept_resp.json()["match_id"]

    # Both see the match
    matches_s1 = client.get(reverse("matches-list"), HTTP_AUTHORIZATION=_auth(s1))
    assert matches_s1.status_code == 200
    assert len(matches_s1.json()["results"]) == 1

    # Reciprocal like flow: s1 likes s3, s3 likes s1 -> auto-match
    client.post(
        reverse("flatmates-interest", kwargs={"user_id": s3.id}),
        data={"action": "like"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s1),
    )
    auto_match = client.post(
        reverse("flatmates-interest", kwargs={"user_id": s1.id}),
        data={"action": "like"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(s3),
    )
    assert auto_match.status_code == 200
    assert auto_match.json()["matched"] is True

    # Unmatch deactivates match
    unmatch = client.post(
        reverse("matches-unmatch", kwargs={"match_id": match_id}),
        HTTP_AUTHORIZATION=_auth(s1),
    )
    assert unmatch.status_code == 200
    assert client.get(reverse("matches-list"), HTTP_AUTHORIZATION=_auth(s1)).json()["count"] == 1


@pytest.mark.django_db
def test_lifestyle_preference_crud(client):
    seeker = User.objects.create_user(email="life@example.com", password="StrongPassword!123", role="seeker")
    resp = client.put(
        reverse("users-me-lifestyle"),
        data={
            "sleep_schedule": "early_sleeper",
            "wake_schedule": "early_riser",
            "cleanliness_level": 5,
            "food_preference": "veg",
            "kitchen_veg_only": True,
            "smoking": "never",
            "drinking": "never",
            "social_lifestyle": "balanced",
            "guests_policy": "rare_daytime",
            "work_study_schedule": "day_shift",
            "noise_tolerance": 2,
            "privacy_preference": 4,
            "ac_usage": "night_only",
            "sharing_expectation": "private_room",
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(seeker),
    )
    assert resp.status_code == 200
    assert resp.json()["cleanliness_level"] == 5
    assert resp.json()["kitchen_veg_only"] is True


@pytest.mark.django_db
def test_female_seekers_only_match_and_discover_females(client):
    f1 = User.objects.create_user(email="priya_t@example.com", password="StrongPassword!123", role="seeker")
    f2 = User.objects.create_user(email="meera_t@example.com", password="StrongPassword!123", role="seeker")
    m1 = User.objects.create_user(email="aarav_t@example.com", password="StrongPassword!123", role="seeker")
    u1 = User.objects.create_user(email="unspec_t@example.com", password="StrongPassword!123", role="seeker")

    UserProfile.objects.create(user=f1, full_name="Priya", gender=UserProfile.Gender.FEMALE)
    UserProfile.objects.create(user=f2, full_name="Meera", gender=UserProfile.Gender.FEMALE)
    UserProfile.objects.create(user=m1, full_name="Aarav", gender=UserProfile.Gender.MALE)
    UserProfile.objects.create(user=u1, full_name="Sam", gender=UserProfile.Gender.UNSPECIFIED)

    # Female f1 only discovers female f2 (never male m1 or unspecified u1)
    f_disc = client.get(reverse("flatmates-discover"), HTTP_AUTHORIZATION=_auth(f1))
    assert f_disc.status_code == 200
    assert [item["id"] for item in f_disc.json()["results"]] == [str(f2.id)]
    assert f_disc.json()["results"][0]["gender"] == "female"

    # Male m1 never discovers female f1 or f2
    m_disc = client.get(reverse("flatmates-discover"), HTTP_AUTHORIZATION=_auth(m1))
    assert m_disc.status_code == 200
    m_ids = [item["id"] for item in m_disc.json()["results"]]
    assert str(f1.id) not in m_ids
    assert str(f2.id) not in m_ids
    assert str(u1.id) in m_ids

    # Female cannot view or like male flatmate; male cannot like female flatmate
    assert (
        client.get(
            reverse("flatmates-detail", kwargs={"user_id": m1.id}),
            HTTP_AUTHORIZATION=_auth(f1),
        ).status_code
        == 404
    )
    assert (
        client.post(
            reverse("flatmates-interest", kwargs={"user_id": m1.id}),
            data={"action": "like"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(f1),
        ).status_code
        == 403
    )
    assert (
        client.post(
            reverse("flatmates-interest", kwargs={"user_id": f1.id}),
            data={"action": "like"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(m1),
        ).status_code
        == 403
    )

    # Female f1 <-> female f2 match succeeds
    assert (
        client.post(
            reverse("flatmates-interest", kwargs={"user_id": f2.id}),
            data={"action": "like"},
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth(f1),
        ).status_code
        == 200
    )
    f2_like = client.post(
        reverse("flatmates-interest", kwargs={"user_id": f1.id}),
        data={"action": "like"},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth(f2),
    )
    assert f2_like.status_code == 200
    assert f2_like.json()["matched"] is True
