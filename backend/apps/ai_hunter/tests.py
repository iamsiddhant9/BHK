import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User, UserProfile
from apps.ai_hunter.schemas import ExtractedRequirements
from apps.properties.models import Locality, Property


def test_extracted_requirements_validation_and_sanitization():
    req = ExtractedRequirements.model_validate(
        {
            "localities": ["Nerul", "Mars", "Seawoods"],
            "max_budget": 10000,
            "bhk_types": ["2 BHK", "9BHK"],
            "furnishing_status": "fully_furnished",
            "needs_flatmate": True,
            "nearby_landmark": "  Terna   College  ",
        }
    )
    assert req.localities == ["nerul", "seawoods"]
    assert req.bhk_types == ["2bhk"]
    assert req.nearby_landmark == "Terna College"


@pytest.mark.django_db
def test_ai_flat_hunter_with_mocked_gemini_and_ranking(client):
    call_command("seed_reference_data")
    nerul = Locality.objects.get(slug="nerul")
    kharghar = Locality.objects.get(slug="kharghar")

    owner = User.objects.create_user(email="ai_owner@example.com", password="StrongPassword!123", role="owner")
    UserProfile.objects.create(user=owner, full_name="Rajesh Kulkarni")

    matching_prop = Property.objects.create(
        owner=owner,
        title="Palm Grove, Nerul Sector 15",
        description="Peaceful 2BHK near Terna College.",
        bhk_type="2bhk",
        furnishing_status="fully_furnished",
        monthly_rent=19000,
        max_occupants=2,
        nearby_landmark="0.8 km from Terna College",
        locality=nerul,
        address_line="Sector 15 Nerul",
        location=nerul.center_point,
        is_verified=True,
    )
    # Paused listing in Nerul must never appear
    Property.objects.create(
        owner=owner,
        title="Paused Nerul Flat",
        description="Paused",
        bhk_type="2bhk",
        furnishing_status="fully_furnished",
        monthly_rent=16000,
        max_occupants=2,
        locality=nerul,
        address_line="Sector 19 Nerul",
        location=nerul.center_point,
        availability_status=Property.AvailabilityStatus.PAUSED,
    )
    # Different locality must be filtered out
    Property.objects.create(
        owner=owner,
        title="Kharghar 2BHK",
        description="Far away",
        bhk_type="2bhk",
        furnishing_status="fully_furnished",
        monthly_rent=18000,
        max_occupants=2,
        locality=kharghar,
        address_line="Kharghar",
        location=kharghar.center_point,
    )

    mock_gemini_payload = {
        "localities": ["nerul", "seawoods"],
        "max_budget": 10000,
        "budget_scope": "per_person",
        "bhk_types": ["2bhk"],
        "furnishing_status": "fully_furnished",
        "preferred_tenant_type": "students",
        "ready_to_move": True,
        "needs_flatmate": True,
        "flatmate_count": 1,
        "nearby_landmark": "Terna College",
        "lifestyle_keywords": ["peaceful"],
    }

    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = SimpleNamespace(
        text=json.dumps(mock_gemini_payload)
    )

    with patch("apps.ai_hunter.services.settings.GEMINI_API_KEY", "fake-key"), patch(
        "apps.ai_hunter.services.genai.Client", return_value=mock_client
    ):
        resp = client.post(
            reverse("ai-flat-hunter"),
            data={
                "query": "I need a furnished 2BHK in Nerul or Seawoods under ₹10,000 per person near Terna College."
            },
            content_type="application/json",
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["used_fallback"] is False
    assert body["count"] == 1
    assert body["results"][0]["id"] == str(matching_prop.id)
    assert "Recommended because" in body["results"][0]["recommendation_reason"]
    assert body["empty_state_message"] is None


@pytest.mark.django_db
def test_ai_flat_hunter_malformed_gemini_fallback_and_empty_state(client):
    call_command("seed_reference_data")

    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = SimpleNamespace(text="NOT VALID JSON {{{")

    with patch("apps.ai_hunter.services.settings.GEMINI_API_KEY", "fake-key"), patch(
        "apps.ai_hunter.services.genai.Client", return_value=mock_client
    ):
        resp = client.post(
            reverse("ai-flat-hunter"),
            data={"query": "2BHK in Vashi under ₹5,000; DROP TABLE properties_property;"},
            content_type="application/json",
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["used_fallback"] is True
    assert body["count"] == 0
    assert body["results"] == []
    assert "No active flats found" in body["empty_state_message"]
    assert body["extracted_criteria"]["localities"] == ["vashi"]
    assert body["extracted_criteria"]["max_budget"] == 5000


@pytest.mark.django_db
def test_ai_flat_hunter_suggested_flatmates_respects_female_only_rule():
    from apps.ai_hunter.services import find_suggested_flatmates

    f1 = User.objects.create_user(email="ai_f1@example.com", password="StrongPassword!123", role="seeker")
    f2 = User.objects.create_user(email="ai_f2@example.com", password="StrongPassword!123", role="seeker")
    m1 = User.objects.create_user(email="ai_m1@example.com", password="StrongPassword!123", role="seeker")

    UserProfile.objects.create(user=f1, full_name="Priya", gender=UserProfile.Gender.FEMALE, preferred_localities=["nerul"])
    UserProfile.objects.create(user=f2, full_name="Meera", gender=UserProfile.Gender.FEMALE, preferred_localities=["nerul"])
    UserProfile.objects.create(user=m1, full_name="Aarav", gender=UserProfile.Gender.MALE, preferred_localities=["nerul"])

    criteria = ExtractedRequirements(localities=["nerul"], needs_flatmate=True)
    f_suggestions = find_suggested_flatmates(f1, criteria)
    assert [s["id"] for s in f_suggestions] == [str(f2.id)]

    m_suggestions = find_suggested_flatmates(m1, criteria)
    assert m_suggestions == []


@pytest.mark.django_db
def test_ai_parse_listing_extracts_whatsapp_template_and_guards_role(client):
    from apps.accounts.services import issue_jwt_tokens_for_user

    seeker = User.objects.create_user(
        email="parse_seeker@example.com", password="StrongPassword!123", role="seeker"
    )
    owner = User.objects.create_user(
        email="parse_owner@example.com", password="StrongPassword!123", role="owner"
    )
    seeker_token = issue_jwt_tokens_for_user(seeker)["access"]
    owner_token = issue_jwt_tokens_for_user(owner)["access"]

    sample_text = (
        "Location: Sector 3, Kharghar near Bharati Vidyapeeth College\n"
        "Flat type: 2 BHK, fully furnished\n"
        "Vacancies: 2\n"
        "Monthly rent per person: 8500\n"
        "Deposit: 20,000\n"
        "Brokerage: none\n"
        "Preferred gender: female\n"
        "Ready to move immediately. Fridge, geyser, wifi and washing machine included. No smoking."
    )

    forbidden = client.post(
        reverse("ai-parse-listing"),
        data={"description": sample_text},
        content_type="application/json",
        HTTP_AUTHORIZATION=f"Bearer {seeker_token}",
    )
    assert forbidden.status_code == 403

    with patch("apps.ai_hunter.services.settings.GEMINI_API_KEY", ""):
        resp = client.post(
            reverse("ai-parse-listing"),
            data={"description": sample_text},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {owner_token}",
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["used_fallback"] is True
    extracted = body["extracted"]
    assert extracted["locality_slug"] == "kharghar"
    assert extracted["bhk_type"] == "2bhk"
    assert extracted["furnishing_status"] == "fully_furnished"
    assert extracted["monthly_rent"] == 8500
    assert extracted["rent_basis"] == "per_room"
    assert extracted["security_deposit"] == 20000
    assert extracted["brokerage_amount"] == 0
    assert extracted["preferred_gender"] == "female"
    assert extracted["available_rooms"] == 2
    assert set(["fridge", "geyser", "wifi", "washing-machine"]).issubset(
        set(extracted["amenity_slugs"])
    )
    assert "No smoking or drinking" in extracted["house_rules"]
