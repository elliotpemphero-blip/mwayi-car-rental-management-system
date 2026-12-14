from django.db import transaction
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from vehicles.models import Vehicle

from .models import Rental, RentalCharge
from .permissions import (
    RentalChargePermission,
    RentalPermission,
    is_rental_staff,
)
from .pricing import get_rental_pricing
from .serializers import (
    ChargeVoidSerializer,
    CollectionSerializer,
    RentalChargeSerializer,
    RentalFinancialSummarySerializer,
    RentalPricingSerializer,
    RentalSerializer,
    ReturnSerializer,
)


class RentalViewSet(viewsets.ModelViewSet):
    serializer_class = RentalSerializer
    permission_classes = [RentalPermission]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        queryset = Rental.objects.select_related(
            'booking__customer',
            'booking__vehicle',
            'collected_by',
            'returned_by',
        )
        if not is_rental_staff(self.request.user):
            queryset = queryset.filter(booking__customer=self.request.user)

        params = self.request.query_params
        if params.get('status'):
            queryset = queryset.filter(status=params['status'])
        if params.get('booking'):
            queryset = queryset.filter(booking_id=params['booking'])
        if params.get('vehicle'):
            queryset = queryset.filter(booking__vehicle_id=params['vehicle'])
        if params.get('customer') and is_rental_staff(self.request.user):
            queryset = queryset.filter(booking__customer_id=params['customer'])
        if params.get('rental_reference'):
            queryset = queryset.filter(
                rental_reference__icontains=params['rental_reference']
            )
        if params.get('active', '').lower() == 'true':
            queryset = queryset.filter(status=Rental.Status.ACTIVE)
        if params.get('overdue', '').lower() == 'true':
            queryset = queryset.filter(
                status=Rental.Status.ACTIVE,
                actual_return_at__isnull=True,
                expected_return_at__lt=timezone.now(),
            )
        return queryset

    def get_serializer_class(self):
        if self.action == 'collect':
            return CollectionSerializer
        if self.action == 'return_vehicle':
            return ReturnSerializer
        if self.action == 'charges':
            return RentalChargeSerializer
        return RentalSerializer

    @action(detail=True, methods=['get'])
    def pricing(self, request, pk=None):
        rental = self.get_object()
        return Response(RentalPricingSerializer(get_rental_pricing(rental)).data)

    @action(detail=True, methods=['get'], url_path='financial-summary')
    def financial_summary(self, request, pk=None):
        rental = self.get_object()
        return Response(
            RentalFinancialSummarySerializer(get_rental_pricing(rental)).data
        )

    @action(detail=True, methods=['get', 'post'])
    def charges(self, request, pk=None):
        rental = self.get_object()
        if request.method == 'GET':
            charges = RentalCharge.objects.filter(rental=rental).select_related(
                'recorded_by', 'voided_by'
            )
            return Response(RentalChargeSerializer(charges, many=True).data)

        charge_data = request.data.copy()
        charge_data['rental'] = rental.pk
        serializer = RentalChargeSerializer(data=charge_data)
        serializer.is_valid(raise_exception=True)
        charge = serializer.save(rental=rental, recorded_by=request.user)
        return Response(
            RentalChargeSerializer(charge).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'])
    def collect(self, request, pk=None):
        serializer = CollectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            rental = self._locked_rental(pk)
            if rental.status != Rental.Status.SCHEDULED:
                raise ValidationError(
                    {'status': 'Only scheduled rentals can be collected.'}
                )

            vehicle = Vehicle.objects.select_for_update().get(
                pk=rental.booking.vehicle_id
            )
            if vehicle.status != Vehicle.Status.AVAILABLE:
                raise ValidationError(
                    {'vehicle': 'The vehicle is not available for collection.'}
                )

            now = timezone.now()
            rental.status = Rental.Status.ACTIVE
            rental.actual_collection_at = now
            rental.collection_mileage = serializer.validated_data['collection_mileage']
            rental.collection_fuel_level = serializer.validated_data[
                'collection_fuel_level'
            ]
            rental.collection_condition = serializer.validated_data[
                'collection_condition'
            ]
            rental.collection_notes = serializer.validated_data.get(
                'collection_notes', ''
            )
            rental.collected_by = request.user
            rental.save(
                update_fields=[
                    'status',
                    'actual_collection_at',
                    'collection_mileage',
                    'collection_fuel_level',
                    'collection_condition',
                    'collection_notes',
                    'collected_by',
                    'updated_at',
                ]
            )
            vehicle.status = Vehicle.Status.RENTED
            vehicle.save(update_fields=['status', 'updated_at'])

        return Response(RentalSerializer(rental).data)

    @action(detail=True, methods=['post'], url_path='return')
    def return_vehicle(self, request, pk=None):
        serializer = ReturnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            rental = self._locked_rental(pk)
            if rental.status != Rental.Status.ACTIVE:
                raise ValidationError(
                    {'status': 'Only active rentals can be returned.'}
                )

            vehicle = Vehicle.objects.select_for_update().get(
                pk=rental.booking.vehicle_id
            )
            return_mileage = serializer.validated_data['return_mileage']
            if (
                rental.collection_mileage is not None
                and return_mileage < rental.collection_mileage
            ):
                raise ValidationError(
                    {'return_mileage': 'Return mileage cannot be lower than collection mileage.'}
                )

            now = timezone.now()
            if rental.actual_collection_at and now < rental.actual_collection_at:
                raise ValidationError(
                    {'actual_return_at': 'Return time cannot precede collection time.'}
                )

            rental.status = Rental.Status.COMPLETED
            rental.actual_return_at = now
            rental.return_mileage = return_mileage
            rental.return_fuel_level = serializer.validated_data[
                'return_fuel_level'
            ]
            rental.return_condition = serializer.validated_data['return_condition']
            rental.damage_reported = serializer.validated_data['damage_reported']
            rental.damage_description = serializer.validated_data.get(
                'damage_description', ''
            )
            rental.return_notes = serializer.validated_data.get('return_notes', '')
            rental.returned_by = request.user
            rental.save(
                update_fields=[
                    'status',
                    'actual_return_at',
                    'return_mileage',
                    'return_fuel_level',
                    'return_condition',
                    'damage_reported',
                    'damage_description',
                    'return_notes',
                    'returned_by',
                    'updated_at',
                ]
            )
            vehicle.status = (
                Vehicle.Status.MAINTENANCE
                if rental.damage_reported
                else Vehicle.Status.AVAILABLE
            )
            vehicle.save(update_fields=['status', 'updated_at'])

        return Response(RentalSerializer(rental).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        with transaction.atomic():
            rental = self._locked_rental(pk)
            if rental.status != Rental.Status.SCHEDULED:
                raise ValidationError(
                    {'status': 'Only scheduled rentals can be cancelled.'}
                )
            rental.status = Rental.Status.CANCELLED
            rental.save(update_fields=['status', 'updated_at'])

        return Response(RentalSerializer(rental).data)

    def _locked_rental(self, pk):
        try:
            return Rental.objects.select_for_update().select_related(
                'booking__customer', 'booking__vehicle', 'collected_by', 'returned_by'
            ).get(pk=pk)
        except Rental.DoesNotExist:
            raise NotFound('Rental not found.')


class RentalChargeViewSet(viewsets.ModelViewSet):
    serializer_class = RentalChargeSerializer
    permission_classes = [RentalChargePermission]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        queryset = RentalCharge.objects.select_related(
            'rental__booking__customer',
            'rental__booking__vehicle',
            'recorded_by',
            'voided_by',
        )
        if not is_rental_staff(self.request.user):
            queryset = queryset.filter(
                rental__booking__customer=self.request.user
            )

        params = self.request.query_params
        if params.get('rental'):
            queryset = queryset.filter(rental_id=params['rental'])
        if params.get('category'):
            queryset = queryset.filter(category=params['category'])
        if params.get('status'):
            queryset = queryset.filter(status=params['status'])
        return queryset

    def get_serializer_class(self):
        if self.action == 'void':
            return ChargeVoidSerializer
        return RentalChargeSerializer

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=True, methods=['post'])
    def void(self, request, pk=None):
        serializer = ChargeVoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            try:
                charge = RentalCharge.objects.select_for_update().get(pk=pk)
            except RentalCharge.DoesNotExist:
                raise NotFound('Charge not found.')
            if charge.status != RentalCharge.Status.ACTIVE:
                raise ValidationError({'status': 'Only active charges can be voided.'})
            charge.status = RentalCharge.Status.VOIDED
            charge.voided_by = request.user
            charge.voided_at = timezone.now()
            charge.void_reason = serializer.validated_data['void_reason']
            charge.full_clean()
            charge.save(
                update_fields=[
                    'status',
                    'voided_by',
                    'voided_at',
                    'void_reason',
                    'updated_at',
                ]
            )
        return Response(RentalChargeSerializer(charge).data)
