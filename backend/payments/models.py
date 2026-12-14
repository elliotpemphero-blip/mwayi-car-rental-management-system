from decimal import Decimal
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from rentals.models import Rental


def generate_payment_reference():
    return f'MCR-PAY-{timezone.localdate():%Y%m%d}-{uuid4().hex[:8].upper()}'


class Payment(models.Model):
    class Method(models.TextChoices):
        CASH = 'CASH', 'Cash'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Bank transfer'
        MOBILE_MONEY = 'MOBILE_MONEY', 'Mobile money'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        COMPLETED = 'COMPLETED', 'Completed'
        FAILED = 'FAILED', 'Failed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    class Currency(models.TextChoices):
        MWK = 'MWK', 'Malawi Kwacha'

    payment_reference = models.CharField(
        max_length=31,
        unique=True,
        default=generate_payment_reference,
        editable=False,
    )
    rental = models.ForeignKey(
        Rental,
        on_delete=models.PROTECT,
        related_name='payments',
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    currency = models.CharField(
        max_length=3,
        choices=Currency.choices,
        default=Currency.MWK,
    )
    method = models.CharField(max_length=13, choices=Method.choices)
    status = models.CharField(
        max_length=9,
        choices=Status.choices,
        default=Status.COMPLETED,
    )
    external_transaction_reference = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
    )
    payment_date = models.DateTimeField(default=timezone.now)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='recorded_payments',
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-payment_date', '-created_at']
        indexes = [
            models.Index(fields=['rental', 'status']),
            models.Index(fields=['payment_date']),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name='payment_amount_positive',
            ),
        ]

    def clean(self):
        super().clean()
        if self.amount is not None and self.amount <= 0:
            raise ValidationError({'amount': 'Payment amount must be greater than zero.'})
        if self.rental_id and self.rental.status == Rental.Status.CANCELLED:
            raise ValidationError(
                {'rental': 'Payments cannot be recorded against a cancelled rental.'}
            )

    def __str__(self):
        return f'{self.payment_reference} - MWK {self.amount}'
