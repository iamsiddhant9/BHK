from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel


class LifestylePreference(TimeStampedModel):
    """Structured lifestyle preferences used for deterministic flatmate compatibility scoring."""

    class SleepSchedule(models.TextChoices):
        EARLY_SLEEPER = "early_sleeper", "Before 10:30 PM"
        MODERATE = "moderate", "10:30 PM - 12:30 AM"
        NIGHT_OWL = "night_owl", "After 12:30 AM"

    class WakeSchedule(models.TextChoices):
        EARLY_RISER = "early_riser", "Before 7:00 AM"
        MODERATE = "moderate", "7:00 AM - 9:00 AM"
        LATE_RISER = "late_riser", "After 9:00 AM"

    class FoodPreference(models.TextChoices):
        VEG = "veg", "Vegetarian"
        NON_VEG = "non_veg", "Non-Vegetarian"
        EGGETARIAN = "eggetarian", "Eggetarian"
        VEGAN = "vegan", "Vegan"

    class SmokingPreference(models.TextChoices):
        NEVER = "never", "Non-smoker"
        OUTSIDE_ONLY = "outside_only", "Outside only"
        OCCASIONALLY = "occasionally", "Occasionally"
        REGULAR = "regular", "Regular"

    class DrinkingPreference(models.TextChoices):
        NEVER = "never", "Never"
        OCCASIONALLY = "occasionally", "Occasionally"
        REGULAR = "regular", "Regular"

    class SocialLifestyle(models.TextChoices):
        INTROVERT = "introvert", "Quiet / Private"
        BALANCED = "balanced", "Balanced"
        EXTROVERT = "extrovert", "Social / Outgoing"

    class GuestsPolicy(models.TextChoices):
        NO_GUESTS = "no_guests", "No guests"
        RARE_DAYTIME = "rare_daytime", "Rare daytime visits"
        OCCASIONAL = "occasional", "Occasional guests okay"
        FREQUENT = "frequent", "Frequent guests okay"

    class WorkStudySchedule(models.TextChoices):
        DAY_SHIFT = "day_shift", "Daytime office / college"
        WFH_HYBRID = "wfh_hybrid", "WFH / Hybrid"
        NIGHT_SHIFT = "night_shift", "Night shift"
        FLEXIBLE = "flexible", "Flexible"

    class ACUsage(models.TextChoices):
        RARELY = "rarely", "Rarely / No AC"
        NIGHT_ONLY = "night_only", "Night only"
        MODERATE = "moderate", "Moderate"
        HEAVY = "heavy", "Most of the day"

    class SharingExpectation(models.TextChoices):
        PRIVATE_ROOM = "private_room", "Private room only"
        SHARED_ROOM = "shared_room", "Open to shared room"
        FLEXIBLE = "flexible", "Flexible"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name="lifestyle",
    )
    sleep_schedule = models.CharField(
        max_length=24, choices=SleepSchedule.choices, default=SleepSchedule.MODERATE
    )
    wake_schedule = models.CharField(
        max_length=24, choices=WakeSchedule.choices, default=WakeSchedule.MODERATE
    )
    cleanliness_level = models.PositiveSmallIntegerField(
        default=3, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    food_preference = models.CharField(
        max_length=20, choices=FoodPreference.choices, default=FoodPreference.VEG
    )
    kitchen_veg_only = models.BooleanField(default=False)
    smoking = models.CharField(
        max_length=20, choices=SmokingPreference.choices, default=SmokingPreference.NEVER
    )
    drinking = models.CharField(
        max_length=20, choices=DrinkingPreference.choices, default=DrinkingPreference.NEVER
    )
    social_lifestyle = models.CharField(
        max_length=20, choices=SocialLifestyle.choices, default=SocialLifestyle.BALANCED
    )
    guests_policy = models.CharField(
        max_length=20, choices=GuestsPolicy.choices, default=GuestsPolicy.OCCASIONAL
    )
    work_study_schedule = models.CharField(
        max_length=20, choices=WorkStudySchedule.choices, default=WorkStudySchedule.DAY_SHIFT
    )
    noise_tolerance = models.PositiveSmallIntegerField(
        default=3, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    privacy_preference = models.PositiveSmallIntegerField(
        default=3, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    ac_usage = models.CharField(
        max_length=20, choices=ACUsage.choices, default=ACUsage.NIGHT_ONLY
    )
    sharing_expectation = models.CharField(
        max_length=20, choices=SharingExpectation.choices, default=SharingExpectation.PRIVATE_ROOM
    )

    def __str__(self) -> str:
        return f"Lifestyle({self.user_id})"


class CompatibilityWeightConfig(TimeStampedModel):
    """Configurable weights for the deterministic flatmate compatibility scorer."""

    dimension = models.CharField(max_length=48, unique=True)
    weight = models.DecimalField(
        max_digits=4,
        decimal_places=2,
        default=1.0,
        validators=[MinValueValidator(0), MaxValueValidator(10)],
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["dimension"]

    def __str__(self) -> str:
        return f"{self.dimension}: {self.weight}"
