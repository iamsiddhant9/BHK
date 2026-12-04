from django.urls import path

from .views import (
    AdminActivitySummaryView,
    AdminAnalyticsOverviewView,
    AdminOperationsFeedView,
    AdminPropertyListView,
    AdminPropertyManageView,
    AdminRemovePropertyView,
    AdminReportListView,
    AdminReportResolveView,
    AdminUserListView,
    AdminUserManageView,
    AdminVerificationListView,
    AdminVerificationReviewView,
    OwnerVerificationListView,
    OwnerVerificationRequestView,
    PageVisitTelemetryView,
    ReportCreateView,
)

urlpatterns = [
    path("telemetry/page-visit/", PageVisitTelemetryView.as_view(), name="telemetry-page-visit"),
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
    path(
        "admin/overview/",
        AdminAnalyticsOverviewView.as_view(),
        name="moderation-admin-overview",
    ),
    path("admin/users/", AdminUserListView.as_view(), name="moderation-admin-users"),
    path(
        "admin/users/<uuid:user_id>/",
        AdminUserManageView.as_view(),
        name="moderation-admin-user-manage",
    ),
    path("admin/properties/", AdminPropertyListView.as_view(), name="moderation-admin-properties"),
    path(
        "admin/properties/<uuid:property_id>/",
        AdminPropertyManageView.as_view(),
        name="moderation-admin-property-manage",
    ),
    path(
        "admin/operations-feed/",
        AdminOperationsFeedView.as_view(),
        name="moderation-admin-operations-feed",
    ),
]
