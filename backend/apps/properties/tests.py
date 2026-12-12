from datetime import timedelta
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone
from PIL import Image

from apps.accounts.models import User, UserProfile
from apps.accounts.services import issue_jwt_tokens_for_user
from apps.properties.models import Property


def _auth_header(user: User) -> str:
    tokens = issue_jwt_tokens_for_user(user)
    return f"Bearer {tokens['access']}"


def _make_test_jpg_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (24, 24), color=(222, 199, 188)).save(buf, format="JPEG")
    return buf.getvalue()


@pytest.mark.django_db
def test_property_create_permissions_and_verification_guard(client):
    call_command("seed_reference_data")

    seeker = User.objects.create_user(
        email="seeker@example.com", password="StrongPassword!123", role="seeker"
    )
    owner = User.objects.create_user(
        email="owner@example.com", password="StrongPassword!123", role="owner"
    )
    UserProfile.objects.create(user=owner, full_name="Rajesh Kulkarni")

    payload = {
        "title": "Palm Grove, Nerul Sector 15",
        "description": "Bright 2BHK near Terna College.",
        "property_type": "apartment",
        "bhk_type": "2bhk",
        "furnishing_status": "fully_furnished",
        "monthly_rent": 20000,
        "rent_basis": "entire_flat",
        "security_deposit": 40000,
        "maintenance_monthly": 1600,
        "electricity_monthly_estimate": 600,
        "wifi_monthly_estimate": 600,
        "available_rooms": 1,
        "total_rooms": 2,
        "current_occupants": 1,
        "max_occupants": 2,
        "locality_slug": "nerul",
        "address_line": "Flat 402, Palm Grove, Sector 15, Nerul",
        "approximate_location_label": "Near D-Mart & Terna College, Nerul",
        "nearby_landmark": "0.8 km from Terna College",
        "latitude": 19.0355,
        "longitude": 73.0191,
        "show_exact_location": False,
        "amenity_slugs": ["wifi", "ac", "washing-machine"],
        "is_verified": True,
    }

    # Seeker cannot create listing
    seeker_resp = client.post(
        reverse("properties-list-create"),
        data=payload,
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth_header(seeker),
    )
    assert seeker_resp.status_code == 403

    # Owner can create listing, but cannot self-verify
    owner_resp = client.post(
        reverse("properties-list-create"),
        data=payload,
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth_header(owner),
    )
    assert owner_resp.status_code == 201
    created = owner_resp.json()
    assert created["is_verified"] is False
    assert created["cost_summary"]["monthly_rent_share"] == 10000
    assert created["cost_summary"]["total_estimated_monthly_per_person"] == 11400
    assert len(created["amenities"]) == 3

    # Public detail masks exact address when show_exact_location is False
    detail_resp = client.get(reverse("properties-detail", kwargs={"pk": created["id"]}))
    assert detail_resp.status_code == 200
    assert detail_resp.json()["display_address"] == "Near D-Mart & Terna College, Nerul"

    # Owner sees exact address
    owner_detail = client.get(
        reverse("properties-detail", kwargs={"pk": created["id"]}),
        HTTP_AUTHORIZATION=_auth_header(owner),
    )
    assert owner_detail.json()["display_address"] == "Flat 402, Palm Grove, Sector 15, Nerul"


@pytest.mark.django_db
def test_property_filtering_postgis_radius_and_active_only(client):
    call_command("seed_reference_data")

    owner = User.objects.create_user(
        email="owner2@example.com", password="StrongPassword!123", role="owner"
    )
    other_owner = User.objects.create_user(
        email="owner3@example.com", password="StrongPassword!123", role="owner"
    )

    def _create_prop(data):
        resp = client.post(
            reverse("properties-list-create"),
            data=data,
            content_type="application/json",
            HTTP_AUTHORIZATION=_auth_header(owner),
        )
        assert resp.status_code == 201
        return resp.json()["id"]

    nerul_id = _create_prop(
        {
            "title": "Nerul 2BHK",
            "description": "Close to Terna College",
            "bhk_type": "2bhk",
            "furnishing_status": "fully_furnished",
            "monthly_rent": 18000,
            "locality_slug": "nerul",
            "address_line": "Sector 15 Nerul",
            "latitude": 19.0330,
            "longitude": 73.0169,
            "amenity_slugs": ["wifi", "ac"],
        }
    )
    kharghar_id = _create_prop(
        {
            "title": "Kharghar 3BHK",
            "description": "Spacious flat",
            "bhk_type": "3bhk",
            "furnishing_status": "semi_furnished",
            "monthly_rent": 28000,
            "locality_slug": "kharghar",
            "address_line": "Sector 12 Kharghar",
            "latitude": 19.0473,
            "longitude": 73.0699,
            "amenity_slugs": ["wifi"],
        }
    )
    paused_id = _create_prop(
        {
            "title": "Paused Seawoods Flat",
            "description": "Not active",
            "bhk_type": "2bhk",
            "furnishing_status": "unfurnished",
            "monthly_rent": 15000,
            "availability_status": "paused",
            "locality_slug": "seawoods",
            "address_line": "Seawoods West",
        }
    )
    expired_id = _create_prop(
        {
            "title": "Expired Vashi Flat",
            "description": "Stale listing",
            "bhk_type": "1bhk",
            "furnishing_status": "fully_furnished",
            "monthly_rent": 14000,
            "locality_slug": "vashi",
            "address_line": "Vashi Sector 17",
        }
    )
    Property.objects.filter(pk=expired_id).update(expires_at=timezone.now() - timedelta(days=1))

    # Other owner cannot edit owner's listing
    forbidden_patch = client.patch(
        reverse("properties-detail", kwargs={"pk": nerul_id}),
        data={"monthly_rent": 10000},
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth_header(other_owner),
    )
    assert forbidden_patch.status_code == 403

    # Only active, non-expired listings appear
    all_active = client.get(reverse("properties-list-create"))
    assert all_active.status_code == 200
    returned_ids = {item["id"] for item in all_active.json()["results"]}
    assert returned_ids == {nerul_id, kharghar_id}
    assert paused_id not in returned_ids
    assert expired_id not in returned_ids

    # PostGIS spatial radius filter around Nerul (3 km) excludes Kharghar (~5.8 km away)
    geo_resp = client.get(
        reverse("properties-list-create"),
        data={"lat": 19.0330, "lon": 73.0169, "radius_km": 3, "ordering": "distance"},
    )
    assert geo_resp.status_code == 200
    geo_results = geo_resp.json()["results"]
    assert [item["id"] for item in geo_results] == [nerul_id]
    assert geo_results[0]["distance_km"] == 0.0

    # Attribute filters + sort
    filtered = client.get(
        reverse("properties-list-create"),
        data={"max_rent": 20000, "amenities": "wifi,ac", "ordering": "rent_asc"},
    )
    assert [item["id"] for item in filtered.json()["results"]] == [nerul_id]


@pytest.mark.django_db
def test_property_image_upload_and_saved_listings(client):
    call_command("seed_reference_data")

    owner = User.objects.create_user(
        email="owner_img@example.com", password="StrongPassword!123", role="owner"
    )
    seeker = User.objects.create_user(
        email="seeker_img@example.com", password="StrongPassword!123", role="seeker"
    )

    prop_id = client.post(
        reverse("properties-list-create"),
        data={
            "title": "Seawoods Studio",
            "description": "Near Seawoods station.",
            "bhk_type": "1bhk",
            "furnishing_status": "semi_furnished",
            "monthly_rent": 16000,
            "locality_slug": "seawoods",
            "address_line": "Seawoods West",
        },
        content_type="application/json",
        HTTP_AUTHORIZATION=_auth_header(owner),
    ).json()["id"]

    # Reject non-image spoofed upload
    bad_file = SimpleUploadedFile("bad.jpg", b"not-a-jpg", content_type="image/jpeg")
    bad_resp = client.post(
        reverse("properties-image-upload", kwargs={"pk": prop_id}),
        data={"image": bad_file},
        HTTP_AUTHORIZATION=_auth_header(owner),
    )
    assert bad_resp.status_code == 400

    # Seeker cannot upload image to owner's property
    good_file = SimpleUploadedFile("living.jpg", _make_test_jpg_bytes(), content_type="image/jpeg")
    seeker_upload = client.post(
        reverse("properties-image-upload", kwargs={"pk": prop_id}),
        data={"image": good_file},
        HTTP_AUTHORIZATION=_auth_header(seeker),
    )
    assert seeker_upload.status_code == 403

    # Owner upload succeeds
    good_file.seek(0)
    upload_resp = client.post(
        reverse("properties-image-upload", kwargs={"pk": prop_id}),
        data={"image": good_file, "caption": "Living room", "is_primary": True},
        HTTP_AUTHORIZATION=_auth_header(owner),
    )
    assert upload_resp.status_code == 201
    img_id = upload_resp.json()["id"]
    assert upload_resp.json()["is_primary"] is True

    # Seeker can save and unsave property
    save_resp = client.post(
        reverse("properties-save", kwargs={"pk": prop_id}),
        HTTP_AUTHORIZATION=_auth_header(seeker),
    )
    assert save_resp.status_code == 201
    saved_list = client.get(
        reverse("properties-saved-list"),
        HTTP_AUTHORIZATION=_auth_header(seeker),
    )
    assert len(saved_list.json()["results"]) == 1
    assert saved_list.json()["results"][0]["is_saved"] is True

    unsave_resp = client.delete(
        reverse("properties-save", kwargs={"pk": prop_id}),
        HTTP_AUTHORIZATION=_auth_header(seeker),
    )
    assert unsave_resp.status_code == 200

    # Owner can delete image
    del_resp = client.delete(
        reverse("properties-image-delete", kwargs={"pk": prop_id, "image_id": img_id}),
        HTTP_AUTHORIZATION=_auth_header(owner),
    )
    assert del_resp.status_code == 204


@pytest.mark.django_db
def test_property_females_only_gender_filter(client):
    call_command("seed_reference_data")
    owner = User.objects.create_user(
        email="female_filter_owner@example.com", password="StrongPassword!123", role="owner"
    )
    headers = _auth_header(owner)
    base = {
        "description": "Clean shared flat.",
        "property_type": "apartment",
        "bhk_type": "2bhk",
        "furnishing_status": "fully_furnished",
        "monthly_rent": 18000,
        "locality_slug": "kharghar",
        "address_line": "Sector 3, Kharghar",
    }
    client.post(
        reverse("properties-list-create"),
        data={**base, "title": "Female Only Flat", "preferred_gender": "female"},
        content_type="application/json",
        HTTP_AUTHORIZATION=headers,
    )
    client.post(
        reverse("properties-list-create"),
        data={**base, "title": "Any Gender Flat", "preferred_gender": "any"},
        content_type="application/json",
        HTTP_AUTHORIZATION=headers,
    )
    client.post(
        reverse("properties-list-create"),
        data={**base, "title": "Male Only Flat", "preferred_gender": "male"},
        content_type="application/json",
        HTTP_AUTHORIZATION=headers,
    )

    resp = client.get(f"{reverse('properties-list-create')}?preferred_gender=female")
    assert resp.status_code == 200
    titles = [row["title"] for row in resp.json()["results"]]
    assert titles == ["Female Only Flat"]

    alias_resp = client.get(f"{reverse('properties-list-create')}?females_only=1")
    assert alias_resp.status_code == 200
    alias_titles = [row["title"] for row in alias_resp.json()["results"]]
    assert alias_titles == ["Female Only Flat"]
