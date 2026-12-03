from django.urls import path

from apps.compatibility.views import MyLifestylePreferenceView

from .views import AdminOnlySampleView, AvatarUploadView, CurrentUserMeView

urlpatterns = [
    path("me/", CurrentUserMeView.as_view(), name="users-me"),
    path("me/avatar/", AvatarUploadView.as_view(), name="users-me-avatar"),
    path("me/lifestyle/", MyLifestylePreferenceView.as_view(), name="users-me-lifestyle"),
    path("admin-check/", AdminOnlySampleView.as_view(), name="users-admin-check"),
]
