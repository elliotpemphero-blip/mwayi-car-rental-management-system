
from django.contrib import admin
from django.urls import path, include


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/accounts/', include('accounts.urls')),
    path('api/vehicles/', include('vehicles.urls')),
    path('api/bookings/', include('bookings.urls')),
    path('api/rentals/', include('rentals.urls')),
    path('api/charges/', include('rentals.charge_urls')),
    path('api/payments/', include('payments.urls')),
]
