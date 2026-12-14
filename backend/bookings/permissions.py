from rest_framework.permissions import BasePermission

from accounts.models import UserProfile


def user_role(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return UserProfile.Role.ADMIN

    try:
        return user.profile.role
    except UserProfile.DoesNotExist:
        return None


def is_booking_staff(user):
    return user_role(user) in {
        UserProfile.Role.ADMIN,
        UserProfile.Role.EMPLOYEE,
    }


def is_customer(user):
    return user_role(user) == UserProfile.Role.CUSTOMER


class BookingPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if view.action == 'create':
            return is_customer(request.user)
        if view.action in {'approve', 'reject'}:
            return is_booking_staff(request.user)
        if view.action == 'cancel':
            return is_customer(request.user) or is_booking_staff(request.user)
        if view.action in {'list', 'retrieve'}:
            return is_customer(request.user) or is_booking_staff(request.user)

        return False
