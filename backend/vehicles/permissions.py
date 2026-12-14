from rest_framework.permissions import BasePermission, SAFE_METHODS

from accounts.models import UserProfile


def is_fleet_staff(user):
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True

    try:
        role = user.profile.role
    except UserProfile.DoesNotExist:
        return False

    return role in {UserProfile.Role.ADMIN, UserProfile.Role.EMPLOYEE}


class VehiclePermission(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return is_fleet_staff(request.user)
