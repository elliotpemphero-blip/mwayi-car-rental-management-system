import { authenticatedApiRequest } from '../auth/authenticatedClient';
import { apiRequest } from '../../services/api/client';
import type { Booking, FinancialSummary, Payment, Rental, RentalCharge, Vehicle } from './types';

export function getPublicAvailableVehicles() {
  return apiRequest<Vehicle[]>('/vehicles/');
}

export function getCustomerBookings() {
  return authenticatedApiRequest<Booking[]>('/bookings/');
}

export function getCustomerRentals() {
  return authenticatedApiRequest<Rental[]>('/rentals/');
}

export function getAvailableVehicles() {
  return authenticatedApiRequest<Vehicle[]>('/vehicles/');
}

export function getAvailableVehicle(vehicleId: number) {
  return authenticatedApiRequest<Vehicle>(`/vehicles/${vehicleId}/`);
}

export type VehicleInput = {
  registration_number: string;
  make: string;
  model: string;
  year_of_manufacture: number;
  colour?: string;
  transmission: Vehicle['transmission'];
  fuel_type: Vehicle['fuel_type'];
  seating_capacity: number;
  daily_rental_rate: string;
  status: Vehicle['status'];
  description?: string;
};

export function getStaffVehicles(status?: Vehicle['status']) {
  return authenticatedApiRequest<Vehicle[]>('/vehicles/', {
    query: status ? { status } : undefined,
  });
}

export function getStaffVehicle(vehicleId: number) {
  return authenticatedApiRequest<Vehicle>(`/vehicles/${vehicleId}/`);
}

export function createVehicle(input: VehicleInput) {
  return authenticatedApiRequest<Vehicle, VehicleInput>('/vehicles/', {
    method: 'POST',
    body: input,
  });
}

export function updateVehicle(vehicleId: number, input: Partial<VehicleInput>) {
  return authenticatedApiRequest<Vehicle, Partial<VehicleInput>>(`/vehicles/${vehicleId}/`, {
    method: 'PATCH',
    body: input,
  });
}

export type CreateBookingInput = {
  vehicle: number;
  pickup_date: string;
  return_date: string;
  pickup_location?: string;
  return_location?: string;
  customer_notes?: string;
};

export function createCustomerBooking(input: CreateBookingInput) {
  return authenticatedApiRequest<Booking, CreateBookingInput>('/bookings/', {
    method: 'POST',
    body: input,
  });
}

export function getCustomerBooking(bookingId: number) {
  return authenticatedApiRequest<Booking>(`/bookings/${bookingId}/`);
}

export function cancelCustomerBooking(bookingId: number) {
  return authenticatedApiRequest<Booking>(`/bookings/${bookingId}/cancel/`, {
    method: 'POST',
  });
}

export function getStaffBookings(status?: Booking['status']) {
  return authenticatedApiRequest<Booking[]>('/bookings/', {
    query: status ? { status } : undefined,
  });
}

export function getStaffBooking(bookingId: number) {
  return authenticatedApiRequest<Booking>(`/bookings/${bookingId}/`);
}

export function approveBooking(bookingId: number, reviewNotes = '') {
  return authenticatedApiRequest<Booking, { review_notes: string }>(`/bookings/${bookingId}/approve/`, {
    method: 'POST',
    body: { review_notes: reviewNotes },
  });
}

export function rejectBooking(bookingId: number, reviewNotes = '') {
  return authenticatedApiRequest<Booking, { review_notes: string }>(`/bookings/${bookingId}/reject/`, {
    method: 'POST',
    body: { review_notes: reviewNotes },
  });
}

export function getCustomerPayments() {
  return authenticatedApiRequest<Payment[]>('/payments/');
}

export function getRentalFinancialSummary(rentalId: number) {
  return authenticatedApiRequest<FinancialSummary>(`/rentals/${rentalId}/financial-summary/`);
}

export function getStaffRentals(status?: Rental['status']) {
  return authenticatedApiRequest<Rental[]>('/rentals/', {
    query: status ? { status } : undefined,
  });
}

export function getStaffRental(rentalId: number) {
  return authenticatedApiRequest<Rental>(`/rentals/${rentalId}/`);
}

export function createStaffRental(bookingId: number) {
  return authenticatedApiRequest<Rental, { booking: number }>('/rentals/', {
    method: 'POST',
    body: { booking: bookingId },
  });
}

export type CollectionInput = {
  collection_mileage: number;
  collection_fuel_level: string;
  collection_condition: string;
  collection_notes?: string;
};

export function collectRental(rentalId: number, input: CollectionInput) {
  return authenticatedApiRequest<Rental, CollectionInput>(`/rentals/${rentalId}/collect/`, {
    method: 'POST',
    body: input,
  });
}

export type ReturnInput = {
  return_mileage: number;
  return_fuel_level: string;
  return_condition: string;
  damage_reported: boolean;
  damage_description?: string;
  return_notes?: string;
};

export function returnRental(rentalId: number, input: ReturnInput) {
  return authenticatedApiRequest<Rental, ReturnInput>(`/rentals/${rentalId}/return/`, {
    method: 'POST',
    body: input,
  });
}

export function cancelRental(rentalId: number) {
  return authenticatedApiRequest<Rental>(`/rentals/${rentalId}/cancel/`, {
    method: 'POST',
  });
}

export function getRentalCharges(rentalId: number) {
  return authenticatedApiRequest<RentalCharge[]>(`/rentals/${rentalId}/charges/`);
}

export type RentalChargeInput = {
  description: string;
  category: RentalCharge['category'];
  amount: string;
};

export function createRentalCharge(rentalId: number, input: RentalChargeInput) {
  return authenticatedApiRequest<RentalCharge, RentalChargeInput & { rental: number }>(`/rentals/${rentalId}/charges/`, {
    method: 'POST',
    body: { rental: rentalId, ...input },
  });
}
