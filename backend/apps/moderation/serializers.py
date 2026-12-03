from rest_framework import serializers

from apps.accounts.models import User
from apps.messaging.models import Message
from apps.properties.models import Property

from .models import ListingVerification, Report


class ListingVerificationSerializer(serializers.ModelSerializer):
    property_title = serializers.CharField(source="property.title", read_only=True)
    requested_by_email = serializers.EmailField(source="requested_by.email", read_only=True)

    class Meta:
        model = ListingVerification
        fields = [
            "id",
            "property",
            "property_title",
            "requested_by",
            "requested_by_email",
            "reviewed_by",
            "verification_type",
            "evidence_notes",
            "status",
            "rejection_reason",
            "verified_at",
            "created_at",
        ]


class VerificationRequestCreateSerializer(serializers.Serializer):
    property_id = serializers.UUIDField()
    verification_type = serializers.ChoiceField(
        choices=ListingVerification.VerificationType.choices,
        default=ListingVerification.VerificationType.DOCUMENT,
    )
    evidence_notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class VerificationReviewSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["approve", "reject"])
    rejection_reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class ReportCreateSerializer(serializers.Serializer):
    target_type = serializers.ChoiceField(choices=Report.TargetType.choices)
    target_id = serializers.UUIDField()
    reason = serializers.CharField(min_length=3, max_length=120)
    details = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate(self, attrs: dict) -> dict:
        target_type = attrs["target_type"]
        target_id = attrs["target_id"]
        if target_type == Report.TargetType.PROPERTY:
            if not Property.objects.filter(pk=target_id).exists():
                raise serializers.ValidationError({"target_id": "Property not found."})
        elif target_type == Report.TargetType.USER:
            if not User.objects.filter(pk=target_id).exists():
                raise serializers.ValidationError({"target_id": "User not found."})
        elif target_type == Report.TargetType.MESSAGE:
            if not Message.objects.filter(pk=target_id).exists():
                raise serializers.ValidationError({"target_id": "Message not found."})
        return attrs


class ReportSerializer(serializers.ModelSerializer):
    reporter_email = serializers.EmailField(source="reporter.email", read_only=True)
    target_summary = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = [
            "id",
            "reporter",
            "reporter_email",
            "target_type",
            "target_property",
            "target_user",
            "target_message",
            "target_summary",
            "reason",
            "details",
            "status",
            "reviewed_by",
            "resolution_notes",
            "resolved_at",
            "created_at",
        ]

    def get_target_summary(self, obj: Report) -> str:
        if obj.target_property:
            return f"Property: {obj.target_property.title}"
        if obj.target_user:
            return f"User: {obj.target_user.email}"
        if obj.target_message:
            return f"Message: {obj.target_message.body[:60]}"
        return obj.target_type


class ReportResolveSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[Report.Status.RESOLVED_ACTION_TAKEN, Report.Status.DISMISSED]
    )
    resolution_notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    remove_property = serializers.BooleanField(required=False, default=False)
    deactivate_user = serializers.BooleanField(required=False, default=False)
