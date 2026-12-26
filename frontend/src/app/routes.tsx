import { Navigate, Route, Routes, useParams } from 'react-router-dom';

import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { useAuth } from '../features/auth/useAuth';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { DashboardPlaceholder } from '../pages/DashboardPlaceholder';
import { CustomerDashboard, type CustomerDashboardView } from '../pages/CustomerDashboard';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />
      <Route path="access-denied" element={<AccessDeniedPage />} />
      <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'EMPLOYEE', 'CUSTOMER']}><AppShell /></ProtectedRoute>}>
        <Route path="dashboard" element={<DashboardRoute />} />
        <Route path="dashboard/:section" element={<DashboardRoute />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function DashboardRoute() {
  const { currentUser } = useAuth();
  const { section } = useParams();
  const allowedSections = ['vehicles', 'bookings', 'rentals', 'payments'] as const;
  if (section && !allowedSections.includes(section as typeof allowedSections[number])) {
    return <Navigate to="/dashboard" replace />;
  }
  return currentUser?.role === 'CUSTOMER'
    ? <CustomerDashboard view={(section ?? 'overview') as CustomerDashboardView} />
    : section ? <Navigate to="/dashboard" replace /> : <DashboardPlaceholder />;
}
