import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { AuthContext, type AuthContextValue } from '../features/auth/context';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

const authValue: AuthContextValue = {
  currentUser: null,
  isAuthenticated: false,
  isLoading: false,
  login: vi.fn().mockResolvedValue(undefined),
  register: vi.fn().mockResolvedValue({ username: 'new' }),
  logout: vi.fn(),
};

function renderPage(page: ReactNode) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter>{page}</MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('authentication forms', () => {
  it('validates required login fields before submitting', () => {
    renderPage(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter both your username and password.');
    expect(authValue.login).not.toHaveBeenCalled();
  });

  it('submits a valid login form', async () => {
    renderPage(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'customer' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'safe-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(authValue.login).toHaveBeenCalledWith({ username: 'customer', password: 'safe-password' }));
  });

  it('returns to an internal intended destination after login', async () => {
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '/dashboard' } } }]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<div>Dashboard destination</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'customer' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'safe-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByText('Dashboard destination')).toBeInTheDocument());
  });

  it('does not navigate to an external destination from login state', async () => {
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '//evil.example' } } }]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<div>Dashboard destination</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'customer' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'safe-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByText('Dashboard destination')).toBeInTheDocument());
  });

  it('validates registration fields and email format', () => {
    renderPage(<RegisterPage />);
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: 'customer' } });
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Customer' } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Example' } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: '+265888000000' } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: 'safe-password' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Create customer account' }).closest('form')!);
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(authValue.register).not.toHaveBeenCalled();
  });
});
