from rest_framework import serializers

from apps.properties.models import Locality, Property
from apps.properties.serializers import PropertyListSerializer

from .models import FlatGroup, FlatGroupMember, FlatGroupShortlist


class FlatGroupMemberSerializer(serializers.ModelSerializer):
    """Privacy-safe member representation within a FlatGroup."""

    user_id = serializers.UUIDField(source="user.id", read_only=True)
    full_name = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = FlatGroupMember
        fields = [
            "id",
            "user_id",
            "full_name",
            "avatar_url",
            "role",
            "status",
            "budget_contribution",
            "joined_at",
        ]

    def get_full_name(self, obj: FlatGroupMember) -> str:
        profile = getattr(obj.user, "profile", None)
        return profile.full_name if profile and profile.full_name else "Flat Seeker"

    def get_avatar_url(self, obj: FlatGroupMember) -> str | None:
        profile = getattr(obj.user, "profile", None)
        if not profile or not profile.avatar:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(profile.avatar.url) if request else profile.avatar.url


class FlatGroupShortlistSerializer(serializers.ModelSerializer):
    property_detail = PropertyListSerializer(source="property", read_only=True)

    class Meta:
        model = FlatGroupShortlist
        fields = ["id", "property", "property_detail", "notes", "created_at"]
        read_only_fields = ["id", "property_detail", "created_at"]


class FlatGroupSerializer(serializers.ModelSerializer):
    """Full FlatGroup view with active members, budget, shortlist, and chat reference."""

    memberships = serializers.SerializerMethodField()
    shortlisted_properties = FlatGroupShortlistSerializer(many=True, read_only=True)
    conversation_id = serializers.SerializerMethodField()
    active_member_count = serializers.SerializerMethodField()
    my_membership_status = serializers.SerializerMethodField()

    class Meta:
        model = FlatGroup
        fields = [
            "id",
            "name",
            "description",
            "creator",
            "target_city",
            "target_localities",
            "target_bhk",
            "target_size",
            "combined_budget_min",
            "combined_budget_max",
            "move_in_date",
            "status",
            "is_private",
            "active_member_count",
            "my_membership_status",
            "conversation_id",
            "memberships",
            "shortlisted_properties",
            "created_at",
        ]
        read_only_fields = ["id", "creator", "created_at"]

    def get_memberships(self, obj: FlatGroup) -> list[dict]:
        allowed_statuses = {
            FlatGroupMember.Status.ACTIVE,
            FlatGroupMember.Status.INVITED,
            FlatGroupMember.Status.REQUESTED,
        }
        visible = [m for m in obj.memberships.all() if m.status in allowed_statuses]
        return FlatGroupMemberSerializer(visible, many=True, context=self.context).data

    def get_conversation_id(self, obj: FlatGroup) -> str | None:
        conv = getattr(obj, "conversation", None)
        return str(conv.id) if conv else None

    def get_active_member_count(self, obj: FlatGroup) -> int:
        return sum(1 for m in obj.memberships.all() if m.status == FlatGroupMember.Status.ACTIVE)

    def get_my_membership_status(self, obj: FlatGroup) -> str | None:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        for m in obj.memberships.all():
            if m.user_id == request.user.id:
                return m.status
        return None


class FlatGroupWriteSerializer(serializers.ModelSerializer):
    """Create or update a FlatGroup."""

    creator_budget_contribution = serializers.IntegerField(
        write_only=True, required=False, min_value=0
    )

    class Meta:
        model = FlatGroup
        fields = [
            "name",
            "description",
            "target_city",
            "target_localities",
            "target_bhk",
            "target_size",
            "combined_budget_min",
            "combined_budget_max",
            "move_in_date",
            "status",
            "is_private",
            "creator_budget_contribution",
        ]

    def validate_target_localities(self, value: list[str]) -> list[str]:
        if not isinstance(value, list):
            raise serializers.ValidationError("target_localities must be a list of locality slugs.")
        cleaned = [str(item).strip().lower() for item in value if str(item).strip()]
        if cleaned:
            valid = set(
                Locality.objects.filter(is_active=True, slug__in=cleaned).values_list("slug", flat=True)
            )
            unknown = [s for s in cleaned if s not in valid]
            if unknown:
                raise serializers.ValidationError(f"Unknown localities: {', '.join(unknown)}")
        return list(dict.fromkeys(cleaned))

    def validate(self, attrs: dict) -> dict:
        bmin = attrs.get("combined_budget_min", getattr(self.instance, "combined_budget_min", 0))
        bmax = attrs.get("combined_budget_max", getattr(self.instance, "combined_budget_max", 0))
        if bmax and bmin > bmax:
            raise serializers.ValidationError(
                {"combined_budget_max": "combined_budget_max must be >= combined_budget_min."}
            )
        return attrs


class GroupInviteSerializer(serializers.Serializer):
    user_id = serializers.UUIDField()
    budget_contribution = serializers.IntegerField(required=False, min_value=0, allow_null=True)


class GroupRespondSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["accept", "reject"])
    member_user_id = serializers.UUIDField(required=False)
    budget_contribution = serializers.IntegerField(required=False, min_value=0, allow_null=True)


class GroupShortlistWriteSerializer(serializers.Serializer):
    property_id = serializers.UUIDField()
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate_property_id(self, value):
        if not Property.objects.filter(pk=value, availability_status=Property.AvailabilityStatus.ACTIVE).exists():
            raise serializers.ValidationError("Active property not found.")
        return value
