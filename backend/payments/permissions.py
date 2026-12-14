from rest_framework.permissions import BasePermission

from rentals.permissions import is_rental_customer, is_rental_staff


class PaymentPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if view.action in {'create', 'change_status'}:
            return is_rental_staff(request.user)
        if view.action in {
            'list',
            'retrieve',
            'rental_history',
            'rental_summary',
        }:
            return is_rental_staff(request.user) or is_rental_customer(request.user)
        return False
