from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework import serializers

from .models import Vehicle


class VehicleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vehicle
        fields = [
            'id',
            'registration_number',
            'make',
            'model',
            'year_of_manufacture',
            'colour',
            'transmission',
            'fuel_type',
            'seating_capacity',
            'daily_rental_rate',
            'currency',
            'status',
            'description',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'currency',
            'created_at',
            'updated_at',
        ]

    def validate(self, attrs):
        vehicle = self.instance or Vehicle()
        for field, value in attrs.items():
            setattr(vehicle, field, value)

        try:
            vehicle.full_clean()
        except DjangoValidationError as error:
            if hasattr(error, 'message_dict'):
                raise serializers.ValidationError(error.message_dict)
            raise serializers.ValidationError(error.messages)

        return attrs
