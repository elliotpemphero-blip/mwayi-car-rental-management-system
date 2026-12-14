from rest_framework.permissions import BasePermission

from accounts.models import UserProfile


def rental_user_role(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return UserProfile.Role.ADMIN

    try:
        return user.profile.role
    except UserProfile.DoesNotExist:
        return None


def is_rental_staff(user):
    return rental_user_role(user) in {
        UserProfile.Role.ADMIN,
        UserProfile.Role.EMPLOYEE,
    }


def is_rental_customer(user):
    return rental_user_role(user) == UserProfile.Role.CUSTOMER


class RentalPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if view.action == 'create':
            return is_rental_staff(request.user)
        if view.action in {'collect', 'return_vehicle', 'cancel'}:
            return is_rental_staff(request.user)
        if view.action in {'pricing', 'financial_summary'}:
            return is_rental_staff(request.user) or is_rental_customer(request.user)
        if view.action == 'charges':
            if request.method == 'GET':
                return is_rental_staff(request.user) or is_rental_customer(request.user)
            return is_rental_staff(request.user)
        if view.action in {'list', 'retrieve'}:
            return is_rental_staff(request.user) or is_rental_customer(request.user)
        return False


class RentalChargePermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if view.action in {'create', 'void'}:
            return is_rental_staff(request.user)
        if view.action in {'list', 'retrieve'}:
            return is_rental_staff(request.user) or is_rental_customer(request.user)
        return False
