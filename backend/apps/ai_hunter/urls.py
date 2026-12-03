from django.urls import path

from .views import AIFlatHunterView, AISearchHistoryView

urlpatterns = [
    path("flat-hunter/", AIFlatHunterView.as_view(), name="ai-flat-hunter"),
    path("search-history/", AISearchHistoryView.as_view(), name="ai-search-history"),
]
