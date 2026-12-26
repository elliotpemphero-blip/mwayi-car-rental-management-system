from django.db import transaction
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from vehicles.models import Vehicle

from .models import Booking
from .permissions import BookingPermission, is_booking_staff
from .serializers import BookingReviewSerializer, BookingSerializer


class BookingViewSet(viewsets.ModelViewSet):
    serializer_class = BookingSerializer
    permission_classes = [BookingPermission]
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(customer=self.request.user)

    def get_queryset(self):
        queryset = Booking.objects.select_related(
            'customer', 'vehicle', 'reviewer'
        )
        if not is_booking_staff(self.request.user):
            queryset = queryset.filter(customer=self.request.user)

        query_params = self.request.query_params
        if query_params.get('status'):
            queryset = queryset.filter(status=query_params['status'])
        if query_params.get('vehicle'):
            queryset = queryset.filter(vehicle_id=query_params['vehicle'])
        if query_params.get('pickup_date'):
            queryset = queryset.filter(pickup_date=query_params['pickup_date'])
        if query_params.get('return_date'):
            queryset = queryset.filter(return_date=query_params['return_date'])
        return queryset

    def get_serializer_class(self):
        if self.action in {'approve', 'reject'}:
            return BookingReviewSerializer
        return BookingSerializer

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        booking = self.get_object()
        staff_request = is_booking_staff(request.user)

        if booking.status in {Booking.Status.REJECTED, Booking.Status.CANCELLED}:
            raise ValidationError(
                {'status': 'This booking can no longer be cancelled.'}
            )
        if not staff_request and booking.status != Booking.Status.PENDING:
            raise ValidationError(
                {'status': 'Customers can only cancel pending bookings.'}
            )

        booking.status = Booking.Status.CANCELLED
        if staff_request:
            booking.reviewer = request.user
            booking.reviewed_at = timezone.now()
            booking.review_notes = request.data.get('review_notes', '')
            booking.save(
                update_fields=[
                    'status',
                    'reviewer',
                    'reviewed_at',
                    'review_notes',
                    'updated_at',
                ]
            )
        else:
            booking.save(update_fields=['status', 'updated_at'])

        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        review_serializer = BookingReviewSerializer(data=request.data)
        review_serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            booking = self._locked_booking(pk)
            Vehicle.objects.select_for_update().get(pk=booking.vehicle_id)
            self._require_pending(booking)

            conflict_exists = Booking.objects.filter(
                vehicle_id=booking.vehicle_id,
                status=Booking.Status.APPROVED,
                pickup_date__lt=booking.return_date,
                return_date__gt=booking.pickup_date,
            ).exclude(pk=booking.pk).exists()
            if conflict_exists:
                raise ValidationError(
                    {'vehicle': 'Another approved booking conflicts with these dates.'}
                )

            booking.status = Booking.Status.APPROVED
            booking.reviewer = request.user
            booking.reviewed_at = timezone.now()
            booking.review_notes = review_serializer.validated_data.get(
                'review_notes', ''
            )
            booking.save(
                update_fields=[
                    'status',
                    'reviewer',
                    'reviewed_at',
                    'review_notes',
                    'updated_at',
                ]
            )

        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        review_serializer = BookingReviewSerializer(data=request.data)
        review_serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            booking = self._locked_booking(pk)
            self._require_pending(booking)
            booking.status = Booking.Status.REJECTED
            booking.reviewer = request.user
            booking.reviewed_at = timezone.now()
            booking.review_notes = review_serializer.validated_data.get(
                'review_notes', ''
            )
            booking.save(
                update_fields=[
                    'status',
                    'reviewer',
                    'reviewed_at',
                    'review_notes',
                    'updated_at',
                ]
            )

        return Response(BookingSerializer(booking).data)

    def _locked_booking(self, pk):
        try:
            return Booking.objects.select_for_update(of=('self',)).select_related(
                'customer', 'vehicle', 'reviewer'
            ).get(pk=pk)
        except Booking.DoesNotExist:
            raise NotFound('Booking not found.')

    @staticmethod
    def _require_pending(booking):
        if booking.status != Booking.Status.PENDING:
            raise ValidationError(
                {'status': 'Only pending bookings can be reviewed.'}
            )
