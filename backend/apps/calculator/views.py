from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.properties.models import Property

from .services import compute_property_cost_summary


class CostBreakdownQuerySerializer(serializers.Serializer):
    split_count = serializers.IntegerField(min_value=1, max_value=10, required=False)
    wifi_monthly = serializers.IntegerField(min_value=0, max_value=50000, required=False)
    electricity_monthly = serializers.IntegerField(min_value=0, max_value=100000, required=False)
    moving_cost = serializers.IntegerField(min_value=0, max_value=200000, required=False)
    other_onetime_charges = serializers.IntegerField(min_value=0, max_value=200000, required=False)


class PropertyCostBreakdownView(APIView):
    """Calculate complete transparent monthly and initial move-in rental costs."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def _compute(self, request, pk, raw_params):
        prop = get_object_or_404(Property, pk=pk)
        serializer = CostBreakdownQuerySerializer(data=raw_params)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        summary = compute_property_cost_summary(
            prop,
            split_count=params.get("split_count"),
            wifi_override=params.get("wifi_monthly"),
            electricity_override=params.get("electricity_monthly"),
            moving_override=params.get("moving_cost"),
            other_onetime_override=params.get("other_onetime_charges"),
        )
        return Response({"property_id": str(prop.id), **summary.to_dict()})

    @extend_schema(responses={200: dict})
    def get(self, request, pk):
        return self._compute(request, pk, request.query_params)

    @extend_schema(request=CostBreakdownQuerySerializer, responses={200: dict})
    def post(self, request, pk):
        return self._compute(request, pk, request.data)
