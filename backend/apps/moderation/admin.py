from django.contrib import admin

from .models import ListingVerification, PageVisitEvent, Report


@admin.register(ListingVerification)
class ListingVerificationAdmin(admin.ModelAdmin):
    list_display = ("property", "requested_by", "verification_type", "status", "verified_at")
    list_filter = ("status", "verification_type")


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ("target_type", "reason", "reporter", "status", "created_at")
    list_filter = ("target_type", "status")


@admin.register(PageVisitEvent)
class PageVisitEventAdmin(admin.ModelAdmin):
    list_display = ("user", "page_name", "path", "duration_seconds", "device_type", "entered_at")
    list_filter = ("page_name", "device_type")
    search_fields = ("user__email", "path", "session_id")
