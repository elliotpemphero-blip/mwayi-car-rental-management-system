from django.db import transaction

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from rentals.models import Rental
from rentals.pricing import get_rental_pricing

from .models import Payment
from .permissions import PaymentPermission, is_rental_staff
from .serializers import (
    PaymentSerializer,
    PaymentStatusSerializer,
    PaymentSummarySerializer,
)


class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class = PaymentSerializer
    permission_classes = [PaymentPermission]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        queryset = Payment.objects.select_related(
            'rental__booking__customer',
            'rental__booking__vehicle',
            'recorded_by',
        )
        if not is_rental_staff(self.request.user):
            queryset = queryset.filter(
                rental__booking__customer=self.request.user
            )

        params = self.request.query_params
        if params.get('rental'):
            queryset = queryset.filter(rental_id=params['rental'])
        if params.get('customer') and is_rental_staff(self.request.user):
            queryset = queryset.filter(
                rental__booking__customer_id=params['customer']
            )
        if params.get('method'):
            queryset = queryset.filter(method=params['method'])
        if params.get('status'):
            queryset = queryset.filter(status=params['status'])
        if params.get('payment_reference'):
            queryset = queryset.filter(
                payment_reference__icontains=params['payment_reference']
            )
        if params.get('date_from'):
            queryset = queryset.filter(payment_date__date__gte=params['date_from'])
        if params.get('date_to'):
            queryset = queryset.filter(payment_date__date__lte=params['date_to'])
        return queryset

    def get_serializer_class(self):
        if self.action == 'change_status':
            return PaymentStatusSerializer
        return PaymentSerializer

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=True, methods=['post'], url_path='status')
    def change_status(self, request, pk=None):
        serializer = PaymentStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_status = serializer.validated_data['status']

        with transaction.atomic():
            payment = self._locked_payment(pk)
            rental = Rental.objects.select_for_update().get(pk=payment.rental_id)
            if rental.status == Rental.Status.CANCELLED:
                raise ValidationError(
                    {'status': 'Payments cannot be completed for a cancelled rental.'}
                )
            allowed_transitions = {
                Payment.Status.PENDING: {
                    Payment.Status.COMPLETED,
                    Payment.Status.FAILED,
                    Payment.Status.CANCELLED,
                },
            }
            if target_status not in allowed_transitions.get(payment.status, set()):
                raise ValidationError(
                    {'status': f'Cannot change payment from {payment.status} to {target_status}.'}
                )
            if target_status == Payment.Status.COMPLETED:
                pricing = get_rental_pricing(rental)
                if (
                    pricing['total_rental_amount'] is not None
                    and payment.amount > pricing['outstanding_balance']
                ):
                    raise ValidationError(
                        {'status': 'Completing this payment would exceed the remaining outstanding balance.'}
                    )
            payment.status = target_status
            payment.save(update_fields=['status', 'updated_at'])

        return Response(PaymentSerializer(payment).data)

    @action(
        detail=False,
        methods=['get'],
        url_path=r'rental/(?P<rental_id>[^/.]+)',
    )
    def rental_history(self, request, rental_id=None):
        payments = self.get_queryset().filter(rental_id=rental_id)
        if not payments.exists():
            self._ensure_rental_access(rental_id)
        return Response(PaymentSerializer(payments, many=True).data)

    @action(
        detail=False,
        methods=['get'],
        url_path=r'rental/(?P<rental_id>[^/.]+)/summary',
    )
    def rental_summary(self, request, rental_id=None):
        self._ensure_rental_access(rental_id)
        payments = self.get_queryset().filter(rental_id=rental_id)
        rental = Rental.objects.get(pk=rental_id)
        summary = get_rental_pricing(rental)
        summary['rental_amount'] = summary['total_rental_amount']
        summary['payment_count'] = payments.count()
        return Response(PaymentSummarySerializer(summary).data)

    def _ensure_rental_access(self, rental_id):
        queryset = Rental.objects.all()
        if not is_rental_staff(self.request.user):
            queryset = queryset.filter(booking__customer=self.request.user)
        if not queryset.filter(pk=rental_id).exists():
            raise NotFound('Rental not found.')

    def _locked_payment(self, pk):
        try:
            return Payment.objects.select_for_update().select_related(
                'rental__booking__customer',
                'rental__booking__vehicle',
                'recorded_by',
            ).get(pk=pk)
        except Payment.DoesNotExist:
            raise NotFound('Payment not found.')
