from django.contrib import admin

from .models import FlatmateInterest, FlatmateMatch


@admin.register(FlatmateInterest)
class FlatmateInterestAdmin(admin.ModelAdmin):
    list_display = ("from_user", "to_user", "status", "compatibility_score_snapshot", "created_at")
    list_filter = ("status",)


@admin.register(FlatmateMatch)
class FlatmateMatchAdmin(admin.ModelAdmin):
    list_display = ("user_a", "user_b", "compatibility_score", "is_active", "created_at")
    list_filter = ("is_active",)
