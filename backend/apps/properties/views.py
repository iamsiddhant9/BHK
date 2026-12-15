from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsOwnerOrAdmin
from apps.core.validators import sanitize_uploaded_image, validate_uploaded_video

from .filters import filter_and_sort_properties
from .models import Locality, Property, PropertyAmenity, PropertyImage, SavedProperty
from .serializers import (
    LocalitySerializer,
    PropertyAmenitySerializer,
    PropertyImageSerializer,
    PropertyImageUploadSerializer,
    PropertyListSerializer,
    PropertyVideoUploadSerializer,
    PropertyWriteSerializer,
)


def _base_property_queryset():
    return Property.objects.select_related("locality", "owner", "owner__profile").prefetch_related(
        "amenities", "images"
    )


def _saved_ids_for_user(user) -> set:
    if not user or not user.is_authenticated:
        return set()
    return set(SavedProperty.objects.filter(user=user).values_list("property_id", flat=True))


class LocalityListView(generics.ListAPIView):
    """List active launch localities (e.g., Navi Mumbai)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    pagination_class = None
    serializer_class = LocalitySerializer
    queryset = Locality.objects.filter(is_active=True)


class AmenityListView(generics.ListAPIView):
    """List normalized property amenities."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    pagination_class = None
    serializer_class = PropertyAmenitySerializer
    queryset = PropertyAmenity.objects.all()


class PropertyListCreateView(generics.ListCreateAPIView):
    """Search/filter active listings (public) or create a listing (owners/admins)."""

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsOwnerOrAdmin()]
        return [permissions.AllowAny()]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return PropertyWriteSerializer
        return PropertyListSerializer

    def get_queryset(self):
        return filter_and_sort_properties(_base_property_queryset(), self.request.query_params)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["saved_property_ids"] = _saved_ids_for_user(self.request.user)
        return ctx

    @extend_schema(request=PropertyWriteSerializer, responses={201: PropertyListSerializer})
    def create(self, request, *args, **kwargs):
        serializer = PropertyWriteSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        prop = serializer.save(owner=request.user)
        output = PropertyListSerializer(
            _base_property_queryset().get(pk=prop.pk),
            context={"request": request, "saved_property_ids": set()},
        )
        return Response(output.data, status=status.HTTP_201_CREATED)


class OwnerMyPropertiesView(generics.ListAPIView):
    """List all properties owned by the authenticated owner across all availability statuses."""

    permission_classes = [IsOwnerOrAdmin]
    serializer_class = PropertyListSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Property.objects.none()
        return (
            _base_property_queryset()
            .filter(owner=self.request.user)
            .exclude(availability_status=Property.AvailabilityStatus.REMOVED)
            .order_by("-created_at")
        )

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["saved_property_ids"] = _saved_ids_for_user(self.request.user)
        return ctx


class PropertyDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve an active listing (or owner's own), or update/delete as owner/admin."""

    lookup_field = "pk"

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return [IsOwnerOrAdmin()]

    def get_serializer_class(self):
        if self.request.method in {"PUT", "PATCH"}:
            return PropertyWriteSerializer
        return PropertyListSerializer

    def get_queryset(self):
        qs = _base_property_queryset()
        user = self.request.user
        if user.is_authenticated and user.role == "admin":
            return qs
        now = timezone.now()
        active_q = Q(availability_status=Property.AvailabilityStatus.ACTIVE) & (
            Q(expires_at__isnull=True) | Q(expires_at__gt=now)
        )
        if user.is_authenticated:
            return qs.filter(active_q | Q(owner=user))
        return qs.filter(active_q)

    def _assert_owner_or_admin(self, obj: Property) -> None:
        if self.request.user.role != "admin" and obj.owner_id != self.request.user.id:
            self.permission_denied(
                self.request,
                message="You do not have permission to modify this property.",
            )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        self._assert_owner_or_admin(instance)
        serializer = PropertyWriteSerializer(
            instance, data=request.data, partial=partial, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        prop = serializer.save()
        output = PropertyListSerializer(
            _base_property_queryset().get(pk=prop.pk),
            context={"request": request, "saved_property_ids": _saved_ids_for_user(request.user)},
        )
        return Response(output.data)

    def perform_destroy(self, instance: Property) -> None:
        self._assert_owner_or_admin(instance)
        instance.availability_status = Property.AvailabilityStatus.REMOVED
        instance.save(update_fields=["availability_status", "updated_at"])


class PropertyImageUploadView(APIView):
    """Upload a validated photo to an owner's property listing."""

    permission_classes = [IsOwnerOrAdmin]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=PropertyImageUploadSerializer, responses={201: PropertyImageSerializer})
    def post(self, request, pk):
        prop = get_object_or_404(Property, pk=pk)
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to upload images for this listing."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = PropertyImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded = serializer.validated_data["image"]

        try:
            safe_filename, clean_bytes = sanitize_uploaded_image(uploaded, max_dimension=1600)
        except DjangoValidationError as exc:
            return Response({"detail": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

        is_primary = serializer.validated_data["is_primary"]
        if is_primary or not prop.images.exists():
            is_primary = True
            prop.images.filter(is_primary=True).update(is_primary=False)

        image_obj = PropertyImage(
            property=prop,
            caption=serializer.validated_data["caption"],
            display_order=serializer.validated_data["display_order"],
            is_primary=is_primary,
        )
        image_obj.image.save(safe_filename, ContentFile(clean_bytes), save=True)
        return Response(
            PropertyImageSerializer(image_obj, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class PropertyImageDeleteView(APIView):
    """Delete a photo from an owner's property listing."""

    permission_classes = [IsOwnerOrAdmin]

    def delete(self, request, pk, image_id):
        prop = get_object_or_404(Property, pk=pk)
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        image_obj = get_object_or_404(PropertyImage, pk=image_id, property=prop)
        was_primary = image_obj.is_primary
        image_obj.image.delete(save=False)
        image_obj.delete()
        if was_primary:
            next_img = prop.images.first()
            if next_img:
                next_img.is_primary = True
                next_img.save(update_fields=["is_primary", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PropertyVideoUploadView(APIView):
    """Upload or remove a walkthrough video for an owner's property listing."""

    permission_classes = [IsOwnerOrAdmin]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=PropertyVideoUploadSerializer, responses={200: PropertyListSerializer})
    def post(self, request, pk):
        prop = get_object_or_404(Property, pk=pk)
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to upload video for this listing."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = PropertyVideoUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded = serializer.validated_data["video"]

        try:
            safe_filename = validate_uploaded_video(uploaded)
        except DjangoValidationError as exc:
            return Response({"detail": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

        if prop.video:
            prop.video.delete(save=False)
        uploaded.seek(0)
        prop.video.save(safe_filename, ContentFile(uploaded.read()), save=True)
        output = PropertyListSerializer(
            _base_property_queryset().get(pk=prop.pk),
            context={"request": request, "saved_property_ids": _saved_ids_for_user(request.user)},
        )
        return Response(output.data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        prop = get_object_or_404(Property, pk=pk)
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if prop.video:
            prop.video.delete(save=False)
            prop.video = None
            prop.save(update_fields=["video", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class SavedPropertyToggleView(APIView):
    """Bookmark or unbookmark an active property."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        prop = get_object_or_404(
            Property, pk=pk, availability_status=Property.AvailabilityStatus.ACTIVE
        )
        _, created = SavedProperty.objects.get_or_create(user=request.user, property=prop)
        return Response(
            {"saved": True, "property_id": str(prop.id)},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        SavedProperty.objects.filter(user=request.user, property_id=pk).delete()
        return Response({"saved": False, "property_id": str(pk)}, status=status.HTTP_200_OK)


class SavedPropertyListView(generics.ListAPIView):
    """List authenticated user's saved active properties."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = PropertyListSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Property.objects.none()
        return _base_property_queryset().filter(
            saved_by__user=self.request.user,
            availability_status=Property.AvailabilityStatus.ACTIVE,
        )

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["saved_property_ids"] = _saved_ids_for_user(self.request.user)
        return ctx


class PropertyReconfirmView(APIView):
    """Allow property owner (or admin) to reconfirm listing freshness and reactivate expired listings."""

    permission_classes = [IsOwnerOrAdmin]

    def post(self, request, pk):
        prop = get_object_or_404(Property, pk=pk)
        if request.user.role != "admin" and prop.owner_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to reconfirm this listing."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if prop.availability_status == Property.AvailabilityStatus.REMOVED:
            return Response(
                {"detail": "Removed listings cannot be reconfirmed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        prop.last_confirmed_at = now
        prop.expires_at = now + timezone.timedelta(days=30)
        if prop.availability_status == Property.AvailabilityStatus.EXPIRED:
            prop.availability_status = Property.AvailabilityStatus.ACTIVE
        prop.save(
            update_fields=["last_confirmed_at", "expires_at", "availability_status", "updated_at"]
        )
        output = PropertyListSerializer(
            _base_property_queryset().get(pk=prop.pk),
            context={"request": request, "saved_property_ids": _saved_ids_for_user(request.user)},
        )
        return Response(output.data, status=status.HTTP_200_OK)
