from django.urls import path

from .views import HealthCheckView, PublicMediaView

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("media/<path:media_path>", PublicMediaView.as_view(), name="public-media"),
]
