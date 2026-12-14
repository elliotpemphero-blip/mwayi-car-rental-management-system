from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from vehicles.models import Vehicle


def generate_booking_reference():
    return f'MCR-{timezone.localdate():%Y%m%d}-{uuid4().hex[:8].upper()}'


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'
        CANCELLED = 'CANCELLED', 'Cancelled'

    booking_reference = models.CharField(
        max_length=25,
        unique=True,
        default=generate_booking_reference,
        editable=False,
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    vehicle = models.ForeignKey(
        Vehicle,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    pickup_date = models.DateField()
    return_date = models.DateField()
    pickup_location = models.CharField(max_length=255, blank=True)
    return_location = models.CharField(max_length=255, blank=True)
    customer_notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='reviewed_bookings',
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(return_date__gt=models.F('pickup_date')),
                name='booking_return_after_pickup',
            ),
        ]

    def clean(self):
        super().clean()

        if self.pickup_date and self.return_date and self.return_date <= self.pickup_date:
            raise ValidationError(
                {'return_date': 'Return date must be later than pickup date.'}
            )

        if self._state.adding and self.pickup_date and self.pickup_date < timezone.localdate():
            raise ValidationError(
                {'pickup_date': 'Pickup date cannot be in the past.'}
            )

    def __str__(self):
        return f'{self.booking_reference} - {self.customer.username} - {self.vehicle}'
