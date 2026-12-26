import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../features/auth/context';
import { AppRoutes } from '../app/routes';
import {
  approveBooking,
  getStaffBooking,
  getStaffBookings,
  rejectBooking,
} from '../features/customerDashboard/service';
import { ApiRequestError } from '../types/api';
import { EmployeeBookingDetailsPage, EmployeeBookingsPage } from './EmployeeBookingsPage';

vi.mock('../features/customerDashboard/service', () => ({
  approveBooking: vi.fn(),
  getStaffBooking: vi.fn(),
  getStaffBookings: vi.fn(),
  rejectBooking: vi.fn(),
}));

const authValue = {
  currentUser: {
    username: 'employee', first_name: 'Mwayi', last_name: 'Staff',
    email: 'employee@example.com', role: 'EMPLOYEE' as const,
  },
  isAuthenticated: true,
  isLoading: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
};
const adminAuthValue = {
  ...authValue,
  currentUser: {
    username: 'admin', first_name: 'Mwayi', last_name: 'Admin',
    email: 'admin@example.com', role: 'ADMIN' as const,
  },
};

const pendingBooking = {
  id: 24,
  booking_reference: 'MCR-20261226-ABCD1234',
  customer: 3,
  customer_username: 'customer',
  vehicle: 12,
  vehicle_registration_number: 'MCR-012',
  vehicle_make: 'Toyota',
  vehicle_model: 'Corolla',
  pickup_date: '2027-01-02',
  return_date: '2027-01-05',
  pickup_location: 'Blantyre Airport',
  return_location: 'MCR Office',
  customer_notes: 'Please prepare the vehicle.',
  status: 'PENDING',
  reviewer: null,
  reviewer_username: null,
  reviewed_at: null,
  review_notes: '',
  created_at: '2026-12-26T12:00:00Z',
  updated_at: '2026-12-26T12:00:00Z',
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStaffBookings).mockResolvedValue([pendingBooking as never]);
  vi.mocked(getStaffBooking).mockResolvedValue(pendingBooking as never);
  vi.mocked(approveBooking).mockResolvedValue({ ...pendingBooking, status: 'APPROVED', review_notes: 'Approved for rental.' } as never);
  vi.mocked(rejectBooking).mockResolvedValue({ ...pendingBooking, status: 'REJECTED', review_notes: 'Dates need clarification.' } as never);
});

function renderList() {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter><EmployeeBookingsPage /></MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('EmployeeBookingsPage', () => {
  it('shows booking requests and status filters', async () => {
    renderList();
    expect(await screen.findByText('MCR-20261226-ABCD1234')).toBeInTheDocument();
    expect(screen.getByText('Toyota Corolla')).toBeInTheDocument();
    expect(screen.getByText('1 pending')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approved' }));
    await waitFor(() => expect(getStaffBookings).toHaveBeenCalledWith('APPROVED'));
  });

  it('provides administrators a navigation path to review bookings', async () => {
    render(
      <AuthContext.Provider value={adminAuthValue}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Booking requests' }));
    expect(await screen.findByRole('heading', { name: 'Booking requests' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Review details' }));
    expect(await screen.findByRole('button', { name: 'Approve booking' })).toBeInTheDocument();
  });

  it('shows booking details and customer information', async () => {
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/dashboard/bookings/manage/24']}>
          <Routes><Route path="/dashboard/bookings/manage/:bookingId" element={<EmployeeBookingDetailsPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByRole('heading', { name: 'Toyota Corolla' })).toBeInTheDocument();
    expect(screen.getByText('customer')).toBeInTheDocument();
    expect(screen.getByText('Blantyre Airport')).toBeInTheDocument();
    expect(screen.getByText('Please prepare the vehicle.')).toBeInTheDocument();
  });

  it('approves a pending booking with review notes', async () => {
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/dashboard/bookings/manage/24']}>
          <Routes><Route path="/dashboard/bookings/manage/:bookingId" element={<EmployeeBookingDetailsPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    await screen.findByRole('heading', { name: 'Toyota Corolla' });
    fireEvent.change(screen.getByLabelText('Review notes'), { target: { value: 'Approved for rental.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    expect(await screen.findByText('Booking approved. The customer will see its new status.')).toBeInTheDocument();
    expect(approveBooking).toHaveBeenCalledWith(24, 'Approved for rental.');
    expect(screen.queryByRole('button', { name: 'Approve booking' })).not.toBeInTheDocument();
  });

  it('rejects a pending booking with review notes', async () => {
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/dashboard/bookings/manage/24']}>
          <Routes><Route path="/dashboard/bookings/manage/:bookingId" element={<EmployeeBookingDetailsPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    await screen.findByRole('heading', { name: 'Toyota Corolla' });
    fireEvent.change(screen.getByLabelText('Review notes'), { target: { value: 'Dates need clarification.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject booking' }));
    expect(await screen.findByText('Booking rejected. The customer will see its new status.')).toBeInTheDocument();
    expect(rejectBooking).toHaveBeenCalledWith(24, 'Dates need clarification.');
  });

  it('shows backend approval conflicts and leaves the request pending', async () => {
    vi.mocked(approveBooking).mockRejectedValueOnce(new ApiRequestError('Bad Request', {
      kind: 'http',
      status: 400,
      details: { vehicle: ['Another approved booking conflicts with these dates.'] },
      fieldErrors: { vehicle: ['Another approved booking conflicts with these dates.'] },
    }));
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/dashboard/bookings/manage/24']}>
          <Routes><Route path="/dashboard/bookings/manage/:bookingId" element={<EmployeeBookingDetailsPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    await screen.findByRole('heading', { name: 'Toyota Corolla' });
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    expect(await screen.findByText('Another approved booking conflicts with these dates.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve booking' })).toBeInTheDocument();
  });
});
