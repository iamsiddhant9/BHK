from django.contrib import admin

from .models import CompatibilityWeightConfig, LifestylePreference


@admin.register(LifestylePreference)
class LifestylePreferenceAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "sleep_schedule",
        "cleanliness_level",
        "food_preference",
        "smoking",
        "sharing_expectation",
    )


@admin.register(CompatibilityWeightConfig)
class CompatibilityWeightConfigAdmin(admin.ModelAdmin):
    list_display = ("dimension", "weight", "is_active", "updated_at")
    list_editable = ("weight", "is_active")
