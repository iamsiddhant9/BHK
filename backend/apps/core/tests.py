import pytest
from django.urls import reverse

from apps.compatibility.models import CompatibilityWeightConfig
from apps.properties.models import Locality, PropertyAmenity


@pytest.mark.django_db
def test_health_endpoint_ok(client):
    response = client.get(reverse("health-check"))
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["database"] == "ok"
    assert payload["postgis"] == "ok"
    assert payload["redis"] == "ok"


@pytest.mark.django_db
def test_openapi_schema_loads(client):
    response = client.get(reverse("api-schema"))
    assert response.status_code == 200


@pytest.mark.django_db
def test_seed_reference_data_command_populates_navi_mumbai():
    from django.core.management import call_command

    call_command("seed_reference_data")
    assert Locality.objects.filter(city="Navi Mumbai", is_active=True).count() == 7
    assert PropertyAmenity.objects.count() == 17
    assert CompatibilityWeightConfig.objects.filter(is_active=True).count() == 14


def test_cloudinary_media_storage_upload_and_url(settings, monkeypatch):
    import json
    import urllib.request
    from io import BytesIO

    from django.core.files.base import ContentFile

    from apps.core.storage import CloudinaryMediaStorage

    settings.CLOUDINARY_URL = "cloudinary://test_key:test_secret@demo_cloud"
    storage = CloudinaryMediaStorage()
    captured: dict[str, object] = {}

    class FakeResp(BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=20):
        captured["url"] = req.full_url
        captured["body"] = req.data
        return FakeResp(json.dumps({"public_id": "bhk/avatars/pic123", "format": "png"}).encode("utf-8"))

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    saved_name = storage._save("avatars/pic123.png", ContentFile(b"fake-png-bytes", name="pic123.png"))

    assert captured["url"] == "https://api.cloudinary.com/v1_1/demo_cloud/image/upload"
    assert b"bhk/avatars/pic123" in captured["body"]
    assert saved_name == "bhk/avatars/pic123.png"
    assert storage.url(saved_name) == "https://res.cloudinary.com/demo_cloud/image/upload/bhk/avatars/pic123.png"


@pytest.mark.django_db
def test_seed_verified_listings_command_is_idempotent(client, tmp_path, settings):
    from django.core.management import call_command

    from apps.properties.models import Property

    settings.MEDIA_ROOT = tmp_path
    call_command("seed_verified_listings")
    call_command("seed_verified_listings")

    props = Property.objects.filter(
        title="Sector 3 Kharghar Fully Furnished 2 BHK (Opp. Bharti Vidyapeeth)"
    )
    assert props.count() == 1
    prop = props.first()
    assert prop is not None
    assert prop.bhk_type == Property.BHKType.TWO_BHK
    assert prop.preferred_gender == Property.PreferredGender.FEMALE
    assert prop.monthly_rent == 16000
    assert prop.brokerage_amount == 9000
    assert prop.images.count() == 8
    assert bool(prop.video)

    detail_resp = client.get(f"/api/v1/properties/{prop.id}/")
    assert detail_resp.status_code == 200
    payload = detail_resp.json()
    assert payload["video_url"]
    assert payload["owner_summary"]["full_name"] == "Verified property owner"
    assert payload["owner_summary"]["avatar_url"] is None
    assert payload["owner_summary"]["contact_phone"] == "+91 96992 01559"
    assert "Anjali" not in detail_resp.content.decode("utf-8")

    belpada = Property.objects.filter(
        title="Sector 3 Belpada Kharghar 1 BHK (2 Hall Vacancies)"
    )
    assert belpada.count() == 1
    belpada_prop = belpada.first()
    assert belpada_prop is not None
    assert belpada_prop.bhk_type == Property.BHKType.ONE_BHK
    assert belpada_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert belpada_prop.monthly_rent == 26000
    assert belpada_prop.security_deposit == 70000
    assert belpada_prop.brokerage_amount == 26000
    assert belpada_prop.images.count() == 1
    assert bool(belpada_prop.video)

    aanya = Property.objects.filter(
        title="Sector 13 Kharghar Aanya Height 1 BHK (1 Female Vacancy)"
    )
    assert aanya.count() == 1
    aanya_prop = aanya.first()
    assert aanya_prop is not None
    assert aanya_prop.bhk_type == Property.BHKType.ONE_BHK
    assert aanya_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert aanya_prop.monthly_rent == 23000
    assert aanya_prop.security_deposit == 70000
    assert aanya_prop.brokerage_amount == 11500
    assert str(aanya_prop.available_from) == "2027-01-01"
    assert aanya_prop.images.count() == 12

    belapur = Property.objects.filter(
        title="Sector 20 CBD Belapur 1 BHK (Shared AC Bedroom · 1 Female Vacancy)"
    )
    assert belapur.count() == 1
    belapur_prop = belapur.first()
    assert belapur_prop is not None
    assert belapur_prop.bhk_type == Property.BHKType.ONE_BHK
    assert belapur_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert belapur_prop.preferred_tenant_type == Property.PreferredTenantType.WORKING_PROFESSIONALS
    assert belapur_prop.monthly_rent == 10000
    assert belapur_prop.security_deposit == 10000
    assert belapur_prop.brokerage_amount == 0
    assert belapur_prop.images.count() == 10


@pytest.mark.django_db
def test_seed_verified_listings_removes_legacy_fake_listings(tmp_path, settings):
    from django.contrib.gis.geos import Point
    from django.core.management import call_command

    from apps.accounts.models import User
    from apps.core.management.commands.seed_verified_listings import LEGACY_FAKE_LISTING_TITLES
    from apps.properties.models import Property

    settings.MEDIA_ROOT = tmp_path
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create(email="owner.real@example.com", role=User.Role.OWNER)

    for idx, fake_title in enumerate(LEGACY_FAKE_LISTING_TITLES):
        Property.objects.create(
            owner=owner,
            title=fake_title,
            locality=nerul,
            location=Point(73.0155 + idx * 0.001, 19.0352, srid=4326),
            monthly_rent=10000,
        )
    custom_real = Property.objects.create(
        owner=owner,
        title="Bapu Sparsh apartment",
        locality=nerul,
        location=Point(73.018, 19.034, srid=4326),
        monthly_rent=15000,
    )

    call_command("seed_verified_listings")

    assert not Property.objects.filter(title__in=LEGACY_FAKE_LISTING_TITLES).exists()
    assert Property.objects.filter(id=custom_real.id).exists()
    assert Property.objects.count() == 5


@pytest.mark.django_db
def test_custom_domain_cors_preflight_allowed(client):
    for origin in ("https://www.findmeflats.tech", "https://findmeflats.tech"):
        resp = client.options(
            "/api/v1/moderation/telemetry/page-visit/",
            HTTP_ORIGIN=origin,
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type,authorization",
        )
        assert resp.status_code == 200
        assert resp.headers.get("Access-Control-Allow-Origin") == origin
