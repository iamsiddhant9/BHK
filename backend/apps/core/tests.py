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
    assert PropertyAmenity.objects.count() == 15
    assert CompatibilityWeightConfig.objects.filter(is_active=True).count() == 14
