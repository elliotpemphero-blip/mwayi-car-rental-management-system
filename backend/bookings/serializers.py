from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone

from rest_framework import serializers

from accounts.models import UserProfile
from vehicles.models import Vehicle

from .models import Booking
from .permissions import is_customer


class BookingSerializer(serializers.ModelSerializer):
    customer_username = serializers.CharField(
        source='customer.username', read_only=True
    )
    vehicle_registration_number = serializers.CharField(
        source='vehicle.registration_number', read_only=True
    )
    vehicle_make = serializers.CharField(source='vehicle.make', read_only=True)
    vehicle_model = serializers.CharField(source='vehicle.model', read_only=True)
    reviewer_username = serializers.CharField(
        source='reviewer.username', read_only=True, allow_null=True
    )

    class Meta:
        model = Booking
        fields = [
            'id',
            'booking_reference',
            'customer',
            'customer_username',
            'vehicle',
            'vehicle_registration_number',
            'vehicle_make',
            'vehicle_model',
            'pickup_date',
            'return_date',
            'pickup_location',
            'return_location',
            'customer_notes',
            'status',
            'reviewer',
            'reviewer_username',
            'reviewed_at',
            'review_notes',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'booking_reference',
            'customer',
            'customer_username',
            'vehicle_registration_number',
            'vehicle_make',
            'vehicle_model',
            'status',
            'reviewer',
            'reviewer_username',
            'reviewed_at',
            'review_notes',
            'created_at',
            'updated_at',
        ]

    def validate(self, attrs):
        request = self.context.get('request')
        if not request or not is_customer(request.user):
            raise serializers.ValidationError(
                'Only authenticated customers can create booking requests.'
            )

        vehicle = attrs.get('vehicle')
        if vehicle.status != Vehicle.Status.AVAILABLE:
            raise serializers.ValidationError(
                {'vehicle': 'Only available vehicles can be booked.'}
            )

        pickup_date = attrs.get('pickup_date')
        return_date = attrs.get('return_date')
        today = timezone.localdate()
        if pickup_date and pickup_date < today:
            raise serializers.ValidationError(
                {'pickup_date': 'Pickup date cannot be in the past.'}
            )
        if pickup_date and return_date and return_date <= pickup_date:
            raise serializers.ValidationError(
                {'return_date': 'Return date must be later than pickup date.'}
            )

        if pickup_date and return_date:
            conflict_exists = Booking.objects.filter(
                vehicle=vehicle,
                status=Booking.Status.APPROVED,
                pickup_date__lt=return_date,
                return_date__gt=pickup_date,
            ).exists()
            if conflict_exists:
                raise serializers.ValidationError(
                    {'vehicle': 'The vehicle is already approved for these dates.'}
                )

        booking = Booking(
            customer=request.user,
            **attrs,
        )
        try:
            booking.full_clean()
        except DjangoValidationError as error:
            if hasattr(error, 'message_dict'):
                raise serializers.ValidationError(error.message_dict)
            raise serializers.ValidationError(error.messages)

        return attrs


class BookingReviewSerializer(serializers.Serializer):
    review_notes = serializers.CharField(required=False, allow_blank=True)
