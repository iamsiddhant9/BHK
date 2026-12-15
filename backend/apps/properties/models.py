from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class Locality(TimeStampedModel):
    """City-extensible geographic locality (initial launch: Navi Mumbai)."""

    city = models.CharField(max_length=80, default="Navi Mumbai", db_index=True)
    state = models.CharField(max_length=80, default="Maharashtra")
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=120)
    center_point = gis_models.PointField(srid=4326, geography=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "Localities"
        constraints = [
            models.UniqueConstraint(fields=["city", "slug"], name="uniq_locality_city_slug")
        ]
        ordering = ["city", "name"]

    def __str__(self) -> str:
        return f"{self.name}, {self.city}"


class PropertyAmenity(models.Model):
    """Normalized amenity catalog."""

    class Category(models.TextChoices):
        FURNISHING = "furnishing", "Furnishing"
        APPLIANCE = "appliance", "Appliance"
        BUILDING = "building", "Building"
        UTILITY = "utility", "Utility"

    slug = models.SlugField(max_length=64, unique=True)
    name = models.CharField(max_length=80)
    category = models.CharField(max_length=24, choices=Category.choices, default=Category.UTILITY)

    class Meta:
        verbose_name_plural = "Property Amenities"
        ordering = ["category", "name"]

    def __str__(self) -> str:
        return self.name


class Property(UUIDTimeStampedModel):
    """Property listing with PostGIS location, full cost breakdown, and freshness tracking."""

    class PropertyType(models.TextChoices):
        APARTMENT = "apartment", "Apartment"
        INDEPENDENT_HOUSE = "independent_house", "Independent House"
        VILLA = "villa", "Villa"
        PG_COLIVING = "pg_coliving", "PG / Co-living"

    class BHKType(models.TextChoices):
        PG = "pg", "PG"
        ONE_RK = "1rk", "1 RK"
        ONE_BHK = "1bhk", "1 BHK"
        TWO_BHK = "2bhk", "2 BHK"
        THREE_BHK = "3bhk", "3 BHK"
        FOUR_BHK_PLUS = "4bhk_plus", "4+ BHK"

    class FurnishingStatus(models.TextChoices):
        UNFURNISHED = "unfurnished", "Unfurnished"
        SEMI_FURNISHED = "semi_furnished", "Semi-furnished"
        FULLY_FURNISHED = "fully_furnished", "Fully furnished"

    class RentBasis(models.TextChoices):
        ENTIRE_FLAT = "entire_flat", "Entire flat"
        PER_ROOM = "per_room", "Per room / bed"

    class ElectricityArrangement(models.TextChoices):
        ACTUAL_METER = "actual_meter", "Actual meter bill"
        INCLUDED = "included", "Included in rent"
        SHARED_SPLIT = "shared_split", "Shared equally among occupants"

    class PreferredTenantType(models.TextChoices):
        ANY = "any", "Anyone"
        STUDENTS = "students", "Students"
        WORKING_PROFESSIONALS = "working_professionals", "Working professionals"
        FAMILY = "family", "Family"

    class PreferredGender(models.TextChoices):
        ANY = "any", "Any"
        MALE = "male", "Male"
        FEMALE = "female", "Female"

    class AvailabilityStatus(models.TextChoices):
        ACTIVE = "active", "Active"
        PAUSED = "paused", "Paused"
        RENTED = "rented", "Rented"
        EXPIRED = "expired", "Expired"
        REMOVED = "removed", "Removed"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="properties"
    )
    title = models.CharField(max_length=160)
    description = models.TextField()
    property_type = models.CharField(
        max_length=24, choices=PropertyType.choices, default=PropertyType.APARTMENT, db_index=True
    )
    bhk_type = models.CharField(max_length=16, choices=BHKType.choices, db_index=True)
    furnishing_status = models.CharField(
        max_length=24, choices=FurnishingStatus.choices, db_index=True
    )

    # Full cost transparency fields (INR)
    monthly_rent = models.PositiveIntegerField(validators=[MinValueValidator(1000)], db_index=True)
    rent_basis = models.CharField(
        max_length=16, choices=RentBasis.choices, default=RentBasis.ENTIRE_FLAT
    )
    security_deposit = models.PositiveIntegerField(default=0)
    maintenance_monthly = models.PositiveIntegerField(default=0)
    brokerage_amount = models.PositiveIntegerField(default=0)
    electricity_arrangement = models.CharField(
        max_length=20,
        choices=ElectricityArrangement.choices,
        default=ElectricityArrangement.ACTUAL_METER,
    )
    electricity_monthly_estimate = models.PositiveIntegerField(default=0)
    wifi_monthly_estimate = models.PositiveIntegerField(default=0)
    estimated_moving_cost = models.PositiveIntegerField(default=0)
    other_onetime_charges = models.PositiveIntegerField(default=0)

    # Occupancy & tenant rules
    available_rooms = models.PositiveSmallIntegerField(default=1, validators=[MinValueValidator(1)])
    total_rooms = models.PositiveSmallIntegerField(default=1, validators=[MinValueValidator(1)])
    current_occupants = models.PositiveSmallIntegerField(default=0)
    max_occupants = models.PositiveSmallIntegerField(default=2, validators=[MinValueValidator(1)])
    preferred_tenant_type = models.CharField(
        max_length=28, choices=PreferredTenantType.choices, default=PreferredTenantType.ANY
    )
    preferred_gender = models.CharField(
        max_length=12, choices=PreferredGender.choices, default=PreferredGender.ANY, db_index=True
    )
    house_rules = models.JSONField(default=list, blank=True)

    # Location (PostGIS)
    locality = models.ForeignKey(Locality, on_delete=models.PROTECT, related_name="properties")
    address_line = models.CharField(max_length=255)
    approximate_location_label = models.CharField(max_length=160, blank=True)
    nearby_landmark = models.CharField(max_length=160, blank=True)
    location = gis_models.PointField(srid=4326, geography=True)
    show_exact_location = models.BooleanField(default=False)

    amenities = models.ManyToManyField(PropertyAmenity, blank=True, related_name="properties")
    video = models.FileField(upload_to="properties/videos/%Y/%m/", null=True, blank=True)

    # Freshness, availability & verification
    availability_status = models.CharField(
        max_length=16,
        choices=AvailabilityStatus.choices,
        default=AvailabilityStatus.ACTIVE,
        db_index=True,
    )
    is_verified = models.BooleanField(default=False, db_index=True)
    available_from = models.DateField(default=timezone.localdate)
    last_confirmed_at = models.DateTimeField(default=timezone.now, db_index=True)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        verbose_name_plural = "Properties"
        ordering = ["-last_confirmed_at", "-created_at"]
        indexes = [
            models.Index(fields=["availability_status", "locality", "bhk_type", "monthly_rent"]),
            models.Index(fields=["availability_status", "preferred_gender", "is_verified"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.locality.name})"


class PropertyImage(UUIDTimeStampedModel):
    """Uploaded photograph for a property listing."""

    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="properties/%Y/%m/")
    caption = models.CharField(max_length=140, blank=True)
    display_order = models.PositiveSmallIntegerField(default=0)
    is_primary = models.BooleanField(default=False)

    class Meta:
        ordering = ["display_order", "created_at"]


class SavedProperty(TimeStampedModel):
    """User-bookmarked property."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_properties"
    )
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="saved_by")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "property"], name="uniq_saved_user_property")
        ]


class PropertyEnquiry(UUIDTimeStampedModel):
    """Seeker or group enquiry sent to a property owner."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        RESPONDED = "responded", "Responded"
        VISIT_SCHEDULED = "visit_scheduled", "Visit Scheduled"
        DECLINED = "declined", "Declined"
        CLOSED = "closed", "Closed"

    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="enquiries")
    seeker = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="property_enquiries"
    )
    group = models.ForeignKey(
        "groups.FlatGroup", on_delete=models.SET_NULL, null=True, blank=True, related_name="enquiries"
    )
    message = models.TextField(max_length=1000)
    preferred_visit_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)

    class Meta:
        verbose_name_plural = "Property Enquiries"
        ordering = ["-created_at"]
