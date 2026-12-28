import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPublicAvailableVehicles } from '../features/customerDashboard/service';
import type { Vehicle } from '../features/customerDashboard/types';
import { LandingPage } from './LandingPage';

vi.mock('../features/customerDashboard/service', () => ({
  getPublicAvailableVehicles: vi.fn(),
}));

const vehicles = [
  {
    id: 8,
    registration_number: 'MCR-008',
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
    description: '',
    images: [{
      id: 81,
      image_url: '/api/vehicles/8/images/81/file/',
      view_label: 'FRONT',
      position: 0,
      created_at: '2026-01-01T00:00:00Z',
    }],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 9,
    registration_number: 'MCR-009',
    make: 'Honda',
    model: 'Fit',
    year_of_manufacture: 2021,
    colour: 'Silver',
    transmission: 'MANUAL',
    fuel_type: 'PETROL',
    seating_capacity: 5,
    daily_rental_rate: '54000.00',
    currency: 'MWK',
    status: 'AVAILABLE',
    description: '',
    images: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 10,
    registration_number: 'MCR-010',
    make: 'Unavailable',
    model: 'Vehicle',
    year_of_manufacture: 2020,
    colour: 'Black',
    transmission: 'AUTOMATIC',
    fuel_type: 'DIESEL',
    seating_capacity: 5,
    daily_rental_rate: '50000.00',
    currency: 'MWK',
    status: 'RENTED',
    description: '',
    images: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
] satisfies Vehicle[];

function renderLanding() {
  return render(<MemoryRouter><LandingPage /></MemoryRouter>);
}

describe('LandingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getPublicAvailableVehicles).mockResolvedValue(vehicles);
  });

  it('loads live available vehicles, renders their photos and prices, and links into existing routes', async () => {
    renderLanding();

    const corolla = await screen.findByRole('heading', { name: 'Toyota Corolla' });
    expect(corolla).toBeInTheDocument();
    expect(screen.getByText('Honda Fit')).toBeInTheDocument();
    expect(screen.queryByText('Unavailable Vehicle')).not.toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === 'STRONG' && element.textContent?.includes('75,000') === true)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Toyota Corolla' })).toHaveAttribute(
      'src',
      '/api/vehicles/8/images/81/file/',
    );
    const hondaCard = screen.getByRole('heading', { name: 'Honda Fit' }).closest('article');
    expect(within(hondaCard!).getByText('HF')).toBeVisible();
    const coverImage = screen.getByRole('img', { name: 'Toyota Corolla' });
    fireEvent.error(coverImage);
    expect(coverImage).toHaveStyle({ display: 'none' });
    expect(within(screen.getByRole('heading', { name: 'Toyota Corolla' }).closest('article')!).getByText('TC')).toBeVisible();
    expect(within(corolla.closest('article')!).getByRole('link', { name: /view details/i })).toHaveAttribute(
      'href',
      '/dashboard/vehicles/8',
    );
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(within(header).getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Browse available vehicles' })).toHaveAttribute('href', '#vehicles');
  });

  it('shows a useful empty state when the API has no available vehicles', async () => {
    vi.mocked(getPublicAvailableVehicles).mockResolvedValueOnce([]);
    renderLanding();
    expect(await screen.findByText('There are no vehicles available at the moment. Please check back soon.')).toBeInTheDocument();
  });

  it('offers a retry when vehicle loading fails', async () => {
    vi.mocked(getPublicAvailableVehicles)
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce([vehicles[0]]);
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Toyota Corolla' })).toBeInTheDocument();
    await waitFor(() => expect(getPublicAvailableVehicles).toHaveBeenCalledTimes(2));
  });

  it('keeps company and contact content grounded and the page navigable', async () => {
    renderLanding();
    expect(await screen.findByRole('heading', { name: 'Find a car for your plans in Malawi.' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Straightforward car hire, managed online.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Looking to arrange a rental?' })).toBeInTheDocument();
    const footer = screen.getByRole('navigation', { name: 'Footer navigation' });
    expect(within(footer).getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByText('Contact details are not currently listed online. You can browse available vehicles and submit a booking request through a customer account.')).toBeInTheDocument();
  });
});
