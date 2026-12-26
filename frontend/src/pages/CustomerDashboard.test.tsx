import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppRoutes } from '../app/routes';
import { AuthContext } from '../features/auth/context';
import type { CurrentUser } from '../types/user';
import { CustomerDashboard } from './CustomerDashboard';

const api = vi.hoisted(() => ({
  getAvailableVehicles: vi.fn(),
  getCustomerBookings: vi.fn(),
  getCustomerPayments: vi.fn(),
  getCustomerRentals: vi.fn(),
  getRentalFinancialSummary: vi.fn(),
}));
vi.mock('../features/customerDashboard/service', () => api);

const user: CurrentUser = {
  username: 'pemphero', first_name: 'Pemphero', last_name: 'Banda',
  email: 'customer@example.com', role: 'CUSTOMER',
};
const authValue = {
  currentUser: user, isAuthenticated: true, isLoading: false,
  login: vi.fn(), register: vi.fn(), logout: vi.fn(),
};

function renderDashboard() {
  return render(<MemoryRouter><AuthContext.Provider value={authValue}><CustomerDashboard /></AuthContext.Provider></MemoryRouter>);
}

function emptyApi() {
  api.getAvailableVehicles.mockResolvedValue([]);
  api.getCustomerBookings.mockResolvedValue([]);
  api.getCustomerPayments.mockResolvedValue([]);
  api.getCustomerRentals.mockResolvedValue([]);
  api.getRentalFinancialSummary.mockResolvedValue([]);
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  emptyApi();
});

describe('CustomerDashboard', () => {
  it('shows the customer name, real booking summaries, recent bookings and available vehicles', async () => {
    emptyApi();
    api.getCustomerBookings.mockResolvedValue([
      { id: 1, booking_reference: 'MCR-1', vehicle_make: 'Toyota', vehicle_model: 'Vitz', pickup_date: '2026-12-27', return_date: '2026-12-30', status: 'PENDING', created_at: '2026-12-20' },
      { id: 2, booking_reference: 'MCR-2', vehicle_make: 'Honda', vehicle_model: 'Fit', pickup_date: '2026-12-27', return_date: '2026-12-30', status: 'APPROVED', created_at: '2026-12-20' },
    ]);
    api.getCustomerRentals.mockResolvedValue([{ id: 7, rental_reference: 'RENT-7', booking: 2, vehicle_make: 'Honda', vehicle_model: 'Fit', status: 'ACTIVE', expected_collection_at: '2026-12-27T00:00:00Z', expected_return_at: '2026-12-30T23:59:59Z' }]);
    api.getAvailableVehicles.mockResolvedValue([{ id: 5, make: 'Toyota', model: 'Aqua', year_of_manufacture: 2022, transmission: 'AUTOMATIC', fuel_type: 'HYBRID', seating_capacity: 5, daily_rental_rate: '85000.00', currency: 'MWK', status: 'AVAILABLE', description: '' }]);
    api.getRentalFinancialSummary.mockResolvedValue({ rental: 7, currency: 'MWK', total_rental_amount: null, total_completed_payments: '0.00', outstanding_balance: null, payment_completion_status: 'UNKNOWN_TOTAL', payment_count: 0 });

    renderDashboard();
    expect(screen.getByRole('heading', { name: 'Welcome back, Pemphero Banda' })).toBeInTheDocument();
    expect(await screen.findByText('Toyota Vitz')).toBeInTheDocument();
    expect(screen.getByText('Pending bookings').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Approved bookings').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Active rentals').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Toyota Aqua')).toBeInTheDocument();
    expect(screen.getAllByText('Honda Fit')).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'View details' }).some((link) => link.getAttribute('href') === '/dashboard/vehicles/5')).toBe(true);
    expect(screen.getByRole('link', { name: 'Request booking' })).toHaveAttribute('href', '/dashboard/bookings/new?vehicle=5');
  });

  it('shows helpful empty booking, rental, vehicle and payment states', async () => {
    emptyApi();
    api.getCustomerRentals.mockResolvedValue([{ id: 6, rental_reference: 'RENT-6', booking: 9, vehicle_make: 'Mazda', vehicle_model: 'Demio', status: 'COMPLETED', expected_collection_at: '2026-12-27T00:00:00Z', actual_collection_at: '2026-12-27T00:00:00Z', expected_return_at: '2026-12-28T23:59:59Z', actual_return_at: '2026-12-28T23:59:59Z' }]);
    api.getRentalFinancialSummary.mockResolvedValue({ rental: 6, rental_reference: 'RENT-6', currency: 'MWK', daily_rate_snapshot: '85000.00', actual_collection_at: '2026-12-27T00:00:00Z', actual_return_at: '2026-12-28T23:59:59Z', elapsed_seconds: 172799, chargeable_days: 2, base_rental_charge: '170000.00', total_additional_charges: '0.00', total_rental_amount: '170000.00', total_completed_payments: '0.00', outstanding_balance: '170000.00', payment_completion_status: 'UNPAID', pricing_available: true });
    renderDashboard();
    expect(await screen.findByText('You haven’t made any bookings yet.')).toBeInTheDocument();
    expect(screen.getByText('You don’t have an active rental right now.')).toBeInTheDocument();
    expect(screen.getByText('No vehicles are currently available. Please check back soon.')).toBeInTheDocument();
    expect(screen.getByText('No payments recorded yet.')).toBeInTheDocument();
    expect(screen.getByText(/170,000/)).toBeInTheDocument();
  });

  it('refreshes an updated approval status from the customer bookings API', async () => {
    api.getCustomerBookings
      .mockResolvedValueOnce([
        { id: 31, booking_reference: 'MCR-31', vehicle_make: 'Toyota', vehicle_model: 'Vitz', pickup_date: '2027-01-02', return_date: '2027-01-04', status: 'PENDING', created_at: '2026-12-20' },
      ])
      .mockResolvedValueOnce([
        { id: 31, booking_reference: 'MCR-31', vehicle_make: 'Toyota', vehicle_model: 'Vitz', pickup_date: '2027-01-02', return_date: '2027-01-04', status: 'APPROVED', created_at: '2026-12-20' },
      ]);
    render(<MemoryRouter initialEntries={['/dashboard/bookings']}><AuthContext.Provider value={authValue}><AppRoutes /></AuthContext.Provider></MemoryRouter>);
    const bookingSection = screen.getByRole('heading', { name: 'All bookings' }).closest('section');
    expect(await within(bookingSection as HTMLElement).findByText('Pending')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh booking status' }));
    expect(await within(bookingSection as HTMLElement).findByText('Approved')).toBeInTheDocument();
    expect(api.getCustomerBookings).toHaveBeenCalledTimes(2);
  });

  it('displays payment totals from payment records and the backend balance summary', async () => {
    emptyApi();
    api.getCustomerRentals.mockResolvedValue([{ id: 8, rental_reference: 'RENT-8', booking: 9, vehicle_make: 'Mazda', vehicle_model: 'Demio', status: 'COMPLETED', expected_collection_at: '2026-01-01T00:00:00Z', expected_return_at: '2026-01-02T00:00:00Z' }]);
    api.getCustomerPayments.mockResolvedValue([{ id: 3, rental: 8, amount: '45000.00', currency: 'MWK', method: 'CASH', status: 'COMPLETED', payment_date: '2026-12-20T12:00:00Z' }]);
    api.getRentalFinancialSummary.mockResolvedValue({ rental: 8, currency: 'MWK', total_rental_amount: '75000.00', total_completed_payments: '50000.00', outstanding_balance: '25000.00', payment_completion_status: 'PARTIALLY_PAID', payment_count: 1 });
    renderDashboard();
    expect((await screen.findAllByText(/50,000/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/25,000/)).toBeInTheDocument();
    expect(screen.getByText(/45,000/)).toBeInTheDocument();
  });

  it('shows loading while requests are pending', async () => {
    let resolveBookings!: (value: unknown[]) => void;
    api.getCustomerBookings.mockReturnValueOnce(new Promise((resolve) => { resolveBookings = resolve; }));
    renderDashboard();
    expect(screen.getAllByText('Loading…').length).toBeGreaterThan(0);
    resolveBookings([]);
    await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
  });

  it('shows errors without replacing them with zero values and retries failed data', async () => {
    api.getCustomerBookings.mockRejectedValueOnce(new Error('Bookings are temporarily unavailable.'));
    renderDashboard();
    expect(await screen.findByText('Bookings are temporarily unavailable.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(screen.queryByText('Bookings are temporarily unavailable.')).not.toBeInTheDocument());
  });

  it('ignores an older customer response after the authenticated user changes', async () => {
    let resolveOldBookings!: (value: unknown[]) => void;
    api.getCustomerBookings
      .mockReturnValueOnce(new Promise((resolve) => { resolveOldBookings = resolve; }))
      .mockResolvedValueOnce([
        { id: 2, booking_reference: 'NEW', vehicle_make: 'Honda', vehicle_model: 'Fit', pickup_date: '2026-12-27', return_date: '2026-12-30', status: 'APPROVED', created_at: '2026-12-20' },
      ]);
    const view = renderDashboard();
    const newUser = { ...user, username: 'another-customer', first_name: 'Other', last_name: 'Customer' };
    view.rerender(<MemoryRouter><AuthContext.Provider value={{ ...authValue, currentUser: newUser }}><CustomerDashboard /></AuthContext.Provider></MemoryRouter>);

    expect(await screen.findByText('Honda Fit')).toBeInTheDocument();
    resolveOldBookings([
      { id: 1, booking_reference: 'OLD', vehicle_make: 'Toyota', vehicle_model: 'Vitz', pickup_date: '2026-12-27', return_date: '2026-12-30', status: 'PENDING', created_at: '2026-12-20' },
    ]);
    await waitFor(() => expect(screen.queryByText('Toyota Vitz')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Welcome back, Other Customer' })).toBeInTheDocument();
  });

  it('navigates sidebar items to dedicated customer views', async () => {
    render(<MemoryRouter initialEntries={['/dashboard']}><AuthContext.Provider value={authValue}><AppRoutes /></AuthContext.Provider></MemoryRouter>);
    fireEvent.click(screen.getByRole('link', { name: 'My rentals' }));
    expect(await screen.findByRole('heading', { name: 'My rentals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rental activity' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Available vehicles' })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('link', { name: 'Browse vehicles' })[0]);
    expect(await screen.findByRole('heading', { name: 'Browse available vehicles' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Available vehicles' })).toBeInTheDocument();
  });
});
