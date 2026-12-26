from datetime import date, timedelta
from pathlib import Path

from django.contrib.gis.geos import Point
from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User, UserProfile
from apps.properties.models import Locality, Property, PropertyAmenity, PropertyImage

DEMO_ASSETS_DIR = Path(__file__).resolve().parents[2] / "demo_assets"

LEGACY_FAKE_LISTING_TITLES = (
    "Palm Grove 2BHK, Sector 15 Nerul",
    "Seawoods Estates Breeze 2BHK",
    "Hiranandani Meadow Studio 1BHK, Kharghar",
    "Bayview Green 3BHK Flatshare, Vashi Sector 17",
    "Hill Crest Cozy 1RK near Belapur CBD",
    "Moraj Residency 2BHK, Sanpada",
    "Juinagar Green Nest 2BHK near DY Patil",
    "Saraswati Scholar Girls PG, Nerul West",
    "Metro Nest Co-Living Boys PG, Kharghar",
    "Harbour View Executive PG, Vashi Sector 17",
    "Palm Breeze Ladies PG, Seawoods Grand Central",
    "Belapur TechStay Budget Sharing PG",
)

VERIFIED_LISTING_SPECS = [
    {
        "owner_email": "anjali.owner@bhk.local",
        "owner_phone": "+919820011002",
        "owner_name": "Anjali Kulkarni",
        "owner_org": "Kharghar & Vashi Homes",
        "owner_localities": ["kharghar", "vashi", "cbd-belapur"],
        "owner_bio": "Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
        "title": "Sector 3 Kharghar Fully Furnished 2 BHK (Opp. Bharti Vidyapeeth)",
        "locality_slug": "kharghar",
        "lon": 73.0637,
        "lat": 19.0308,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.ENTIRE_FLAT,
        "bhk_type": Property.BHKType.TWO_BHK,
        "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
        "monthly_rent": 16000,
        "security_deposit": 20000,
        "brokerage_amount": 9000,
        "maintenance_monthly": 0,
        "electricity_monthly_estimate": 1200,
        "wifi_monthly_estimate": 600,
        "estimated_moving_cost": 1000,
        "available_rooms": 2,
        "total_rooms": 2,
        "current_occupants": 0,
        "max_occupants": 2,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "address_line": "Opposite Bharti Vidyapeeth, Sector 3, Kharghar, Navi Mumbai",
        "approx": "Sector 3, Kharghar (Opp. Bharti Vidyapeeth)",
        "landmark": "Opposite Bharti Vidyapeeth College, Sector 3 Kharghar",
        "description": (
            "Looking for female roommates to share this fully furnished 2 BHK flat opposite "
            "Bharti Vidyapeeth in Sector 3, Kharghar. Requirement of 2 flatmates who will share "
            "the hall and small bedroom. Includes fridge, washing machine, geyser, bed, cupboard, "
            "sofa, gas pipeline, gas stove, RO water filter, and 2 separate washrooms (Western & Indian). "
            "Rent ₹8,000 each · Deposit ₹20,000 · Brokerage ₹9,000. Clean, friendly, vegetarian roommates preferred."
        ),
        "house_rules": [
            "Females only (2 flatmates required)",
            "Vegetarian roommates preferred",
            "Share hall and small bedroom",
            "2 separate washrooms (Western & Indian style)",
            "Rent ₹8,000 each · Deposit ₹20,000 · Brokerage ₹9,000",
        ],
        "amenities": [
            "fridge",
            "washing-machine",
            "geyser",
            "bed-mattress",
            "wardrobe",
            "sofa",
            "gas-pipeline",
            "modular-kitchen",
            "water-purifier",
        ],
        "is_verified": True,
        "video": "kharghar_bv_tour.mp4",
        "images": [
            "kharghar_bv_01_living.jpg",
            "kharghar_bv_02_bedroom.jpg",
            "kharghar_bv_03_hall_bed.jpg",
            "kharghar_bv_04_kitchen.jpg",
            "kharghar_bv_05_tv_wall.jpg",
            "kharghar_bv_06_dressing.jpg",
            "kharghar_bv_07_corridor.jpg",
            "kharghar_bv_08_washroom.jpg",
        ],
    },
    {
        "owner_email": "anjali.owner@bhk.local",
        "owner_phone": "+919820011002",
        "owner_name": "Anjali Kulkarni",
        "owner_org": "Kharghar & Vashi Homes",
        "owner_localities": ["kharghar", "vashi", "cbd-belapur"],
        "owner_bio": "Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
        "title": "Sector 3 Belpada Kharghar 1 BHK (2 Hall Vacancies)",
        "locality_slug": "kharghar",
        "lon": 73.0630,
        "lat": 19.0247,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.ENTIRE_FLAT,
        "bhk_type": Property.BHKType.ONE_BHK,
        "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
        "monthly_rent": 26000,
        "security_deposit": 70000,
        "brokerage_amount": 26000,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 2,
        "total_rooms": 2,
        "current_occupants": 2,
        "max_occupants": 4,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "address_line": "Sector 3, Belpada, Kharghar, Navi Mumbai",
        "approx": "Sector 3, Belpada, Kharghar",
        "landmark": "Sector 3 Belpada, near Belpada Metro Station, Kharghar",
        "description": (
            "Looking for 2 female flatmates for shared hall occupancy in this ready-to-move 1 BHK "
            "in Sector 3, Belpada, Kharghar. Total rent ₹26,000/month (₹7,000/person for bedroom, "
            "₹6,000/person for hall). Security deposit ₹17,500 per person · Brokerage same as rent · "
            "Maintenance & electricity excluded. Includes fridge, geyser, washing machine, and gas connection. "
            "Students & working professionals (veg/non-veg both) welcome; smoking/drinking not allowed and cleanliness expected."
        ),
        "house_rules": [
            "Females only · 2 vacancies in Hall (Ready to move)",
            "Monthly rent ₹6,000/person (Hall) · ₹7,000/person (Bedroom) · Total ₹26,000/mo",
            "Security deposit ₹17,500 per person · Brokerage same as rent",
            "Maintenance & electricity excluded (extra)",
            "Students & working professionals · Veg & Non-veg both welcome",
            "Smoking & drinking not allowed · Cleanliness expected",
        ],
        "amenities": [
            "fridge",
            "geyser",
            "washing-machine",
            "gas-pipeline",
        ],
        "is_verified": True,
        "video": "kharghar_belpada_tour.mp4",
        "images": [
            "kharghar_belpada_cover.jpg",
        ],
    },
    {
        "owner_email": "anjali.owner@bhk.local",
        "owner_phone": "+919820011002",
        "owner_name": "Anjali Kulkarni",
        "owner_org": "Kharghar & Vashi Homes",
        "owner_localities": ["kharghar", "vashi", "cbd-belapur"],
        "owner_bio": "Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
        "title": "Sector 13 Kharghar Aanya Height 1 BHK (1 Female Vacancy)",
        "locality_slug": "kharghar",
        "lon": 73.0672,
        "lat": 19.0432,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.ENTIRE_FLAT,
        "bhk_type": Property.BHKType.ONE_BHK,
        "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
        "monthly_rent": 23000,
        "security_deposit": 70000,
        "brokerage_amount": 11500,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 1,
        "total_rooms": 1,
        "current_occupants": 1,
        "max_occupants": 2,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "available_from": date(2027, 1, 1),
        "address_line": "Aanya Height Society, Shilp Chowk, Sector 13, Kharghar, Navi Mumbai",
        "approx": "Sector 13, Shilp Chowk, Kharghar (Aanya Height)",
        "landmark": "Shilp Chowk, Aanya Height Society, Sector 13 Kharghar",
        "description": (
            "Looking for 1 female flatmate for a shared-room vacancy in this bright 1 BHK at "
            "Aanya Height Society, Shilp Chowk, Sector 13, Kharghar. Available from 1 Jan. "
            "Monthly rent ₹12,000 per person (₹23,000 total) · Security deposit ₹35,000 per person "
            "(₹70,000 total) · Brokerage ₹5,750. Includes window AC, sliding wardrobe with loft storage, "
            "modular kitchen with piped gas connection, and geyser. Students & working professionals "
            "(veg/non-veg flexible) welcome; no smoking/drinking and decent cleanliness expected."
        ),
        "house_rules": [
            "Females only · 1 shared-room vacancy (Available from 1 Jan)",
            "Rent ₹12,000/person (₹23,000 flat total)",
            "Security deposit ₹35,000/person (₹70,000 total) · Brokerage ₹5,750",
            "Students & working professionals · Veg & Non-veg flexible",
            "No smoking or drinking · Decent cleanliness expected",
        ],
        "amenities": [
            "ac",
            "wardrobe",
            "modular-kitchen",
            "gas-pipeline",
            "geyser",
        ],
        "is_verified": True,
        "images": [
            "kharghar_aanya_01_hall.jpg",
            "kharghar_aanya_02_hall_entry.jpg",
            "kharghar_aanya_03_hall_wide.jpg",
            "kharghar_aanya_04_bedroom_ac.jpg",
            "kharghar_aanya_05_bedroom_wardrobe.jpg",
            "kharghar_aanya_06_bedroom_loft.jpg",
            "kharghar_aanya_07_kitchen.jpg",
            "kharghar_aanya_08_kitchen_gas.jpg",
            "kharghar_aanya_09_utility_balcony.jpg",
            "kharghar_aanya_10_corridor.jpg",
            "kharghar_aanya_11_washroom_geyser.jpg",
            "kharghar_aanya_12_washroom_wc.jpg",
        ],
    },
    {
        "owner_email": "anjali.owner@bhk.local",
        "owner_phone": "+919820011002",
        "owner_name": "Anjali Kulkarni",
        "owner_org": "Kharghar & Vashi Homes",
        "owner_localities": ["kharghar", "vashi", "cbd-belapur"],
        "owner_bio": "Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
        "title": "Sector 20 CBD Belapur 1 BHK (Shared AC Bedroom · 1 Female Vacancy)",
        "locality_slug": "cbd-belapur",
        "lon": 73.0398,
        "lat": 19.0135,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.PER_ROOM,
        "bhk_type": Property.BHKType.ONE_BHK,
        "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
        "monthly_rent": 10000,
        "security_deposit": 10000,
        "brokerage_amount": 0,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.INCLUDED,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 1,
        "total_rooms": 1,
        "current_occupants": 1,
        "max_occupants": 2,
        "preferred_tenant_type": Property.PreferredTenantType.WORKING_PROFESSIONALS,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "address_line": "Sector 20, CBD Belapur, Navi Mumbai",
        "approx": "Sector 20, CBD Belapur",
        "landmark": "Sector 20, CBD Belapur, Navi Mumbai",
        "description": (
            "1 vacancy in a double-occupancy shared AC bedroom inside a fully furnished 1 BHK in "
            "Sector 20, CBD Belapur, Navi Mumbai. Available immediately for a working female flatmate. "
            "Monthly rent ₹10,000/person · Security deposit ₹10,000 · Zero brokerage (none). "
            "Maintenance & base utilities included (only AC electricity extra). Includes maid service, "
            "split AC, twin beds with mattresses, mirrored wardrobes, study table, refrigerator, "
            "washing machine, RO water purifier, gas stove, and geyser. Non-veg allowed (no beef or "
            "pork), no smoking/drinking, and keep kitchen and common spaces clean after use."
        ),
        "house_rules": [
            "Females only · Working professional · 1 vacancy (shared AC bedroom, double occupancy)",
            "Available immediately · Rent ₹10,000/person · Deposit ₹10,000 · Zero brokerage",
            "Maintenance & utilities included (only AC electricity extra)",
            "Non-veg allowed (no beef or pork) · No smoking or drinking",
            "Maid is there · Keep kitchen and common space clean after use",
        ],
        "amenities": [
            "ac",
            "fridge",
            "washing-machine",
            "water-purifier",
            "geyser",
            "bed-mattress",
            "wardrobe",
            "study-table",
            "modular-kitchen",
        ],
        "is_verified": True,
        "images": [
            "belapur_sec20_01_ac_bedroom.webp",
            "belapur_sec20_02_bedroom_wardrobes.webp",
            "belapur_sec20_03_bedroom_window.webp",
            "belapur_sec20_04_hall_beds.webp",
            "belapur_sec20_05_study_desk.webp",
            "belapur_sec20_06_hall_wardrobe.webp",
            "belapur_sec20_07_appliances.webp",
            "belapur_sec20_08_kitchen.webp",
            "belapur_sec20_09_bathroom_geyser.webp",
            "belapur_sec20_10_washroom_wc.webp",
        ],
    },
    {
        "owner_email": "khushi.chotainyi.owner@bhk.local",
        "owner_phone": "+91 81034 03222",
        "owner_name": "Khushi Chotainyi",
        "owner_org": "Sector 7 Kharghar Homes",
        "owner_localities": ["kharghar"],
        "owner_bio": "Owner contact for verified female flatshare in Sector 7, Kharghar.",
        "title": "Sector 7 Kharghar 2 BHK (Double Sharing Rooms · 4 Female Vacancies)",
        "locality_slug": "kharghar",
        "lon": 73.0655,
        "lat": 19.0350,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.PER_ROOM,
        "bhk_type": Property.BHKType.TWO_BHK,
        "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
        "monthly_rent": 14000,
        "security_deposit": 25250,
        "brokerage_amount": 0,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 4,
        "total_rooms": 2,
        "current_occupants": 2,
        "max_occupants": 6,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "available_from": date(2027, 1, 1),
        "address_line": "Sector 7, Kharghar, Navi Mumbai",
        "approx": "Sector 7, Kharghar",
        "landmark": "Sector 7, Kharghar, Navi Mumbai",
        "description": (
            "Looking for 4 female flatmates for double-sharing rooms in Sector 7, Kharghar, "
            "Navi Mumbai. Available from 1st Jan'27. Monthly rent ₹14,000/person for double occupancy "
            "(₹28,000/month for single occupancy) · Security deposit ₹25,250/person (₹1.5L total) · "
            "Zero brokerage (none) · Electricity not included. Includes AC bedrooms and "
            "living/dining space, beds with mattresses, wardrobes, study desk & chair, modular kitchen "
            "with piped gas & stove, refrigerator, RO water purifier, washing machine, 2 western washrooms "
            "with geysers, and a spacious terrace balcony. Students & working professionals welcome; "
            "any food preference (veg/non-veg); no smoking/drinking; cleanliness preferred."
        ),
        "house_rules": [
            "Females only · 4 vacancies (Double sharing room · Available from 1st Jan'27)",
            "Rent ₹14,000/person (Double occupancy) · ₹28,000 (Single occupancy)",
            "Security deposit ₹25,250/person (₹1.5L total) · Zero brokerage (No brokerage)",
            "Electricity not included (as per actual meter)",
            "Students & working professionals (any) · Veg & Non-veg both welcome",
            "No smoking or drinking · Cleanliness preferred",
        ],
        "amenities": [
            "ac",
            "fridge",
            "washing-machine",
            "water-purifier",
            "geyser",
            "modular-kitchen",
            "gas-pipeline",
            "wardrobe",
            "bed-mattress",
            "study-table",
        ],
        "is_verified": True,
        "video": "kharghar_sec7_tour.mp4",
        "images": [
            "kharghar_sec7_01_living_dining.webp",
            "kharghar_sec7_02_bedroom_one.webp",
            "kharghar_sec7_03_wardrobe_bedroom.webp",
            "kharghar_sec7_04_washroom_one.webp",
            "kharghar_sec7_05_kitchen_appliances.webp",
            "kharghar_sec7_06_bedroom_two_ac.webp",
            "kharghar_sec7_07_bedroom_two_desk.webp",
            "kharghar_sec7_08_washroom_two.webp",
            "kharghar_sec7_09_terrace_balcony.webp",
            "kharghar_sec7_10_utility_washing_machine.webp",
        ],
    },
    {
        "owner_email": "soniya.owner@bhk.local",
        "owner_phone": "+91 86006 95460",
        "owner_name": "Soniya",
        "owner_gender": UserProfile.Gender.FEMALE,
        "owner_org": "Saptarangi Sector 3 Kharghar",
        "owner_localities": ["kharghar"],
        "owner_bio": "Contact for verified female flatshare at Saptarangi Building, Sector 3, Kharghar.",
        "title": "Sector 3 Kharghar Saptarangi 1 BHK (1 Female Vacancy)",
        "locality_slug": "kharghar",
        "lon": 73.0644,
        "lat": 19.0268,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.ENTIRE_FLAT,
        "bhk_type": Property.BHKType.ONE_BHK,
        "furnishing_status": Property.FurnishingStatus.UNFURNISHED,
        "monthly_rent": 16000,
        "security_deposit": 30000,
        "brokerage_amount": 16000,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 1,
        "total_rooms": 1,
        "current_occupants": 3,
        "max_occupants": 4,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "available_from": date(2027, 1, 1),
        "address_line": "Saptarangi Building, Sector 3, Kharghar, Navi Mumbai",
        "approx": "Saptarangi Building, Sector 3, Kharghar",
        "landmark": "5 mins walk from Kharghar Railway Station, Bharti Vidyapeeth & NIFT College",
        "description": (
            "Urgent female occupancy: looking for 1 female flatmate for an unfurnished 1 BHK flat "
            "at Saptarangi Building, Sector 3, Kharghar (2 in hall, 2 in bedroom · 4 total). "
            "Total rent ₹16,000/month divided by 4 (₹4,000/person) · Deposit ₹7,500/person · "
            "Brokerage ₹4,000/person. Possession from 1st January. Well-ventilated flat with "
            "scenic view in a well-maintained gated society, 5 minutes walking distance from "
            "Kharghar Railway Station, Bharti Vidyapeeth, and NIFT College."
        ),
        "house_rules": [
            "Females only (Urgent female occupancy · 1 flatmate required)",
            "Unfurnished 1 BHK · 2 in hall, 2 in bedroom (divided by 4)",
            "Rent ₹4,000/person (Total ₹16,000) · Deposit ₹7,500 · Brokerage ₹4,000",
            "Possession from 1st January · Gated society with scenic view",
            "5 mins walk to Kharghar Station, Bharti Vidyapeeth & NIFT College",
        ],
        "amenities": [],
        "is_verified": True,
        "video": "kharghar_saptarangi_tour.mp4",
        "images": [
            "kharghar_saptarangi_01_bedroom.webp",
            "kharghar_saptarangi_02_kitchen_view.webp",
            "kharghar_saptarangi_03_kitchen_stove.webp",
            "kharghar_saptarangi_04_washroom.webp",
            "kharghar_saptarangi_05_fridge_corner.webp",
        ],
    },
    {
        "owner_email": "anjali.owner@bhk.local",
        "owner_phone": "+919820011002",
        "owner_name": "Anjali Kulkarni",
        "owner_org": "Kharghar & Vashi Homes",
        "owner_localities": ["kharghar", "vashi", "cbd-belapur"],
        "owner_bio": "Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
        "title": "Sector 3 Kharghar 2 BHK (Hall Single Occupancy · 1 Female Vacancy)",
        "locality_slug": "kharghar",
        "lon": 73.0635,
        "lat": 19.0298,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.PER_ROOM,
        "bhk_type": Property.BHKType.TWO_BHK,
        "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
        "monthly_rent": 8000,
        "security_deposit": 20000,
        "brokerage_amount": 9000,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 1,
        "total_rooms": 2,
        "current_occupants": 2,
        "max_occupants": 3,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "available_from": date(2027, 1, 1),
        "address_line": "Sector 3, Kharghar, Navi Mumbai",
        "approx": "Sector 3, Kharghar",
        "landmark": "Sector 3, Kharghar, Navi Mumbai",
        "description": (
            "Looking for 1 female flatmate for hall single occupancy in a fully furnished 2 BHK "
            "(1.5 BHK layout) flat in Sector 3, Kharghar, Navi Mumbai. Available from 1st January. "
            "Monthly rent ₹8,000/person · Security deposit ₹20,000 · Brokerage ₹9,000. "
            "Includes double-door fridge, washing machine, RO water purifier, geyser, split AC, "
            "sofa, beds with mattresses, wardrobes, modular kitchen with gas stove & piped gas, "
            "and 2 washrooms (Western & Indian). Vegetarian preference · No smoking or drinking · "
            "Clean and tidy roommate expected."
        ),
        "house_rules": [
            "Females only · 1 vacancy (Hall single occupancy · Available from 1st Jan)",
            "Rent ₹8,000/person · Deposit ₹20,000 · Brokerage ₹9,000",
            "Vegetarian flatmate preferred",
            "No smoking or drinking · Clean and tidy roommate expected",
        ],
        "amenities": [
            "ac",
            "fridge",
            "washing-machine",
            "water-purifier",
            "geyser",
            "bed-mattress",
            "wardrobe",
            "sofa",
            "gas-pipeline",
            "modular-kitchen",
        ],
        "is_verified": True,
        "video": "kharghar_sec3_hall_tour.mp4",
        "images": [
            "kharghar_sec3_hall_01_bed.webp",
            "kharghar_sec3_hall_02_sofa.webp",
            "kharghar_sec3_hall_03_fridge.webp",
            "kharghar_sec3_hall_04_kitchen.webp",
            "kharghar_sec3_hall_05_bedroom_ac.webp",
            "kharghar_sec3_hall_06_washroom_western.webp",
            "kharghar_sec3_hall_07_geyser.webp",
        ],
    },
    {
        "owner_email": "sneh.owner@bhk.local",
        "owner_phone": "+91 94078 78408",
        "owner_name": "Sneh",
        "owner_gender": UserProfile.Gender.FEMALE,
        "owner_org": "Sector 3 Kharghar BVCOE Homes",
        "owner_localities": ["kharghar"],
        "owner_bio": "Owner contact for verified female flatshare in front of Bharati Vidyapeeth College of Engineering, Sector 3, Kharghar.",
        "title": "Sector 3 Kharghar 2 BHK (Hall Double Sharing · 2 Female Vacancies)",
        "locality_slug": "kharghar",
        "lon": 73.0638,
        "lat": 19.0312,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.PER_ROOM,
        "bhk_type": Property.BHKType.TWO_BHK,
        "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
        "monthly_rent": 8500,
        "security_deposit": 20000,
        "brokerage_amount": 8500,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 2,
        "total_rooms": 2,
        "current_occupants": 2,
        "max_occupants": 4,
        "preferred_tenant_type": Property.PreferredTenantType.ANY,
        "preferred_gender": Property.PreferredGender.FEMALE,
        "available_from": date(2027, 1, 7),
        "address_line": "In front of Bharati Vidyapeeth College of Engineering, Sector 3, Kharghar, Navi Mumbai",
        "approx": "Sector 3, Kharghar (In front of Bharati Vidyapeeth College)",
        "landmark": "In front of Bharati Vidyapeeth College of Engineering, Sector 3, Kharghar",
        "description": (
            "Looking for 2 female flatmates for hall double sharing in a 2 BHK flat right in front of "
            "Bharati Vidyapeeth College of Engineering, Sector 3, Kharghar. Available from January 7. "
            "Monthly rent ₹8,500/person · Security deposit ₹20,000 · Brokerage ₹8,500 · Maintenance & "
            "electricity extra. Includes beds with mattresses, wardrobes, double-door fridge, washing "
            "machine, RO water purifier, geyser, modular kitchen with gas stove & piped gas, balcony, "
            "and building lift. Both students & working professionals welcome; veg & non-veg both OK; "
            "smoking/drinking not allowed and cleanliness expected."
        ),
        "house_rules": [
            "Females only · 2 vacancies (Hall double sharing · Available from January 7)",
            "Rent ₹8,500/person · Deposit ₹20,000 · Brokerage ₹8,500 · Maintenance & electricity extra",
            "Students & working professionals (both) · Veg & Non-veg both allowed",
            "Smoking & drinking not allowed · Cleanliness expected",
        ],
        "amenities": [
            "lift",
            "fridge",
            "washing-machine",
            "water-purifier",
            "geyser",
            "bed-mattress",
            "wardrobe",
            "gas-pipeline",
            "modular-kitchen",
        ],
        "is_verified": True,
        "video": "kharghar_sec3_sneh_tour.mp4",
        "images": [
            "kharghar_sec3_sneh_01_hall.webp",
            "kharghar_sec3_sneh_02_hall_wardrobe.webp",
            "kharghar_sec3_sneh_03_bed.webp",
            "kharghar_sec3_sneh_04_cupboard.webp",
            "kharghar_sec3_sneh_05_corridor_washer.webp",
            "kharghar_sec3_sneh_06_kitchen_stove.webp",
            "kharghar_sec3_sneh_07_fridge.webp",
            "kharghar_sec3_sneh_08_balcony.webp",
            "kharghar_sec3_sneh_09_balcony_view.webp",
        ],
    },
    {
        "owner_email": "saish.owner@bhk.local",
        "owner_phone": "+91 90229 17574",
        "owner_name": "Saish",
        "owner_gender": UserProfile.Gender.MALE,
        "owner_org": "Sector 35 Kharghar Homes",
        "owner_localities": ["kharghar"],
        "owner_bio": "Owner contact for verified male flatshare in Sector 35, Kharghar.",
        "title": "Sector 35 Kharghar 2 BHK (2 Private Rooms · Males Only)",
        "locality_slug": "kharghar",
        "lon": 73.0680,
        "lat": 19.0670,
        "property_type": Property.PropertyType.APARTMENT,
        "rent_basis": Property.RentBasis.PER_ROOM,
        "bhk_type": Property.BHKType.TWO_BHK,
        "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
        "monthly_rent": 14000,
        "security_deposit": 30000,
        "brokerage_amount": 0,
        "maintenance_monthly": 0,
        "electricity_arrangement": Property.ElectricityArrangement.ACTUAL_METER,
        "electricity_monthly_estimate": 0,
        "wifi_monthly_estimate": 0,
        "estimated_moving_cost": 0,
        "available_rooms": 2,
        "total_rooms": 2,
        "current_occupants": 0,
        "max_occupants": 2,
        "preferred_tenant_type": Property.PreferredTenantType.STUDENTS,
        "preferred_gender": Property.PreferredGender.MALE,
        "address_line": "Sector 35, Kharghar, Navi Mumbai",
        "approx": "Sector 35, Kharghar",
        "landmark": "Sector 35, Kharghar, Navi Mumbai",
        "description": (
            "Looking for 2 male flatmates (students preferred) for 2 private rooms in a 2 BHK flat "
            "in Sector 35, Kharghar, Navi Mumbai. Available immediately. Monthly rent ₹14,000 per room · "
            "Security deposit ₹30,000. Non-veg food allowed; no drinking or smoking. "
            "Photos/video walkthrough not uploaded yet — contact on the listed number for details or a visit."
        ),
        "house_rules": [
            "Males preferred · Students preferred · 2 private room vacancies",
            "Available immediately · Rent ₹14,000/room · Deposit ₹30,000",
            "Non-veg allowed · No drinking or smoking",
        ],
        "amenities": [],
        "is_verified": True,
        "images": [],
    },
]


def attach_demo_images(prop: Property, filenames: list[str]) -> None:
    """Attach demo/curated images to a property only if it has none yet."""
    if prop.images.exists():
        return
    for idx, fname in enumerate(filenames):
        src = DEMO_ASSETS_DIR / fname
        if not src.exists():
            continue
        PropertyImage.objects.create(
            property=prop,
            image=ContentFile(src.read_bytes(), name=f"{prop.id}-{idx}-{fname}"),
            caption=prop.title,
            display_order=idx,
            is_primary=(idx == 0),
        )


def attach_property_video(prop: Property, filename: str | None) -> None:
    """Attach walkthrough video to a property only if it has none yet."""
    if not filename or prop.video:
        return
    src = DEMO_ASSETS_DIR / filename
    if not src.exists():
        return
    prop.video.save(f"{prop.id}-{filename}", ContentFile(src.read_bytes()), save=True)


def _get_or_create_listing_owner(spec: dict) -> User:
    user, created = User.objects.get_or_create(
        email=spec["owner_email"],
        defaults={
            "phone_number": spec["owner_phone"],
            "phone_verified": True,
            "role": User.Role.OWNER,
            "is_active": True,
        },
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
        UserProfile.objects.get_or_create(
            user=user,
            defaults={
                "full_name": spec["owner_name"],
                "gender": spec.get("owner_gender", UserProfile.Gender.FEMALE),
                "occupation": spec.get("owner_occupation", UserProfile.Occupation.WORKING_PROFESSIONAL),
                "organization_name": spec["owner_org"],
                "preferred_localities": spec["owner_localities"],
                "bio": spec["owner_bio"],
                "is_verified": True,
            },
        )
    return user


def remove_legacy_fake_listings() -> int:
    """Remove legacy AI/demo property rows while keeping verified and user-submitted listings intact."""
    legacy_qs = Property.objects.filter(title__in=LEGACY_FAKE_LISTING_TITLES).prefetch_related("images")
    removed = 0
    for prop in legacy_qs:
        for img in prop.images.all():
            if img.image:
                try:
                    img.image.delete(save=False)
                except Exception:
                    pass
        if prop.video:
            try:
                prop.video.delete(save=False)
            except Exception:
                pass
        prop.delete()
        removed += 1
    return removed


def seed_verified_listings(*, update_existing: bool = False) -> list[Property]:
    """Ensure onboarded real verified listings exist without overwriting live edits."""
    remove_legacy_fake_listings()
    localities = {loc.slug: loc for loc in Locality.objects.all()}
    amenities = {am.slug: am for am in PropertyAmenity.objects.all()}
    seeded: list[Property] = []

    for spec in VERIFIED_LISTING_SPECS:
        owner = _get_or_create_listing_owner(spec)
        loc = localities[spec["locality_slug"]]
        defaults = {
            "description": spec["description"],
            "property_type": spec["property_type"],
            "rent_basis": spec["rent_basis"],
            "bhk_type": spec["bhk_type"],
            "furnishing_status": spec["furnishing_status"],
            "monthly_rent": spec["monthly_rent"],
            "security_deposit": spec["security_deposit"],
            "brokerage_amount": spec["brokerage_amount"],
            "maintenance_monthly": spec["maintenance_monthly"],
            "electricity_arrangement": spec.get(
                "electricity_arrangement", Property.ElectricityArrangement.ACTUAL_METER
            ),
            "electricity_monthly_estimate": spec["electricity_monthly_estimate"],
            "wifi_monthly_estimate": spec["wifi_monthly_estimate"],
            "estimated_moving_cost": spec["estimated_moving_cost"],
            "available_rooms": spec["available_rooms"],
            "total_rooms": spec["total_rooms"],
            "current_occupants": spec["current_occupants"],
            "max_occupants": spec["max_occupants"],
            "preferred_tenant_type": spec["preferred_tenant_type"],
            "preferred_gender": spec["preferred_gender"],
            "house_rules": spec["house_rules"],
            "locality": loc,
            "address_line": spec["address_line"],
            "approximate_location_label": spec["approx"],
            "nearby_landmark": spec["landmark"],
            "location": Point(spec["lon"], spec["lat"], srid=4326),
            "availability_status": Property.AvailabilityStatus.ACTIVE,
            "is_verified": spec["is_verified"],
            "available_from": spec.get("available_from") or timezone.localdate(),
            "last_confirmed_at": timezone.now() + timedelta(minutes=10),
            "expires_at": timezone.now() + timedelta(days=30),
        }

        if update_existing:
            prop, _ = Property.objects.update_or_create(
                owner=owner,
                title=spec["title"],
                defaults=defaults,
            )
            prop.amenities.set([amenities[slug] for slug in spec["amenities"] if slug in amenities])
        else:
            prop, created = Property.objects.get_or_create(
                owner=owner,
                title=spec["title"],
                defaults=defaults,
            )
            if created:
                prop.amenities.set([amenities[slug] for slug in spec["amenities"] if slug in amenities])

        attach_demo_images(prop, spec["images"])
        attach_property_video(prop, spec.get("video"))
        seeded.append(prop)

    return seeded


class Command(BaseCommand):
    help = "Seed onboarded verified real listings idempotently on production/local startup."

    def handle(self, *args, **options) -> None:
        call_command("seed_reference_data")
        seeded = seed_verified_listings(update_existing=False)
        self.stdout.write(self.style.SUCCESS(f"Ensured {len(seeded)} verified real listing(s)."))
