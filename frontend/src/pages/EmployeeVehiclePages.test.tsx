import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../features/auth/context';
import { AppRoutes } from '../app/routes';
import {
  createVehicle,
  getStaffVehicle,
  getStaffVehicles,
  updateVehicle,
} from '../features/customerDashboard/service';
import { ApiRequestError } from '../types/api';
import { EmployeeVehicleFormPage, EmployeeVehicleListPage } from './EmployeeVehiclePages';

vi.mock('../features/customerDashboard/service', () => ({
  createVehicle: vi.fn(),
  getStaffVehicle: vi.fn(),
  getStaffVehicles: vi.fn(),
  updateVehicle: vi.fn(),
}));

const vehicle = {
  id: 12,
  registration_number: 'MCR-012',
  make: 'Toyota',
  model: 'Corolla',
  year_of_manufacture: 2022,
  colour: 'White',
  transmission: 'AUTOMATIC',
  fuel_type: 'PETROL',
  seating_capacity: 5,
  daily_rental_rate: '75000.00',
  currency: 'MWK',
  status: 'AVAILABLE',
  description: 'Comfortable family car',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
} as const;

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

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStaffVehicles).mockResolvedValue([vehicle as never]);
  vi.mocked(getStaffVehicle).mockResolvedValue(vehicle as never);
  vi.mocked(createVehicle).mockResolvedValue(vehicle as never);
  vi.mocked(updateVehicle).mockResolvedValue(vehicle as never);
});

function renderList() {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter><EmployeeVehicleListPage /></MemoryRouter>
    </AuthContext.Provider>,
  );
}

function renderForm(path: string) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/dashboard/vehicles/new" element={<EmployeeVehicleFormPage />} />
          <Route path="/dashboard/vehicles/manage/:vehicleId" element={<EmployeeVehicleFormPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('EmployeeVehiclePages', () => {
  it('protects employee vehicle management from customers', async () => {
    const customerAuth = {
      ...authValue,
      currentUser: {
        username: 'customer', first_name: 'Customer', last_name: '',
        email: 'customer@example.com', role: 'CUSTOMER' as const,
      },
    };
    render(
      <AuthContext.Provider value={customerAuth}>
        <MemoryRouter initialEntries={['/dashboard/vehicles/manage/12']}><AppRoutes /></MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByRole('heading', { name: 'You do not have permission to view this page.' })).toBeInTheDocument();
  });

  it('lists vehicles and supports status filtering and search', async () => {
    renderList();
    expect(await screen.findByText('Toyota Corolla')).toBeInTheDocument();
    expect(screen.getByText('MCR-012')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'AVAILABLE' } });
    await waitFor(() => expect(getStaffVehicles).toHaveBeenCalledWith('AVAILABLE'));
    fireEvent.change(screen.getByPlaceholderText('Search registration, make or model'), { target: { value: 'Corolla' } });
    expect(screen.getByText('Toyota Corolla')).toBeInTheDocument();
  });

  it('shows an empty vehicle state', async () => {
    vi.mocked(getStaffVehicles).mockResolvedValue([]);
    renderList();
    expect(await screen.findByText('No vehicles match this status.')).toBeInTheDocument();
  });

  it('shows loading and API failure states', async () => {
    let resolveVehicles!: (value: unknown[]) => void;
    vi.mocked(getStaffVehicles).mockReturnValueOnce(new Promise((resolve) => { resolveVehicles = resolve; }) as never);
    renderList();
    expect(screen.getByText('Loading vehicles...')).toBeInTheDocument();
    resolveVehicles([]);
    await waitFor(() => expect(screen.queryByText('Loading vehicles...')).not.toBeInTheDocument());

    vi.mocked(getStaffVehicles).mockRejectedValueOnce(new Error('The fleet could not be loaded.'));
    renderList();
    expect(await screen.findByText('The fleet could not be loaded.')).toBeInTheDocument();
  });

  it('validates required and numeric vehicle fields', async () => {
    renderForm('/dashboard/vehicles/new');
    fireEvent.change(screen.getByLabelText('Manufacture year'), { target: { value: '1800' } });
    fireEvent.change(screen.getByLabelText('Seating capacity'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Daily rental rate (MWK)'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
    expect(await screen.findByText('Enter a registration number.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid manufacture year.')).toBeInTheDocument();
    expect(screen.getByText('Enter at least one seat.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid daily rental rate.')).toBeInTheDocument();
    expect(createVehicle).not.toHaveBeenCalled();
  });

  it('creates a vehicle through the existing API', async () => {
    renderForm('/dashboard/vehicles/new');
    fireEvent.change(screen.getByLabelText('Registration number'), { target: { value: 'MCR-013' } });
    fireEvent.change(screen.getByLabelText('Make'), { target: { value: 'Mazda' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'Demio' } });
    fireEvent.change(screen.getByLabelText('Daily rental rate (MWK)'), { target: { value: '65000.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
    await waitFor(() => expect(createVehicle).toHaveBeenCalled());
  });

  it('loads and edits an existing vehicle', async () => {
    renderForm('/dashboard/vehicles/manage/12');
    expect(await screen.findByDisplayValue('MCR-012')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Colour'), { target: { value: 'Silver' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'MAINTENANCE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateVehicle).toHaveBeenCalledWith(12, expect.objectContaining({
      registration_number: 'MCR-012',
      colour: 'Silver',
      status: 'MAINTENANCE',
    })));
    expect(await screen.findByText('Vehicle updated successfully.')).toBeInTheDocument();
  });

  it('shows backend field validation errors', async () => {
    vi.mocked(createVehicle).mockRejectedValueOnce(new ApiRequestError('Bad Request', {
      kind: 'http',
      status: 400,
      details: { registration_number: ['This registration number already exists.'] },
      fieldErrors: { registration_number: ['This registration number already exists.'] },
    }));
    renderForm('/dashboard/vehicles/new');
    fireEvent.change(screen.getByLabelText('Registration number'), { target: { value: 'MCR-012' } });
    fireEvent.change(screen.getByLabelText('Make'), { target: { value: 'Toyota' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'Corolla' } });
    fireEvent.change(screen.getByLabelText('Daily rental rate (MWK)'), { target: { value: '75000.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
    expect(await screen.findAllByText('This registration number already exists.')).toHaveLength(2);
  });
});
