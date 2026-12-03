from django.contrib import admin

from .models import (
    Locality,
    Property,
    PropertyAmenity,
    PropertyEnquiry,
    PropertyImage,
    SavedProperty,
)


@admin.register(Locality)
class LocalityAdmin(admin.ModelAdmin):
    list_display = ("name", "city", "state", "slug", "is_active")
    list_filter = ("city", "is_active")
    search_fields = ("name", "slug")


@admin.register(PropertyAmenity)
class PropertyAmenityAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "category")
    list_filter = ("category",)


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "locality",
        "bhk_type",
        "monthly_rent",
        "availability_status",
        "is_verified",
        "last_confirmed_at",
    )
    list_filter = ("availability_status", "is_verified", "bhk_type", "furnishing_status", "locality")
    search_fields = ("title", "address_line", "nearby_landmark")


@admin.register(PropertyImage)
class PropertyImageAdmin(admin.ModelAdmin):
    list_display = ("property", "display_order", "is_primary", "created_at")


@admin.register(SavedProperty)
class SavedPropertyAdmin(admin.ModelAdmin):
    list_display = ("user", "property", "created_at")


@admin.register(PropertyEnquiry)
class PropertyEnquiryAdmin(admin.ModelAdmin):
    list_display = ("property", "seeker", "status", "created_at")
