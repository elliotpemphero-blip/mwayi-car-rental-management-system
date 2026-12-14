from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction

from rest_framework import serializers

from rentals.models import Rental
from rentals.pricing import get_rental_pricing

from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    rental_reference = serializers.CharField(
        source='rental.rental_reference', read_only=True
    )
    customer_username = serializers.CharField(
        source='rental.booking.customer.username', read_only=True
    )
    vehicle_registration_number = serializers.CharField(
        source='rental.booking.vehicle.registration_number', read_only=True
    )
    recorded_by_username = serializers.CharField(
        source='recorded_by.username', read_only=True
    )

    class Meta:
        model = Payment
        fields = [
            'id',
            'payment_reference',
            'rental',
            'rental_reference',
            'customer_username',
            'vehicle_registration_number',
            'amount',
            'currency',
            'method',
            'status',
            'external_transaction_reference',
            'payment_date',
            'recorded_by',
            'recorded_by_username',
            'notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'payment_reference',
            'rental_reference',
            'customer_username',
            'vehicle_registration_number',
            'currency',
            'payment_date',
            'recorded_by',
            'recorded_by_username',
            'created_at',
            'updated_at',
        ]

    def validate_external_transaction_reference(self, value):
        return value.strip() or None

    def validate(self, attrs):
        rental = attrs.get('rental')
        if rental and rental.status == Rental.Status.CANCELLED:
            raise serializers.ValidationError(
                {'rental': 'Payments cannot be recorded against a cancelled rental.'}
            )
        return attrs

    def create(self, validated_data):
        recorded_by = validated_data.pop('recorded_by')
        rental_id = validated_data['rental'].pk

        try:
            with transaction.atomic():
                rental = Rental.objects.select_for_update().get(pk=rental_id)
                if rental.status == Rental.Status.CANCELLED:
                    raise serializers.ValidationError(
                        {'rental': 'Payments cannot be recorded against a cancelled rental.'}
                    )
                payment_status = validated_data.get(
                    'status', Payment.Status.COMPLETED
                )
                pricing = get_rental_pricing(rental)
                if (
                    pricing['total_rental_amount'] is not None
                    and payment_status in {
                        Payment.Status.PENDING,
                        Payment.Status.COMPLETED,
                    }
                    and validated_data['amount'] > pricing['outstanding_balance']
                ):
                    raise serializers.ValidationError(
                        {'amount': 'Payment exceeds the remaining outstanding balance.'}
                    )
                payment = Payment(
                    recorded_by=recorded_by,
                    **validated_data,
                )
                payment.full_clean()
                payment.save()
                return payment
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.message_dict)
        except IntegrityError:
            raise serializers.ValidationError(
                {'external_transaction_reference': 'This transaction reference already exists.'}
            )


class PaymentStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Payment.Status.choices)


class PaymentSummarySerializer(serializers.Serializer):
    rental = serializers.IntegerField()
    rental_reference = serializers.CharField()
    currency = serializers.ChoiceField(choices=Payment.Currency.choices)
    daily_rate_snapshot = serializers.DecimalField(
        max_digits=10, decimal_places=2, allow_null=True
    )
    chargeable_days = serializers.IntegerField(allow_null=True)
    base_rental_charge = serializers.DecimalField(
        max_digits=12, decimal_places=2, allow_null=True
    )
    total_additional_charges = serializers.DecimalField(
        max_digits=12, decimal_places=2
    )
    total_rental_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, allow_null=True
    )
    rental_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, allow_null=True
    )
    total_completed_payments = serializers.DecimalField(
        max_digits=12, decimal_places=2
    )
    outstanding_balance = serializers.DecimalField(
        max_digits=12, decimal_places=2, allow_null=True
    )
    payment_completion_status = serializers.CharField()
    payment_count = serializers.IntegerField()
