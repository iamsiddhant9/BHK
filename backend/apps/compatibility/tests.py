import pytest

from apps.accounts.models import User, UserProfile
from apps.compatibility.models import CompatibilityWeightConfig, LifestylePreference
from apps.compatibility.services import compute_compatibility


@pytest.mark.django_db
def test_compatibility_scoring_identical_vs_opposite():
    u1 = User.objects.create_user(email="u1@example.com", password="StrongPassword!123", role="seeker")
    u2 = User.objects.create_user(email="u2@example.com", password="StrongPassword!123", role="seeker")
    u3 = User.objects.create_user(email="u3@example.com", password="StrongPassword!123", role="seeker")

    UserProfile.objects.create(
        user=u1,
        full_name="Aarav",
        preferred_localities=["nerul", "seawoods"],
        monthly_budget_min=8000,
        monthly_budget_max=12000,
    )
    UserProfile.objects.create(
        user=u2,
        full_name="Rohan",
        preferred_localities=["nerul"],
        monthly_budget_min=9000,
        monthly_budget_max=11000,
    )
    UserProfile.objects.create(
        user=u3,
        full_name="Vikram",
        preferred_localities=["kharghar"],
        monthly_budget_min=20000,
        monthly_budget_max=25000,
    )

    LifestylePreference.objects.create(
        user=u1,
        sleep_schedule="early_sleeper",
        wake_schedule="early_riser",
        cleanliness_level=5,
        food_preference="veg",
        kitchen_veg_only=True,
        smoking="never",
        drinking="never",
        social_lifestyle="introvert",
        guests_policy="no_guests",
        noise_tolerance=2,
        privacy_preference=4,
    )
    LifestylePreference.objects.create(
        user=u2,
        sleep_schedule="early_sleeper",
        wake_schedule="early_riser",
        cleanliness_level=5,
        food_preference="veg",
        kitchen_veg_only=True,
        smoking="never",
        drinking="never",
        social_lifestyle="introvert",
        guests_policy="no_guests",
        noise_tolerance=2,
        privacy_preference=4,
    )
    LifestylePreference.objects.create(
        user=u3,
        sleep_schedule="night_owl",
        wake_schedule="late_riser",
        cleanliness_level=1,
        food_preference="non_veg",
        kitchen_veg_only=False,
        smoking="regular",
        drinking="regular",
        social_lifestyle="extrovert",
        guests_policy="frequent",
        noise_tolerance=5,
        privacy_preference=1,
    )

    high = compute_compatibility(u1, u2)
    low = compute_compatibility(u1, u3)

    assert high.score == 100
    assert "Similar sleep schedules" in high.why_you_match
    assert "Same cleanliness preferences" in high.why_you_match
    assert low.score < 30
    assert "Different smoking preferences" in low.potential_differences
    assert "Different cleanliness standards" in low.potential_differences


@pytest.mark.django_db
def test_compatibility_uses_configurable_weights():
    u1 = User.objects.create_user(email="w1@example.com", password="StrongPassword!123", role="seeker")
    u2 = User.objects.create_user(email="w2@example.com", password="StrongPassword!123", role="seeker")

    LifestylePreference.objects.create(user=u1, smoking="never", cleanliness_level=5)
    LifestylePreference.objects.create(user=u2, smoking="regular", cleanliness_level=5)

    base = compute_compatibility(u1, u2)
    CompatibilityWeightConfig.objects.create(dimension="smoking", weight=10.0, is_active=True)
    heavy_smoke = compute_compatibility(u1, u2)

    assert heavy_smoke.score < base.score
