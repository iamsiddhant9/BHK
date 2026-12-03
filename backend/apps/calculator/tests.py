import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User
from apps.properties.models import Locality, Property


@pytest.mark.django_db
def test_rental_cost_breakdown_transparent_calculations(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    owner = User.objects.create_user(email="calc_owner@example.com", password="StrongPassword!123", role="owner")

    prop = Property.objects.create(
        owner=owner,
        title="Seawoods 3BHK",
        description="Full charges included.",
        bhk_type="3bhk",
        furnishing_status="fully_furnished",
        monthly_rent=30000,
        rent_basis="entire_flat",
        security_deposit=90000,
        maintenance_monthly=3000,
        brokerage_amount=15000,
        electricity_monthly_estimate=1800,
        wifi_monthly_estimate=900,
        estimated_moving_cost=3000,
        other_onetime_charges=1500,
        max_occupants=3,
        locality=nerul,
        address_line="Seawoods",
        location=nerul.center_point,
    )

    resp = client.get(reverse("properties-cost-breakdown", kwargs={"pk": prop.id}))
    assert resp.status_code == 200
    data = resp.json()
    assert data["occupant_divisor"] == 3
    assert data["monthly_rent_share"] == 10000
    assert data["maintenance_share"] == 1000
    assert data["utilities_estimate_share"] == 900
    assert data["total_estimated_monthly_per_person"] == 11900
    assert data["deposit_share"] == 30000
    assert data["brokerage_share"] == 5000
    assert data["moving_and_other_share"] == 1500
    assert data["total_initial_payment_per_person"] == 46500

    # Custom split count (2 flatmates) recalculates shares deterministically
    custom = client.post(
        reverse("properties-cost-breakdown", kwargs={"pk": prop.id}),
        data={"split_count": 2},
        content_type="application/json",
    )
    assert custom.status_code == 200
    c_data = custom.json()
    assert c_data["occupant_divisor"] == 2
    assert c_data["monthly_rent_share"] == 15000
    assert c_data["deposit_share"] == 45000
    assert c_data["brokerage_share"] == 7500
