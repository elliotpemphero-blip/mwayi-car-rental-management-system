from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import UserProfile

from .models import Vehicle
from .serializers import VehicleSerializer


class VehicleTestDataMixin:
    vehicle_data = {
        'registration_number': 'MCR-001',
        'make': 'Toyota',
        'model': 'Corolla',
        'year_of_manufacture': 2022,
        'colour': 'White',
        'transmission': Vehicle.Transmission.AUTOMATIC,
        'fuel_type': Vehicle.FuelType.PETROL,
        'seating_capacity': 5,
        'daily_rental_rate': '75000.00',
        'status': Vehicle.Status.AVAILABLE,
        'description': 'Reliable rental vehicle',
    }

    def create_vehicle(self, **overrides):
        data = {**self.vehicle_data, **overrides}
        return Vehicle.objects.create(**data)

    def create_user(self, username, role=None, is_superuser=False):
        user = User.objects.create_user(
            username=username,
            password='A-strong-test-password-123!',
            is_superuser=is_superuser,
        )
        if role:
            UserProfile.objects.create(user=user, role=role)
        return user

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {str(AccessToken.for_user(user))}'
        )


class VehicleModelTests(VehicleTestDataMixin, APITestCase):
    def test_vehicle_creation_and_string_representation(self):
        vehicle = self.create_vehicle()

        self.assertEqual(vehicle.registration_number, 'MCR-001')
        self.assertEqual(str(vehicle), 'MCR-001 - Toyota Corolla')
        self.assertEqual(vehicle.currency, Vehicle.Currency.MWK)

    def test_registration_number_is_unique(self):
        self.create_vehicle()
        duplicate = Vehicle(**self.vehicle_data)

        with self.assertRaises(ValidationError):
            duplicate.full_clean()

    def test_invalid_rate_year_and_seating_capacity_fail_validation(self):
        invalid_values = [
            {'daily_rental_rate': Decimal('-1.00')},
            {'year_of_manufacture': date.today().year + 1},
            {'seating_capacity': 0},
        ]

        for values in invalid_values:
            with self.subTest(values=values):
                vehicle = Vehicle(**{**self.vehicle_data, **values})
                with self.assertRaises(ValidationError):
                    vehicle.full_clean()

    def test_status_choices_are_defined(self):
        self.assertEqual(
            {value for value, _label in Vehicle.Status.choices},
            {'AVAILABLE', 'RENTED', 'MAINTENANCE', 'INACTIVE'},
        )

    def test_required_fields_are_enforced_by_serializer(self):
        data = self.vehicle_data.copy()
        del data['make']

        serializer = VehicleSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn('make', serializer.errors)


class VehicleApiTests(VehicleTestDataMixin, APITestCase):
    def setUp(self):
        self.employee = self.create_user(
            'vehicle_employee', UserProfile.Role.EMPLOYEE
        )
        self.admin = self.create_user('vehicle_admin', UserProfile.Role.ADMIN)
        self.customer = self.create_user(
            'vehicle_customer', UserProfile.Role.CUSTOMER
        )
        self.available_vehicle = self.create_vehicle()
        self.rented_vehicle = self.create_vehicle(
            registration_number='MCR-002',
            status=Vehicle.Status.RENTED,
        )
        self.maintenance_vehicle = self.create_vehicle(
            registration_number='MCR-003',
            make='Honda',
            status=Vehicle.Status.MAINTENANCE,
        )

    def test_public_list_and_retrieve_only_available_vehicles(self):
        list_response = self.client.get('/api/vehicles/')
        retrieve_response = self.client.get(
            f'/api/vehicles/{self.available_vehicle.pk}/'
        )
        unavailable_response = self.client.get(
            f'/api/vehicles/{self.rented_vehicle.pk}/'
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)
        self.assertEqual(retrieve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(unavailable_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_customer_can_view_available_vehicles_but_not_manage_them(self):
        self.authenticate(self.customer)
        update_data = {'description': 'Customer must not change this'}

        list_response = self.client.get('/api/vehicles/')
        create_response = self.client.post('/api/vehicles/', self.vehicle_data)
        update_response = self.client.patch(
            f'/api/vehicles/{self.available_vehicle.pk}/', update_data
        )
        delete_response = self.client.delete(
            f'/api/vehicles/{self.available_vehicle.pk}/'
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(delete_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_users_cannot_manage_vehicles(self):
        response = self.client.post('/api/vehicles/', self.vehicle_data)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_employee_can_create_update_status_and_delete(self):
        self.authenticate(self.employee)
        create_data = {**self.vehicle_data, 'registration_number': 'MCR-004'}

        create_response = self.client.post('/api/vehicles/', create_data)
        vehicle_id = create_response.data['id']
        update_response = self.client.patch(
            f'/api/vehicles/{vehicle_id}/',
            {'status': Vehicle.Status.RENTED},
        )
        delete_response = self.client.delete(f'/api/vehicles/{vehicle_id}/')

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data['status'], Vehicle.Status.RENTED)
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Vehicle.objects.filter(pk=vehicle_id).exists())

    def test_admin_can_view_all_vehicles_and_manage_them(self):
        self.authenticate(self.admin)

        list_response = self.client.get('/api/vehicles/?status=RENTED')
        update_response = self.client.put(
            f'/api/vehicles/{self.available_vehicle.pk}/',
            {**self.vehicle_data, 'description': 'Admin update'},
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data['description'], 'Admin update')

    def test_filtering_works_for_staff_and_public_users(self):
        self.authenticate(self.employee)
        staff_response = self.client.get('/api/vehicles/?make=Honda')
        self.client.credentials()
        public_response = self.client.get('/api/vehicles/?make=Honda')

        self.assertEqual(staff_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(staff_response.data), 1)
        self.assertEqual(public_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(public_response.data), 0)

    def test_invalid_vehicle_data_returns_validation_errors(self):
        self.authenticate(self.employee)
        invalid_data = {
            **self.vehicle_data,
            'registration_number': 'MCR-005',
            'daily_rental_rate': '-1.00',
            'year_of_manufacture': date.today().year + 1,
            'seating_capacity': 0,
            'transmission': 'INVALID',
        }

        response = self.client.post('/api/vehicles/', invalid_data)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('daily_rental_rate', response.data)
        self.assertIn('year_of_manufacture', response.data)
        self.assertIn('seating_capacity', response.data)
        self.assertIn('transmission', response.data)


class AccountsRegressionTests(APITestCase):
    def test_registration_login_and_current_user_endpoint_still_work(self):
        registration_data = {
            'username': 'vehicle_accounts_regression',
            'first_name': 'Regression',
            'last_name': 'Customer',
            'email': 'vehicle_accounts_regression@example.com',
            'password': 'A-strong-test-password-123!',
            'phone_number': '+265991234568',
        }
        registration_response = self.client.post(
            '/api/accounts/register/', registration_data
        )
        login_response = self.client.post(
            '/api/accounts/login/',
            {
                'username': registration_data['username'],
                'password': registration_data['password'],
            },
        )
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}"
        )
        me_response = self.client.get('/api/accounts/me/')

        self.assertEqual(registration_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertEqual(me_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            me_response.data['username'], registration_data['username']
        )
