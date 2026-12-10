from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

KNOWN_NAVI_MUMBAI_LOCALITIES = {
    "nerul": "nerul",
    "seawoods": "seawoods",
    "kharghar": "kharghar",
    "cbd belapur": "cbd-belapur",
    "cbd-belapur": "cbd-belapur",
    "belapur": "cbd-belapur",
    "vashi": "vashi",
    "sanpada": "sanpada",
    "juinagar": "juinagar",
}

BHKChoice = Literal["pg", "1rk", "1bhk", "2bhk", "3bhk", "4bhk_plus"]
FurnishingChoice = Literal["unfurnished", "semi_furnished", "fully_furnished"]
TenantTypeChoice = Literal["any", "students", "working_professionals", "family"]
BudgetScopeChoice = Literal["per_person", "entire_flat"]


class ExtractedRequirements(BaseModel):
    """Strictly validated structured requirements extracted from natural language."""

    localities: list[str] = Field(default_factory=list)
    max_budget: int | None = Field(default=None, ge=1000, le=500000)
    budget_scope: BudgetScopeChoice = "per_person"
    bhk_types: list[BHKChoice] = Field(default_factory=list)
    furnishing_status: FurnishingChoice | None = None
    preferred_tenant_type: TenantTypeChoice | None = None
    move_in_date: date | None = None
    ready_to_move: bool = False
    needs_flatmate: bool = False
    flatmate_count: int | None = Field(default=None, ge=1, le=6)
    nearby_landmark: str | None = Field(default=None, max_length=100)
    lifestyle_keywords: list[str] = Field(default_factory=list, max_length=8)

    @field_validator("localities", mode="before")
    @classmethod
    def normalize_localities(cls, value):
        if not isinstance(value, list):
            return []
        normalized: list[str] = []
        for item in value:
            key = str(item).strip().lower()
            if key in KNOWN_NAVI_MUMBAI_LOCALITIES:
                slug = KNOWN_NAVI_MUMBAI_LOCALITIES[key]
                if slug not in normalized:
                    normalized.append(slug)
        return normalized

    @field_validator("bhk_types", mode="before")
    @classmethod
    def normalize_bhk_types(cls, value):
        if not isinstance(value, list):
            return []
        valid = {"pg", "1rk", "1bhk", "2bhk", "3bhk", "4bhk_plus"}
        out: list[str] = []
        for item in value:
            cleaned = str(item).strip().lower().replace(" ", "")
            if cleaned in {"4bhk", "4+bhk"}:
                cleaned = "4bhk_plus"
            elif cleaned in {"pg/hostel", "pghostel", "hostel", "coliving", "co-living"}:
                cleaned = "pg"
            if cleaned in valid and cleaned not in out:
                out.append(cleaned)
        return out

    @field_validator("nearby_landmark", mode="before")
    @classmethod
    def clean_landmark(cls, value):
        if value is None:
            return None
        cleaned = " ".join(str(value).strip().split())
        return cleaned[:100] if cleaned else None

    @field_validator("lifestyle_keywords", mode="before")
    @classmethod
    def clean_keywords(cls, value):
        if not isinstance(value, list):
            return []
        return [str(v).strip()[:40] for v in value if str(v).strip()][:8]
