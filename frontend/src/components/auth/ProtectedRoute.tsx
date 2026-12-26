import type { PropsWithChildren } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { hasAnyRole } from '../../features/auth/permissions';
import { useAuth } from '../../features/auth/useAuth';
import type { UserRole } from '../../types/user';

type ProtectedRouteProps = PropsWithChildren<{ allowedRoles?: readonly UserRole[] }>;

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, currentUser } = useAuth();
  const location = useLocation();

  if (isLoading) return <div className="route-state">Restoring your session…</div>;
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (allowedRoles && !hasAnyRole(currentUser?.role, allowedRoles)) {
    return <Navigate to="/access-denied" replace />;
  }
  return children;
}
