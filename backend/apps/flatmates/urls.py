from django.urls import path

from apps.compatibility.views import CompatibilityWeightListUpdateView

from .views import (
    FlatmateDiscoverView,
    FlatmateInterestView,
    FlatmateProfileDetailView,
    FlatmateRequestRespondView,
    FlatmateRequestsListView,
)

urlpatterns = [
    path("discover/", FlatmateDiscoverView.as_view(), name="flatmates-discover"),
    path("requests/", FlatmateRequestsListView.as_view(), name="flatmates-requests"),
    path(
        "requests/<uuid:interest_id>/respond/",
        FlatmateRequestRespondView.as_view(),
        name="flatmates-request-respond",
    ),
    path("weights/", CompatibilityWeightListUpdateView.as_view(), name="flatmates-weights"),
    path("<uuid:user_id>/", FlatmateProfileDetailView.as_view(), name="flatmates-detail"),
    path("<uuid:user_id>/interest/", FlatmateInterestView.as_view(), name="flatmates-interest"),
]
