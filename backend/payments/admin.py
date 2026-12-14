from django.contrib import admin

from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        'payment_reference',
        'rental',
        'customer_username',
        'amount',
        'currency',
        'method',
        'status',
        'payment_date',
        'recorded_by',
    )
    list_filter = ('method', 'status', 'currency', 'payment_date')
    search_fields = (
        'payment_reference',
        'external_transaction_reference',
        'rental__rental_reference',
        'rental__booking__customer__username',
    )
    ordering = ('-payment_date', '-created_at')
    readonly_fields = (
        'payment_reference',
        'rental',
        'amount',
        'currency',
        'method',
        'status',
        'external_transaction_reference',
        'payment_date',
        'recorded_by',
        'notes',
        'created_at',
        'updated_at',
    )

    @admin.display(description='Customer')
    def customer_username(self, obj):
        return obj.rental.booking.customer.username
