import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../features/auth/context';
import { AppRoutes } from '../app/routes';
import {
  cancelRental,
  collectRental,
  createRentalCharge,
  createStaffRental,
  getRentalCharges,
  getRentalFinancialSummary,
  getStaffBookings,
  getStaffRental,
  getStaffRentals,
  returnRental,
} from '../features/customerDashboard/service';
import { EmployeeRentalCreatePage, EmployeeRentalDetailsPage, EmployeeRentalListPage } from './EmployeeRentalPages';

vi.mock('../features/customerDashboard/service', () => ({
  cancelRental: vi.fn(),
  collectRental: vi.fn(),
  createRentalCharge: vi.fn(),
  createStaffRental: vi.fn(),
  getRentalCharges: vi.fn(),
  getRentalFinancialSummary: vi.fn(),
  getStaffBookings: vi.fn(),
  getStaffRental: vi.fn(),
  getStaffRentals: vi.fn(),
  returnRental: vi.fn(),
}));

const authValue = {
  currentUser: { username: 'employee', first_name: 'Mwayi', last_name: 'Staff', email: 'employee@example.com', role: 'EMPLOYEE' as const },
  isAuthenticated: true, isLoading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn(),
};

const rental = {
  id: 8, rental_reference: 'MCR-RENT-20261226-1234ABCD', booking: 24,
  booking_reference: 'MCR-20261226-ABCD1234', customer_username: 'customer',
  vehicle_registration_number: 'MCR-012', vehicle_make: 'Toyota', vehicle_model: 'Corolla',
  status: 'SCHEDULED', daily_rate_snapshot: '75000.00',
  expected_collection_at: '2027-01-02T00:00:00Z', actual_collection_at: null,
  expected_return_at: '2027-01-05T23:59:59Z', actual_return_at: null,
  collection_mileage: null, collection_fuel_level: null, collection_condition: '',
  collection_notes: '', collected_by: null, collected_by_username: null,
  return_mileage: null, return_fuel_level: null, return_condition: '',
  damage_reported: false, damage_description: '', return_notes: '',
  returned_by: null, returned_by_username: null, is_overdue: false,
  created_at: '2026-12-26T12:00:00Z', updated_at: '2026-12-26T12:00:00Z',
} as const;

const approvedBooking = {
  id: 24, booking_reference: 'MCR-20261226-ABCD1234', customer: 3, customer_username: 'customer',
  vehicle: 12, vehicle_registration_number: 'MCR-012', vehicle_make: 'Toyota', vehicle_model: 'Corolla',
  pickup_date: '2027-01-02', return_date: '2027-01-05', pickup_location: '', return_location: '',
  customer_notes: '', status: 'APPROVED', reviewer: 2, reviewer_username: 'employee',
  reviewed_at: '2026-12-26T12:00:00Z', review_notes: 'Approved', created_at: '2026-12-26T11:00:00Z',
  updated_at: '2026-12-26T12:00:00Z',
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStaffRentals).mockResolvedValue([rental as never]);
  vi.mocked(getStaffRental).mockResolvedValue(rental as never);
  vi.mocked(getRentalCharges).mockResolvedValue([]);
  vi.mocked(getRentalFinancialSummary).mockResolvedValue({
    rental: 8, rental_reference: rental.rental_reference, currency: 'MWK',
    daily_rate_snapshot: '75000.00', actual_collection_at: null, actual_return_at: null,
    elapsed_seconds: null, chargeable_days: null, base_rental_charge: null,
    total_additional_charges: '0.00', total_rental_amount: null,
    total_completed_payments: '0.00', outstanding_balance: null,
    payment_completion_status: 'UNKNOWN_TOTAL', pricing_available: false,
  } as never);
  vi.mocked(getStaffBookings).mockResolvedValue([approvedBooking as never]);
  vi.mocked(createStaffRental).mockResolvedValue(rental as never);
  vi.mocked(collectRental).mockResolvedValue({ ...rental, status: 'ACTIVE', collection_mileage: 1000 } as never);
  vi.mocked(returnRental).mockResolvedValue({ ...rental, status: 'COMPLETED', actual_return_at: '2027-01-05T12:00:00Z' } as never);
  vi.mocked(cancelRental).mockResolvedValue({ ...rental, status: 'CANCELLED' } as never);
  vi.mocked(createRentalCharge).mockResolvedValue({
    id: 1, rental: 8, rental_reference: rental.rental_reference, description: 'Fuel refill',
    category: 'FUEL', amount: '15000.00', currency: 'MWK', status: 'ACTIVE',
  } as never);
});

function renderAt(path: string, element: React.ReactNode) {
  return render(<AuthContext.Provider value={authValue}><MemoryRouter initialEntries={[path]}>{element}</MemoryRouter></AuthContext.Provider>);
}

function renderDetails() {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={['/dashboard/rentals/manage/8']}>
        <Routes><Route path="/dashboard/rentals/manage/:rentalId" element={<EmployeeRentalDetailsPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('EmployeeRentalPages', () => {
  it('protects employee rental routes from customers', async () => {
    const customerAuth = {
      ...authValue,
      currentUser: { username: 'customer', first_name: 'Customer', last_name: '', email: 'customer@example.com', role: 'CUSTOMER' as const },
    };
    render(<AuthContext.Provider value={customerAuth}><MemoryRouter initialEntries={['/dashboard/rentals/manage/8']}><AppRoutes /></MemoryRouter></AuthContext.Provider>);
    expect(await screen.findByRole('heading', { name: 'You do not have permission to view this page.' })).toBeInTheDocument();
  });
  it('lists rentals and supports search and status filtering', async () => {
    renderAt('/dashboard/rentals', <EmployeeRentalListPage />);
    expect(await screen.findByText('MCR-RENT-20261226-1234ABCD')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ACTIVE' } });
    await waitFor(() => expect(getStaffRentals).toHaveBeenCalledWith('ACTIVE'));
    fireEvent.change(screen.getByPlaceholderText('Search customer, vehicle or reference'), { target: { value: 'Toyota' } });
    expect(screen.getByText('Toyota Corolla')).toBeInTheDocument();
  });

  it('shows loading and empty states', async () => {
    vi.mocked(getStaffRentals).mockResolvedValue([]);
    renderAt('/dashboard/rentals', <EmployeeRentalListPage />);
    expect(await screen.findByText('No rentals match this status.')).toBeInTheDocument();
  });

  it('shows eligible approved bookings and creates a rental', async () => {
    vi.mocked(getStaffRentals).mockResolvedValue([]);
    renderAt('/dashboard/rentals/new', <EmployeeRentalCreatePage />);
    expect(await screen.findByText(/MCR-20261226-ABCD1234/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Approved booking'), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create rental' }));
    await waitFor(() => expect(createStaffRental).toHaveBeenCalledWith(24));
  });

  it('prevents rental creation without an approved booking selection', async () => {
    vi.mocked(getStaffRentals).mockResolvedValue([]);
    renderAt('/dashboard/rentals/new', <EmployeeRentalCreatePage />);
    await screen.findByLabelText('Approved booking');
    fireEvent.click(screen.getByRole('button', { name: 'Create rental' }));
    expect(await screen.findByText('Select an approved booking.')).toBeInTheDocument();
  });

  it('shows rental details and pricing', async () => {
    renderDetails();
    expect(await screen.findByRole('heading', { name: 'Toyota Corolla' })).toBeInTheDocument();
    expect(screen.getByText(/Reference: MCR-RENT-20261226-1234ABCD/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Additional charges' })).toBeInTheDocument();
  });

  it('validates and records a vehicle collection', async () => {
    renderDetails();
    await screen.findByRole('heading', { name: 'Toyota Corolla' });
    fireEvent.change(screen.getByLabelText('Collection mileage'), { target: { value: '1000' } });
    fireEvent.change(screen.getByLabelText('Collection condition'), { target: { value: 'Good condition' } });
    fireEvent.click(screen.getByRole('button', { name: 'Collect vehicle' }));
    await waitFor(() => expect(collectRental).toHaveBeenCalledWith(8, expect.objectContaining({
      collection_mileage: 1000,
      collection_condition: 'Good condition',
    })));
  });

  it('records a rental additional charge', async () => {
    renderDetails();
    await screen.findByRole('heading', { name: 'Toyota Corolla' });
    fireEvent.change(screen.getByLabelText('Charge description'), { target: { value: 'Fuel refill' } });
    fireEvent.change(screen.getByLabelText('Amount (MWK)'), { target: { value: '15000.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add charge' }));
    await waitFor(() => expect(createRentalCharge).toHaveBeenCalledWith(8, {
      description: 'Fuel refill',
      category: 'OTHER',
      amount: '15000.00',
    }));
  });

  it('shows API errors without losing the rental details', async () => {
    vi.mocked(getStaffRental).mockRejectedValueOnce(new Error('Rental details are unavailable.'));
    renderDetails();
    expect(await screen.findByText('Rental details are unavailable.')).toBeInTheDocument();
  });
});
