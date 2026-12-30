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

from .schemas import KNOWN_NAVI_MUMBAI_LOCALITIES, ExtractedListingDraft, ExtractedRequirements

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


LISTING_EXTRACTION_PROMPT = """
You extract structured Navi Mumbai rental listing details from an owner or flatmate description (including WhatsApp-style property templates).
Today's date is {today}.
Return ONLY a valid JSON object matching these exact keys (use null when not mentioned):
- title: concise title like "2 BHK in Sector 3, Kharghar" (or null)
- locality_slug: one of ["nerul", "seawoods", "kharghar", "cbd-belapur", "vashi", "sanpada", "juinagar"] or null
- address_line: sector / building / society address string or null
- nearby_landmark: college, metro or station proximity (e.g. "Bharati Vidyapeeth College") or null
- bhk_type: one of ["pg", "1rk", "1bhk", "2bhk", "3bhk", "4bhk_plus"] or null (map 1.5 BHK to "1bhk")
- property_type: one of ["apartment", "independent_house", "villa", "pg_coliving"] or null
- furnishing_status: one of ["unfurnished", "semi_furnished", "fully_furnished"] or null
- monthly_rent: integer INR (e.g. 8500 for "8.5k", 14000 for "14k") or null
- rent_basis: "per_room" (if per person/head/bed/sharing/hall occupancy) or "entire_flat" (if total flat rent) or null
- security_deposit: integer INR or null
- maintenance_monthly: integer INR or null
- brokerage_amount: integer INR (0 if "no brokerage" / "none") or null
- electricity_arrangement: one of ["actual_meter", "included", "shared_split"] or null
- available_rooms: integer 1..10 (vacancies/open beds if shared, or rooms available) or null
- total_rooms: integer 1..10 or null
- max_occupants: integer 1..12 or null
- preferred_gender: "female" | "male" | "any" or null
- preferred_tenant_type: "students" | "working_professionals" | "family" | "any" or null
- available_from: "YYYY-MM-DD" or null (use {today} for ready to move / immediate)
- house_rules: array of concise rule strings (e.g. ["No smoking / drinking", "Non-veg allowed"])
- amenity_slugs: array chosen ONLY from ["wifi", "ac", "washing-machine", "fridge", "water-purifier", "geyser", "modular-kitchen", "wardrobe", "bed-mattress", "sofa", "gas-pipeline", "study-table", "lift", "parking", "security-cctv", "power-backup", "24x7-water"]
Do NOT invent facts not present in the description.
""".strip()


def _parse_inr_token(num_raw: str, suffix: str | None) -> int | None:
    try:
        cleaned = num_raw.replace(",", "").strip()
        val = float(cleaned)
    except ValueError:
        return None
    if suffix and suffix.lower() in {"k", "k/mo", "k/month"}:
        val *= 1000
    elif suffix and suffix.lower() in {"l", "lac", "lakh"}:
        val *= 100000
    elif val < 100 and "." not in cleaned:
        # e.g. "rent 8" in templates isn't unambiguous, keep small ints unless k/lakh
        return None
    return max(0, round(val))


def parse_listing_deterministically(raw_text: str) -> ExtractedListingDraft:
    """Deterministic regex parser fallback for extracting property listing details."""
    text = raw_text.strip()
    lower = text.lower()

    locality_slug: str | None = None
    for phrase, slug in KNOWN_NAVI_MUMBAI_LOCALITIES.items():
        if re.search(rf"\b{re.escape(phrase)}\b", lower):
            locality_slug = slug
            break

    bhk_type: str | None = None
    bhk_match = re.search(r"\b(1\.5|[1-4])\s*(rk|bhk)\b", lower)
    if bhk_match:
        num, kind = bhk_match.groups()
        if num == "1.5":
            bhk_type = "1bhk"
        elif num == "4" and kind == "bhk":
            bhk_type = "4bhk_plus"
        else:
            bhk_type = f"{num}{kind}"
    elif re.search(r"\b(?:pg|paying guest|hostel|co[\s-]?living)\b", lower):
        bhk_type = "pg"

    property_type = "pg_coliving" if bhk_type == "pg" else "apartment"

    furnishing_status: str | None = None
    if "unfurnished" in lower:
        furnishing_status = "unfurnished"
    elif "semi furnished" in lower or "semi-furnished" in lower:
        furnishing_status = "semi_furnished"
    elif "fully furnished" in lower or re.search(r"\bfurnished\b", lower):
        furnishing_status = "fully_furnished"

    monthly_rent: int | None = None
    rent_match = re.search(
        r"(?:monthly\s+)?rent(?:\s+per\s+(?:person|head|bed))?\s*[:\-]?\s*₹?\s*(?:rs\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lac|lakh|l)?",
        lower,
    )
    if not rent_match:
        rent_match = re.search(r"₹\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:/\s*(?:mo|month|head|person)|pp)?", lower)
    if rent_match:
        parsed = _parse_inr_token(rent_match.group(1), rent_match.group(2))
        if parsed and 1000 <= parsed <= 500000:
            monthly_rent = parsed

    rent_basis: str | None = None
    if re.search(r"\b(per\s*(?:person|head|bed)|pp|sharing|occupancy|flatmate|roommate|hall)\b", lower):
        rent_basis = "per_room"
    elif re.search(r"\b(entire\s*flat|full\s*flat|whole\s*flat)\b", lower):
        rent_basis = "entire_flat"

    security_deposit: int | None = None
    dep_match = re.search(
        r"(?:security\s+)?deposit\s*[:\-]?\s*₹?\s*(?:rs\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lac|lakh|l)?",
        lower,
    )
    if dep_match:
        parsed_dep = _parse_inr_token(dep_match.group(1), dep_match.group(2))
        if parsed_dep is not None and parsed_dep <= 2000000:
            security_deposit = parsed_dep

    maintenance_monthly: int | None = None
    maint_match = re.search(
        r"maintenance\s*[:\-]?\s*₹?\s*(\d+(?:,\d+)*)\s*(k)?",
        lower,
    )
    if maint_match:
        parsed_m = _parse_inr_token(maint_match.group(1), maint_match.group(2))
        if parsed_m is not None and parsed_m <= 100000:
            maintenance_monthly = parsed_m

    brokerage_amount: int | None = None
    if re.search(r"brokerage\s*[:\-]?\s*(?:no|none|nil|zero|0|na)\b|\bno\s+brokerage\b", lower):
        brokerage_amount = 0
    elif re.search(r"brokerage\s*[:\-]?\s*same\s+as\s+rent", lower) and monthly_rent:
        brokerage_amount = monthly_rent
    else:
        brok_match = re.search(
            r"brokerage(?:\s*\([^)]*\))?\s*[:\-]?\s*₹?\s*(?:rs\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?",
            lower,
        )
        if brok_match:
            parsed_b = _parse_inr_token(brok_match.group(1), brok_match.group(2))
            if parsed_b is not None and parsed_b <= 500000:
                brokerage_amount = parsed_b

    electricity_arrangement: str | None = None
    if re.search(r"electricity\s*[:\-]?.*?\bincluded\b|\bmaintenance\s*/\s*electricity.*?included\b", lower):
        electricity_arrangement = "included"
    elif re.search(r"\bshared\b.*?electricity|split", lower):
        electricity_arrangement = "shared_split"
    elif re.search(r"electricity\s*[:\-]?.*?(?:excluded|extra|actual|meter)", lower):
        electricity_arrangement = "actual_meter"

    available_rooms: int | None = None
    vac_match = re.search(r"(?:vacanc(?:y|ies)|rooms?\s*(?:vacant|available)|looking\s+for)\s*[:\-]?\s*(\d+)", lower)
    if vac_match:
        cnt = int(vac_match.group(1))
        if 1 <= cnt <= 10:
            available_rooms = cnt

    total_rooms: int | None = None
    if bhk_type == "1bhk":
        total_rooms = 1
    elif bhk_type == "2bhk":
        total_rooms = 2
    elif bhk_type == "3bhk":
        total_rooms = 3
    elif bhk_type == "4bhk_plus":
        total_rooms = 4
    if available_rooms and (total_rooms is None or available_rooms > total_rooms):
        total_rooms = available_rooms

    max_occupants: int | None = None
    if "double occupancy" in lower or "double sharing" in lower:
        max_occupants = max(2, available_rooms or 2)
    elif available_rooms:
        max_occupants = max(2, available_rooms)

    preferred_gender: str | None = None
    if re.search(r"\b(female|females|girl|girls|ladies|women)\b", lower):
        preferred_gender = "female"
    elif re.search(r"\b(male|males|boy|boys|gents|men)\b", lower):
        preferred_gender = "male"

    preferred_tenant_type: str | None = None
    has_student = bool(re.search(r"\b(student|students|college)\b", lower))
    has_working = bool(re.search(r"\b(working|professional|professionals)\b", lower))
    if has_student and has_working or re.search(r"student\s*/\s*working[^:\n]*:\s*(?:both|any)", lower):
        preferred_tenant_type = "any"
    elif has_student:
        preferred_tenant_type = "students"
    elif has_working:
        preferred_tenant_type = "working_professionals"

    available_from: date | None = None
    if re.search(r"\b(ready to move|immediately|immediate)\b", lower):
        available_from = timezone.localdate()

    address_line: str | None = None
    sec_match = re.search(
        r"(?:location[^:\n]*[:\-]\s*([^\n]+))|(sector\s*\d+[a-z]?[^\n.,;]*)",
        text,
        re.I,
    )
    if sec_match:
        candidate = (sec_match.group(1) or sec_match.group(2) or "").strip(" :-.")
        if candidate:
            address_line = candidate[:255]

    nearby_landmark: str | None = None
    lm_match = re.search(
        r"\b(?:near|in\s*front\s*of|opposite|walking\s+from)\s+([a-z0-9\s.&'-]{3,65})",
        text,
        re.I,
    )
    if lm_match:
        nearby_landmark = lm_match.group(1).strip(" .,;\n")[:160]

    amenity_keywords = {
        "wifi": [r"\bwi[\s-]?fi\b", r"\binternet\b", r"\bbroadband\b"],
        "ac": [r"\bac\b", r"\bair\s*condition"],
        "washing-machine": [r"\bwashing\s*machine\b"],
        "fridge": [r"\bfridge\b", r"\brefrigerator\b"],
        "water-purifier": [r"\bro\b", r"\bwater\s*purifier\b", r"\baquaguard\b"],
        "geyser": [r"\bgeyser\b", r"\bhot\s*water\b"],
        "modular-kitchen": [r"\bmodular\s*kitchen\b"],
        "wardrobe": [r"\bwardrobe\b", r"\bcupboard\b", r"\balmirah\b"],
        "bed-mattress": [r"\bbed\b", r"\bmattress\b"],
        "sofa": [r"\bsofa\b"],
        "gas-pipeline": [r"\bgas\b"],
        "study-table": [r"\bstudy\s*table\b", r"\bwork\s*desk\b"],
        "lift": [r"\blift\b", r"\belevator\b"],
        "parking": [r"\bparking\b"],
        "security-cctv": [r"\bcctv\b", r"\bgated\s*society\b", r"\bsecurity\b"],
        "power-backup": [r"\bpower\s*backup\b", r"\binverter\b"],
        "24x7-water": [r"\b24x7\s*water\b", r"\b24\s*hour\s*water\b"],
    }
    amenity_slugs: list[str] = [
        slug
        for slug, patterns in amenity_keywords.items()
        if any(re.search(pat, lower) for pat in patterns)
    ]

    house_rules: list[str] = []
    if re.search(r"(?:no|not\s+allowed)\s*(?:smoking|drinking|alcohol)|smoking[^:\n]*:\s*(?:no|not)", lower):
        house_rules.append("No smoking or drinking")
    if re.search(r"\bnon[\s-]?veg\b", lower) and re.search(r"\bveg\b", lower):
        house_rules.append("Veg / Non-veg flexible")
    elif re.search(r"\bonly\s*veg\b|veg[^:\n]*:\s*veg\b", lower):
        house_rules.append("Vegetarian preferred")
    if re.search(r"\bclean", lower):
        house_rules.append("Keep common spaces clean")

    bhk_label = bhk_type.upper().replace("BHK", " BHK") if bhk_type else "Flat"
    loc_label = locality_slug.replace("-", " ").title() if locality_slug else ""
    if address_line and loc_label and loc_label.lower() not in address_line.lower():
        title = f"{bhk_label} in {address_line}, {loc_label}"[:160]
    elif address_line:
        title = f"{bhk_label} in {address_line}"[:160]
    elif loc_label:
        title = f"{bhk_label} in {loc_label}"[:160]
    else:
        title = None

    return ExtractedListingDraft(
        title=title,
        locality_slug=locality_slug,
        address_line=address_line,
        nearby_landmark=nearby_landmark,
        bhk_type=bhk_type,  # type: ignore[arg-type]
        property_type=property_type,  # type: ignore[arg-type]
        furnishing_status=furnishing_status,  # type: ignore[arg-type]
        monthly_rent=monthly_rent,
        rent_basis=rent_basis,  # type: ignore[arg-type]
        security_deposit=security_deposit,
        maintenance_monthly=maintenance_monthly,
        brokerage_amount=brokerage_amount,
        electricity_arrangement=electricity_arrangement,  # type: ignore[arg-type]
        available_rooms=available_rooms,
        total_rooms=total_rooms,
        max_occupants=max_occupants,
        preferred_gender=preferred_gender,  # type: ignore[arg-type]
        preferred_tenant_type=preferred_tenant_type,  # type: ignore[arg-type]
        available_from=available_from,
        house_rules=house_rules,
        amenity_slugs=amenity_slugs,
    )


def extract_listing_from_description(raw_text: str) -> tuple[ExtractedListingDraft, bool]:
    """Extract structured listing fields via Gemini API with deterministic regex fallback."""
    api_key = (getattr(settings, "GEMINI_API_KEY", "") or "").strip()
    if not api_key:
        return parse_listing_deterministically(raw_text), True

    configured = (getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite") or "").strip()
    candidate_models = list(
        dict.fromkeys(
            [m for m in [configured, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash"] if m]
        )
    )

    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=12_000),
        )
        prompt = LISTING_EXTRACTION_PROMPT.format(today=date.today().isoformat())
        bounded_text = raw_text.strip()[:3500]
        response = None
        last_exc: Exception | None = None
        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=f"{prompt}\n\n<listing_description>\n{bounded_text}\n</listing_description>",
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

        raw_json = _strip_json_fences(response.text or "")
        parsed = json.loads(raw_json)
        if not isinstance(parsed, dict):
            raise ValueError("Gemini listing extraction output was not a JSON object.")
        draft = ExtractedListingDraft.model_validate(parsed)

        # Blend deterministic backup for critical constraints if Gemini omitted them
        fallback = parse_listing_deterministically(raw_text)
        if not draft.locality_slug and fallback.locality_slug:
            draft.locality_slug = fallback.locality_slug
        if not draft.preferred_gender and fallback.preferred_gender:
            draft.preferred_gender = fallback.preferred_gender
        if not draft.bhk_type and fallback.bhk_type:
            draft.bhk_type = fallback.bhk_type
        if draft.monthly_rent is None and fallback.monthly_rent is not None:
            draft.monthly_rent = fallback.monthly_rent
        if draft.brokerage_amount is None and fallback.brokerage_amount is not None:
            draft.brokerage_amount = fallback.brokerage_amount
        if not draft.amenity_slugs and fallback.amenity_slugs:
            draft.amenity_slugs = fallback.amenity_slugs
        return draft, False
    except (ValidationError, ValueError, TypeError, json.JSONDecodeError) as exc:
        logger.warning("Gemini listing extraction validation failed, using fallback parser: %s", exc)
        return parse_listing_deterministically(raw_text), True
    except Exception as exc:
        logger.warning("Gemini listing extraction request failed, using fallback parser: %s", exc)
        return parse_listing_deterministically(raw_text), True
