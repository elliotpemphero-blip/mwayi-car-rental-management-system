import { authenticatedApiRequest } from '../auth/authenticatedClient';
import type { Booking, FinancialSummary, Payment, Rental, Vehicle } from './types';

export function getCustomerBookings() {
  return authenticatedApiRequest<Booking[]>('/bookings/');
}

export function getCustomerRentals() {
  return authenticatedApiRequest<Rental[]>('/rentals/');
}

export function getAvailableVehicles() {
  return authenticatedApiRequest<Vehicle[]>('/vehicles/');
}

export function getCustomerPayments() {
  return authenticatedApiRequest<Payment[]>('/payments/');
}

export function getRentalFinancialSummary(rentalId: number) {
  return authenticatedApiRequest<FinancialSummary>(`/rentals/${rentalId}/financial-summary/`);
}
