from django.contrib import admin

from .models import Vehicle


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = (
        'registration_number',
        'make',
        'model',
        'year_of_manufacture',
        'daily_rental_rate',
        'status',
        'transmission',
        'fuel_type',
    )
    list_filter = ('status', 'transmission', 'fuel_type', 'year_of_manufacture')
    search_fields = ('registration_number', 'make', 'model')
    ordering = ('registration_number',)
