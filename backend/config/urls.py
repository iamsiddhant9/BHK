from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/v1/", include("apps.core.urls")),
    path("api/v1/auth/", include("apps.accounts.auth_urls")),
    path("api/v1/users/", include("apps.accounts.user_urls")),
    path("api/v1/properties/", include("apps.properties.urls")),
    path("api/v1/flatmates/", include("apps.flatmates.urls")),
    path("api/v1/matches/", include("apps.flatmates.matches_urls")),
    path("api/v1/groups/", include("apps.groups.urls")),
    path("api/v1/messages/", include("apps.messaging.urls")),
    path("api/v1/ai/", include("apps.ai_hunter.urls")),
    path("api/v1/moderation/", include("apps.moderation.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif getattr(settings, "SERVE_MEDIA", False) and not getattr(settings, "USE_S3_STORAGE", False):
    urlpatterns += [
        re_path(
            rf"^{settings.MEDIA_URL.lstrip('/')}(?P<path>.*)$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        )
    ]
