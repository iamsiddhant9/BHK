from rest_framework import serializers

from .models import CompatibilityWeightConfig, LifestylePreference


class LifestylePreferenceSerializer(serializers.ModelSerializer):
    """Serializer for reading and updating a user's lifestyle habits."""

    class Meta:
        model = LifestylePreference
        fields = [
            "sleep_schedule",
            "wake_schedule",
            "cleanliness_level",
            "food_preference",
            "kitchen_veg_only",
            "smoking",
            "drinking",
            "social_lifestyle",
            "guests_policy",
            "work_study_schedule",
            "noise_tolerance",
            "privacy_preference",
            "ac_usage",
            "sharing_expectation",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class CompatibilityWeightSerializer(serializers.ModelSerializer):
    """Admin serializer for tuning compatibility weights."""

    class Meta:
        model = CompatibilityWeightConfig
        fields = ["id", "dimension", "weight", "is_active", "updated_at"]
        read_only_fields = ["id", "dimension", "updated_at"]
