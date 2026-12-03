from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsAdminRole

from .models import CompatibilityWeightConfig, LifestylePreference
from .serializers import CompatibilityWeightSerializer, LifestylePreferenceSerializer


class MyLifestylePreferenceView(APIView):
    """Retrieve or upsert the authenticated user's lifestyle preferences."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={200: LifestylePreferenceSerializer})
    def get(self, request):
        pref, _ = LifestylePreference.objects.get_or_create(user=request.user)
        return Response(LifestylePreferenceSerializer(pref).data)

    @extend_schema(request=LifestylePreferenceSerializer, responses={200: LifestylePreferenceSerializer})
    def put(self, request):
        pref, _ = LifestylePreference.objects.get_or_create(user=request.user)
        serializer = LifestylePreferenceSerializer(pref, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(request=LifestylePreferenceSerializer, responses={200: LifestylePreferenceSerializer})
    def patch(self, request):
        pref, _ = LifestylePreference.objects.get_or_create(user=request.user)
        serializer = LifestylePreferenceSerializer(pref, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class CompatibilityWeightListUpdateView(generics.ListAPIView):
    """Admin-only view to inspect configured compatibility weights."""

    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = CompatibilityWeightSerializer
    queryset = CompatibilityWeightConfig.objects.all()
