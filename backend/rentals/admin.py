from django.contrib import admin

from .models import Rental


@admin.register(Rental)
class RentalAdmin(admin.ModelAdmin):
    list_display = (
        'rental_reference',
        'booking',
        'customer_username',
        'vehicle_registration_number',
        'status',
        'expected_return_at',
        'actual_collection_at',
        'actual_return_at',
        'created_at',
    )
    list_filter = ('status', 'damage_reported', 'created_at')
    search_fields = (
        'rental_reference',
        'booking__booking_reference',
        'booking__customer__username',
        'booking__vehicle__registration_number',
    )
    ordering = ('-created_at',)
    readonly_fields = (
        'rental_reference',
        'booking',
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
        'return_mileage',
        'return_fuel_level',
        'return_condition',
        'damage_reported',
        'damage_description',
        'return_notes',
        'returned_by',
        'created_at',
        'updated_at',
    )

    @admin.display(description='Customer')
    def customer_username(self, obj):
        return obj.booking.customer.username

    @admin.display(description='Vehicle')
    def vehicle_registration_number(self, obj):
        return obj.booking.vehicle.registration_number
