from rest_framework.permissions import BasePermission
from rest_framework.throttling import SimpleRateThrottle


class AuthRateThrottle(SimpleRateThrottle):
    """Strict rate limit for authentication and OTP endpoints (applies to anon and authed users)."""

    scope = "auth"

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        user_part = str(request.user.pk) if request.user and request.user.is_authenticated else "anon"
        return self.cache_format % {"scope": self.scope, "ident": f"{user_part}:{ident}"}


class IsSeeker(BasePermission):
    """Allows access only to authenticated users with the Flat Seeker role."""

    message = "This action is restricted to flat seekers."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "seeker"
        )


class IsOwner(BasePermission):
    """Allows access only to authenticated users with the Property Owner role."""

    message = "This action is restricted to property owners."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "owner"
        )


class IsAdminRole(BasePermission):
    """Allows access only to platform administrators."""

    message = "Administrator access required."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == "admin" or request.user.is_superuser)
        )


class IsOwnerOrAdmin(BasePermission):
    """Allows access to property owners or administrators."""

    message = "Property owner or administrator access required."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role in {"owner", "admin"} or request.user.is_superuser)
        )
