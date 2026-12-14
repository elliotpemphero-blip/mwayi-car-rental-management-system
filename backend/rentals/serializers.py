from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction

from rest_framework import serializers

from bookings.models import Booking

from .models import Rental, scheduled_collection_at, scheduled_return_at


class RentalSerializer(serializers.ModelSerializer):
    booking_reference = serializers.CharField(
        source='booking.booking_reference', read_only=True
    )
    customer_username = serializers.CharField(
        source='booking.customer.username', read_only=True
    )
    vehicle_registration_number = serializers.CharField(
        source='booking.vehicle.registration_number', read_only=True
    )
    vehicle_make = serializers.CharField(
        source='booking.vehicle.make', read_only=True
    )
    vehicle_model = serializers.CharField(
        source='booking.vehicle.model', read_only=True
    )
    collected_by_username = serializers.CharField(
        source='collected_by.username', read_only=True, allow_null=True
    )
    returned_by_username = serializers.CharField(
        source='returned_by.username', read_only=True, allow_null=True
    )
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = Rental
        fields = [
            'id',
            'rental_reference',
            'booking',
            'booking_reference',
            'customer_username',
            'vehicle_registration_number',
            'vehicle_make',
            'vehicle_model',
            'status',
            'expected_collection_at',
            'actual_collection_at',
            'expected_return_at',
            'actual_return_at',
            'collection_mileage',
            'collection_fuel_level',
            'collection_condition',
            'collection_notes',
            'collected_by',
            'collected_by_username',
            'return_mileage',
            'return_fuel_level',
            'return_condition',
            'damage_reported',
            'damage_description',
            'return_notes',
            'returned_by',
            'returned_by_username',
            'is_overdue',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'rental_reference',
            'booking_reference',
            'customer_username',
            'vehicle_registration_number',
            'vehicle_make',
            'vehicle_model',
            'status',
            'expected_collection_at',
            'actual_collection_at',
            'expected_return_at',
            'actual_return_at',
            'collection_mileage',
            'collection_fuel_level',
            'collection_condition',
            'collection_notes',
            'collected_by',
            'collected_by_username',
            'return_mileage',
            'return_fuel_level',
            'return_condition',
            'damage_reported',
            'damage_description',
            'return_notes',
            'returned_by',
            'returned_by_username',
            'is_overdue',
            'created_at',
            'updated_at',
        ]

    def validate_booking(self, booking):
        if booking.status != Booking.Status.APPROVED:
            raise serializers.ValidationError(
                'A rental can only be created from an approved booking.'
            )
        if hasattr(booking, 'rental'):
            raise serializers.ValidationError(
                'This booking already has a rental.'
            )
        return booking

    def create(self, validated_data):
        booking_id = validated_data['booking'].pk
        with transaction.atomic():
            booking = Booking.objects.select_for_update().select_related(
                'customer', 'vehicle'
            ).get(pk=booking_id)
            if booking.status != Booking.Status.APPROVED:
                raise serializers.ValidationError(
                    'A rental can only be created from an approved booking.'
                )
            if Rental.objects.filter(booking=booking).exists():
                raise serializers.ValidationError(
                    'This booking already has a rental.'
                )

            rental = Rental(
                booking=booking,
                expected_collection_at=scheduled_collection_at(booking),
                expected_return_at=scheduled_return_at(booking),
            )
            try:
                rental.full_clean()
            except DjangoValidationError as error:
                raise serializers.ValidationError(error.message_dict)
            rental.save()
            return rental


class CollectionSerializer(serializers.Serializer):
    collection_mileage = serializers.IntegerField(min_value=0)
    collection_fuel_level = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=0,
        max_value=100,
    )
    collection_condition = serializers.CharField()
    collection_notes = serializers.CharField(required=False, allow_blank=True)


class ReturnSerializer(serializers.Serializer):
    return_mileage = serializers.IntegerField(min_value=0)
    return_fuel_level = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=0,
        max_value=100,
    )
    return_condition = serializers.CharField()
    damage_reported = serializers.BooleanField(default=False)
    damage_description = serializers.CharField(required=False, allow_blank=True)
    return_notes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if attrs.get('damage_reported') and not attrs.get('damage_description', '').strip():
            raise serializers.ValidationError(
                {'damage_description': 'Describe the reported damage.'}
            )
        return attrs
