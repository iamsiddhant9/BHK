from django.urls import path

from .views import AIFlatHunterView, AISearchHistoryView, AIParseListingView

urlpatterns = [
    path("flat-hunter/", AIFlatHunterView.as_view(), name="ai-flat-hunter"),
    path("parse-listing/", AIParseListingView.as_view(), name="ai-parse-listing"),
    path("search-history/", AISearchHistoryView.as_view(), name="ai-search-history"),
]
