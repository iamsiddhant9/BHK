from django.urls import path

from .views import MatchListView, UnmatchView

urlpatterns = [
    path("", MatchListView.as_view(), name="matches-list"),
    path("<int:match_id>/unmatch/", UnmatchView.as_view(), name="matches-unmatch"),
]
