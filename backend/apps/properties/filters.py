from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import BooleanField, Case, Exists, OuterRef, Q, QuerySet, Value, When
from django.utils import timezone

from .models import Property, PropertyImage

SORT_MAPPING = {
    "newest": "-created_at",
    "recently_confirmed": "-last_confirmed_at",
    "rent_asc": "monthly_rent",
    "rent_desc": "-monthly_rent",
}


def filter_and_sort_properties(
    queryset: QuerySet[Property],
    params: dict,
    *,
    active_only: bool = True,
) -> QuerySet[Property]:
    """Apply validated search, attribute, PostGIS spatial, and ordering filters."""
    if active_only:
        now = timezone.now()
        queryset = queryset.filter(
            availability_status=Property.AvailabilityStatus.ACTIVE
        ).filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))

    q = (params.get("q") or "").strip()
    if q:
        queryset = queryset.filter(
            Q(title__icontains=q)
            | Q(description__icontains=q)
            | Q(locality__name__icontains=q)
            | Q(nearby_landmark__icontains=q)
            | Q(approximate_location_label__icontains=q)
        )

    city = (params.get("city") or "").strip()
    if city:
        queryset = queryset.filter(locality__city__iexact=city)

    locality_param = (params.get("locality") or "").strip()
    if locality_param:
        slugs = [s.strip().lower() for s in locality_param.split(",") if s.strip()]
        if slugs:
            queryset = queryset.filter(locality__slug__in=slugs)

    bhk_type = (params.get("bhk_type") or "").strip()
    if bhk_type:
        bhks = [b.strip().lower() for b in bhk_type.split(",") if b.strip()]
        if "pg" in bhks:
            queryset = queryset.filter(
                Q(bhk_type__in=bhks) | Q(property_type=Property.PropertyType.PG_COLIVING)
            )
        else:
            queryset = queryset.filter(bhk_type__in=bhks)

    property_type = (params.get("property_type") or "").strip()
    if property_type:
        queryset = queryset.filter(property_type=property_type)

    furnishing = (params.get("furnishing_status") or "").strip()
    if furnishing:
        queryset = queryset.filter(furnishing_status=furnishing)

    tenant_type = (params.get("preferred_tenant_type") or "").strip()
    if tenant_type and tenant_type != Property.PreferredTenantType.ANY:
        queryset = queryset.filter(
            preferred_tenant_type__in=[tenant_type, Property.PreferredTenantType.ANY]
        )

    gender = (params.get("preferred_gender") or "").strip().lower()
    if gender in {Property.PreferredGender.FEMALE, Property.PreferredGender.MALE}:
        queryset = queryset.filter(preferred_gender=gender)

    if str(params.get("females_only", "")).lower() in {"1", "true", "yes"}:
        queryset = queryset.filter(preferred_gender=Property.PreferredGender.FEMALE)

    min_rent = params.get("min_rent")
    if min_rent is not None and str(min_rent).isdigit():
        queryset = queryset.filter(monthly_rent__gte=int(min_rent))

    max_rent = params.get("max_rent")
    if max_rent is not None and str(max_rent).isdigit():
        queryset = queryset.filter(monthly_rent__lte=int(max_rent))

    min_rooms = params.get("available_rooms_min")
    if min_rooms is not None and str(min_rooms).isdigit():
        queryset = queryset.filter(available_rooms__gte=int(min_rooms))

    if str(params.get("verified_only", "")).lower() in {"1", "true", "yes"}:
        queryset = queryset.filter(is_verified=True)

    amenities_param = (params.get("amenities") or "").strip()
    if amenities_param:
        amenity_slugs = [a.strip().lower() for a in amenities_param.split(",") if a.strip()]
        for slug in amenity_slugs:
            queryset = queryset.filter(amenities__slug=slug)

    lat = params.get("lat")
    lon = params.get("lon")
    radius_km = params.get("radius_km")
    has_geo = False
    if lat is not None and lon is not None:
        try:
            ref_point = Point(float(lon), float(lat), srid=4326)
            has_geo = True
            queryset = queryset.annotate(distance=Distance("location", ref_point))
            if radius_km is not None:
                km_val = float(radius_km)
                if km_val > 0:
                    queryset = queryset.filter(location__distance_lte=(ref_point, D(km=km_val)))
        except (TypeError, ValueError):
            pass

    queryset = queryset.annotate(
        _has_media=Case(
            When(
                Exists(PropertyImage.objects.filter(property_id=OuterRef("pk")))
                | (Q(video__isnull=False) & ~Q(video="")),
                then=Value(True),
            ),
            default=Value(False),
            output_field=BooleanField(),
        )
    )

    ordering_key = (params.get("ordering") or "").strip()
    if ordering_key == "distance" and has_geo:
        queryset = queryset.order_by("distance", "-_has_media", "-last_confirmed_at")
    elif ordering_key in {"rent_asc", "rent_desc"}:
        queryset = queryset.order_by(SORT_MAPPING[ordering_key], "-_has_media", "-created_at")
    elif ordering_key in SORT_MAPPING:
        queryset = queryset.order_by("-_has_media", SORT_MAPPING[ordering_key], "-created_at")
    else:
        queryset = queryset.order_by("-_has_media", "-is_verified", "-last_confirmed_at", "-created_at")

    return queryset.distinct()
