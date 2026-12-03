from django.contrib import admin

from .models import AISearchQuery


@admin.register(AISearchQuery)
class AISearchQueryAdmin(admin.ModelAdmin):
    list_display = ("raw_query", "user", "result_count", "used_fallback", "created_at")
    list_filter = ("used_fallback",)
