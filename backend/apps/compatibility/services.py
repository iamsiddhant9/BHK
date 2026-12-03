from dataclasses import dataclass

from apps.accounts.models import User, UserProfile

from .models import CompatibilityWeightConfig, LifestylePreference

DEFAULT_DIMENSION_WEIGHTS: dict[str, float] = {
    "sleep_schedule": 1.5,
    "wake_schedule": 1.2,
    "cleanliness_level": 2.0,
    "food_preference": 1.5,
    "kitchen_veg_only": 1.5,
    "smoking": 2.0,
    "drinking": 1.0,
    "social_lifestyle": 1.0,
    "guests_policy": 1.3,
    "work_study_schedule": 1.2,
    "noise_tolerance": 1.3,
    "privacy_preference": 1.0,
    "ac_usage": 0.8,
    "sharing_expectation": 1.5,
    "budget_overlap": 1.5,
    "locality_overlap": 1.5,
}

SLEEP_ORDER = {"early_sleeper": 0, "moderate": 1, "night_owl": 2}
WAKE_ORDER = {"early_riser": 0, "moderate": 1, "late_riser": 2}
SMOKING_ORDER = {"never": 0, "outside_only": 1, "occasionally": 2, "regular": 3}
DRINKING_ORDER = {"never": 0, "occasionally": 1, "regular": 2}
SOCIAL_ORDER = {"introvert": 0, "balanced": 1, "extrovert": 2}
GUESTS_ORDER = {"no_guests": 0, "rare_daytime": 1, "occasional": 2, "frequent": 3}
AC_ORDER = {"rarely": 0, "night_only": 1, "moderate": 2, "heavy": 3}


@dataclass(frozen=True)
class CompatibilityResult:
    """Structured deterministic compatibility result between two users."""

    score: int
    why_you_match: list[str]
    potential_differences: list[str]
    breakdown: dict[str, float]


def load_active_weights() -> dict[str, float]:
    """Load configurable dimension weights from DB with safe fallback defaults."""
    weights = dict(DEFAULT_DIMENSION_WEIGHTS)
    for row in CompatibilityWeightConfig.objects.filter(is_active=True):
        weights[row.dimension] = float(row.weight)
    return weights


def _ordinal_similarity(val_a: int, val_b: int, max_span: int) -> float:
    if max_span <= 0:
        return 1.0
    diff = abs(val_a - val_b)
    return max(0.0, 1.0 - (diff / max_span))


def _budget_overlap_similarity(p1: UserProfile | None, p2: UserProfile | None) -> tuple[float, str | None]:
    if not p1 or not p2:
        return 0.5, None
    min1, max1 = p1.monthly_budget_min, p1.monthly_budget_max
    min2, max2 = p2.monthly_budget_min, p2.monthly_budget_max
    if max1 is None or max2 is None:
        return 0.5, None
    low1 = min1 if min1 is not None else 0
    low2 = min2 if min2 is not None else 0
    overlap_low = max(low1, low2)
    overlap_high = min(max1, max2)
    if overlap_low <= overlap_high:
        return 1.0, "Compatible budget"
    gap = overlap_low - overlap_high
    if gap <= 3000:
        return 0.6, None
    return 0.15, "Different monthly budget ranges"


def _locality_overlap_similarity(p1: UserProfile | None, p2: UserProfile | None) -> tuple[float, str | None]:
    if not p1 or not p2:
        return 0.5, None
    locs1 = set(p1.preferred_localities or [])
    locs2 = set(p2.preferred_localities or [])
    if not locs1 or not locs2:
        return 0.5, None
    shared = locs1 & locs2
    if shared:
        return 1.0, "Shared preferred locality"
    return 0.2, "Different preferred localities"


def compute_compatibility(
    user_a: User,
    user_b: User,
    *,
    weights: dict[str, float] | None = None,
) -> CompatibilityResult:
    """Compute deterministic 0-100 compatibility score and clear explanations."""
    active_weights = weights if weights is not None else load_active_weights()

    pref_a: LifestylePreference | None = getattr(user_a, "lifestyle", None)
    pref_b: LifestylePreference | None = getattr(user_b, "lifestyle", None)
    prof_a: UserProfile | None = getattr(user_a, "profile", None)
    prof_b: UserProfile | None = getattr(user_b, "profile", None)

    why_match: list[str] = []
    differences: list[str] = []
    breakdown: dict[str, float] = {}

    budget_sim, budget_note = _budget_overlap_similarity(prof_a, prof_b)
    loc_sim, loc_note = _locality_overlap_similarity(prof_a, prof_b)

    if budget_note == "Compatible budget":
        why_match.append(budget_note)
    elif budget_note:
        differences.append(budget_note)

    if loc_note == "Shared preferred locality":
        why_match.append(loc_note)
    elif loc_note:
        differences.append(loc_note)

    if pref_a is None or pref_b is None:
        # Profile-only fallback when lifestyle preferences haven't been filled yet
        total_w = active_weights.get("budget_overlap", 1.5) + active_weights.get("locality_overlap", 1.5)
        raw = (
            budget_sim * active_weights.get("budget_overlap", 1.5)
            + loc_sim * active_weights.get("locality_overlap", 1.5)
        ) / max(total_w, 1.0)
        return CompatibilityResult(
            score=round(raw * 100),
            why_you_match=why_match or ["Complete your lifestyle preferences for deeper matching"],
            potential_differences=differences,
            breakdown={"budget_overlap": round(budget_sim, 2), "locality_overlap": round(loc_sim, 2)},
        )

    dim_scores: dict[str, float] = {
        "budget_overlap": budget_sim,
        "locality_overlap": loc_sim,
    }

    # 1. Sleep & Wake schedules
    sleep_sim = _ordinal_similarity(
        SLEEP_ORDER.get(pref_a.sleep_schedule, 1),
        SLEEP_ORDER.get(pref_b.sleep_schedule, 1),
        2,
    )
    wake_sim = _ordinal_similarity(
        WAKE_ORDER.get(pref_a.wake_schedule, 1),
        WAKE_ORDER.get(pref_b.wake_schedule, 1),
        2,
    )
    dim_scores["sleep_schedule"] = sleep_sim
    dim_scores["wake_schedule"] = wake_sim
    if sleep_sim >= 0.9 and wake_sim >= 0.9:
        why_match.append("Similar sleep schedules")
    elif sleep_sim == 0.0 or wake_sim == 0.0:
        differences.append("Different sleep/wake schedules")

    # 2. Cleanliness
    clean_sim = _ordinal_similarity(pref_a.cleanliness_level, pref_b.cleanliness_level, 4)
    dim_scores["cleanliness_level"] = clean_sim
    if clean_sim >= 0.75:
        why_match.append("Same cleanliness preferences")
    elif clean_sim <= 0.25:
        differences.append("Different cleanliness standards")

    # 3. Food & Veg Kitchen
    food_sim = 1.0 if pref_a.food_preference == pref_b.food_preference else 0.45
    if {pref_a.food_preference, pref_b.food_preference} == {"veg", "vegan"}:
        food_sim = 0.85
    dim_scores["food_preference"] = food_sim

    kitchen_sim = 1.0 if pref_a.kitchen_veg_only == pref_b.kitchen_veg_only else 0.1
    dim_scores["kitchen_veg_only"] = kitchen_sim
    if kitchen_sim == 1.0 and food_sim >= 0.85:
        why_match.append("Aligned food & kitchen habits")
    elif kitchen_sim < 0.5:
        differences.append("Different veg-only kitchen expectations")

    # 4. Smoking & Drinking
    smoke_sim = _ordinal_similarity(
        SMOKING_ORDER.get(pref_a.smoking, 0),
        SMOKING_ORDER.get(pref_b.smoking, 0),
        3,
    )
    dim_scores["smoking"] = smoke_sim
    if smoke_sim == 1.0:
        why_match.append(
            "Both non-smokers"
            if pref_a.smoking == LifestylePreference.SmokingPreference.NEVER
            else "Aligned smoking preference"
        )
    elif smoke_sim <= 0.34:
        differences.append("Different smoking preferences")

    drink_sim = _ordinal_similarity(
        DRINKING_ORDER.get(pref_a.drinking, 0),
        DRINKING_ORDER.get(pref_b.drinking, 0),
        2,
    )
    dim_scores["drinking"] = drink_sim
    if drink_sim == 0.0:
        differences.append("Different drinking preferences")

    # 5. Social lifestyle & Guests
    social_sim = _ordinal_similarity(
        SOCIAL_ORDER.get(pref_a.social_lifestyle, 1),
        SOCIAL_ORDER.get(pref_b.social_lifestyle, 1),
        2,
    )
    guests_sim = _ordinal_similarity(
        GUESTS_ORDER.get(pref_a.guests_policy, 2),
        GUESTS_ORDER.get(pref_b.guests_policy, 2),
        3,
    )
    dim_scores["social_lifestyle"] = social_sim
    dim_scores["guests_policy"] = guests_sim
    if social_sim == 1.0 and guests_sim >= 0.66:
        why_match.append("Similar lifestyle")
    elif guests_sim <= 0.34:
        differences.append("Different guest & visitor policies")

    # 6. Work/Study schedule, Noise & Privacy
    work_sim = 1.0 if pref_a.work_study_schedule == pref_b.work_study_schedule else 0.5
    noise_sim = _ordinal_similarity(pref_a.noise_tolerance, pref_b.noise_tolerance, 4)
    privacy_sim = _ordinal_similarity(pref_a.privacy_preference, pref_b.privacy_preference, 4)
    dim_scores["work_study_schedule"] = work_sim
    dim_scores["noise_tolerance"] = noise_sim
    dim_scores["privacy_preference"] = privacy_sim
    if noise_sim >= 0.75 and privacy_sim >= 0.75:
        why_match.append("Compatible noise & privacy levels")
    elif noise_sim <= 0.25:
        differences.append("Different noise tolerance")

    # 7. AC usage & Sharing expectation
    ac_sim = _ordinal_similarity(
        AC_ORDER.get(pref_a.ac_usage, 1),
        AC_ORDER.get(pref_b.ac_usage, 1),
        3,
    )
    if pref_a.sharing_expectation == pref_b.sharing_expectation:
        sharing_sim = 1.0
    elif LifestylePreference.SharingExpectation.FLEXIBLE in {
        pref_a.sharing_expectation,
        pref_b.sharing_expectation,
    }:
        sharing_sim = 0.75
    else:
        sharing_sim = 0.2
    dim_scores["ac_usage"] = ac_sim
    dim_scores["sharing_expectation"] = sharing_sim
    if sharing_sim < 0.5:
        differences.append("Different room-sharing expectations")

    weighted_sum = 0.0
    weight_total = 0.0
    for dim, sim in dim_scores.items():
        w = active_weights.get(dim, 1.0)
        if w <= 0:
            continue
        weighted_sum += sim * w
        weight_total += w
        breakdown[dim] = round(sim * 100, 1)

    final_score = round((weighted_sum / weight_total) * 100) if weight_total > 0 else 50
    final_score = max(0, min(100, final_score))

    return CompatibilityResult(
        score=final_score,
        why_you_match=why_match[:6],
        potential_differences=differences[:6],
        breakdown=breakdown,
    )
