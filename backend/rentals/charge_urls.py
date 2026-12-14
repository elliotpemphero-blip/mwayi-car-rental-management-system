from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import RentalChargeViewSet


router = DefaultRouter()
router.register('', RentalChargeViewSet, basename='rental-charge')


urlpatterns = [
    path('', include(router.urls)),
]
