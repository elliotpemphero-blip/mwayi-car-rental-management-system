
from django.urls import path
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

from .views import CustomerRegistrationView, CurrentUserView


urlpatterns = [
    path(
        'register/',
        CustomerRegistrationView.as_view(),
        name='customer-register'
    ),

    path(
        'login/',
        TokenObtainPairView.as_view(),
        name='token-obtain-pair'
    ),

    path(
        'token/refresh/',
        TokenRefreshView.as_view(),
        name='token-refresh'
    ),

    path(
        'me/',
        CurrentUserView.as_view(),
        name='current-user'
    ),
]
