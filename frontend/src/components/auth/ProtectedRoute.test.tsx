import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { ProtectedRoute } from './ProtectedRoute';
import { AuthContext, type AuthContextValue } from '../../features/auth/context';

const baseAuth: AuthContextValue = {
  currentUser: { username: 'customer', first_name: '', last_name: '', email: '', role: 'CUSTOMER' },
  isAuthenticated: true,
  isLoading: false,
  login: async () => undefined,
  register: async (input) => ({ ...input, address: input.address ?? '' }),
  logout: () => undefined,
};

function renderRoute(value: AuthContextValue, allowedRoles?: readonly ('ADMIN' | 'EMPLOYEE' | 'CUSTOMER')[]) {
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/private']}>
        <Routes>
          <Route path="/private" element={<ProtectedRoute allowedRoles={allowedRoles}><div>Private content</div></ProtectedRoute>} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route path="/access-denied" element={<div>Access denied page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login', () => {
    renderRoute({ ...baseAuth, currentUser: null, isAuthenticated: false });
    expect(screen.queryByText('Private content')).not.toBeInTheDocument();
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('allows an authenticated user with an allowed role', () => {
    renderRoute(baseAuth, ['CUSTOMER']);
    expect(screen.getByText('Private content')).toBeInTheDocument();
  });

  it('does not grant access to a null-role user', () => {
    renderRoute({ ...baseAuth, currentUser: { ...baseAuth.currentUser!, role: null } }, ['ADMIN']);
    expect(screen.queryByText('Private content')).not.toBeInTheDocument();
    expect(screen.getByText('Access denied page')).toBeInTheDocument();
  });

  it('denies an authenticated user with an unauthorized role', () => {
    renderRoute(baseAuth, ['ADMIN']);
    expect(screen.queryByText('Private content')).not.toBeInTheDocument();
    expect(screen.getByText('Access denied page')).toBeInTheDocument();
  });
});
