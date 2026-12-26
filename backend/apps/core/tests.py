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

    sec7 = Property.objects.filter(
        title="Sector 7 Kharghar 2 BHK (Double Sharing Rooms · 4 Female Vacancies)"
    )
    assert sec7.count() == 1
    sec7_prop = sec7.first()
    assert sec7_prop is not None
    assert sec7_prop.bhk_type == Property.BHKType.TWO_BHK
    assert sec7_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert sec7_prop.preferred_tenant_type == Property.PreferredTenantType.ANY
    assert sec7_prop.monthly_rent == 14000
    assert sec7_prop.security_deposit == 25250
    assert sec7_prop.brokerage_amount == 0
    assert sec7_prop.available_rooms == 4
    assert str(sec7_prop.available_from) == "2027-01-01"
    assert sec7_prop.images.count() == 10
    assert bool(sec7_prop.video)

    sec7_public = client.get(f"/api/v1/properties/{sec7_prop.id}/")
    assert sec7_public.status_code == 200
    sec7_payload = sec7_public.json()
    assert sec7_payload["owner_summary"]["full_name"] == "Verified property owner"
    assert sec7_payload["owner_summary"]["contact_phone"] == "+91 96992 01559"
    assert "Khushi" not in sec7_public.content.decode("utf-8")
    assert "81034" not in sec7_public.content.decode("utf-8")

    from apps.accounts.models import User

    admin_user = User.objects.create_superuser(
        email="admin.check@example.com",
        password="AdminCheckPassword123!",
    )
    from rest_framework.test import APIClient

    api_client = APIClient()
    api_client.force_authenticate(user=admin_user)
    admin_props_resp = api_client.get("/api/v1/moderation/admin/properties/?q=Khushi")
    assert admin_props_resp.status_code == 200
    admin_props = admin_props_resp.json()["results"]
    assert len(admin_props) == 1
    assert admin_props[0]["owner_name"] == "Khushi Chotainyi"
    assert admin_props[0]["owner_phone"] == "+91 81034 03222"

    anjali_props_resp = api_client.get("/api/v1/moderation/admin/properties/?q=Anjali")
    assert anjali_props_resp.status_code == 200
    anjali_props = anjali_props_resp.json()["results"]
    assert len(anjali_props) == 5
    assert all(item["owner_phone"] == "+919820011002" for item in anjali_props)

    sec35 = Property.objects.filter(
        title="Sector 35 Kharghar 2 BHK (2 Private Rooms · Males Only)"
    )
    assert sec35.count() == 1
    sec35_prop = sec35.first()
    assert sec35_prop is not None
    assert sec35_prop.bhk_type == Property.BHKType.TWO_BHK
    assert sec35_prop.preferred_gender == Property.PreferredGender.MALE
    assert sec35_prop.preferred_tenant_type == Property.PreferredTenantType.STUDENTS
    assert sec35_prop.monthly_rent == 14000
    assert sec35_prop.security_deposit == 30000
    assert sec35_prop.available_rooms == 2
    assert sec35_prop.images.count() == 0
    assert not bool(sec35_prop.video)

    sec35_public = client.get(f"/api/v1/properties/{sec35_prop.id}/")
    assert sec35_public.status_code == 200
    sec35_payload = sec35_public.json()
    assert sec35_payload["owner_summary"]["full_name"] == "Verified property owner"
    assert sec35_payload["owner_summary"]["contact_phone"] == "+91 96992 01559"
    assert "Saish" not in sec35_public.content.decode("utf-8")
    assert "90229" not in sec35_public.content.decode("utf-8")

    saish_props_resp = api_client.get("/api/v1/moderation/admin/properties/?q=Saish")
    assert saish_props_resp.status_code == 200
    saish_props = saish_props_resp.json()["results"]
    assert len(saish_props) == 1
    assert saish_props[0]["owner_name"] == "Saish"
    assert saish_props[0]["owner_phone"] == "+91 90229 17574"

    saptarangi = Property.objects.filter(
        title="Sector 3 Kharghar Saptarangi 1 BHK (1 Female Vacancy)"
    )
    assert saptarangi.count() == 1
    saptarangi_prop = saptarangi.first()
    assert saptarangi_prop is not None
    assert saptarangi_prop.bhk_type == Property.BHKType.ONE_BHK
    assert saptarangi_prop.furnishing_status == Property.FurnishingStatus.UNFURNISHED
    assert saptarangi_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert saptarangi_prop.monthly_rent == 16000
    assert saptarangi_prop.security_deposit == 30000
    assert saptarangi_prop.brokerage_amount == 16000
    assert saptarangi_prop.max_occupants == 4
    assert str(saptarangi_prop.available_from) == "2027-01-01"
    assert saptarangi_prop.images.count() == 5
    assert bool(saptarangi_prop.video)

    saptarangi_public = client.get(f"/api/v1/properties/{saptarangi_prop.id}/")
    assert saptarangi_public.status_code == 200
    saptarangi_payload = saptarangi_public.json()
    assert saptarangi_payload["cost_summary"]["monthly_rent_share"] == 4000
    assert saptarangi_payload["cost_summary"]["deposit_share"] == 7500
    assert saptarangi_payload["cost_summary"]["brokerage_share"] == 4000
    assert saptarangi_payload["owner_summary"]["full_name"] == "Verified property owner"
    assert saptarangi_payload["owner_summary"]["contact_phone"] == "+91 96992 01559"
    assert "Soniya" not in saptarangi_public.content.decode("utf-8")
    assert "86006" not in saptarangi_public.content.decode("utf-8")

    soniya_props_resp = api_client.get("/api/v1/moderation/admin/properties/?q=Soniya")
    assert soniya_props_resp.status_code == 200
    soniya_props = soniya_props_resp.json()["results"]
    assert len(soniya_props) == 1
    assert soniya_props[0]["owner_name"] == "Soniya"
    assert soniya_props[0]["owner_phone"] == "+91 86006 95460"

    sec3_hall = Property.objects.filter(
        title="Sector 3 Kharghar 2 BHK (Hall Single Occupancy · 1 Female Vacancy)"
    )
    assert sec3_hall.count() == 1
    sec3_hall_prop = sec3_hall.first()
    assert sec3_hall_prop is not None
    assert sec3_hall_prop.bhk_type == Property.BHKType.TWO_BHK
    assert sec3_hall_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert sec3_hall_prop.monthly_rent == 8000
    assert sec3_hall_prop.security_deposit == 20000
    assert sec3_hall_prop.brokerage_amount == 9000
    assert str(sec3_hall_prop.available_from) == "2027-01-01"
    assert sec3_hall_prop.images.count() == 7
    assert bool(sec3_hall_prop.video)

    sec3_hall_public = client.get(f"/api/v1/properties/{sec3_hall_prop.id}/")
    assert sec3_hall_public.status_code == 200
    assert sec3_hall_public.json()["owner_summary"]["contact_phone"] == "+91 96992 01559"

    sneh = Property.objects.filter(
        title="Sector 3 Kharghar 2 BHK (Hall Double Sharing · 2 Female Vacancies)"
    )
    assert sneh.count() == 1
    sneh_prop = sneh.first()
    assert sneh_prop is not None
    assert sneh_prop.bhk_type == Property.BHKType.TWO_BHK
    assert sneh_prop.preferred_gender == Property.PreferredGender.FEMALE
    assert sneh_prop.monthly_rent == 8500
    assert sneh_prop.security_deposit == 20000
    assert sneh_prop.brokerage_amount == 8500
    assert sneh_prop.available_rooms == 2
    assert str(sneh_prop.available_from) == "2027-01-07"
    assert sneh_prop.images.count() == 9
    assert bool(sneh_prop.video)

    sneh_public = client.get(f"/api/v1/properties/{sneh_prop.id}/")
    assert sneh_public.status_code == 200
    assert sneh_public.json()["owner_summary"]["contact_phone"] == "+91 96992 01559"
    assert "Sneh" not in sneh_public.content.decode("utf-8")
    assert "94078" not in sneh_public.content.decode("utf-8")

    sneh_admin_resp = api_client.get("/api/v1/moderation/admin/properties/?q=Sneh")
    assert sneh_admin_resp.status_code == 200
    sneh_admin = sneh_admin_resp.json()["results"]
    assert len(sneh_admin) == 1
    assert sneh_admin[0]["owner_name"] == "Sneh"
    assert sneh_admin[0]["owner_phone"] == "+91 94078 78408"

    list_resp = client.get("/api/v1/properties/")
    assert list_resp.status_code == 200
    listed_titles = [item["title"] for item in list_resp.json()["results"]]
    assert listed_titles[-1] == "Sector 35 Kharghar 2 BHK (2 Private Rooms · Males Only)"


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
    assert Property.objects.count() == 10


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


@pytest.mark.django_db
def test_public_media_proxy_serves_property_images_and_blocks_traversal(client, tmp_path, settings):
    from django.core.files.base import ContentFile
    from django.core.files.storage import default_storage

    settings.MEDIA_ROOT = tmp_path
    saved_name = default_storage.save("properties/2026/12/sample.webp", ContentFile(b"RIFFWEBPBYTES"))

    ok_resp = client.get(f"/api/v1/media/{saved_name}")
    assert ok_resp.status_code == 200
    assert ok_resp["Content-Type"] == "image/webp"
    assert "immutable" in ok_resp["Cache-Control"]
    assert b"".join(ok_resp.streaming_content) == b"RIFFWEBPBYTES"

    range_resp = client.get(f"/api/v1/media/{saved_name}", HTTP_RANGE="bytes=0-3")
    assert range_resp.status_code == 206
    assert range_resp["Content-Range"] == "bytes 0-3/13"
    assert range_resp.content == b"RIFF"

    assert client.get("/api/v1/media/../settings.py").status_code == 404
    assert client.get("/api/v1/media/private/secret.txt").status_code == 404


def test_build_media_url_proxies_r2_dev_domains(settings):
    from types import SimpleNamespace

    from apps.core.storage import build_media_url

    settings.USE_S3_STORAGE = True
    settings.AWS_S3_CUSTOM_DOMAIN = "pub-10b7b54f74484c8a82bcf3fd0b46a4e9.r2.dev"
    fake_file = SimpleNamespace(
        name="properties/2026/12/room.webp",
        url="https://pub-10b7b54f74484c8a82bcf3fd0b46a4e9.r2.dev/properties/2026/12/room.webp",
    )
    assert build_media_url(fake_file) == "/api/v1/media/properties/2026/12/room.webp"

    settings.AWS_S3_CUSTOM_DOMAIN = "media.findmeflats.tech"
    assert (
        build_media_url(fake_file)
        == "https://pub-10b7b54f74484c8a82bcf3fd0b46a4e9.r2.dev/properties/2026/12/room.webp"
    )
