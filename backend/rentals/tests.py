from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import UserProfile
from bookings.models import Booking
from vehicles.models import Vehicle

from .models import Rental


class RentalTestDataMixin:
    def create_user(self, username, role):
        user = User.objects.create_user(
            username=username,
            password='A-strong-test-password-123!',
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def create_vehicle(self, registration_number='MCR-RENT-001', status=None):
        return Vehicle.objects.create(
            registration_number=registration_number,
            make='Toyota',
            model='Corolla',
            year_of_manufacture=2022,
            transmission=Vehicle.Transmission.AUTOMATIC,
            fuel_type=Vehicle.FuelType.PETROL,
            seating_capacity=5,
            daily_rental_rate='75000.00',
            status=status or Vehicle.Status.AVAILABLE,
        )

    def create_booking(self, customer, vehicle, status=Booking.Status.APPROVED,
                       start_offset=3, duration=2):
        pickup_date = timezone.localdate() + timedelta(days=start_offset)
        return Booking.objects.create(
            customer=customer,
            vehicle=vehicle,
            pickup_date=pickup_date,
            return_date=pickup_date + timedelta(days=duration),
            status=status,
        )

    def create_rental(self, customer, vehicle, status=Rental.Status.SCHEDULED,
                      start_offset=3, duration=2, **overrides):
        booking = self.create_booking(
            customer,
            vehicle,
            start_offset=start_offset,
            duration=duration,
        )
        pickup_at = timezone.make_aware(
            datetime.combine(booking.pickup_date, time.min)
        )
        rental_data = {
            'expected_collection_at': pickup_at,
            'expected_return_at': pickup_at + timedelta(days=duration),
        }
        rental_data.update(overrides)
        return Rental.objects.create(
            booking=booking,
            status=status,
            **rental_data,
        )

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {str(AccessToken.for_user(user))}'
        )


class RentalModelTests(RentalTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('rental_model_customer', UserProfile.Role.CUSTOMER)
        self.vehicle = self.create_vehicle()

    def test_rental_reference_and_default_scheduled_status(self):
        rental = self.create_rental(self.customer, self.vehicle)

        self.assertTrue(rental.rental_reference.startswith('MCR-RENT-'))
        self.assertEqual(rental.status, Rental.Status.SCHEDULED)
        self.assertFalse(rental.is_overdue)

    def test_rental_requires_approved_booking(self):
        pending_booking = self.create_booking(
            self.customer,
            self.vehicle,
            status=Booking.Status.PENDING,
        )
        pickup_at = timezone.now()
        rental = Rental(
            booking=pending_booking,
            expected_collection_at=pickup_at,
            expected_return_at=pickup_at + timedelta(days=1),
        )

        with self.assertRaises(ValidationError):
            rental.full_clean()

    def test_return_validation_rejects_lower_mileage_and_earlier_time(self):
        collection_at = timezone.now()
        rental = self.create_rental(
            self.customer,
            self.vehicle,
            status=Rental.Status.ACTIVE,
            collection_mileage=100,
            actual_collection_at=collection_at,
        )
        rental.return_mileage = 99
        rental.actual_return_at = collection_at - timedelta(minutes=1)

        with self.assertRaises(ValidationError):
            rental.full_clean()

    def test_overdue_is_computed_for_active_unreturned_rental(self):
        rental = self.create_rental(
            self.customer,
            self.vehicle,
            status=Rental.Status.ACTIVE,
            expected_return_at=timezone.now() - timedelta(minutes=1),
        )

        self.assertTrue(rental.is_overdue)


class RentalCreationApiTests(RentalTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('rental_customer', UserProfile.Role.CUSTOMER)
        self.employee = self.create_user('rental_employee', UserProfile.Role.EMPLOYEE)
        self.admin = self.create_user('rental_admin', UserProfile.Role.ADMIN)
        self.vehicle = self.create_vehicle()

    def create_payload(self, booking):
        return {'booking': booking.pk}

    def test_employee_can_create_scheduled_rental_from_approved_booking(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.employee)

        response = self.client.post('/api/rentals/', self.create_payload(booking))

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        rental = Rental.objects.get(pk=response.data['id'])
        self.assertEqual(rental.booking, booking)
        self.assertEqual(rental.status, Rental.Status.SCHEDULED)
        self.assertEqual(rental.booking.vehicle, self.vehicle)
        self.assertEqual(self.vehicle.status, Vehicle.Status.AVAILABLE)

    def test_admin_can_create_rental_and_duplicate_creation_is_rejected(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.admin)

        first_response = self.client.post('/api/rentals/', self.create_payload(booking))
        second_response = self.client.post('/api/rentals/', self.create_payload(booking))

        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_staff_can_create_rentals(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.customer)
        customer_response = self.client.post('/api/rentals/', self.create_payload(booking))
        self.client.credentials()
        unauthenticated_response = self.client.post(
            '/api/rentals/', self.create_payload(booking)
        )

        self.assertEqual(customer_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(unauthenticated_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_only_approved_bookings_can_create_rentals(self):
        for booking_status in [
            Booking.Status.PENDING,
            Booking.Status.REJECTED,
            Booking.Status.CANCELLED,
        ]:
            with self.subTest(booking_status=booking_status):
                booking = self.create_booking(
                    self.customer,
                    self.vehicle,
                    status=booking_status,
                    start_offset=10 + len(booking_status),
                )
                self.authenticate(self.employee)
                response = self.client.post(
                    '/api/rentals/', self.create_payload(booking)
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RentalCollectionApiTests(RentalTestDataMixin, APITestCase):
    collection_payload = {
        'collection_mileage': 12000,
        'collection_fuel_level': '75.00',
        'collection_condition': 'Clean body and interior.',
        'collection_notes': 'Keys handed over.',
    }

    def setUp(self):
        self.customer = self.create_user('collection_customer', UserProfile.Role.CUSTOMER)
        self.employee = self.create_user('collection_employee', UserProfile.Role.EMPLOYEE)
        self.vehicle = self.create_vehicle()
        self.rental = self.create_rental(self.customer, self.vehicle)

    def test_employee_can_collect_and_activate_rental(self):
        self.authenticate(self.employee)

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', self.collection_payload
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.rental.refresh_from_db()
        self.vehicle.refresh_from_db()
        self.assertEqual(self.rental.status, Rental.Status.ACTIVE)
        self.assertEqual(self.rental.collection_mileage, 12000)
        self.assertEqual(self.rental.collected_by, self.employee)
        self.assertIsNotNone(self.rental.actual_collection_at)
        self.assertEqual(self.vehicle.status, Vehicle.Status.RENTED)

    def test_customer_cannot_collect_vehicle(self):
        self.authenticate(self.customer)

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', self.collection_payload
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_collection_cannot_be_processed_twice(self):
        self.authenticate(self.employee)
        first_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', self.collection_payload
        )
        second_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', self.collection_payload
        )

        self.assertEqual(first_response.status_code, status.HTTP_200_OK)
        self.assertEqual(second_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_collection_validates_mileage_and_fuel_level(self):
        self.authenticate(self.employee)
        invalid_payload = {
            **self.collection_payload,
            'collection_mileage': -1,
            'collection_fuel_level': '101.00',
        }

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', invalid_payload
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('collection_mileage', response.data)
        self.assertIn('collection_fuel_level', response.data)

    def test_vehicle_already_rented_cannot_be_collected(self):
        self.vehicle.status = Vehicle.Status.RENTED
        self.vehicle.save(update_fields=['status'])
        self.authenticate(self.employee)

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/collect/', self.collection_payload
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class RentalActiveAndReturnApiTests(RentalTestDataMixin, APITestCase):
    return_payload = {
        'return_mileage': 12100,
        'return_fuel_level': '60.00',
        'return_condition': 'Returned clean and operational.',
        'damage_reported': False,
        'return_notes': 'Returned on time.',
    }

    def setUp(self):
        self.customer = self.create_user('return_customer', UserProfile.Role.CUSTOMER)
        self.other_customer = self.create_user(
            'other_return_customer', UserProfile.Role.CUSTOMER
        )
        self.employee = self.create_user('return_employee', UserProfile.Role.EMPLOYEE)
        self.vehicle = self.create_vehicle()
        self.rental = self.create_rental(
            self.customer,
            self.vehicle,
            status=Rental.Status.ACTIVE,
            collection_mileage=12000,
            collection_fuel_level=Decimal('75.00'),
            collection_condition='Clean.',
            actual_collection_at=timezone.now() - timedelta(hours=1),
        )

    def test_customer_can_view_only_own_rentals(self):
        self.authenticate(self.customer)
        own_response = self.client.get('/api/rentals/')
        own_detail_response = self.client.get(f'/api/rentals/{self.rental.pk}/')
        self.client.credentials()
        other_rental = self.create_rental(
            self.other_customer,
            self.vehicle,
            start_offset=20,
            status=Rental.Status.SCHEDULED,
        )
        self.authenticate(self.customer)
        other_detail_response = self.client.get(f'/api/rentals/{other_rental.pk}/')

        self.assertEqual(own_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(own_response.data), 1)
        self.assertEqual(own_detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(other_detail_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_can_filter_active_and_overdue_rentals(self):
        self.rental.expected_return_at = timezone.now() - timedelta(minutes=1)
        self.rental.save(update_fields=['expected_return_at'])
        self.authenticate(self.employee)

        active_response = self.client.get('/api/rentals/?active=true')
        overdue_response = self.client.get('/api/rentals/?overdue=true')

        self.assertEqual(active_response.status_code, status.HTTP_200_OK)
        self.assertEqual(active_response.data[0]['is_overdue'], True)
        self.assertEqual(overdue_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(overdue_response.data), 1)

    def test_employee_can_return_without_damage_and_vehicle_becomes_available(self):
        self.authenticate(self.employee)

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', self.return_payload
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.rental.refresh_from_db()
        self.vehicle.refresh_from_db()
        self.assertEqual(self.rental.status, Rental.Status.COMPLETED)
        self.assertEqual(self.rental.return_mileage, 12100)
        self.assertEqual(self.rental.returned_by, self.employee)
        self.assertIsNotNone(self.rental.actual_return_at)
        self.assertEqual(self.vehicle.status, Vehicle.Status.AVAILABLE)

    def test_return_with_damage_sets_vehicle_to_maintenance(self):
        self.authenticate(self.employee)
        payload = {
            **self.return_payload,
            'damage_reported': True,
            'damage_description': 'Front bumper dent.',
        }

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', payload
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.rental.refresh_from_db()
        self.vehicle.refresh_from_db()
        self.assertTrue(self.rental.damage_reported)
        self.assertEqual(self.rental.damage_description, 'Front bumper dent.')
        self.assertEqual(self.vehicle.status, Vehicle.Status.MAINTENANCE)

    def test_customer_cannot_process_return(self):
        self.authenticate(self.customer)

        response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', self.return_payload
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_return_rejects_lower_mileage_invalid_fuel_and_duplicate_return(self):
        self.authenticate(self.employee)
        invalid_mileage_payload = {
            **self.return_payload,
            'return_mileage': 11999,
        }
        invalid_fuel_payload = {
            **self.return_payload,
            'return_fuel_level': '101.00',
        }
        invalid_mileage_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', invalid_mileage_payload
        )
        invalid_fuel_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', invalid_fuel_payload
        )
        valid_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', self.return_payload
        )
        duplicate_response = self.client.post(
            f'/api/rentals/{self.rental.pk}/return/', self.return_payload
        )

        self.assertEqual(invalid_mileage_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('return_mileage', invalid_mileage_response.data)
        self.assertEqual(invalid_fuel_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('return_fuel_level', invalid_fuel_response.data)
        self.assertEqual(valid_response.status_code, status.HTTP_200_OK)
        self.assertEqual(duplicate_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_scheduled_rental_can_be_cancelled_by_staff(self):
        scheduled = self.create_rental(
            self.customer,
            self.vehicle,
            start_offset=20,
        )
        self.authenticate(self.employee)

        response = self.client.post(f'/api/rentals/{scheduled.pk}/cancel/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        scheduled.refresh_from_db()
        self.assertEqual(scheduled.status, Rental.Status.CANCELLED)
