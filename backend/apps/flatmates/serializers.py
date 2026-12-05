from rest_framework import serializers

from apps.accounts.models import User
from apps.compatibility.models import LifestylePreference
from apps.compatibility.services import CompatibilityResult

from .models import FlatmateInterest, FlatmateMatch


def build_lifestyle_tags(pref: LifestylePreference | None) -> list[str]:
    """Generate clean Stitch-style summary chips from structured lifestyle preferences."""
    if pref is None:
        return []
    tags: list[str] = []
    food_labels = {
        "veg": "Vegetarian",
        "vegan": "Vegan",
        "eggetarian": "Eggetarian",
        "non_veg": "Non-veg",
    }
    tags.append(food_labels.get(pref.food_preference, pref.food_preference))

    if pref.smoking == LifestylePreference.SmokingPreference.NEVER:
        tags.append("Non-smoker")
    elif pref.smoking == LifestylePreference.SmokingPreference.OUTSIDE_ONLY:
        tags.append("Smokes outside")

    if pref.wake_schedule == LifestylePreference.WakeSchedule.EARLY_RISER:
        tags.append("Early riser")
    elif pref.sleep_schedule == LifestylePreference.SleepSchedule.NIGHT_OWL:
        tags.append("Night owl")

    if pref.cleanliness_level >= 4:
        tags.append("Tidy")
    if pref.social_lifestyle == LifestylePreference.SocialLifestyle.INTROVERT:
        tags.append("Quiet")
    elif pref.social_lifestyle == LifestylePreference.SocialLifestyle.EXTROVERT:
        tags.append("Social")
    return tags[:5]


def serialize_seeker_card(
    target_user: User,
    compat: CompatibilityResult,
    request=None,
) -> dict:
    """Serialize privacy-safe seeker discovery card (never exposes email or phone)."""
    profile = getattr(target_user, "profile", None)
    lifestyle = getattr(target_user, "lifestyle", None)
    avatar_url = None
    if profile and profile.avatar:
        avatar_url = (
            request.build_absolute_uri(profile.avatar.url) if request else profile.avatar.url
        )

    return {
        "id": str(target_user.id),
        "full_name": profile.full_name if profile and profile.full_name else "Flat Seeker",
        "gender": profile.gender if profile else "unspecified",
        "age": profile.age if profile else None,
        "avatar_url": avatar_url,
        "occupation": profile.occupation if profile else "student",
        "organization_name": profile.organization_name if profile else "",
        "preferred_city": profile.preferred_city if profile else "Navi Mumbai",
        "preferred_localities": profile.preferred_localities if profile else [],
        "monthly_budget_min": profile.monthly_budget_min if profile else None,
        "monthly_budget_max": profile.monthly_budget_max if profile else None,
        "move_in_date": profile.move_in_date.isoformat() if profile and profile.move_in_date else None,
        "bio": profile.bio if profile else "",
        "is_verified": bool(profile and profile.is_verified),
        "lifestyle_tags": build_lifestyle_tags(lifestyle),
        "compatibility": {
            "score": compat.score,
            "why_you_match": compat.why_you_match,
            "potential_differences": compat.potential_differences,
        },
    }


class InterestActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["like", "pass"])


class RequestResponseSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["accept", "reject"])


class FlatmateInterestSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = FlatmateInterest
        fields = ["id", "status", "compatibility_score_snapshot", "created_at"]


class FlatmateMatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = FlatmateMatch
        fields = ["id", "compatibility_score", "is_active", "created_at"]
