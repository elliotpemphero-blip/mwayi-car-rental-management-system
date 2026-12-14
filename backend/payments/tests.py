from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import UserProfile
from bookings.models import Booking
from rentals.models import Rental
from vehicles.models import Vehicle

from .models import Payment


class PaymentTestDataMixin:
    def create_user(self, username, role):
        user = User.objects.create_user(
            username=username,
            password='A-strong-test-password-123!',
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def create_vehicle(self, registration_number='MCR-PAY-001'):
        return Vehicle.objects.create(
            registration_number=registration_number,
            make='Toyota',
            model='Corolla',
            year_of_manufacture=2022,
            transmission=Vehicle.Transmission.AUTOMATIC,
            fuel_type=Vehicle.FuelType.PETROL,
            seating_capacity=5,
            daily_rental_rate='75000.00',
        )

    def create_rental(self, customer, vehicle, status=Rental.Status.ACTIVE):
        pickup_date = timezone.localdate() + timedelta(days=3)
        booking = Booking.objects.create(
            customer=customer,
            vehicle=vehicle,
            pickup_date=pickup_date,
            return_date=pickup_date + timedelta(days=2),
            status=Booking.Status.APPROVED,
        )
        collection_at = timezone.make_aware(datetime.combine(pickup_date, time.min))
        return Rental.objects.create(
            booking=booking,
            status=status,
            expected_collection_at=collection_at,
            expected_return_at=collection_at + timedelta(days=2),
        )

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {str(AccessToken.for_user(user))}'
        )


class PaymentModelTests(PaymentTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('payment_model_customer', UserProfile.Role.CUSTOMER)
        self.employee = self.create_user('payment_model_employee', UserProfile.Role.EMPLOYEE)
        self.vehicle = self.create_vehicle()
        self.rental = self.create_rental(self.customer, self.vehicle)

    def test_payment_creation_reference_and_default_currency(self):
        payment = Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )

        self.assertTrue(payment.payment_reference.startswith('MCR-PAY-'))
        self.assertEqual(payment.currency, Payment.Currency.MWK)
        self.assertEqual(payment.status, Payment.Status.COMPLETED)

    def test_payment_reference_is_unique(self):
        first = Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )
        duplicate = Payment(
            payment_reference=first.payment_reference,
            rental=self.rental,
            amount=Decimal('50000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )

        with self.assertRaises(ValidationError):
            duplicate.full_clean()

    def test_amount_must_be_positive(self):
        payment = Payment(
            rental=self.rental,
            amount=Decimal('0.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )

        with self.assertRaises(ValidationError):
            payment.full_clean()

    def test_multiple_payments_can_belong_to_one_rental(self):
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('50000.00'),
            method=Payment.Method.MOBILE_MONEY,
            recorded_by=self.employee,
        )

        self.assertEqual(self.rental.payments.count(), 2)

    def test_payment_protects_rental_history_from_deletion(self):
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )

        with self.assertRaises(ProtectedError):
            self.rental.delete()


class PaymentApiTests(PaymentTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('payment_customer', UserProfile.Role.CUSTOMER)
        self.other_customer = self.create_user(
            'other_payment_customer', UserProfile.Role.CUSTOMER
        )
        self.employee = self.create_user('payment_employee', UserProfile.Role.EMPLOYEE)
        self.admin = self.create_user('payment_admin', UserProfile.Role.ADMIN)
        self.vehicle = self.create_vehicle()
        self.rental = self.create_rental(self.customer, self.vehicle)
        self.other_vehicle = self.create_vehicle('MCR-PAY-002')
        self.other_rental = self.create_rental(
            self.other_customer, self.other_vehicle, status=Rental.Status.COMPLETED
        )

    def payment_payload(self, **overrides):
        return {
            'rental': self.rental.pk,
            'amount': '100000.00',
            'method': Payment.Method.CASH,
            **overrides,
        }

    def test_employee_can_record_payment_and_receipt_data_is_returned(self):
        self.authenticate(self.employee)

        response = self.client.post('/api/payments/', self.payment_payload())

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['payment_reference'].startswith('MCR-PAY-'))
        self.assertEqual(response.data['rental_reference'], self.rental.rental_reference)
        self.assertEqual(response.data['customer_username'], self.customer.username)
        self.assertEqual(response.data['currency'], Payment.Currency.MWK)
        self.assertEqual(response.data['status'], Payment.Status.COMPLETED)
        self.assertEqual(response.data['recorded_by_username'], self.employee.username)

    def test_admin_can_record_payment(self):
        self.authenticate(self.admin)

        response = self.client.post('/api/payments/', self.payment_payload())

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['recorded_by_username'], self.admin.username)

    def test_customers_and_unauthenticated_users_cannot_record_payments(self):
        self.authenticate(self.customer)
        customer_response = self.client.post('/api/payments/', self.payment_payload())
        self.client.credentials()
        unauthenticated_response = self.client.post(
            '/api/payments/', self.payment_payload()
        )

        self.assertEqual(customer_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(unauthenticated_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_customer_can_only_view_own_payment_records(self):
        own_payment = Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )
        other_payment = Payment.objects.create(
            rental=self.other_rental,
            amount=Decimal('50000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )
        self.authenticate(self.customer)

        list_response = self.client.get('/api/payments/')
        own_response = self.client.get(f'/api/payments/{own_payment.pk}/')
        other_response = self.client.get(f'/api/payments/{other_payment.pk}/')

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)
        self.assertEqual(own_response.status_code, status.HTTP_200_OK)
        self.assertEqual(other_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_rental_history_and_summary_include_completed_payments_only(self):
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            status=Payment.Status.COMPLETED,
            recorded_by=self.employee,
        )
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('25000.00'),
            method=Payment.Method.BANK_TRANSFER,
            status=Payment.Status.PENDING,
            external_transaction_reference='BANK-001',
            recorded_by=self.employee,
        )
        self.authenticate(self.customer)

        history_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/'
        )
        summary_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/summary/'
        )

        self.assertEqual(history_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(history_response.data), 2)
        self.assertEqual(summary_response.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_response.data['total_completed_payments'], '100000.00')
        self.assertIsNone(summary_response.data['rental_amount'])
        self.assertIsNone(summary_response.data['outstanding_balance'])
        self.assertEqual(
            summary_response.data['payment_completion_status'],
            'UNKNOWN_TOTAL',
        )

    def test_other_customer_cannot_access_rental_payment_history_or_summary(self):
        self.authenticate(self.other_customer)

        history_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/'
        )
        summary_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/summary/'
        )

        self.assertEqual(history_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(summary_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_invalid_rental_and_amount_are_rejected(self):
        self.authenticate(self.employee)
        invalid_rental_response = self.client.post(
            '/api/payments/', self.payment_payload(rental=999999)
        )
        invalid_amount_response = self.client.post(
            '/api/payments/', self.payment_payload(amount='0.00')
        )
        invalid_method_response = self.client.post(
            '/api/payments/', self.payment_payload(method='CHEQUE')
        )

        self.assertEqual(invalid_rental_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_amount_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_method_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_external_transaction_reference_must_be_unique(self):
        self.authenticate(self.employee)
        first_response = self.client.post(
            '/api/payments/',
            self.payment_payload(
                method=Payment.Method.MOBILE_MONEY,
                external_transaction_reference='MM-001',
            ),
        )
        second_response = self.client.post(
            '/api/payments/',
            self.payment_payload(
                method=Payment.Method.BANK_TRANSFER,
                external_transaction_reference='MM-001',
            ),
        )

        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_clients_cannot_manipulate_reference_recorder_or_payment_date(self):
        self.authenticate(self.employee)
        payload = self.payment_payload(
            payment_reference='FAKE-REFERENCE',
            recorded_by=self.customer.pk,
            payment_date='2000-01-01T00:00:00Z',
        )

        response = self.client.post('/api/payments/', payload)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        payment = Payment.objects.get(pk=response.data['id'])
        self.assertNotEqual(payment.payment_reference, 'FAKE-REFERENCE')
        self.assertEqual(payment.recorded_by, self.employee)
        self.assertNotEqual(payment.payment_date.year, 2000)

    def test_pending_payment_status_transitions_and_terminal_states(self):
        self.authenticate(self.employee)
        create_response = self.client.post(
            '/api/payments/',
            self.payment_payload(
                amount='50000.00', status=Payment.Status.PENDING
            ),
        )
        payment_id = create_response.data['id']
        complete_response = self.client.post(
            f'/api/payments/{payment_id}/status/',
            {'status': Payment.Status.COMPLETED},
        )
        invalid_transition_response = self.client.post(
            f'/api/payments/{payment_id}/status/',
            {'status': Payment.Status.CANCELLED},
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(complete_response.status_code, status.HTTP_200_OK)
        self.assertEqual(complete_response.data['status'], Payment.Status.COMPLETED)
        self.assertEqual(
            invalid_transition_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_completing_pending_payment_cannot_create_an_overpayment(self):
        priced_rental = self.create_rental(
            self.customer,
            self.create_vehicle('MCR-PAY-004'),
            status=Rental.Status.COMPLETED,
        )
        collection_at = timezone.make_aware(datetime(2026, 12, 20, 10, 0, 0))
        priced_rental.daily_rate_snapshot = Decimal('75000.00')
        priced_rental.actual_collection_at = collection_at
        priced_rental.actual_return_at = collection_at + timedelta(hours=24)
        priced_rental.save(update_fields=[
            'daily_rate_snapshot',
            'actual_collection_at',
            'actual_return_at',
        ])
        self.authenticate(self.employee)
        pending_response = self.client.post(
            '/api/payments/',
            self.payment_payload(
                rental=priced_rental.pk,
                amount='75000.00',
                status=Payment.Status.PENDING,
                external_transaction_reference='PENDING-OVERPAY-001',
            ),
        )
        completed_response = self.client.post(
            '/api/payments/',
            self.payment_payload(
                rental=priced_rental.pk,
                amount='1.00',
                external_transaction_reference='PENDING-OVERPAY-002',
            ),
        )
        complete_response = self.client.post(
            f"/api/payments/{pending_response.data['id']}/status/",
            {'status': Payment.Status.COMPLETED},
        )

        self.assertEqual(pending_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(completed_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(complete_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cancelled_rentals_cannot_receive_payments(self):
        cancelled_rental = self.create_rental(
            self.customer,
            self.create_vehicle('MCR-PAY-003'),
            status=Rental.Status.CANCELLED,
        )
        self.authenticate(self.employee)

        response = self.client.post(
            '/api/payments/',
            self.payment_payload(rental=cancelled_rental.pk),
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_can_filter_payment_records(self):
        Payment.objects.create(
            rental=self.rental,
            amount=Decimal('100000.00'),
            method=Payment.Method.CASH,
            recorded_by=self.employee,
        )
        self.authenticate(self.employee)

        response = self.client.get('/api/payments/?method=CASH&status=COMPLETED')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)


class PaymentPricingIntegrationTests(PaymentTestDataMixin, APITestCase):
    def setUp(self):
        self.customer = self.create_user('pricing_payment_customer', UserProfile.Role.CUSTOMER)
        self.employee = self.create_user('pricing_payment_employee', UserProfile.Role.EMPLOYEE)
        self.vehicle = self.create_vehicle('MCR-PAY-PRICING')
        self.rental = self.create_rental(self.customer, self.vehicle)
        collection_at = timezone.make_aware(datetime(2026, 12, 20, 10, 0, 0))
        self.rental.daily_rate_snapshot = Decimal('75000.00')
        self.rental.status = Rental.Status.COMPLETED
        self.rental.actual_collection_at = collection_at
        self.rental.actual_return_at = collection_at + timedelta(hours=25)
        self.rental.save(update_fields=[
            'daily_rate_snapshot',
            'status',
            'actual_collection_at',
            'actual_return_at',
        ])

    def test_completed_payment_reduces_balance_and_overpayment_is_rejected(self):
        self.authenticate(self.employee)
        valid_response = self.client.post(
            '/api/payments/',
            {
                'rental': self.rental.pk,
                'amount': '150000.00',
                'method': Payment.Method.BANK_TRANSFER,
                'external_transaction_reference': 'PAY-PRICING-001',
            },
        )
        overpayment_response = self.client.post(
            '/api/payments/',
            {
                'rental': self.rental.pk,
                'amount': '1.00',
                'method': Payment.Method.CASH,
            },
        )
        summary_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/summary/'
        )

        self.assertEqual(valid_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(overpayment_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(summary_response.data['chargeable_days'], 2)
        self.assertEqual(summary_response.data['rental_amount'], '150000.00')
        self.assertEqual(summary_response.data['outstanding_balance'], '0.00')
        self.assertEqual(summary_response.data['payment_completion_status'], 'PAID')

    def test_pending_payment_does_not_reduce_outstanding_balance(self):
        self.authenticate(self.employee)
        response = self.client.post(
            '/api/payments/',
            {
                'rental': self.rental.pk,
                'amount': '150000.00',
                'method': Payment.Method.MOBILE_MONEY,
                'status': Payment.Status.PENDING,
                'external_transaction_reference': 'PAY-PRICING-002',
            },
        )
        summary_response = self.client.get(
            f'/api/payments/rental/{self.rental.pk}/summary/'
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(summary_response.data['total_completed_payments'], '0.00')
        self.assertEqual(summary_response.data['outstanding_balance'], '150000.00')
        self.assertEqual(
            summary_response.data['payment_completion_status'],
            'UNPAID',
        )
