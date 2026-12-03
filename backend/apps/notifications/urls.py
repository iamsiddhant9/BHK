from django.urls import path

from .views import (
    DeviceTokenRegisterView,
    NotificationListView,
    NotificationMarkReadView,
    NotificationReadAllView,
)

urlpatterns = [
    path("", NotificationListView.as_view(), name="notifications-list"),
    path("read-all/", NotificationReadAllView.as_view(), name="notifications-read-all"),
    path("<uuid:pk>/read/", NotificationMarkReadView.as_view(), name="notifications-read"),
    path("devices/", DeviceTokenRegisterView.as_view(), name="notifications-device-register"),
]
