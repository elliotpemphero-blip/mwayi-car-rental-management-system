import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../features/auth/context';
import { AppRoutes } from '../app/routes';
import {
  cancelCustomerBooking,
  createCustomerBooking,
  getCustomerPayments,
  getCustomerRentals,
  getRentalFinancialSummary,
  getAvailableVehicle,
  getAvailableVehicles,
  getCustomerBooking,
  getCustomerBookings,
} from '../features/customerDashboard/service';
import { ApiRequestError } from '../types/api';
import {
  CustomerBookingDetailsPage,
  CustomerBookingFormPage,
  CustomerVehicleDetailsPage,
} from './CustomerBookingPages';

vi.mock('../features/customerDashboard/service', () => ({
  cancelCustomerBooking: vi.fn(),
  createCustomerBooking: vi.fn(),
  getAvailableVehicle: vi.fn(),
  getAvailableVehicles: vi.fn(),
  getCustomerBooking: vi.fn(),
  getCustomerBookings: vi.fn(),
  getCustomerPayments: vi.fn(),
  getCustomerRentals: vi.fn(),
  getRentalFinancialSummary: vi.fn(),
}));

const vehicle = {
  id: 12, registration_number: 'MCR-012', make: 'Toyota', model: 'Corolla',
  year_of_manufacture: 2022, colour: 'White', transmission: 'AUTOMATIC',
  fuel_type: 'PETROL', seating_capacity: 5, daily_rental_rate: '75000.00',
  currency: 'MWK', status: 'AVAILABLE', description: 'Comfortable family car',
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
} as const;

const booking = {
  id: 24, booking_reference: 'MCR-20261226-ABCD1234', customer: 3,
  customer_username: 'customer', vehicle: 12, vehicle_registration_number: 'MCR-012',
  vehicle_make: 'Toyota', vehicle_model: 'Corolla', pickup_date: '2027-01-02',
  return_date: '2027-01-05', pickup_location: '', return_location: '', customer_notes: '',
  status: 'PENDING', reviewer: null, reviewer_username: null, reviewed_at: null,
  review_notes: '', created_at: '2026-12-26T12:00:00Z', updated_at: '2026-12-26T12:00:00Z',
} as const;

const authValue = {
  currentUser: { username: 'customer', first_name: 'Pemphero', last_name: '', email: 'customer@example.com', role: 'CUSTOMER' as const },
  isAuthenticated: true, isLoading: false,
  login: vi.fn(), register: vi.fn(), logout: vi.fn(),
};

function renderAt(path: string) {
  return render(<AuthContext.Provider value={authValue}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/dashboard/vehicles/:vehicleId" element={<CustomerVehicleDetailsPage />} />
      <Route path="/dashboard/bookings/new" element={<CustomerBookingFormPage />} />
      <Route path="/dashboard/bookings/:bookingId" element={<CustomerBookingDetailsPage />} />
      <Route path="/dashboard/bookings" element={<p>Bookings refreshed</p>} />
    </Routes>
  </MemoryRouter></AuthContext.Provider>);
}

function futureDate(daysAhead: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAvailableVehicles).mockResolvedValue([vehicle as never]);
  vi.mocked(getCustomerBookings).mockResolvedValue([]);
  vi.mocked(getCustomerPayments).mockResolvedValue([]);
  vi.mocked(getCustomerRentals).mockResolvedValue([]);
  vi.mocked(getRentalFinancialSummary).mockResolvedValue([] as never);
  vi.mocked(getAvailableVehicle).mockResolvedValue(vehicle as never);
  vi.mocked(getCustomerBooking).mockResolvedValue(booking as never);
  vi.mocked(createCustomerBooking).mockResolvedValue(booking as never);
  vi.mocked(cancelCustomerBooking).mockResolvedValue({ ...booking, status: 'CANCELLED' } as never);
});

describe('customer booking workflow', () => {
  it('shows available vehicle details and a booking action', async () => {
    renderAt('/dashboard/vehicles/12');
    expect(await screen.findByRole('heading', { name: 'Toyota Corolla' })).toBeInTheDocument();
    expect(screen.getByText('MCR-012')).toBeInTheDocument();
    expect(screen.getByText(/75,000/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request this vehicle' })).toHaveAttribute('href', '/dashboard/bookings/new?vehicle=12');
  });

  it('validates required fields and rejects an end date before the start date', async () => {
    renderAt('/dashboard/bookings/new');
    await screen.findByLabelText('Vehicle');
    fireEvent.click(screen.getByRole('button', { name: 'Submit booking request' }));
    expect(await screen.findByText('Select a vehicle.')).toBeInTheDocument();
    expect(screen.getByText('Choose a start date.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Vehicle'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Rental start date'), { target: { value: futureDate(4) } });
    fireEvent.change(screen.getByLabelText('Rental end date'), { target: { value: futureDate(3) } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit booking request' }));
    expect(await screen.findByText('The end date must be after the start date.')).toBeInTheDocument();
    expect(createCustomerBooking).not.toHaveBeenCalled();
  });

  it('submits the serializer contract without a customer id and navigates to refreshed bookings', async () => {
    renderAt('/dashboard/bookings/new?vehicle=12');
    await screen.findByLabelText('Vehicle');
    const start = futureDate(5);
    const end = futureDate(8);
    fireEvent.change(screen.getByLabelText('Rental start date'), { target: { value: start } });
    fireEvent.change(screen.getByLabelText('Rental end date'), { target: { value: end } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit booking request' }));

    expect(await screen.findByText('Bookings refreshed')).toBeInTheDocument();
    expect(createCustomerBooking).toHaveBeenCalledWith({ vehicle: 12, pickup_date: start, return_date: end });
  });

  it('shows the newly created booking in My Bookings after submission', async () => {
    vi.mocked(getCustomerBookings)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([booking as never]);
    render(<AuthContext.Provider value={authValue}><MemoryRouter initialEntries={['/dashboard/bookings/new?vehicle=12']}><AppRoutes /></MemoryRouter></AuthContext.Provider>);
    await screen.findByLabelText('Vehicle');
    fireEvent.change(screen.getByLabelText('Rental start date'), { target: { value: futureDate(5) } });
    fireEvent.change(screen.getByLabelText('Rental end date'), { target: { value: futureDate(8) } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit booking request' }));

    expect(await screen.findByText('Booking request submitted. Your new booking appears below.')).toBeInTheDocument();
    const bookingSection = screen.getByRole('heading', { name: 'All bookings' }).closest('section');
    expect(bookingSection).not.toBeNull();
    expect(await within(bookingSection as HTMLElement).findByText(booking.booking_reference)).toBeInTheDocument();
    expect(within(bookingSection as HTMLElement).getByText('Pending')).toBeInTheDocument();
  });

  it('shows useful field errors returned by the backend', async () => {
    vi.mocked(createCustomerBooking).mockRejectedValueOnce(new ApiRequestError('Bad Request', {
      kind: 'http', status: 400, details: { vehicle: ['The vehicle is already approved for these dates.'] },
      fieldErrors: { vehicle: ['The vehicle is already approved for these dates.'] },
    }));
    renderAt('/dashboard/bookings/new?vehicle=12');
    await screen.findByLabelText('Vehicle');
    fireEvent.change(screen.getByLabelText('Rental start date'), { target: { value: futureDate(5) } });
    fireEvent.change(screen.getByLabelText('Rental end date'), { target: { value: futureDate(8) } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit booking request' }));
    expect(await screen.findByText('The vehicle is already approved for these dates.')).toBeInTheDocument();
  });

  it('shows submission loading and prevents a second submit while the request is pending', async () => {
    let resolveBooking!: (value: typeof booking) => void;
    vi.mocked(createCustomerBooking).mockReturnValueOnce(new Promise((resolve) => { resolveBooking = resolve; }) as never);
    renderAt('/dashboard/bookings/new?vehicle=12');
    await screen.findByLabelText('Vehicle');
    fireEvent.change(screen.getByLabelText('Rental start date'), { target: { value: futureDate(5) } });
    fireEvent.change(screen.getByLabelText('Rental end date'), { target: { value: futureDate(8) } });
    const submit = screen.getByRole('button', { name: 'Submit booking request' });
    fireEvent.click(submit);
    expect(await screen.findByRole('button', { name: 'Submitting request...' })).toBeDisabled();
    expect(createCustomerBooking).toHaveBeenCalledTimes(1);
    resolveBooking(booking);
    expect(await screen.findByText('Bookings refreshed')).toBeInTheDocument();
  });

  it('loads a booking detail and cancels only while the booking is pending', async () => {
    renderAt('/dashboard/bookings/24');
    expect(await screen.findByRole('heading', { name: 'Toyota Corolla' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking request' }));
    expect(await screen.findByText('Your booking request has been cancelled.')).toBeInTheDocument();
    expect(cancelCustomerBooking).toHaveBeenCalledWith(24);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel booking request' })).not.toBeInTheDocument());
  });

  it('refreshes an approved or rejected status from the customer booking API', async () => {
    vi.mocked(getCustomerBooking)
      .mockResolvedValueOnce(booking as never)
      .mockResolvedValueOnce({ ...booking, status: 'REJECTED', review_notes: 'Dates are unavailable.' } as never);
    renderAt('/dashboard/bookings/24');
    expect(await screen.findByText('Pending')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh booking status' }));
    expect(await screen.findByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText('Dates are unavailable.')).toBeInTheDocument();
  });
});
