from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db.models import Sum
from django.utils import timezone

from .models import Rental, RentalCharge


SECONDS_PER_DAY = 24 * 60 * 60
MICROSECONDS_PER_SECOND = 1_000_000


def calculate_chargeable_days(collection_at, return_at):
    """Return chargeable 24-hour periods using actual aware timestamps."""
    if not timezone.is_aware(collection_at) or not timezone.is_aware(return_at):
        raise ValidationError('Collection and return timestamps must be timezone-aware.')
    if return_at < collection_at:
        raise ValidationError('Return timestamp cannot precede collection timestamp.')

    duration = return_at - collection_at
    elapsed_microseconds = (
        duration.days * SECONDS_PER_DAY * MICROSECONDS_PER_SECOND
        + duration.seconds * MICROSECONDS_PER_SECOND
        + duration.microseconds
    )
    period_microseconds = SECONDS_PER_DAY * MICROSECONDS_PER_SECOND
    return max(
        1,
        (elapsed_microseconds + period_microseconds - 1) // period_microseconds,
    )


def elapsed_seconds(collection_at, return_at):
    if not timezone.is_aware(collection_at) or not timezone.is_aware(return_at):
        raise ValidationError('Collection and return timestamps must be timezone-aware.')
    if return_at < collection_at:
        raise ValidationError('Return timestamp cannot precede collection timestamp.')
    duration = return_at - collection_at
    return duration.days * SECONDS_PER_DAY + duration.seconds


def get_completed_payment_total(rental):
    # Imported lazily to avoid a model import cycle between Rentals and Payments.
    from payments.models import Payment

    return (
        Payment.objects.filter(
            rental=rental,
            status=Payment.Status.COMPLETED,
        ).aggregate(total=Sum('amount'))['total']
        or Decimal('0.00')
    )


def get_rental_pricing(rental):
    active_charges = RentalCharge.objects.filter(
        rental=rental,
        status=RentalCharge.Status.ACTIVE,
    )
    total_additional_charges = (
        active_charges.aggregate(total=Sum('amount'))['total']
        or Decimal('0.00')
    )
    completed_payments = get_completed_payment_total(rental)

    pricing_available = all(
        (
            rental.daily_rate_snapshot is not None,
            rental.actual_collection_at is not None,
            rental.actual_return_at is not None,
        )
    )
    chargeable_days = None
    elapsed = None
    base_charge = None
    total_rental_amount = None
    outstanding_balance = None
    completion_status = 'UNKNOWN_TOTAL'

    if pricing_available:
        chargeable_days = calculate_chargeable_days(
            rental.actual_collection_at,
            rental.actual_return_at,
        )
        elapsed = elapsed_seconds(
            rental.actual_collection_at,
            rental.actual_return_at,
        )
        base_charge = rental.daily_rate_snapshot * Decimal(chargeable_days)
        total_rental_amount = base_charge + total_additional_charges
        outstanding_balance = total_rental_amount - completed_payments
        if outstanding_balance == 0:
            completion_status = 'PAID'
        elif completed_payments == 0:
            completion_status = 'UNPAID'
        elif outstanding_balance > 0:
            completion_status = 'PARTIALLY_PAID'
        else:
            completion_status = 'OVERPAID_EXISTING_RECORD'

    return {
        'rental': rental.pk,
        'rental_reference': rental.rental_reference,
        'currency': 'MWK',
        'daily_rate_snapshot': rental.daily_rate_snapshot,
        'actual_collection_at': rental.actual_collection_at,
        'actual_return_at': rental.actual_return_at,
        'elapsed_seconds': elapsed,
        'chargeable_days': chargeable_days,
        'base_rental_charge': base_charge,
        'total_additional_charges': total_additional_charges,
        'total_rental_amount': total_rental_amount,
        'total_completed_payments': completed_payments,
        'outstanding_balance': outstanding_balance,
        'payment_completion_status': completion_status,
        'pricing_available': pricing_available,
    }
