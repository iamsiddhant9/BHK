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


KNOWN_AMENITY_SLUGS = {
    "wifi",
    "ac",
    "washing-machine",
    "fridge",
    "water-purifier",
    "geyser",
    "modular-kitchen",
    "wardrobe",
    "bed-mattress",
    "sofa",
    "gas-pipeline",
    "study-table",
    "lift",
    "parking",
    "security-cctv",
    "power-backup",
    "24x7-water",
}

PropertyTypeChoice = Literal["apartment", "independent_house", "villa", "pg_coliving"]
RentBasisChoice = Literal["per_room", "entire_flat"]
ElectricityChoice = Literal["actual_meter", "included", "shared_split"]
GenderChoice = Literal["any", "male", "female"]


class ExtractedListingDraft(BaseModel):
    """Structured listing fields extracted from a freeform owner/flatmate description."""

    title: str | None = Field(default=None, max_length=160)
    locality_slug: str | None = None
    address_line: str | None = Field(default=None, max_length=255)
    nearby_landmark: str | None = Field(default=None, max_length=160)
    bhk_type: BHKChoice | None = None
    property_type: PropertyTypeChoice | None = None
    furnishing_status: FurnishingChoice | None = None
    monthly_rent: int | None = Field(default=None, ge=1000, le=500000)
    rent_basis: RentBasisChoice | None = None
    security_deposit: int | None = Field(default=None, ge=0, le=2000000)
    maintenance_monthly: int | None = Field(default=None, ge=0, le=100000)
    brokerage_amount: int | None = Field(default=None, ge=0, le=500000)
    electricity_arrangement: ElectricityChoice | None = None
    available_rooms: int | None = Field(default=None, ge=1, le=10)
    total_rooms: int | None = Field(default=None, ge=1, le=10)
    max_occupants: int | None = Field(default=None, ge=1, le=12)
    preferred_gender: GenderChoice | None = None
    preferred_tenant_type: TenantTypeChoice | None = None
    available_from: date | None = None
    house_rules: list[str] = Field(default_factory=list, max_length=10)
    amenity_slugs: list[str] = Field(default_factory=list, max_length=17)

    @field_validator("locality_slug", mode="before")
    @classmethod
    def normalize_locality_slug(cls, value):
        if value is None:
            return None
        key = str(value).strip().lower()
        return KNOWN_NAVI_MUMBAI_LOCALITIES.get(key)

    @field_validator("bhk_type", mode="before")
    @classmethod
    def normalize_single_bhk(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip().lower().replace(" ", "")
        if cleaned in {"4bhk", "4+bhk"}:
            return "4bhk_plus"
        if cleaned in {"1.5bhk", "1.5"}:
            return "1bhk"
        if cleaned in {"pg/hostel", "pghostel", "hostel", "coliving", "co-living"}:
            return "pg"
        valid = {"pg", "1rk", "1bhk", "2bhk", "3bhk", "4bhk_plus"}
        return cleaned if cleaned in valid else None

    @field_validator("rent_basis", mode="before")
    @classmethod
    def normalize_rent_basis(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip().lower().replace(" ", "_")
        if cleaned in {"per_person", "per_bed", "per_head", "per_room", "sharing"}:
            return "per_room"
        if cleaned in {"entire_flat", "full_flat", "total"}:
            return "entire_flat"
        return None

    @field_validator("preferred_gender", mode="before")
    @classmethod
    def normalize_gender(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip().lower()
        if cleaned in {"girl", "girls", "female", "females", "women", "ladies"}:
            return "female"
        if cleaned in {"boy", "boys", "male", "males", "men", "gents"}:
            return "male"
        if cleaned in {"any", "both", "all"}:
            return "any"
        return None

    @field_validator("preferred_tenant_type", mode="before")
    @classmethod
    def normalize_tenant_type(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip().lower().replace(" ", "_")
        if cleaned in {"student", "students", "college"}:
            return "students"
        if cleaned in {"working", "working_professional", "working_professionals", "professional"}:
            return "working_professionals"
        if cleaned in {"any", "both", "all"}:
            return "any"
        if cleaned == "family":
            return "family"
        return None

    @field_validator("amenity_slugs", mode="before")
    @classmethod
    def normalize_amenities(cls, value):
        if not isinstance(value, list):
            return []
        alias_map = {
            "wi-fi": "wifi",
            "internet": "wifi",
            "refrigerator": "fridge",
            "ro": "water-purifier",
            "ro-water": "water-purifier",
            "water-purifier": "water-purifier",
            "gas": "gas-pipeline",
            "gas-connection": "gas-pipeline",
            "kitchen": "modular-kitchen",
            "cupboard": "wardrobe",
            "wardrobes": "wardrobe",
            "bed": "bed-mattress",
            "mattress": "bed-mattress",
            "security": "security-cctv",
            "cctv": "security-cctv",
            "elevator": "lift",
            "24x7-water": "24x7-water",
        }
        out: list[str] = []
        for item in value:
            slug = str(item).strip().lower().replace("_", "-").replace(" ", "-")
            slug = alias_map.get(slug, slug)
            if slug in KNOWN_AMENITY_SLUGS and slug not in out:
                out.append(slug)
        return out

    @field_validator("house_rules", mode="before")
    @classmethod
    def clean_rules(cls, value):
        if not isinstance(value, list):
            return []
        return [" ".join(str(v).strip().split())[:80] for v in value if str(v).strip()][:10]

    @field_validator("title", "address_line", "nearby_landmark", mode="before")
    @classmethod
    def clean_short_text(cls, value):
        if value is None:
            return None
        cleaned = " ".join(str(value).strip().split())
        return cleaned or None
