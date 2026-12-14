from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        'booking_reference',
        'customer',
        'vehicle',
        'pickup_date',
        'return_date',
        'status',
        'created_at',
        'reviewer',
    )
    list_filter = ('status', 'pickup_date', 'return_date', 'created_at')
    search_fields = (
        'booking_reference',
        'customer__username',
        'vehicle__registration_number',
    )
    ordering = ('-created_at',)
    readonly_fields = (
        'booking_reference',
        'customer',
        'status',
        'reviewer',
        'reviewed_at',
        'review_notes',
        'created_at',
        'updated_at',
    )
