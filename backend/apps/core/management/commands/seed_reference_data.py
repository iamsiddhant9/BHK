from django.contrib.gis.geos import Point
from django.core.management.base import BaseCommand

from apps.compatibility.models import CompatibilityWeightConfig
from apps.properties.models import Locality, PropertyAmenity

NAVI_MUMBAI_LOCALITIES = [
    ("Nerul", "nerul", 73.0169, 19.0330),
    ("Seawoods", "seawoods", 73.0185, 19.0219),
    ("Kharghar", "kharghar", 73.0699, 19.0473),
    ("CBD Belapur", "cbd-belapur", 73.0381, 19.0186),
    ("Vashi", "vashi", 72.9986, 19.0771),
    ("Sanpada", "sanpada", 73.0127, 19.0642),
    ("Juinagar", "juinagar", 73.0171, 19.0548),
]

DEFAULT_AMENITIES = [
    ("wifi", "High-Speed Wi-Fi", PropertyAmenity.Category.UTILITY),
    ("ac", "Air Conditioning", PropertyAmenity.Category.APPLIANCE),
    ("washing-machine", "Washing Machine", PropertyAmenity.Category.APPLIANCE),
    ("fridge", "Refrigerator", PropertyAmenity.Category.APPLIANCE),
    ("water-purifier", "RO Water Purifier", PropertyAmenity.Category.APPLIANCE),
    ("geyser", "Geyser / Hot Water", PropertyAmenity.Category.APPLIANCE),
    ("modular-kitchen", "Modular Kitchen", PropertyAmenity.Category.FURNISHING),
    ("wardrobe", "Wardrobes / Cupboard", PropertyAmenity.Category.FURNISHING),
    ("bed-mattress", "Bed & Mattress", PropertyAmenity.Category.FURNISHING),
    ("sofa", "Sofa Seating", PropertyAmenity.Category.FURNISHING),
    ("gas-pipeline", "Gas Pipeline & Stove", PropertyAmenity.Category.UTILITY),
    ("study-table", "Study / Work Desk", PropertyAmenity.Category.FURNISHING),
    ("lift", "Elevator / Lift", PropertyAmenity.Category.BUILDING),
    ("parking", "Two/Four Wheeler Parking", PropertyAmenity.Category.BUILDING),
    ("security-cctv", "24x7 Security & CCTV", PropertyAmenity.Category.BUILDING),
    ("power-backup", "Power Backup", PropertyAmenity.Category.UTILITY),
    ("24x7-water", "24x7 Water Supply", PropertyAmenity.Category.UTILITY),
]

DEFAULT_COMPATIBILITY_WEIGHTS = [
    ("sleep_schedule", "1.50"),
    ("wake_schedule", "1.20"),
    ("cleanliness_level", "2.00"),
    ("food_preference", "1.50"),
    ("kitchen_veg_only", "1.50"),
    ("smoking", "2.00"),
    ("drinking", "1.00"),
    ("social_lifestyle", "1.00"),
    ("guests_policy", "1.30"),
    ("work_study_schedule", "1.20"),
    ("noise_tolerance", "1.30"),
    ("privacy_preference", "1.00"),
    ("ac_usage", "0.80"),
    ("sharing_expectation", "1.50"),
]


class Command(BaseCommand):
    help = "Seed reference localities (Navi Mumbai), property amenities, and compatibility weights."

    def handle(self, *args, **options) -> None:
        for name, slug, lon, lat in NAVI_MUMBAI_LOCALITIES:
            Locality.objects.update_or_create(
                city="Navi Mumbai",
                slug=slug,
                defaults={
                    "state": "Maharashtra",
                    "name": name,
                    "center_point": Point(lon, lat, srid=4326),
                    "is_active": True,
                },
            )

        for slug, name, category in DEFAULT_AMENITIES:
            PropertyAmenity.objects.update_or_create(
                slug=slug,
                defaults={"name": name, "category": category},
            )

        for dimension, weight in DEFAULT_COMPATIBILITY_WEIGHTS:
            CompatibilityWeightConfig.objects.update_or_create(
                dimension=dimension,
                defaults={"weight": weight, "is_active": True},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(NAVI_MUMBAI_LOCALITIES)} localities, "
                f"{len(DEFAULT_AMENITIES)} amenities, and "
                f"{len(DEFAULT_COMPATIBILITY_WEIGHTS)} compatibility weights."
            )
        )
