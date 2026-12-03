from django.contrib import admin

from .models import FlatGroup, FlatGroupMember, FlatGroupShortlist


@admin.register(FlatGroup)
class FlatGroupAdmin(admin.ModelAdmin):
    list_display = ("name", "creator", "target_city", "target_bhk", "target_size", "status", "is_private")
    list_filter = ("status", "is_private", "target_city", "target_bhk")


@admin.register(FlatGroupMember)
class FlatGroupMemberAdmin(admin.ModelAdmin):
    list_display = ("group", "user", "role", "status", "budget_contribution", "joined_at")
    list_filter = ("role", "status")


@admin.register(FlatGroupShortlist)
class FlatGroupShortlistAdmin(admin.ModelAdmin):
    list_display = ("group", "property", "added_by", "created_at")
