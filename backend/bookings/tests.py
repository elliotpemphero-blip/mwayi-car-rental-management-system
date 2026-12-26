from datetime import timedelta

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import UserProfile
from vehicles.models import Vehicle

from .models import Booking


class BookingTestDataMixin:
    def create_user(self, username, role):
        user = User.objects.create_user(
            username=username,
            password='A-strong-test-password-123!',
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def create_vehicle(self, registration_number='MCR-BOOK-001', status=None):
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

    def dates(self, start_offset=3, duration=2):
        pickup_date = timezone.localdate() + timedelta(days=start_offset)
        return pickup_date, pickup_date + timedelta(days=duration)

    def create_booking(self, customer, vehicle, status=Booking.Status.PENDING,
                       start_offset=3, duration=2, **overrides):
        pickup_date, return_date = self.dates(start_offset, duration)
        return Booking.objects.create(
            customer=customer,
            vehicle=vehicle,
            pickup_date=pickup_date,
            return_date=return_date,
            status=status,
            **overrides,
        )

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {str(AccessToken.for_user(user))}'
        )


class BookingModelTests(BookingTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('booking_model_customer', UserProfile.Role.CUSTOMER)
        self.vehicle = self.create_vehicle()

    def test_booking_creation_defaults_to_pending_and_has_reference(self):
        booking = self.create_booking(self.customer, self.vehicle)

        self.assertTrue(booking.booking_reference.startswith('MCR-'))
        self.assertEqual(booking.status, Booking.Status.PENDING)
        self.assertEqual(str(booking), f'{booking.booking_reference} - booking_model_customer - {self.vehicle}')

    def test_booking_reference_is_unique(self):
        first = self.create_booking(self.customer, self.vehicle)
        duplicate = Booking(
            booking_reference=first.booking_reference,
            customer=self.customer,
            vehicle=self.vehicle,
            pickup_date=self.dates(10)[0],
            return_date=self.dates(10)[1],
        )

        with self.assertRaises(ValidationError):
            duplicate.full_clean()

    def test_invalid_rental_dates_fail_model_validation(self):
        pickup_date, return_date = self.dates()
        invalid_bookings = [
            Booking(
                customer=self.customer,
                vehicle=self.vehicle,
                pickup_date=pickup_date,
                return_date=pickup_date,
            ),
            Booking(
                customer=self.customer,
                vehicle=self.vehicle,
                pickup_date=return_date,
                return_date=pickup_date,
            ),
            Booking(
                customer=self.customer,
                vehicle=self.vehicle,
                pickup_date=timezone.localdate() - timedelta(days=1),
                return_date=timezone.localdate() + timedelta(days=1),
            ),
        ]

        for booking in invalid_bookings:
            with self.subTest(booking=booking):
                with self.assertRaises(ValidationError):
                    booking.full_clean()

    def test_status_choices_and_review_fields(self):
        reviewer = self.create_user('booking_reviewer', UserProfile.Role.EMPLOYEE)
        booking = self.create_booking(
            self.customer,
            self.vehicle,
            reviewer=reviewer,
            reviewed_at=timezone.now(),
            review_notes='Reviewed for testing',
        )

        self.assertEqual(
            {value for value, _label in Booking.Status.choices},
            {'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'},
        )
        self.assertEqual(booking.reviewer, reviewer)
        self.assertIsNotNone(booking.reviewed_at)


class BookingCustomerApiTests(BookingTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('booking_customer', UserProfile.Role.CUSTOMER)
        self.other_customer = self.create_user(
            'other_booking_customer', UserProfile.Role.CUSTOMER
        )
        self.employee = self.create_user('booking_employee', UserProfile.Role.EMPLOYEE)
        self.vehicle = self.create_vehicle()

    def booking_payload(self, vehicle=None, start_offset=3, duration=2):
        pickup_date, return_date = self.dates(start_offset, duration)
        return {
            'vehicle': (vehicle or self.vehicle).pk,
            'pickup_date': pickup_date.isoformat(),
            'return_date': return_date.isoformat(),
            'pickup_location': 'Blantyre Airport',
            'return_location': 'MCR Office',
            'customer_notes': 'Please prepare the vehicle.',
        }

    def test_customer_can_create_and_view_own_pending_booking(self):
        self.authenticate(self.customer)
        response = self.client.post('/api/bookings/', self.booking_payload())

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking = Booking.objects.get(pk=response.data['id'])
        self.assertEqual(booking.customer, self.customer)
        self.assertEqual(booking.status, Booking.Status.PENDING)
        self.assertEqual(booking.vehicle, self.vehicle)
        self.assertEqual(self.vehicle.status, Vehicle.Status.AVAILABLE)

        list_response = self.client.get('/api/bookings/')
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_customer_cannot_view_another_customers_booking(self):
        booking = self.create_booking(self.other_customer, self.vehicle)
        self.authenticate(self.customer)

        response = self.client.get(f'/api/bookings/{booking.pk}/')

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_customer_cannot_control_customer_status_or_review_fields(self):
        self.authenticate(self.customer)
        payload = {
            **self.booking_payload(),
            'customer': self.other_customer.pk,
            'status': Booking.Status.APPROVED,
            'reviewer': self.employee.pk,
            'reviewed_at': timezone.now().isoformat(),
            'review_notes': 'Customer must not set this.',
        }

        response = self.client.post('/api/bookings/', payload)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking = Booking.objects.get(pk=response.data['id'])
        self.assertEqual(booking.customer, self.customer)
        self.assertEqual(booking.status, Booking.Status.PENDING)
        self.assertIsNone(booking.reviewer)
        self.assertEqual(booking.review_notes, '')

    def test_customer_cannot_approve_or_reject_booking(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.customer)

        approve_response = self.client.post(f'/api/bookings/{booking.pk}/approve/')
        reject_response = self.client.post(f'/api/bookings/{booking.pk}/reject/')

        self.assertEqual(approve_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(reject_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_customer_can_cancel_only_own_pending_booking(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.customer)

        response = self.client.post(f'/api/bookings/{booking.pk}/cancel/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, Booking.Status.CANCELLED)

    def test_customer_cannot_cancel_rejected_or_cancelled_booking(self):
        rejected = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.REJECTED,
            start_offset=10,
        )
        cancelled = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.CANCELLED,
            start_offset=20,
        )
        self.authenticate(self.customer)

        rejected_response = self.client.post(f'/api/bookings/{rejected.pk}/cancel/')
        cancelled_response = self.client.post(f'/api/bookings/{cancelled.pk}/cancel/')

        self.assertEqual(rejected_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(cancelled_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unauthenticated_users_cannot_view_or_create_bookings(self):
        list_response = self.client.get('/api/bookings/')
        create_response = self.client.post('/api/bookings/', self.booking_payload())

        self.assertEqual(list_response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(create_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_customer_booking_validation_rejects_bad_dates_and_unavailable_vehicle(self):
        self.authenticate(self.customer)
        unavailable_vehicle = self.create_vehicle(
            'MCR-BOOK-002', Vehicle.Status.MAINTENANCE
        )
        pickup_date = timezone.localdate() - timedelta(days=1)
        invalid_payload = {
            'vehicle': unavailable_vehicle.pk,
            'pickup_date': pickup_date.isoformat(),
            'return_date': pickup_date.isoformat(),
        }

        response = self.client.post('/api/bookings/', invalid_payload)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('vehicle', response.data)

    def test_customer_cannot_change_submitted_booking_with_put_or_patch(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.customer)

        put_response = self.client.put(
            f'/api/bookings/{booking.pk}/', self.booking_payload()
        )
        patch_response = self.client.patch(
            f'/api/bookings/{booking.pk}/', {'customer_notes': 'Changed'}
        )

        self.assertEqual(put_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(patch_response.status_code, status.HTTP_403_FORBIDDEN)


class BookingReviewApiTests(BookingTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('review_customer', UserProfile.Role.CUSTOMER)
        self.employee = self.create_user('review_employee', UserProfile.Role.EMPLOYEE)
        self.admin = self.create_user('review_admin', UserProfile.Role.ADMIN)
        self.vehicle = self.create_vehicle()

    def test_employee_can_approve_and_records_review_without_changing_vehicle_status(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.assertIsNone(booking.reviewer_id)
        self.authenticate(self.employee)

        response = self.client.post(
            f'/api/bookings/{booking.pk}/approve/',
            {'review_notes': 'Approved by employee.'},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, Booking.Status.APPROVED)
        self.assertEqual(booking.reviewer, self.employee)
        self.assertIsNotNone(booking.reviewed_at)
        self.assertEqual(booking.review_notes, 'Approved by employee.')
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.status, Vehicle.Status.AVAILABLE)

        self.authenticate(self.customer)
        customer_bookings = self.client.get('/api/bookings/')
        self.assertEqual(customer_bookings.status_code, status.HTTP_200_OK)
        self.assertEqual(customer_bookings.data[0]['status'], Booking.Status.APPROVED)

    def test_admin_can_approve_a_pending_booking(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.admin)

        response = self.client.post(f'/api/bookings/{booking.pk}/approve/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, Booking.Status.APPROVED)
        self.assertEqual(booking.reviewer, self.admin)

    def test_customer_can_see_approved_and_rejected_statuses_after_staff_review(self):
        approved = self.create_booking(self.customer, self.vehicle, start_offset=3)
        rejected = self.create_booking(self.customer, self.vehicle, start_offset=10)
        self.authenticate(self.employee)

        approved_response = self.client.post(f'/api/bookings/{approved.pk}/approve/')
        rejected_response = self.client.post(f'/api/bookings/{rejected.pk}/reject/')
        self.assertEqual(approved_response.status_code, status.HTTP_200_OK)
        self.assertEqual(rejected_response.status_code, status.HTTP_200_OK)

        self.authenticate(self.customer)
        response = self.client.get('/api/bookings/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        status_by_id = {item['id']: item['status'] for item in response.data}
        self.assertEqual(status_by_id[approved.pk], Booking.Status.APPROVED)
        self.assertEqual(status_by_id[rejected.pk], Booking.Status.REJECTED)

    def test_employee_can_reject_a_pending_booking(self):
        booking = self.create_booking(self.customer, self.vehicle)
        self.authenticate(self.employee)

        response = self.client.post(
            f'/api/bookings/{booking.pk}/reject/',
            {'review_notes': 'Dates need clarification.'},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, Booking.Status.REJECTED)
        self.assertEqual(booking.reviewer, self.employee)
        self.assertEqual(booking.review_notes, 'Dates need clarification.')

    def test_staff_can_view_all_bookings(self):
        self.create_booking(self.customer, self.vehicle)
        self.create_booking(self.customer, self.vehicle, start_offset=10)
        self.authenticate(self.employee)

        response = self.client.get('/api/bookings/?status=PENDING')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 2)

    def test_only_pending_bookings_can_be_approved_or_rejected(self):
        approved = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.APPROVED,
            start_offset=10,
        )
        rejected = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.REJECTED,
            start_offset=20,
        )
        self.authenticate(self.employee)

        approved_approval_response = self.client.post(
            f'/api/bookings/{approved.pk}/approve/'
        )
        approved_response = self.client.post(f'/api/bookings/{approved.pk}/reject/')
        rejected_response = self.client.post(f'/api/bookings/{rejected.pk}/approve/')

        self.assertEqual(
            approved_approval_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(approved_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(rejected_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_can_cancel_pending_or_approved_booking(self):
        pending = self.create_booking(self.customer, self.vehicle)
        approved = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.APPROVED,
            start_offset=10,
        )
        self.authenticate(self.employee)

        pending_response = self.client.post(f'/api/bookings/{pending.pk}/cancel/')
        approved_response = self.client.post(f'/api/bookings/{approved.pk}/cancel/')

        self.assertEqual(pending_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approved_response.status_code, status.HTTP_200_OK)

    def test_overlapping_approved_booking_cannot_be_approved(self):
        existing = self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.APPROVED,
            start_offset=10, duration=4,
        )
        pending = self.create_booking(
            self.customer, self.vehicle, start_offset=12, duration=3,
        )
        self.authenticate(self.employee)

        response = self.client.post(f'/api/bookings/{pending.pk}/approve/')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('vehicle', response.data)
        pending.refresh_from_db()
        self.assertEqual(pending.status, Booking.Status.PENDING)
        self.assertEqual(existing.status, Booking.Status.APPROVED)

    def test_non_overlapping_approved_bookings_are_allowed(self):
        self.create_booking(
            self.customer, self.vehicle, status=Booking.Status.APPROVED,
            start_offset=10, duration=2,
        )
        pending = self.create_booking(
            self.customer, self.vehicle, start_offset=12, duration=2,
        )
        self.authenticate(self.employee)

        response = self.client.post(f'/api/bookings/{pending.pk}/approve/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        pending.refresh_from_db()
        self.assertEqual(pending.status, Booking.Status.APPROVED)

    def test_pending_rejected_and_cancelled_bookings_do_not_block_approval(self):
        for booking_status, start_offset in [
            (Booking.Status.PENDING, 10),
            (Booking.Status.REJECTED, 20),
            (Booking.Status.CANCELLED, 30),
        ]:
            with self.subTest(booking_status=booking_status):
                first = self.create_booking(
                    self.customer, self.vehicle, status=booking_status,
                    start_offset=start_offset,
                )
                candidate = self.create_booking(
                    self.customer, self.vehicle, start_offset=start_offset,
                )
                self.authenticate(self.employee)
                response = self.client.post(
                    f'/api/bookings/{candidate.pk}/approve/'
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(
                    Booking.objects.get(pk=candidate.pk).status,
                    Booking.Status.APPROVED,
                )
                if booking_status == Booking.Status.PENDING:
                    first.delete()

    def test_unavailable_vehicle_rejects_booking_creation(self):
        unavailable_vehicle = self.create_vehicle(
            'MCR-BOOK-003', Vehicle.Status.RENTED
        )
        self.authenticate(self.customer)
        pickup_date, return_date = self.dates()

        response = self.client.post(
            '/api/bookings/',
            {
                'vehicle': unavailable_vehicle.pk,
                'pickup_date': pickup_date.isoformat(),
                'return_date': return_date.isoformat(),
            },
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('vehicle', response.data)


class BookingRegressionApiTests(BookingTestDataMixin, APITestCase):
    def test_accounts_and_vehicle_endpoints_remain_available(self):
        registration_data = {
            'username': 'booking_regression_customer',
            'first_name': 'Booking',
            'last_name': 'Regression',
            'email': 'booking_regression@example.com',
            'password': 'A-strong-test-password-123!',
            'phone_number': '+265991234569',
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
        vehicle = self.create_vehicle('MCR-BOOK-REGRESSION')
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}"
        )
        me_response = self.client.get('/api/accounts/me/')
        vehicle_response = self.client.get('/api/vehicles/')
        vehicle_detail_response = self.client.get(
            f'/api/vehicles/{vehicle.pk}/'
        )

        self.assertEqual(registration_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertEqual(me_response.status_code, status.HTTP_200_OK)
        self.assertEqual(vehicle_response.status_code, status.HTTP_200_OK)
        self.assertEqual(vehicle_detail_response.status_code, status.HTTP_200_OK)
