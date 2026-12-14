from datetime import datetime, time
from decimal import Decimal
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from bookings.models import Booking


def generate_rental_reference():
    return f'MCR-RENT-{timezone.localdate():%Y%m%d}-{uuid4().hex[:8].upper()}'


def scheduled_collection_at(booking):
    naive_datetime = datetime.combine(booking.pickup_date, time.min)
    return timezone.make_aware(naive_datetime)


def scheduled_return_at(booking):
    naive_datetime = datetime.combine(booking.return_date, time.max)
    return timezone.make_aware(naive_datetime)


class Rental(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = 'SCHEDULED', 'Scheduled'
        ACTIVE = 'ACTIVE', 'Active'
        COMPLETED = 'COMPLETED', 'Completed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    rental_reference = models.CharField(
        max_length=31,
        unique=True,
        default=generate_rental_reference,
        editable=False,
    )
    booking = models.OneToOneField(
        Booking,
        on_delete=models.PROTECT,
        related_name='rental',
    )
    status = models.CharField(
        max_length=9,
        choices=Status.choices,
        default=Status.SCHEDULED,
    )
    daily_rate_snapshot = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    expected_collection_at = models.DateTimeField()
    actual_collection_at = models.DateTimeField(null=True, blank=True)
    expected_return_at = models.DateTimeField()
    actual_return_at = models.DateTimeField(null=True, blank=True)

    collection_mileage = models.PositiveIntegerField(null=True, blank=True)
    collection_fuel_level = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    collection_condition = models.TextField(blank=True)
    collection_notes = models.TextField(blank=True)
    collected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='rental_collections',
        null=True,
        blank=True,
    )

    return_mileage = models.PositiveIntegerField(null=True, blank=True)
    return_fuel_level = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    return_condition = models.TextField(blank=True)
    damage_reported = models.BooleanField(default=False)
    damage_description = models.TextField(blank=True)
    return_notes = models.TextField(blank=True)
    returned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='rental_returns',
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(collection_mileage__gte=0),
                name='rental_collection_mileage_non_negative',
            ),
            models.CheckConstraint(
                condition=models.Q(return_mileage__gte=0),
                name='rental_return_mileage_non_negative',
            ),
        ]

    @property
    def is_overdue(self):
        return (
            self.status == self.Status.ACTIVE
            and self.actual_return_at is None
            and timezone.now() > self.expected_return_at
        )

    def clean(self):
        super().clean()

        if self.booking_id and self.booking.status != Booking.Status.APPROVED:
            raise ValidationError(
                {'booking': 'A rental can only be created from an approved booking.'}
            )
        if (
            self.expected_collection_at
            and self.expected_return_at
            and self.expected_return_at <= self.expected_collection_at
        ):
            raise ValidationError(
                {'expected_return_at': 'Expected return time must be later than collection time.'}
            )
        if (
            self.actual_collection_at
            and self.actual_return_at
            and self.actual_return_at < self.actual_collection_at
        ):
            raise ValidationError(
                {'actual_return_at': 'Return time cannot precede collection time.'}
            )
        if (
            self.collection_mileage is not None
            and self.return_mileage is not None
            and self.return_mileage < self.collection_mileage
        ):
            raise ValidationError(
                {'return_mileage': 'Return mileage cannot be lower than collection mileage.'}
            )
        if self.damage_reported and not self.damage_description.strip():
            raise ValidationError(
                {'damage_description': 'Describe the reported damage.'}
            )

    def __str__(self):
        return f'{self.rental_reference} - {self.booking.vehicle.registration_number}'


class RentalCharge(models.Model):
    class Currency(models.TextChoices):
        MWK = 'MWK', 'Malawi Kwacha'

    class Category(models.TextChoices):
        FUEL = 'FUEL', 'Fuel'
        CLEANING = 'CLEANING', 'Cleaning'
        DAMAGE = 'DAMAGE', 'Damage'
        OTHER = 'OTHER', 'Other'

    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        VOIDED = 'VOIDED', 'Voided'

    rental = models.ForeignKey(
        Rental,
        on_delete=models.PROTECT,
        related_name='charges',
    )
    description = models.CharField(max_length=255)
    category = models.CharField(max_length=8, choices=Category.choices)
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    currency = models.CharField(
        max_length=3,
        choices=Currency.choices,
        default='MWK',
    )
    status = models.CharField(
        max_length=6,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='recorded_rental_charges',
    )
    recorded_at = models.DateTimeField(default=timezone.now)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='voided_rental_charges',
        null=True,
        blank=True,
    )
    voided_at = models.DateTimeField(null=True, blank=True)
    void_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-recorded_at', '-created_at']
        indexes = [
            models.Index(fields=['rental', 'status']),
            models.Index(fields=['category']),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name='rental_charge_amount_positive',
            ),
        ]

    def clean(self):
        super().clean()
        if self.amount is not None and self.amount <= 0:
            raise ValidationError({'amount': 'Charge amount must be greater than zero.'})
        if self.status == self.Status.VOIDED and not self.void_reason.strip():
            raise ValidationError({'void_reason': 'A void reason is required.'})

    def __str__(self):
        return f'{self.rental.rental_reference} - {self.description} - MWK {self.amount}'
