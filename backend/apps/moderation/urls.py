from django.urls import path

from .views import (
    AdminActivitySummaryView,
    AdminRemovePropertyView,
    AdminReportListView,
    AdminReportResolveView,
    AdminVerificationListView,
    AdminVerificationReviewView,
    OwnerVerificationListView,
    OwnerVerificationRequestView,
    ReportCreateView,
)

urlpatterns = [
    path("reports/", ReportCreateView.as_view(), name="moderation-report-create"),
    path(
        "verifications/request/",
        OwnerVerificationRequestView.as_view(),
        name="moderation-verification-request",
    ),
    path(
        "verifications/mine/",
        OwnerVerificationListView.as_view(),
        name="moderation-verification-mine",
    ),
    path(
        "admin/verifications/",
        AdminVerificationListView.as_view(),
        name="moderation-admin-verifications",
    ),
    path(
        "admin/verifications/<uuid:pk>/review/",
        AdminVerificationReviewView.as_view(),
        name="moderation-admin-verification-review",
    ),
    path("admin/reports/", AdminReportListView.as_view(), name="moderation-admin-reports"),
    path(
        "admin/reports/<uuid:pk>/resolve/",
        AdminReportResolveView.as_view(),
        name="moderation-admin-report-resolve",
    ),
    path(
        "admin/properties/<uuid:property_id>/remove/",
        AdminRemovePropertyView.as_view(),
        name="moderation-admin-property-remove",
    ),
    path(
        "admin/activity/",
        AdminActivitySummaryView.as_view(),
        name="moderation-admin-activity",
    ),
]
