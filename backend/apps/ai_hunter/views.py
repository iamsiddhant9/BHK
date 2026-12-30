from drf_spectacular.utils import extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.core.permissions import IsOwnerOrAdmin
from apps.properties.models import SavedProperty
from apps.properties.serializers import PropertyListSerializer

from .models import AISearchQuery
from .services import (
    extract_listing_from_description,
    extract_requirements,
    find_suggested_flatmates,
    search_and_rank_properties,
)


class AIHunterRateThrottle(AnonRateThrottle):
    scope = "ai_hunter"


class AIFlatHunterRequestSerializer(serializers.Serializer):
    query = serializers.CharField(min_length=4, max_length=1000)


class AISearchQueryHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = AISearchQuery
        fields = ["id", "raw_query", "extracted_criteria", "result_count", "used_fallback", "created_at"]


class AIFlatHunterView(APIView):
    """Extract structured criteria with Gemini, validate, search PostgreSQL/PostGIS, and rank deterministically."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [AIHunterRateThrottle]

    @extend_schema(request=AIFlatHunterRequestSerializer, responses={200: dict})
    def post(self, request):
        serializer = AIFlatHunterRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_query = serializer.validated_data["query"].strip()

        criteria, used_fallback = extract_requirements(raw_query)
        ranked_properties, empty_message = search_and_rank_properties(criteria)

        AISearchQuery.objects.create(
            user=request.user if request.user.is_authenticated else None,
            raw_query=raw_query,
            extracted_criteria=criteria.model_dump(mode="json"),
            result_count=len(ranked_properties),
            used_fallback=used_fallback,
        )

        saved_ids = (
            set(
                SavedProperty.objects.filter(
                    user=request.user,
                    property_id__in=[prop.id for prop, _, _ in ranked_properties],
                ).values_list("property_id", flat=True)
            )
            if request.user.is_authenticated and ranked_properties
            else set()
        )
        serializer_ctx = {"request": request, "saved_property_ids": saved_ids}
        serialized_results = []
        for prop, match_score, reason in ranked_properties:
            item_data = PropertyListSerializer(prop, context=serializer_ctx).data
            item_data["match_score"] = match_score
            item_data["recommendation_reason"] = reason
            serialized_results.append(item_data)

        suggested_flatmates = find_suggested_flatmates(request.user, criteria)

        return Response(
            {
                "query": raw_query,
                "used_fallback": used_fallback,
                "extracted_criteria": criteria.model_dump(mode="json"),
                "count": len(serialized_results),
                "results": serialized_results,
                "empty_state_message": empty_message,
                "suggested_flatmates": suggested_flatmates,
            },
            status=status.HTTP_200_OK,
        )


class AISearchHistoryView(APIView):
    """List recent AI Flat Hunter queries for the authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queries = AISearchQuery.objects.filter(user=request.user).order_by("-created_at")[:15]
        return Response({"results": AISearchQueryHistorySerializer(queries, many=True).data})


class AIParseListingRequestSerializer(serializers.Serializer):
    description = serializers.CharField(min_length=8, max_length=4000)


class AIParseListingView(APIView):
    """Extract structured property fields from an owner's description using Gemini + fallback."""

    permission_classes = [IsOwnerOrAdmin]
    throttle_classes = [AIHunterRateThrottle]

    @extend_schema(request=AIParseListingRequestSerializer, responses={200: dict})
    def post(self, request):
        serializer = AIParseListingRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_desc = serializer.validated_data["description"].strip()

        draft, used_fallback = extract_listing_from_description(raw_desc)
        return Response(
            {
                "used_fallback": used_fallback,
                "extracted": draft.model_dump(mode="json"),
            },
            status=status.HTTP_200_OK,
        )
