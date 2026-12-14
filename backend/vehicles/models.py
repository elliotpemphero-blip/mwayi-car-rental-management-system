from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Vehicle(models.Model):
    class Transmission(models.TextChoices):
        MANUAL = 'MANUAL', 'Manual'
        AUTOMATIC = 'AUTOMATIC', 'Automatic'

    class FuelType(models.TextChoices):
        PETROL = 'PETROL', 'Petrol'
        DIESEL = 'DIESEL', 'Diesel'
        HYBRID = 'HYBRID', 'Hybrid'
        ELECTRIC = 'ELECTRIC', 'Electric'

    class Status(models.TextChoices):
        AVAILABLE = 'AVAILABLE', 'Available'
        RENTED = 'RENTED', 'Rented'
        MAINTENANCE = 'MAINTENANCE', 'Maintenance'
        INACTIVE = 'INACTIVE', 'Inactive'

    class Currency(models.TextChoices):
        MWK = 'MWK', 'Malawi Kwacha'

    registration_number = models.CharField(max_length=20, unique=True)
    make = models.CharField(max_length=100)
    model = models.CharField(max_length=100)
    year_of_manufacture = models.PositiveIntegerField(
        validators=[
            MinValueValidator(1886),
            MaxValueValidator(date.today().year),
        ]
    )
    colour = models.CharField(max_length=50, blank=True)
    transmission = models.CharField(
        max_length=9,
        choices=Transmission.choices,
    )
    fuel_type = models.CharField(
        max_length=8,
        choices=FuelType.choices,
    )
    seating_capacity = models.PositiveIntegerField(
        validators=[MinValueValidator(1)]
    )
    daily_rental_rate = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    currency = models.CharField(
        max_length=3,
        choices=Currency.choices,
        default=Currency.MWK,
    )
    status = models.CharField(
        max_length=11,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['registration_number']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(daily_rental_rate__gte=0),
                name='vehicle_daily_rate_non_negative',
            ),
            models.CheckConstraint(
                condition=models.Q(seating_capacity__gt=0),
                name='vehicle_seating_capacity_positive',
            ),
        ]

    def clean(self):
        super().clean()
        if self.year_of_manufacture and self.year_of_manufacture > date.today().year:
            raise ValidationError(
                {'year_of_manufacture': 'The manufacture year cannot be in the future.'}
            )

    def __str__(self):
        return f'{self.registration_number} - {self.make} {self.model}'
