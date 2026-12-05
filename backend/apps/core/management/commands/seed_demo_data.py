from datetime import timedelta
from pathlib import Path

from django.contrib.gis.geos import Point
from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User, UserProfile
from apps.ai_hunter.models import AISearchQuery
from apps.compatibility.models import LifestylePreference
from apps.flatmates.models import FlatmateInterest, FlatmateMatch
from apps.groups.models import FlatGroup, FlatGroupMember
from apps.messaging.models import Conversation, ConversationParticipant, Message
from apps.moderation.models import ListingVerification, PageVisitEvent, Report
from apps.notifications.models import Notification
from apps.properties.models import (
    Locality,
    Property,
    PropertyAmenity,
    PropertyEnquiry,
    PropertyImage,
)

DEMO_PASSWORD = "bhkdemo123"
DEMO_ASSETS_DIR = Path(__file__).resolve().parents[2] / "demo_assets"


class Command(BaseCommand):
    help = "Seed realistic Navi Mumbai demo users, verified properties, flatmate matches, and chats."

    def handle(self, *args, **options) -> None:
        call_command("seed_reference_data")

        localities = {loc.slug: loc for loc in Locality.objects.all()}
        amenities = {am.slug: am for am in PropertyAmenity.objects.all()}

        # 1. Create Demo Users (Admin, Owners, Seekers)
        self._upsert_user(
            email="admin@bhk.local",
            phone="+919820000001",
            role=User.Role.ADMIN,
            full_name="BHK Moderation Admin",
            occupation=UserProfile.Occupation.OTHER,
            org="BHK Trust & Safety",
            localities=["nerul", "vashi"],
            bio="Reviews property verification requests and keeps Navi Mumbai listings fresh.",
            is_staff=True,
            is_superuser=True,
            verified=True,
        )

        owner_vikram = self._upsert_user(
            email="vikram.owner@bhk.local",
            phone="+919820011001",
            role=User.Role.OWNER,
            gender=UserProfile.Gender.MALE,
            full_name="Vikram Deshmukh",
            occupation=UserProfile.Occupation.WORKING_PROFESSIONAL,
            org="Nerul Residential Owners",
            localities=["nerul", "seawoods"],
            bio="Direct homeowner with verified family and student-friendly flats in Nerul & Seawoods.",
            verified=True,
        )
        owner_anjali = self._upsert_user(
            email="anjali.owner@bhk.local",
            phone="+919820011002",
            role=User.Role.OWNER,
            gender=UserProfile.Gender.FEMALE,
            full_name="Anjali Kulkarni",
            occupation=UserProfile.Occupation.WORKING_PROFESSIONAL,
            org="Kharghar & Vashi Homes",
            localities=["kharghar", "vashi", "cbd-belapur"],
            bio="Zero-brokerage landlord managing airy apartments near Kharghar and Vashi stations.",
            verified=True,
        )

        aarav = self._upsert_user(
            email="aarav@bhk.local",
            phone="+919820022001",
            role=User.Role.SEEKER,
            gender=UserProfile.Gender.MALE,
            full_name="Aarav Mehta",
            age=21,
            occupation=UserProfile.Occupation.STUDENT,
            org="Terna Engineering College",
            localities=["nerul", "seawoods"],
            bmin=8000,
            bmax=13000,
            bio="Final-year CS student looking for a quiet 2BHK in Nerul or Seawoods with 1 tidy flatmate.",
            verified=True,
        )
        priya = self._upsert_user(
            email="priya@bhk.local",
            phone="+919820022002",
            role=User.Role.SEEKER,
            gender=UserProfile.Gender.FEMALE,
            full_name="Priya Nair",
            age=23,
            occupation=UserProfile.Occupation.WORKING_PROFESSIONAL,
            org="Seawoods Design Studio",
            localities=["seawoods", "nerul", "cbd-belapur"],
            bmin=9000,
            bmax=15000,
            bio="Product designer working hybrid near Seawoods Grand Central. Clean kitchen & calm evenings.",
            verified=True,
        )
        rohan = self._upsert_user(
            email="rohan@bhk.local",
            phone="+919820022003",
            role=User.Role.SEEKER,
            gender=UserProfile.Gender.MALE,
            full_name="Rohan Joshi",
            age=24,
            occupation=UserProfile.Occupation.WORKING_PROFESSIONAL,
            org="Mindspace Airoli / Vashi",
            localities=["vashi", "sanpada", "nerul"],
            bmin=10000,
            bmax=16000,
            bio="Backend engineer commuting on Harbour Line. Non-smoker, early riser, prefers cooking at home.",
        )
        meera = self._upsert_user(
            email="meera@bhk.local",
            phone="+919820022004",
            role=User.Role.SEEKER,
            gender=UserProfile.Gender.FEMALE,
            full_name="Meera Iyer",
            age=20,
            occupation=UserProfile.Occupation.STUDENT,
            org="D.Y. Patil University",
            localities=["nerul", "juinagar", "seawoods"],
            bmin=7500,
            bmax=12000,
            bio="Medical student in Nerul looking for a clean, sunlit private room close to campus.",
        )
        kabir = self._upsert_user(
            email="kabir@bhk.local",
            phone="+919820022005",
            role=User.Role.SEEKER,
            gender=UserProfile.Gender.MALE,
            full_name="Kabir Sharma",
            age=25,
            occupation=UserProfile.Occupation.WORKING_PROFESSIONAL,
            org="NIFT & Belapur Tech Park",
            localities=["kharghar", "cbd-belapur"],
            bmin=8500,
            bmax=14000,
            bio="Analyst based in CBD Belapur. Easy-going flatmate, weekend badminton, keeps common areas neat.",
        )

        # 2. Seed Lifestyle Preferences for Compatibility Scoring
        self._upsert_lifestyle(
            aarav,
            sleep_schedule=LifestylePreference.SleepSchedule.MODERATE,
            wake_schedule=LifestylePreference.WakeSchedule.MODERATE,
            cleanliness_level=4,
            food_preference=LifestylePreference.FoodPreference.VEG,
            kitchen_veg_only=True,
            smoking=LifestylePreference.SmokingPreference.NEVER,
            drinking=LifestylePreference.DrinkingPreference.NEVER,
            social_lifestyle=LifestylePreference.SocialLifestyle.BALANCED,
            guests_policy=LifestylePreference.GuestsPolicy.RARE_DAYTIME,
            work_study_schedule=LifestylePreference.WorkStudySchedule.DAY_SHIFT,
            noise_tolerance=2,
            privacy_preference=4,
            ac_usage=LifestylePreference.ACUsage.NIGHT_ONLY,
            sharing_expectation=LifestylePreference.SharingExpectation.PRIVATE_ROOM,
        )
        self._upsert_lifestyle(
            priya,
            sleep_schedule=LifestylePreference.SleepSchedule.MODERATE,
            wake_schedule=LifestylePreference.WakeSchedule.EARLY_RISER,
            cleanliness_level=5,
            food_preference=LifestylePreference.FoodPreference.VEG,
            kitchen_veg_only=True,
            smoking=LifestylePreference.SmokingPreference.NEVER,
            drinking=LifestylePreference.DrinkingPreference.OCCASIONALLY,
            social_lifestyle=LifestylePreference.SocialLifestyle.BALANCED,
            guests_policy=LifestylePreference.GuestsPolicy.RARE_DAYTIME,
            work_study_schedule=LifestylePreference.WorkStudySchedule.WFH_HYBRID,
            noise_tolerance=2,
            privacy_preference=4,
            ac_usage=LifestylePreference.ACUsage.NIGHT_ONLY,
            sharing_expectation=LifestylePreference.SharingExpectation.PRIVATE_ROOM,
        )
        self._upsert_lifestyle(
            rohan,
            sleep_schedule=LifestylePreference.SleepSchedule.EARLY_SLEEPER,
            wake_schedule=LifestylePreference.WakeSchedule.EARLY_RISER,
            cleanliness_level=4,
            food_preference=LifestylePreference.FoodPreference.EGGETARIAN,
            kitchen_veg_only=False,
            smoking=LifestylePreference.SmokingPreference.NEVER,
            drinking=LifestylePreference.DrinkingPreference.NEVER,
            social_lifestyle=LifestylePreference.SocialLifestyle.INTROVERT,
            guests_policy=LifestylePreference.GuestsPolicy.OCCASIONAL,
            work_study_schedule=LifestylePreference.WorkStudySchedule.DAY_SHIFT,
            noise_tolerance=2,
            privacy_preference=4,
            ac_usage=LifestylePreference.ACUsage.MODERATE,
            sharing_expectation=LifestylePreference.SharingExpectation.PRIVATE_ROOM,
        )
        self._upsert_lifestyle(
            meera,
            sleep_schedule=LifestylePreference.SleepSchedule.MODERATE,
            wake_schedule=LifestylePreference.WakeSchedule.EARLY_RISER,
            cleanliness_level=5,
            food_preference=LifestylePreference.FoodPreference.VEG,
            kitchen_veg_only=True,
            smoking=LifestylePreference.SmokingPreference.NEVER,
            drinking=LifestylePreference.DrinkingPreference.NEVER,
            social_lifestyle=LifestylePreference.SocialLifestyle.BALANCED,
            guests_policy=LifestylePreference.GuestsPolicy.NO_GUESTS,
            work_study_schedule=LifestylePreference.WorkStudySchedule.DAY_SHIFT,
            noise_tolerance=1,
            privacy_preference=5,
            ac_usage=LifestylePreference.ACUsage.NIGHT_ONLY,
            sharing_expectation=LifestylePreference.SharingExpectation.PRIVATE_ROOM,
        )
        self._upsert_lifestyle(
            kabir,
            sleep_schedule=LifestylePreference.SleepSchedule.NIGHT_OWL,
            wake_schedule=LifestylePreference.WakeSchedule.LATE_RISER,
            cleanliness_level=3,
            food_preference=LifestylePreference.FoodPreference.NON_VEG,
            kitchen_veg_only=False,
            smoking=LifestylePreference.SmokingPreference.OUTSIDE_ONLY,
            drinking=LifestylePreference.DrinkingPreference.OCCASIONALLY,
            social_lifestyle=LifestylePreference.SocialLifestyle.EXTROVERT,
            guests_policy=LifestylePreference.GuestsPolicy.OCCASIONAL,
            work_study_schedule=LifestylePreference.WorkStudySchedule.WFH_HYBRID,
            noise_tolerance=4,
            privacy_preference=3,
            ac_usage=LifestylePreference.ACUsage.HEAVY,
            sharing_expectation=LifestylePreference.SharingExpectation.FLEXIBLE,
        )

        # Additional 14 realistic demo flatmates across Navi Mumbai for Matches discovery
        extra_seekers = [
            {
                "email": "ananya@bhk.local",
                "phone": "+919820022006",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Ananya Deshpande",
                "age": 22,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "NMIMS Navi Mumbai (Kharghar)",
                "localities": ["kharghar", "cbd-belapur", "seawoods"],
                "bmin": 8500,
                "bmax": 13500,
                "bio": "MBA student who loves clean shared spaces, filter coffee, and quiet weekday study evenings.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "vihaan@bhk.local",
                "phone": "+919820022007",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Vihaan Kulkarni",
                "age": 23,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "Jio Reliance Corporate Park",
                "localities": ["vashi", "sanpada", "juinagar"],
                "bmin": 10000,
                "bmax": 15000,
                "bio": "Cloud engineer working hybrid in Ghansoli/Vashi. Early gym routine, cooks dinner at home.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.EARLY_SLEEPER,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.NON_VEG,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.OCCASIONALLY,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.OCCASIONAL,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.WFH_HYBRID,
                    "noise_tolerance": 3,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "ishita@bhk.local",
                "phone": "+919820022008",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Ishita Chatterjee",
                "age": 21,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "SIES Graduate School of Technology",
                "localities": ["nerul", "seawoods"],
                "bmin": 7500,
                "bmax": 11500,
                "bio": "Final-year IT student at SIES Nerul. Neat desk, loves reading, zero smoking indoors.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.MODERATE,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.EGGETARIAN,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.INTROVERT,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 5,
                    "ac_usage": LifestylePreference.ACUsage.MODERATE,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "arjun.rao@bhk.local",
                "phone": "+919820022009",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Arjun Rao",
                "age": 25,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "L&T Seawoods Grand Central",
                "localities": ["seawoods", "nerul", "cbd-belapur"],
                "bmin": 11000,
                "bmax": 17000,
                "bio": "Product manager near Seawoods station. Easygoing, tidy kitchen habits, weekend cyclist.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.OCCASIONALLY,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.OCCASIONAL,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 3,
                    "privacy_preference": 3,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "diya@bhk.local",
                "phone": "+919820022010",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Diya Menon",
                "age": 22,
                "occupation": UserProfile.Occupation.FREELANCER,
                "org": "Independent UI/UX Designer",
                "localities": ["vashi", "seawoods", "nerul"],
                "bmin": 9500,
                "bmax": 14500,
                "bio": "Freelance designer working remote from Navi Mumbai. Respects quiet work blocks and clean bathrooms.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.NIGHT_OWL,
                    "wake_schedule": LifestylePreference.WakeSchedule.MODERATE,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.VEGAN,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.FLEXIBLE,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.MODERATE,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "siddharth.n@bhk.local",
                "phone": "+919820022011",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Siddharth Nair",
                "age": 21,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "Terna Engineering College",
                "localities": ["nerul", "juinagar", "sanpada"],
                "bmin": 7000,
                "bmax": 11000,
                "bio": "3rd year Mechanical engineering at Terna. Plays cricket on Sundays, chill and organized flatmate.",
                "verified": False,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.MODERATE,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.NON_VEG,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.EXTROVERT,
                    "guests_policy": LifestylePreference.GuestsPolicy.OCCASIONAL,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 3,
                    "privacy_preference": 3,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.SHARED_ROOM,
                },
            },
            {
                "email": "kavya@bhk.local",
                "phone": "+919820022012",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Kavya Joshi",
                "age": 24,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "HDFC FinTech Belapur",
                "localities": ["cbd-belapur", "seawoods", "kharghar"],
                "bmin": 9000,
                "bmax": 14000,
                "bio": "Data analyst based in CBD Belapur. Enjoys cooking North Indian meals and keeping common areas spotless.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.EARLY_SLEEPER,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.NO_GUESTS,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "pranav@bhk.local",
                "phone": "+919820022013",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Pranav Patil",
                "age": 26,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "TCS Olympus / Vashi Hub",
                "localities": ["vashi", "sanpada", "nerul"],
                "bmin": 10000,
                "bmax": 16000,
                "bio": "Full-stack developer splitting week between home & office. Prefers clean 2BHK near station.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.MODERATE,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.EGGETARIAN,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.OCCASIONALLY,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.OCCASIONAL,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.WFH_HYBRID,
                    "noise_tolerance": 3,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.MODERATE,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "sneha.k@bhk.local",
                "phone": "+919820022014",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Sneha Kamble",
                "age": 22,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "D.Y. Patil Dental College",
                "localities": ["nerul", "juinagar"],
                "bmin": 8000,
                "bmax": 12500,
                "bio": "Dental intern at DY Patil Nerul. Early clinic mornings, respectful of shared schedules and quiet nights.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.EARLY_SLEEPER,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.INTROVERT,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 1,
                    "privacy_preference": 5,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "devansh@bhk.local",
                "phone": "+919820022015",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Devansh Kapoor",
                "age": 23,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "NIFT Kharghar",
                "localities": ["kharghar", "seawoods"],
                "bmin": 8500,
                "bmax": 13000,
                "bio": "Fashion tech student at NIFT Kharghar. Creative, friendly, keeps art supplies neatly in my own room.",
                "verified": False,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.NIGHT_OWL,
                    "wake_schedule": LifestylePreference.WakeSchedule.LATE_RISER,
                    "cleanliness_level": 3,
                    "food_preference": LifestylePreference.FoodPreference.NON_VEG,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.OUTSIDE_ONLY,
                    "drinking": LifestylePreference.DrinkingPreference.OCCASIONALLY,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.EXTROVERT,
                    "guests_policy": LifestylePreference.GuestsPolicy.FREQUENT,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.FLEXIBLE,
                    "noise_tolerance": 4,
                    "privacy_preference": 2,
                    "ac_usage": LifestylePreference.ACUsage.MODERATE,
                    "sharing_expectation": LifestylePreference.SharingExpectation.FLEXIBLE,
                },
            },
            {
                "email": "riya.sharma@bhk.local",
                "phone": "+919820022016",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Riya Sharma",
                "age": 24,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "Accenture Airoli / Vashi",
                "localities": ["sanpada", "vashi", "nerul"],
                "bmin": 9500,
                "bmax": 14500,
                "bio": "QA automation lead taking local train from Sanpada. Neat freak in the kitchen, weekend movie buff.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.WFH_HYBRID,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "aditya.verma@bhk.local",
                "phone": "+919820022017",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Aditya Verma",
                "age": 25,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "ICICI Tech Hub Belapur",
                "localities": ["cbd-belapur", "kharghar", "nerul"],
                "bmin": 10000,
                "bmax": 15000,
                "bio": "Payments systems engineer in Belapur. Non-smoker, disciplined weekdays, cooks healthy meals.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.EGGETARIAN,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.OCCASIONAL,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
            {
                "email": "tanvi@bhk.local",
                "phone": "+919820022018",
                "gender": UserProfile.Gender.FEMALE,
                "full_name": "Tanvi Gokhale",
                "age": 20,
                "occupation": UserProfile.Occupation.STUDENT,
                "org": "RAIT / DY Patil Nerul",
                "localities": ["nerul", "seawoods", "juinagar"],
                "bmin": 7500,
                "bmax": 11500,
                "bio": "2nd-year CS undergrad at RAIT Nerul. Looking for a clean 2BHK or 3BHK flatshare near Nerul West.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.MODERATE,
                    "wake_schedule": LifestylePreference.WakeSchedule.MODERATE,
                    "cleanliness_level": 4,
                    "food_preference": LifestylePreference.FoodPreference.VEG,
                    "kitchen_veg_only": True,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.NEVER,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.FLEXIBLE,
                },
            },
            {
                "email": "omkar@bhk.local",
                "phone": "+919820022019",
                "gender": UserProfile.Gender.MALE,
                "full_name": "Omkar Salunkhe",
                "age": 24,
                "occupation": UserProfile.Occupation.WORKING_PROFESSIONAL,
                "org": "Seawoods Consulting",
                "localities": ["seawoods", "nerul", "vashi"],
                "bmin": 9500,
                "bmax": 14000,
                "bio": "Management consultant working around Seawoods. Organized, calm lifestyle, transparent bill splits.",
                "verified": True,
                "life": {
                    "sleep_schedule": LifestylePreference.SleepSchedule.EARLY_SLEEPER,
                    "wake_schedule": LifestylePreference.WakeSchedule.EARLY_RISER,
                    "cleanliness_level": 5,
                    "food_preference": LifestylePreference.FoodPreference.NON_VEG,
                    "kitchen_veg_only": False,
                    "smoking": LifestylePreference.SmokingPreference.NEVER,
                    "drinking": LifestylePreference.DrinkingPreference.OCCASIONALLY,
                    "social_lifestyle": LifestylePreference.SocialLifestyle.BALANCED,
                    "guests_policy": LifestylePreference.GuestsPolicy.RARE_DAYTIME,
                    "work_study_schedule": LifestylePreference.WorkStudySchedule.DAY_SHIFT,
                    "noise_tolerance": 2,
                    "privacy_preference": 4,
                    "ac_usage": LifestylePreference.ACUsage.NIGHT_ONLY,
                    "sharing_expectation": LifestylePreference.SharingExpectation.PRIVATE_ROOM,
                },
            },
        ]

        for spec in extra_seekers:
            seeker_user = self._upsert_user(
                email=spec["email"],
                phone=spec["phone"],
                role=User.Role.SEEKER,
                gender=spec["gender"],
                full_name=spec["full_name"],
                age=spec["age"],
                occupation=spec["occupation"],
                org=spec["org"],
                localities=spec["localities"],
                bmin=spec["bmin"],
                bmax=spec["bmax"],
                bio=spec["bio"],
                verified=spec["verified"],
            )
            self._upsert_lifestyle(seeker_user, **spec["life"])

        # 3. Seed Navi Mumbai Properties
        demo_properties = [
            {
                "owner": owner_vikram,
                "title": "Palm Grove 2BHK, Sector 15 Nerul",
                "locality_slug": "nerul",
                "lon": 73.0155,
                "lat": 19.0352,
                "bhk_type": Property.BHKType.TWO_BHK,
                "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
                "monthly_rent": 20000,
                "security_deposit": 50000,
                "maintenance_monthly": 1600,
                "electricity_monthly_estimate": 1400,
                "wifi_monthly_estimate": 800,
                "estimated_moving_cost": 2500,
                "available_rooms": 2,
                "total_rooms": 2,
                "max_occupants": 2,
                "preferred_tenant_type": Property.PreferredTenantType.STUDENTS,
                "address_line": "Flat 402, Palm Grove CHS, Sector 15, Nerul",
                "approx": "Sector 15, Nerul",
                "landmark": "0.7 km from Terna College & Nerul Station",
                "description": "Sunlit east-facing 2BHK with two wardrobes, study desks, RO purifier, and full modular kitchen.",
                "house_rules": ["No smoking indoors", "Quiet study hours after 11 PM", "Direct owner - zero brokerage"],
                "amenities": ["wifi", "ac", "washing-machine", "fridge", "water-purifier", "modular-kitchen", "study-table"],
                "is_verified": True,
                "images": ["apt_living.jpg", "apt_bedroom.jpg", "apt_building.jpg"],
            },
            {
                "owner": owner_vikram,
                "title": "Seawoods Estates Breeze 2BHK",
                "locality_slug": "seawoods",
                "lon": 73.0192,
                "lat": 19.0206,
                "bhk_type": Property.BHKType.TWO_BHK,
                "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
                "monthly_rent": 24000,
                "security_deposit": 60000,
                "maintenance_monthly": 2000,
                "electricity_monthly_estimate": 1600,
                "wifi_monthly_estimate": 900,
                "estimated_moving_cost": 3000,
                "available_rooms": 1,
                "total_rooms": 2,
                "current_occupants": 1,
                "max_occupants": 2,
                "preferred_tenant_type": Property.PreferredTenantType.WORKING_PROFESSIONALS,
                "address_line": "B-704, NRI Seawoods Estates, Sector 54",
                "approx": "Sector 54, Seawoods",
                "landmark": "5 min walk from Seawoods Grand Central Mall",
                "description": "Gated lakeside complex with jogging track, 24x7 security, and spacious balcony overlooking palms.",
                "house_rules": ["Visitors allowed till 10 PM", "Society gate pass required"],
                "amenities": ["wifi", "lift", "security-cctv", "power-backup", "24x7-water", "parking", "wardrobe"],
                "is_verified": True,
                "images": ["apt_building.jpg", "apt_kitchen.jpg"],
            },
            {
                "owner": owner_anjali,
                "title": "Hiranandani Meadow Studio 1BHK, Kharghar",
                "locality_slug": "kharghar",
                "lon": 73.0685,
                "lat": 19.0462,
                "bhk_type": Property.BHKType.ONE_BHK,
                "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
                "monthly_rent": 16500,
                "security_deposit": 40000,
                "maintenance_monthly": 1200,
                "electricity_monthly_estimate": 1100,
                "wifi_monthly_estimate": 700,
                "estimated_moving_cost": 2000,
                "available_rooms": 1,
                "total_rooms": 1,
                "max_occupants": 2,
                "preferred_tenant_type": Property.PreferredTenantType.ANY,
                "address_line": "301, Meadow Heights, Sector 12, Kharghar",
                "approx": "Sector 12, Kharghar",
                "landmark": "0.9 km from Kharghar Metro & NIFT",
                "description": "Ready-to-move 1BHK ideal for students or solo professionals with fridge, washing machine, and split AC.",
                "house_rules": ["No loud music after 10:30 PM", "Bachelor friendly"],
                "amenities": ["wifi", "ac", "fridge", "washing-machine", "geyser", "bed-mattress", "lift"],
                "is_verified": True,
                "images": ["apt_bedroom.jpg", "apt_kitchen.jpg"],
            },
            {
                "owner": owner_anjali,
                "title": "Bayview Green 3BHK Flatshare, Vashi Sector 17",
                "locality_slug": "vashi",
                "lon": 72.9998,
                "lat": 19.0752,
                "bhk_type": Property.BHKType.THREE_BHK,
                "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
                "monthly_rent": 33000,
                "security_deposit": 75000,
                "maintenance_monthly": 2400,
                "electricity_monthly_estimate": 2100,
                "wifi_monthly_estimate": 1000,
                "estimated_moving_cost": 3000,
                "available_rooms": 3,
                "total_rooms": 3,
                "max_occupants": 3,
                "preferred_tenant_type": Property.PreferredTenantType.WORKING_PROFESSIONALS,
                "address_line": "903, Bayview Arcade, Sector 17, Vashi",
                "approx": "Sector 17, Vashi",
                "landmark": "400 m from Vashi Plaza & Railway Station",
                "description": "Large cross-ventilated 3BHK ideal for a 3-person group pooling rent near Vashi station.",
                "house_rules": ["No smoking in bedrooms", "Clean common kitchen policy"],
                "amenities": ["wifi", "ac", "washing-machine", "fridge", "modular-kitchen", "lift", "security-cctv"],
                "is_verified": True,
                "images": ["apt_kitchen.jpg", "apt_living.jpg"],
            },
            {
                "owner": owner_anjali,
                "title": "Hill Crest Cozy 1RK near Belapur CBD",
                "locality_slug": "cbd-belapur",
                "lon": 73.0372,
                "lat": 19.0195,
                "bhk_type": Property.BHKType.ONE_RK,
                "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
                "monthly_rent": 9800,
                "security_deposit": 25000,
                "maintenance_monthly": 800,
                "electricity_monthly_estimate": 800,
                "wifi_monthly_estimate": 600,
                "estimated_moving_cost": 1500,
                "available_rooms": 1,
                "total_rooms": 1,
                "max_occupants": 1,
                "preferred_tenant_type": Property.PreferredTenantType.STUDENTS,
                "address_line": "104, Hill Crest CHS, Sector 11, CBD Belapur",
                "approx": "Sector 11, CBD Belapur",
                "landmark": "0.5 km from Belapur Railway Station",
                "description": "Pocket-friendly private 1RK with 24x7 water supply, study corner, and geyser.",
                "house_rules": ["Single occupancy preferred", "Quiet building"],
                "amenities": ["24x7-water", "geyser", "study-table", "wardrobe"],
                "is_verified": False,
                "images": ["apt_bedroom.jpg"],
            },
            {
                "owner": owner_vikram,
                "title": "Moraj Residency 2BHK, Sanpada",
                "locality_slug": "sanpada",
                "lon": 73.0124,
                "lat": 19.0631,
                "bhk_type": Property.BHKType.TWO_BHK,
                "furnishing_status": Property.FurnishingStatus.SEMI_FURNISHED,
                "monthly_rent": 19000,
                "security_deposit": 45000,
                "maintenance_monthly": 1500,
                "electricity_monthly_estimate": 1300,
                "wifi_monthly_estimate": 750,
                "estimated_moving_cost": 2000,
                "available_rooms": 2,
                "total_rooms": 2,
                "max_occupants": 2,
                "preferred_tenant_type": Property.PreferredTenantType.ANY,
                "address_line": "502, Moraj Residency, Sector 16, Sanpada",
                "approx": "Sector 16, Sanpada",
                "landmark": "0.6 km from Sanpada Station & Palm Beach Road",
                "description": "Quiet society steps from Palm Beach Road with good natural light and covered parking.",
                "house_rules": ["No pets", "Bills split equally"],
                "amenities": ["wifi", "parking", "lift", "24x7-water", "water-purifier"],
                "is_verified": True,
                "images": ["apt_living.jpg", "apt_building.jpg"],
            },
            {
                "owner": owner_vikram,
                "title": "Juinagar Green Nest 2BHK near DY Patil",
                "locality_slug": "juinagar",
                "lon": 73.0176,
                "lat": 19.0542,
                "bhk_type": Property.BHKType.TWO_BHK,
                "furnishing_status": Property.FurnishingStatus.FULLY_FURNISHED,
                "monthly_rent": 18500,
                "security_deposit": 40000,
                "maintenance_monthly": 1200,
                "electricity_monthly_estimate": 1200,
                "wifi_monthly_estimate": 700,
                "estimated_moving_cost": 2000,
                "available_rooms": 2,
                "total_rooms": 2,
                "max_occupants": 2,
                "preferred_tenant_type": Property.PreferredTenantType.STUDENTS,
                "address_line": "204, Green Nest CHS, Sector 23, Juinagar",
                "approx": "Sector 23, Juinagar",
                "landmark": "1.1 km from D.Y. Patil Campus & Juinagar Station",
                "description": "Student-friendly furnished 2BHK with two single beds, study desks, Wi-Fi router, and kitchen setup.",
                "house_rules": ["Veg kitchen preferred", "Zero brokerage"],
                "amenities": ["wifi", "bed-mattress", "study-table", "fridge", "water-purifier"],
                "is_verified": True,
                "images": ["apt_bedroom.jpg", "apt_living.jpg"],
            },
        ]

        created_props: list[Property] = []
        for spec in demo_properties:
            loc = localities[spec["locality_slug"]]
            prop, _ = Property.objects.update_or_create(
                owner=spec["owner"],
                title=spec["title"],
                defaults={
                    "description": spec["description"],
                    "bhk_type": spec["bhk_type"],
                    "furnishing_status": spec["furnishing_status"],
                    "monthly_rent": spec["monthly_rent"],
                    "security_deposit": spec["security_deposit"],
                    "maintenance_monthly": spec["maintenance_monthly"],
                    "electricity_monthly_estimate": spec["electricity_monthly_estimate"],
                    "wifi_monthly_estimate": spec["wifi_monthly_estimate"],
                    "estimated_moving_cost": spec["estimated_moving_cost"],
                    "available_rooms": spec["available_rooms"],
                    "total_rooms": spec["total_rooms"],
                    "current_occupants": spec.get("current_occupants", 0),
                    "max_occupants": spec["max_occupants"],
                    "preferred_tenant_type": spec["preferred_tenant_type"],
                    "house_rules": spec["house_rules"],
                    "locality": loc,
                    "address_line": spec["address_line"],
                    "approximate_location_label": spec["approx"],
                    "nearby_landmark": spec["landmark"],
                    "location": Point(spec["lon"], spec["lat"], srid=4326),
                    "availability_status": Property.AvailabilityStatus.ACTIVE,
                    "is_verified": spec["is_verified"],
                    "last_confirmed_at": timezone.now(),
                    "expires_at": timezone.now() + timezone.timedelta(days=30),
                },
            )
            prop.amenities.set([amenities[slug] for slug in spec["amenities"] if slug in amenities])
            self._attach_demo_images(prop, spec["images"])
            created_props.append(prop)

        # 4. Seed Same-Gender Flatmate Interests, Mutual Matches, Groups & Chats
        # Clear any legacy cross-gender demo match between aarav (male) & priya (female)
        FlatmateInterest.objects.filter(
            from_user__in=[aarav, priya], to_user__in=[aarav, priya]
        ).delete()
        old_a, old_b = (aarav, priya) if str(aarav.id) < str(priya.id) else (priya, aarav)
        FlatmateMatch.objects.filter(user_a=old_a, user_b=old_b).update(is_active=False)

        FlatmateInterest.objects.get_or_create(
            from_user=kabir,
            to_user=aarav,
            defaults={"status": FlatmateInterest.Status.LIKED, "compatibility_score_snapshot": 83},
        )
        FlatmateInterest.objects.get_or_create(
            from_user=aarav,
            to_user=rohan,
            defaults={"status": FlatmateInterest.Status.ACCEPTED, "compatibility_score_snapshot": 91},
        )
        FlatmateInterest.objects.get_or_create(
            from_user=rohan,
            to_user=aarav,
            defaults={"status": FlatmateInterest.Status.ACCEPTED, "compatibility_score_snapshot": 91},
        )
        u_a, u_b = (aarav, rohan) if str(aarav.id) < str(rohan.id) else (rohan, aarav)
        FlatmateMatch.objects.get_or_create(
            user_a=u_a,
            user_b=u_b,
            defaults={"compatibility_score": 91, "is_active": True},
        )

        # Female-only demo match: Priya <-> Meera
        FlatmateInterest.objects.get_or_create(
            from_user=priya,
            to_user=meera,
            defaults={"status": FlatmateInterest.Status.ACCEPTED, "compatibility_score_snapshot": 92},
        )
        FlatmateInterest.objects.get_or_create(
            from_user=meera,
            to_user=priya,
            defaults={"status": FlatmateInterest.Status.ACCEPTED, "compatibility_score_snapshot": 92},
        )
        f_a, f_b = (priya, meera) if str(priya.id) < str(meera.id) else (meera, priya)
        FlatmateMatch.objects.get_or_create(
            user_a=f_a,
            user_b=f_b,
            defaults={"compatibility_score": 92, "is_active": True},
        )

        # Direct Match Conversation (Aarav <-> Rohan)
        match_conv = Conversation.objects.filter(
            type=Conversation.Type.DIRECT_MATCH, participants__user=aarav
        ).filter(participants__user=rohan).first()
        if not match_conv:
            match_conv = Conversation.objects.create(
                type=Conversation.Type.DIRECT_MATCH, last_message_at=timezone.now()
            )
            ConversationParticipant.objects.create(conversation=match_conv, user=aarav)
            ConversationParticipant.objects.create(conversation=match_conv, user=rohan)
            Message.objects.create(
                conversation=match_conv,
                sender=rohan,
                body="Hey Aarav! Saw we matched at 91% — are you still checking out 2BHKs near Nerul / Seawoods?",
            )
            Message.objects.create(
                conversation=match_conv,
                sender=aarav,
                body="Yes! Palm Grove in Sector 15 Nerul is ₹20,000 total (₹10k each) and zero brokerage. Want to visit Saturday?",
            )

        # Shared Group & Group Chat
        group, _ = FlatGroup.objects.get_or_create(
            name="Nerul 2BHK Study Squad",
            creator=aarav,
            defaults={
                "description": "Looking for a calm 2BHK within walking distance of Terna & Nerul station.",
                "target_localities": ["nerul", "seawoods"],
                "target_bhk": "2bhk",
                "target_size": 2,
                "combined_budget_min": 17000,
                "combined_budget_max": 24000,
                "status": FlatGroup.Status.SEARCHING,
            },
        )
        FlatGroupMember.objects.get_or_create(
            group=group,
            user=aarav,
            defaults={"role": FlatGroupMember.Role.ADMIN, "status": FlatGroupMember.Status.ACTIVE},
        )
        FlatGroupMember.objects.get_or_create(
            group=group,
            user=rohan,
            defaults={"role": FlatGroupMember.Role.MEMBER, "status": FlatGroupMember.Status.ACTIVE},
        )
        group_conv, _ = Conversation.objects.get_or_create(
            group=group,
            defaults={"type": Conversation.Type.GROUP, "last_message_at": timezone.now()},
        )
        ConversationParticipant.objects.get_or_create(conversation=group_conv, user=aarav)
        ConversationParticipant.objects.get_or_create(conversation=group_conv, user=rohan)

        # Pending Verification Request & Enquiry & Sample Notification
        unverified_prop = created_props[4]
        ListingVerification.objects.get_or_create(
            property=unverified_prop,
            requested_by=owner_anjali,
            status=ListingVerification.Status.PENDING,
            defaults={
                "verification_type": ListingVerification.VerificationType.DOCUMENT,
                "evidence_notes": "Society NOC & electricity bill attached for Sector 11 Belapur.",
            },
        )
        PropertyEnquiry.objects.get_or_create(
            property=created_props[0],
            seeker=aarav,
            defaults={
                "message": "Hi Vikram, Priya and I are interested in visiting Palm Grove this Saturday morning.",
                "status": PropertyEnquiry.Status.PENDING,
            },
        )
        Report.objects.get_or_create(
            reporter=rohan,
            target_type=Report.TargetType.PROPERTY,
            target_property=unverified_prop,
            reason="Confirm if 1RK is still open for single working professional",
            defaults={"status": Report.Status.OPEN},
        )
        Notification.objects.get_or_create(
            user=aarav,
            title="New 91% flatmate match!",
            defaults={
                "type": "flatmate_match",
                "body": "You and Priya Nair matched for Nerul & Seawoods.",
            },
        )

        self._seed_demo_analytics(
            seekers=[aarav, priya, rohan],
            owners=[owner_vikram, owner_anjali],
            properties=created_props,
        )

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded demo data! Demo logins (password: bhkdemo123):\n"
                "  Seeker: aarav@bhk.local | priya@bhk.local | rohan@bhk.local\n"
                "  Owner:  vikram.owner@bhk.local | anjali.owner@bhk.local\n"
                "  Admin:  admin@bhk.local\n"
                f"  Properties seeded: {len(created_props)}"
            )
        )

    def _upsert_user(
        self,
        *,
        email: str,
        phone: str,
        role: str,
        full_name: str,
        occupation: str,
        org: str,
        localities: list[str],
        bio: str,
        gender: str = UserProfile.Gender.UNSPECIFIED,
        age: int | None = None,
        bmin: int | None = None,
        bmax: int | None = None,
        is_staff: bool = False,
        is_superuser: bool = False,
        verified: bool = False,
    ) -> User:
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "phone_number": phone,
                "phone_verified": verified,
                "role": role,
                "is_staff": is_staff,
                "is_superuser": is_superuser,
                "is_active": True,
            },
        )
        if created:
            user.set_password(DEMO_PASSWORD)
            user.save()
        UserProfile.objects.update_or_create(
            user=user,
            defaults={
                "full_name": full_name,
                "gender": gender,
                "age": age,
                "occupation": occupation,
                "organization_name": org,
                "preferred_localities": localities,
                "monthly_budget_min": bmin,
                "monthly_budget_max": bmax,
                "bio": bio,
                "is_verified": verified,
            },
        )
        return user

    def _upsert_lifestyle(self, user: User, **kwargs) -> None:
        LifestylePreference.objects.update_or_create(user=user, defaults=kwargs)

    def _attach_demo_images(self, prop: Property, filenames: list[str]) -> None:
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

    def _seed_demo_analytics(
        self,
        *,
        seekers: list[User],
        owners: list[User],
        properties: list[Property],
    ) -> None:
        now = timezone.now()
        if not PageVisitEvent.objects.exists():
            sample_routes = [
                ("/", "Home", "", "desktop", 68),
                ("/flats", "Flats Discovery", "/", "desktop", 142),
                (f"/flats/{properties[0].id}", "Property Detail", "/flats", "mobile", 195),
                ("/matches", "Flatmate Matches", "/", "mobile", 164),
                ("/chats", "Chats & Groups", "/matches", "mobile", 210),
                ("/profile", "Profile & Habits", "/matches", "desktop", 96),
                (f"/flats/{properties[1].id}", "Property Detail", "/flats", "desktop", 118),
                ("/owner", "Owner Studio", "/", "desktop", 155),
            ]
            events = []
            for idx, (path, page_name, ref, device, dur) in enumerate(sample_routes):
                actor = owners[0] if path == "/owner" else seekers[idx % len(seekers)]
                entered = now - timedelta(days=idx % 6, hours=(idx * 3) + 1)
                events.append(
                    PageVisitEvent(
                        user=actor,
                        session_id=f"demo-session-{actor.id.hex[:8]}-{idx % 3}",
                        path=path,
                        page_name=page_name,
                        referrer_path=ref,
                        device_type=device,
                        duration_seconds=dur,
                        entered_at=entered,
                        last_heartbeat_at=entered + timedelta(seconds=dur),
                        exited_at=entered + timedelta(seconds=dur),
                    )
                )
            PageVisitEvent.objects.bulk_create(events)

        if not AISearchQuery.objects.exists():
            AISearchQuery.objects.bulk_create(
                [
                    AISearchQuery(
                        user=seekers[0],
                        raw_query="2BHK near DY Patil Nerul under 18000 with Wi-Fi",
                        extracted_criteria={"localities": ["nerul"], "bhk_type": "2bhk", "max_rent": 18000},
                        result_count=3,
                        used_fallback=False,
                    ),
                    AISearchQuery(
                        user=seekers[1],
                        raw_query="Furnished flat near Seawoods Grand Central under 16000",
                        extracted_criteria={"localities": ["seawoods"], "max_rent": 16000},
                        result_count=2,
                        used_fallback=False,
                    ),
                    AISearchQuery(
                        user=seekers[2],
                        raw_query="Budget 1BHK near Kharghar metro under 12000",
                        extracted_criteria={"localities": ["kharghar"], "bhk_type": "1bhk", "max_rent": 12000},
                        result_count=0,
                        used_fallback=False,
                    ),
                ]
            )
