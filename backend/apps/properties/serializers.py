from django.conf import settings
from django.contrib.gis.geos import Point
from django.utils import timezone
from rest_framework import serializers

from apps.calculator.services import compute_property_cost_summary

from .models import Locality, Property, PropertyAmenity, PropertyImage, SavedProperty


class LocalitySerializer(serializers.ModelSerializer):
    """Geographic locality metadata."""

    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()

    class Meta:
        model = Locality
        fields = ["id", "city", "state", "name", "slug", "latitude", "longitude"]

    def get_latitude(self, obj: Locality) -> float:
        return round(obj.center_point.y, 6)

    def get_longitude(self, obj: Locality) -> float:
        return round(obj.center_point.x, 6)


class PropertyAmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = PropertyAmenity
        fields = ["id", "slug", "name", "category"]


class PropertyImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyImage
        fields = ["id", "image_url", "caption", "display_order", "is_primary", "created_at"]
        read_only_fields = ["id", "image_url", "created_at"]

    def get_image_url(self, obj: PropertyImage) -> str:
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url


class PropertyImageUploadSerializer(serializers.Serializer):
    image = serializers.ImageField()
    caption = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")
    display_order = serializers.IntegerField(min_value=0, max_value=50, required=False, default=0)
    is_primary = serializers.BooleanField(required=False, default=False)


class PropertyVideoUploadSerializer(serializers.Serializer):
    video = serializers.FileField()


class PropertyOwnerSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    full_name = serializers.CharField()
    avatar_url = serializers.CharField(allow_null=True)
    is_verified = serializers.BooleanField()
    contact_phone = serializers.CharField(required=False)


class PropertyListSerializer(serializers.ModelSerializer):
    """Public property summary card matching Stitch Recommended Flats."""

    locality = LocalitySerializer(read_only=True)
    amenities = PropertyAmenitySerializer(many=True, read_only=True)
    images = PropertyImageSerializer(many=True, read_only=True)
    video_url = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    cost_summary = serializers.SerializerMethodField()
    owner_summary = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    display_address = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id",
            "title",
            "description",
            "property_type",
            "bhk_type",
            "furnishing_status",
            "monthly_rent",
            "rent_basis",
            "security_deposit",
            "maintenance_monthly",
            "brokerage_amount",
            "electricity_arrangement",
            "electricity_monthly_estimate",
            "wifi_monthly_estimate",
            "estimated_moving_cost",
            "other_onetime_charges",
            "available_rooms",
            "total_rooms",
            "current_occupants",
            "max_occupants",
            "preferred_tenant_type",
            "preferred_gender",
            "house_rules",
            "locality",
            "display_address",
            "approximate_location_label",
            "nearby_landmark",
            "latitude",
            "longitude",
            "show_exact_location",
            "amenities",
            "images",
            "video_url",
            "availability_status",
            "is_verified",
            "available_from",
            "last_confirmed_at",
            "expires_at",
            "created_at",
            "distance_km",
            "is_saved",
            "cost_summary",
            "owner_summary",
        ]

    def get_distance_km(self, obj: Property) -> float | None:
        dist = getattr(obj, "distance", None)
        if dist is None:
            return None
        return round(dist.km, 2)

    def get_is_saved(self, obj: Property) -> bool:
        saved_ids = self.context.get("saved_property_ids")
        if saved_ids is not None:
            return obj.id in saved_ids
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return SavedProperty.objects.filter(user=request.user, property=obj).exists()
        return False

    def get_cost_summary(self, obj: Property) -> dict:
        return compute_property_cost_summary(obj).to_dict()

    def get_video_url(self, obj: Property) -> str | None:
        if not obj.video:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.video.url)
        return obj.video.url

    def get_owner_summary(self, obj: Property) -> dict:
        profile = getattr(obj.owner, "profile", None)
        is_verified = bool(profile and profile.is_verified)
        contact_phone = getattr(settings, "LISTING_CONTACT_PHONE", "+91 96992 01559")
        return {
            "id": str(obj.owner_id),
            "full_name": "Verified property owner" if is_verified else "Property owner",
            "avatar_url": None,
            "is_verified": is_verified,
            "contact_phone": contact_phone,
        }

    def _can_see_exact_location(self, obj: Property) -> bool:
        if obj.show_exact_location:
            return True
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return request.user.id == obj.owner_id or request.user.role == "admin"

    def get_display_address(self, obj: Property) -> str:
        if self._can_see_exact_location(obj):
            return obj.address_line
        return obj.approximate_location_label or f"{obj.locality.name}, {obj.locality.city}"

    def get_latitude(self, obj: Property) -> float:
        if self._can_see_exact_location(obj):
            return round(obj.location.y, 6)
        return round(obj.locality.center_point.y, 6)

    def get_longitude(self, obj: Property) -> float:
        if self._can_see_exact_location(obj):
            return round(obj.location.x, 6)
        return round(obj.locality.center_point.x, 6)


class PropertyWriteSerializer(serializers.ModelSerializer):
    """Owner serializer for creating and updating property listings."""

    locality_slug = serializers.SlugField(write_only=True, required=False)
    amenity_slugs = serializers.ListField(
        child=serializers.SlugField(), write_only=True, required=False
    )
    latitude = serializers.FloatField(write_only=True, required=False, min_value=-90, max_value=90)
    longitude = serializers.FloatField(write_only=True, required=False, min_value=-180, max_value=180)

    class Meta:
        model = Property
        fields = [
            "id",
            "title",
            "description",
            "property_type",
            "bhk_type",
            "furnishing_status",
            "monthly_rent",
            "rent_basis",
            "security_deposit",
            "maintenance_monthly",
            "brokerage_amount",
            "electricity_arrangement",
            "electricity_monthly_estimate",
            "wifi_monthly_estimate",
            "estimated_moving_cost",
            "other_onetime_charges",
            "available_rooms",
            "total_rooms",
            "current_occupants",
            "max_occupants",
            "preferred_tenant_type",
            "preferred_gender",
            "house_rules",
            "locality",
            "locality_slug",
            "address_line",
            "approximate_location_label",
            "nearby_landmark",
            "latitude",
            "longitude",
            "show_exact_location",
            "amenity_slugs",
            "availability_status",
            "available_from",
        ]
        extra_kwargs = {
            "locality": {"required": False},
        }

    def validate(self, attrs: dict) -> dict:
        locality = attrs.get("locality") or getattr(self.instance, "locality", None)
        locality_slug = attrs.pop("locality_slug", None)
        if locality_slug:
            locality = Locality.objects.filter(slug=locality_slug, is_active=True).first()
            if not locality:
                raise serializers.ValidationError({"locality_slug": "Unknown or inactive locality."})
            attrs["locality"] = locality
        elif not locality:
            raise serializers.ValidationError({"locality_slug": "Specify a valid locality."})

        available_rooms = attrs.get(
            "available_rooms", getattr(self.instance, "available_rooms", 1)
        )
        total_rooms = attrs.get("total_rooms", getattr(self.instance, "total_rooms", 1))
        if available_rooms > total_rooms:
            raise serializers.ValidationError(
                {"available_rooms": "Available rooms cannot exceed total rooms."}
            )

        current_occ = attrs.get(
            "current_occupants", getattr(self.instance, "current_occupants", 0)
        )
        max_occ = attrs.get("max_occupants", getattr(self.instance, "max_occupants", 2))
        if current_occ > max_occ:
            raise serializers.ValidationError(
                {"current_occupants": "Current occupants cannot exceed maximum occupants."}
            )

        lat = attrs.pop("latitude", None)
        lon = attrs.pop("longitude", None)
        if (lat is None) ^ (lon is None):
            raise serializers.ValidationError(
                {"latitude": "Provide both latitude and longitude together."}
            )
        if lat is not None and lon is not None:
            attrs["location"] = Point(lon, lat, srid=4326)
        elif self.instance is None:
            attrs["location"] = locality.center_point

        if attrs.get("bhk_type") == Property.BHKType.PG:
            attrs.setdefault("property_type", Property.PropertyType.PG_COLIVING)
            attrs.setdefault("rent_basis", Property.RentBasis.PER_ROOM)

        if "availability_status" in attrs and attrs["availability_status"] == Property.AvailabilityStatus.REMOVED:
            raise serializers.ValidationError(
                {"availability_status": "Owners cannot mark listings as removed directly."}
            )
        return attrs

    def create(self, validated_data: dict) -> Property:
        amenity_slugs = validated_data.pop("amenity_slugs", [])
        validated_data["last_confirmed_at"] = timezone.now()
        validated_data["expires_at"] = timezone.now() + timezone.timedelta(days=30)
        validated_data["is_verified"] = False
        prop = super().create(validated_data)
        if amenity_slugs:
            amenities = PropertyAmenity.objects.filter(slug__in=amenity_slugs)
            prop.amenities.set(amenities)
        return prop

    def update(self, instance: Property, validated_data: dict) -> Property:
        amenity_slugs = validated_data.pop("amenity_slugs", None)
        prop = super().update(instance, validated_data)
        if amenity_slugs is not None:
            amenities = PropertyAmenity.objects.filter(slug__in=amenity_slugs)
            prop.amenities.set(amenities)
        return prop
