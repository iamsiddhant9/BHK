from django.urls import path

from apps.calculator.views import PropertyCostBreakdownView

from .enquiry_views import (
    PropertyEnquiryCreateView,
    PropertyEnquiryDetailUpdateView,
    PropertyEnquiryListView,
)
from .views import (
    AmenityListView,
    LocalityListView,
    OwnerMyPropertiesView,
    PropertyDetailView,
    PropertyImageDeleteView,
    PropertyImageUploadView,
    PropertyListCreateView,
    PropertyReconfirmView,
    PropertyVideoUploadView,
    SavedPropertyListView,
    SavedPropertyToggleView,
)

urlpatterns = [
    path("localities/", LocalityListView.as_view(), name="properties-localities"),
    path("amenities/", AmenityListView.as_view(), name="properties-amenities"),
    path("mine/", OwnerMyPropertiesView.as_view(), name="properties-mine"),
    path("saved/", SavedPropertyListView.as_view(), name="properties-saved-list"),
    path("enquiries/", PropertyEnquiryListView.as_view(), name="properties-enquiries-list"),
    path(
        "enquiries/<uuid:enquiry_id>/",
        PropertyEnquiryDetailUpdateView.as_view(),
        name="properties-enquiry-update",
    ),
    path("", PropertyListCreateView.as_view(), name="properties-list-create"),
    path("<uuid:pk>/", PropertyDetailView.as_view(), name="properties-detail"),
    path("<uuid:pk>/cost-breakdown/", PropertyCostBreakdownView.as_view(), name="properties-cost-breakdown"),
    path("<uuid:pk>/reconfirm/", PropertyReconfirmView.as_view(), name="properties-reconfirm"),
    path("<uuid:pk>/enquiries/", PropertyEnquiryCreateView.as_view(), name="properties-enquiry-create"),
    path("<uuid:pk>/images/", PropertyImageUploadView.as_view(), name="properties-image-upload"),
    path(
        "<uuid:pk>/images/<uuid:image_id>/",
        PropertyImageDeleteView.as_view(),
        name="properties-image-delete",
    ),
    path("<uuid:pk>/video/", PropertyVideoUploadView.as_view(), name="properties-video-upload"),
    path("<uuid:pk>/save/", SavedPropertyToggleView.as_view(), name="properties-save"),
]
