from rest_framework import viewsets

from .models import Vehicle
from .permissions import VehiclePermission, is_fleet_staff
from .serializers import VehicleSerializer


class VehicleViewSet(viewsets.ModelViewSet):
    serializer_class = VehicleSerializer
    permission_classes = [VehiclePermission]

    def get_queryset(self):
        queryset = Vehicle.objects.all()

        if not is_fleet_staff(self.request.user):
            queryset = queryset.filter(status=Vehicle.Status.AVAILABLE)

        query_params = self.request.query_params
        if query_params.get('status') and is_fleet_staff(self.request.user):
            queryset = queryset.filter(status=query_params['status'])
        if query_params.get('make'):
            queryset = queryset.filter(make__icontains=query_params['make'])
        if query_params.get('model'):
            queryset = queryset.filter(model__icontains=query_params['model'])
        if query_params.get('transmission'):
            queryset = queryset.filter(transmission=query_params['transmission'])
        if query_params.get('fuel_type'):
            queryset = queryset.filter(fuel_type=query_params['fuel_type'])

        return queryset
