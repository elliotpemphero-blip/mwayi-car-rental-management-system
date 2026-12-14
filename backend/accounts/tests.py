import time

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .models import UserProfile


class AccountsApiTests(APITestCase):
    registration_data = {
        'username': 'api_test_customer',
        'first_name': 'API',
        'last_name': 'Customer',
        'email': 'api_test_customer@example.com',
        'password': 'A-strong-test-password-123!',
        'phone_number': '+265991234567',
        'address': 'Test address',
    }

    def setUp(self):
        self.user = User.objects.create_user(
            username='existing_customer',
            first_name='Existing',
            last_name='Customer',
            email='existing_customer@example.com',
            password='A-strong-test-password-123!',
        )
        UserProfile.objects.create(
            user=self.user,
            role=UserProfile.Role.CUSTOMER,
        )

    def test_registration_creates_customer_profile(self):
        response = self.client.post('/api/accounts/register/', self.registration_data)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        registered_user = User.objects.get(username='api_test_customer')
        self.assertTrue(
            UserProfile.objects.filter(
                user=registered_user,
                role=UserProfile.Role.CUSTOMER,
            ).exists()
        )
        self.assertNotIn('password', response.data)

    def test_login_returns_access_and_refresh_tokens(self):
        response = self.client.post(
            '/api/accounts/login/',
            {
                'username': 'existing_customer',
                'password': 'A-strong-test-password-123!',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_current_user_requires_authentication_and_returns_profile_role(self):
        unauthenticated_response = self.client.get('/api/accounts/me/')
        self.assertEqual(
            unauthenticated_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        login_response = self.client.post(
            '/api/accounts/login/',
            {
                'username': 'existing_customer',
                'password': 'A-strong-test-password-123!',
            },
        )
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}"
        )
        response = self.client.get('/api/accounts/me/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {
                'username': 'existing_customer',
                'first_name': 'Existing',
                'last_name': 'Customer',
                'email': 'existing_customer@example.com',
                'role': UserProfile.Role.CUSTOMER,
            },
        )
        self.assertNotIn('password', response.data)
        self.assertNotIn('access', response.data)
        self.assertNotIn('refresh', response.data)

    def test_current_user_handles_missing_profile(self):
        self.user.profile.delete()
        access_token = str(AccessToken.for_user(self.user))
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')

        response = self.client.get('/api/accounts/me/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data['role'])

    def test_invalid_and_expired_access_tokens_are_rejected(self):
        invalid_response = self.client.get(
            '/api/accounts/me/',
            HTTP_AUTHORIZATION='Bearer not-a-valid-token',
        )
        self.assertEqual(invalid_response.status_code, status.HTTP_401_UNAUTHORIZED)

        expired_token = AccessToken.for_user(self.user)
        expired_token['exp'] = int(time.time()) - 1
        expired_response = self.client.get(
            '/api/accounts/me/',
            HTTP_AUTHORIZATION=f'Bearer {str(expired_token)}',
        )
        self.assertEqual(expired_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_endpoint_returns_new_access_token(self):
        refresh_token = str(RefreshToken.for_user(self.user))
        response = self.client.post(
            '/api/accounts/token/refresh/',
            {'refresh': refresh_token},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
