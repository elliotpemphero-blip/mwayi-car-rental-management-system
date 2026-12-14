from django.db import transaction
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from vehicles.models import Vehicle

from .models import Rental
from .permissions import RentalPermission, is_rental_staff
from .serializers import CollectionSerializer, RentalSerializer, ReturnSerializer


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
        return RentalSerializer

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
