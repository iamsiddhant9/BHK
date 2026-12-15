import json
import logging
import re
from datetime import date, timedelta

from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from google import genai
from google.genai import types
from pydantic import ValidationError

from apps.accounts.models import User
from apps.calculator.services import compute_property_cost_summary
from apps.compatibility.services import compute_compatibility, load_active_weights
from apps.flatmates.serializers import serialize_seeker_card
from apps.flatmates.services import is_gender_compatible_for_flatmate
from apps.properties.models import Locality, Property

from .schemas import KNOWN_NAVI_MUMBAI_LOCALITIES, ExtractedRequirements

logger = logging.getLogger(__name__)

SYSTEM_EXTRACTION_PROMPT = """
You extract structured rental housing requirements for Navi Mumbai, India from a user's message.
Return ONLY a valid JSON object matching these fields:
- localities: array of locality slugs from ["nerul", "seawoods", "kharghar", "cbd-belapur", "vashi", "sanpada", "juinagar"]
- max_budget: integer in INR or null (e.g. 10000 for "₹10,000", 18000 for "18k")
- budget_scope: "per_person" or "entire_flat" (default "per_person" if per person/bed or flatmate mentioned)
- bhk_types: array from ["pg", "1rk", "1bhk", "2bhk", "3bhk", "4bhk_plus"]
- furnishing_status: "unfurnished" | "semi_furnished" | "fully_furnished" | null
- preferred_tenant_type: "students" | "working_professionals" | "family" | "any" | null
- move_in_date: YYYY-MM-DD or null (today is {today})
- ready_to_move: boolean
- needs_flatmate: boolean
- flatmate_count: integer 1..6 or null
- nearby_landmark: short string (e.g. "Terna College", "Seawoods station") or null
- lifestyle_keywords: short array of traits (e.g. ["peaceful", "non-smoker"])
Do NOT invent fields, SQL, or listings.
""".strip()


def parse_requirements_deterministically(raw_query: str) -> ExtractedRequirements:
    """Deterministic regex/keyword parser used when Gemini key is absent or unavailable."""
    lower = raw_query.lower()

    localities: list[str] = []
    for phrase, slug in KNOWN_NAVI_MUMBAI_LOCALITIES.items():
        if re.search(rf"\b{re.escape(phrase)}\b", lower) and slug not in localities:
            localities.append(slug)

    bhk_types: list[str] = []
    for match in re.findall(r"\b([1-4])\s*(rk|bhk)\b", lower):
        num, kind = match
        code = f"{num}{kind}"
        if code == "4bhk":
            code = "4bhk_plus"
        if code not in bhk_types:
            bhk_types.append(code)
    if re.search(r"\b(?:pg|paying guest|hostel|co[\s-]?living)\b", lower) and "pg" not in bhk_types:
        bhk_types.append("pg")

    max_budget: int | None = None
    budget_match = re.search(
        r"(?:under|below|budget|max|upto|up to|₹|rs\.?)\s*₹?\s*(\d[\d,]*)\s*(k)?",
        lower,
    )
    if budget_match:
        num_str = budget_match.group(1).replace(",", "")
        amount = int(num_str)
        if budget_match.group(2) == "k":
            amount *= 1000
        if 1000 <= amount <= 500000:
            max_budget = amount

    budget_scope = (
        "entire_flat"
        if re.search(r"\b(entire flat|full flat|total rent)\b", lower)
        else "per_person"
    )

    furnishing = None
    if "fully furnished" in lower or re.search(r"\bfurnished\b", lower):
        if "semi" in lower:
            furnishing = "semi_furnished"
        elif "unfurnished" in lower:
            furnishing = "unfurnished"
        else:
            furnishing = "fully_furnished"

    tenant_type = None
    if "working professional" in lower or "professional" in lower:
        tenant_type = "working_professionals"
    elif "student" in lower or "college" in lower:
        tenant_type = "students"

    ready_to_move = "ready to move" in lower or "immediate" in lower
    move_in_date = None
    if "next month" in lower:
        today = timezone.localdate()
        first_next_month = (today.replace(day=1) + timedelta(days=32)).replace(day=1)
        move_in_date = first_next_month
    elif ready_to_move:
        move_in_date = timezone.localdate()

    needs_flatmate = bool(re.search(r"\b(flatmate|roommate|sharing)\b", lower))
    flatmate_count = None
    fm_match = re.search(r"\b(one|two|three|1|2|3)\s+(?:compatible\s+)?(?:flatmate|roommate)", lower)
    if fm_match:
        word_map = {"one": 1, "two": 2, "three": 3}
        raw_cnt = fm_match.group(1)
        flatmate_count = word_map.get(raw_cnt) or int(raw_cnt)
        needs_flatmate = True

    nearby_landmark = None
    lm_match = re.search(r"\bnear\s+([a-z0-9\s.&'-]{3,45}?)(?:[.,;]|$|\band\b|\bwith\b)", raw_query, re.I)
    if lm_match:
        candidate = lm_match.group(1).strip()
        if candidate.lower() not in {"my college", "station"}:
            nearby_landmark = candidate

    lifestyle_keywords = [
        kw
        for kw in ["peaceful", "quiet", "vegetarian", "non-smoker", "tidy", "college"]
        if kw in lower
    ]

    return ExtractedRequirements(
        localities=localities,
        max_budget=max_budget,
        budget_scope=budget_scope,
        bhk_types=bhk_types,
        furnishing_status=furnishing,
        preferred_tenant_type=tenant_type,
        move_in_date=move_in_date,
        ready_to_move=ready_to_move,
        needs_flatmate=needs_flatmate,
        flatmate_count=flatmate_count,
        nearby_landmark=nearby_landmark,
        lifestyle_keywords=lifestyle_keywords,
    )


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def extract_requirements(raw_query: str) -> tuple[ExtractedRequirements, bool]:
    """Extract & validate requirements via Gemini API, falling back deterministically if unavailable."""
    api_key = (getattr(settings, "GEMINI_API_KEY", "") or "").strip()
    if not api_key:
        return parse_requirements_deterministically(raw_query), True

    configured = (getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite") or "").strip()
    candidate_models = list(
        dict.fromkeys(
            [m for m in [configured, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash"] if m]
        )
    )

    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=10_000),
        )
        prompt = SYSTEM_EXTRACTION_PROMPT.format(today=date.today().isoformat())
        bounded_query = raw_query.strip()[:500]
        response = None
        last_exc: Exception | None = None
        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=f"{prompt}\n\n<user_query>\n{bounded_query}\n</user_query>",
                    config=types.GenerateContentConfig(
                        temperature=0.1,
                        response_mime_type="application/json",
                    ),
                )
                break
            except Exception as exc:
                last_exc = exc
                if "404" in str(exc) or "NOT_FOUND" in str(exc):
                    logger.warning("Gemini model %s unavailable, trying next fallback.", model_name)
                    continue
                raise
        if response is None:
            raise last_exc or RuntimeError("No Gemini model available.")

        raw_text = _strip_json_fences(response.text or "")
        parsed_json = json.loads(raw_text)
        if not isinstance(parsed_json, dict):
            raise ValueError("Gemini output was not a JSON object.")
        validated = ExtractedRequirements.model_validate(parsed_json)
        return validated, False
    except (ValidationError, ValueError, TypeError, json.JSONDecodeError) as exc:
        logger.warning("Gemini extraction validation failed, using fallback parser: %s", exc)
        return parse_requirements_deterministically(raw_query), True
    except Exception as exc:
        logger.warning("Gemini API request failed, using fallback parser: %s", exc)
        return parse_requirements_deterministically(raw_query), True


def search_and_rank_properties(
    criteria: ExtractedRequirements,
) -> tuple[list[tuple[Property, int, str]], str | None]:
    """Execute parameterized ORM/PostGIS query and deterministic ranking with grounded reasons."""
    now = timezone.now()
    qs = (
        Property.objects.filter(availability_status=Property.AvailabilityStatus.ACTIVE)
        .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))
        .select_related("locality", "owner", "owner__profile")
        .prefetch_related("amenities", "images")
    )

    if criteria.localities:
        active_slugs = list(
            Locality.objects.filter(is_active=True, slug__in=criteria.localities).values_list(
                "slug", flat=True
            )
        )
        if active_slugs:
            qs = qs.filter(locality__slug__in=active_slugs)

    if criteria.bhk_types:
        qs = qs.filter(bhk_type__in=criteria.bhk_types)

    if criteria.furnishing_status:
        qs = qs.filter(furnishing_status=criteria.furnishing_status)

    if (
        criteria.preferred_tenant_type
        and criteria.preferred_tenant_type != Property.PreferredTenantType.ANY
    ):
        qs = qs.filter(
            preferred_tenant_type__in=[
                criteria.preferred_tenant_type,
                Property.PreferredTenantType.ANY,
            ]
        )

    if criteria.move_in_date:
        qs = qs.filter(available_from__lte=criteria.move_in_date)

    candidates = list(qs.distinct()[:100])

    scored: list[tuple[Property, int, str]] = []
    for prop in candidates:
        cost = compute_property_cost_summary(prop)
        comparable_rent = (
            prop.monthly_rent
            if criteria.budget_scope == "entire_flat"
            else cost.monthly_rent_share
        )

        if criteria.max_budget is not None and comparable_rent > criteria.max_budget:
            continue

        score = 40
        reasons: list[str] = []

        if criteria.max_budget is not None:
            headroom_ratio = max(0.0, (criteria.max_budget - comparable_rent) / max(criteria.max_budget, 1))
            score += 20 + round(headroom_ratio * 10)
            reasons.append("it fits your budget")

        if criteria.localities and prop.locality.slug in criteria.localities:
            score += 15
            reasons.append(f"it's in {prop.locality.name}")

        if criteria.bhk_types and prop.bhk_type in criteria.bhk_types:
            score += 10

        if criteria.furnishing_status and prop.furnishing_status == criteria.furnishing_status:
            score += 10
            reasons.append("has your preferred furnishing")

        if criteria.nearby_landmark:
            haystack = f"{prop.nearby_landmark} {prop.title} {prop.description}".lower()
            if criteria.nearby_landmark.lower() in haystack:
                score += 12
                reasons.append(f"is near {criteria.nearby_landmark}")

        if prop.is_verified:
            score += 8
            reasons.append("is owner & address verified")

        if not reasons:
            reasons.append(f"it's an active {prop.get_bhk_type_display()} in {prop.locality.name}")

        if len(reasons) == 1:
            explanation = f"Recommended because {reasons[0]}."
        elif len(reasons) == 2:
            explanation = f"Recommended because {reasons[0]} and {reasons[1]}."
        else:
            explanation = f"Recommended because {', '.join(reasons[:-1])} and {reasons[-1]}."

        scored.append((prop, min(100, score), explanation))

    scored.sort(key=lambda item: (item[1], item[0].is_verified, item[0].last_confirmed_at), reverse=True)

    empty_message = None
    if not scored:
        parts = []
        if criteria.bhk_types:
            parts.append("/".join(b.upper() for b in criteria.bhk_types))
        if criteria.localities:
            parts.append("in " + ", ".join(loc.replace("-", " ").title() for loc in criteria.localities))
        if criteria.max_budget is not None:
            parts.append(f"under ₹{criteria.max_budget:,}")
        summary = " ".join(parts) if parts else "matching those exact filters"
        empty_message = (
            f"No active flats found {summary}. Try increasing your budget slightly, adding nearby "
            "Navi Mumbai localities, or relaxing the furnishing filter."
        )

    return scored[:20], empty_message


def find_suggested_flatmates(user: User, criteria: ExtractedRequirements) -> list[dict]:
    """Return top compatible seekers when flatmate assistance is requested."""
    if not user.is_authenticated or user.role != User.Role.SEEKER or not criteria.needs_flatmate:
        return []

    me = User.objects.select_related("profile", "lifestyle").get(pk=user.pk)
    weights = load_active_weights()
    candidates = (
        User.objects.filter(role=User.Role.SEEKER, is_active=True)
        .exclude(pk=me.pk)
        .select_related("profile", "lifestyle")
    )
    my_gender = getattr(getattr(me, "profile", None), "gender", "")
    if my_gender == "female":
        candidates = candidates.filter(profile__gender="female")
    elif my_gender == "male":
        candidates = candidates.exclude(profile__gender="female")

    ranked = []
    for candidate in candidates[:200]:
        if not is_gender_compatible_for_flatmate(me, candidate):
            continue
        prof = getattr(candidate, "profile", None)
        if criteria.localities and prof and prof.preferred_localities:
            if not (set(criteria.localities) & set(prof.preferred_localities)):
                continue
        compat = compute_compatibility(me, candidate, weights=weights)
        ranked.append((compat.score, serialize_seeker_card(candidate, compat)))

    ranked.sort(key=lambda x: x[0], reverse=True)
    return [card for _, card in ranked[:3]]
