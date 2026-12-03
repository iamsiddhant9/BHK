from django.urls import path

from .views import (
    FlatGroupDetailView,
    FlatGroupInviteView,
    FlatGroupJoinView,
    FlatGroupLeaveView,
    FlatGroupListCreateView,
    FlatGroupRecommendedPropertiesView,
    FlatGroupRespondView,
    FlatGroupShortlistView,
)

urlpatterns = [
    path("", FlatGroupListCreateView.as_view(), name="groups-list-create"),
    path("<uuid:pk>/", FlatGroupDetailView.as_view(), name="groups-detail"),
    path("<uuid:pk>/invite/", FlatGroupInviteView.as_view(), name="groups-invite"),
    path("<uuid:pk>/join/", FlatGroupJoinView.as_view(), name="groups-join"),
    path("<uuid:pk>/respond/", FlatGroupRespondView.as_view(), name="groups-respond"),
    path("<uuid:pk>/leave/", FlatGroupLeaveView.as_view(), name="groups-leave"),
    path("<uuid:pk>/shortlist/", FlatGroupShortlistView.as_view(), name="groups-shortlist"),
    path(
        "<uuid:pk>/recommended-properties/",
        FlatGroupRecommendedPropertiesView.as_view(),
        name="groups-recommended-properties",
    ),
]
