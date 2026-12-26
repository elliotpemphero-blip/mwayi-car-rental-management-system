import { Navigate, Route, Routes, useParams } from 'react-router-dom';

import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { useAuth } from '../features/auth/useAuth';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { DashboardPlaceholder } from '../pages/DashboardPlaceholder';
import { CustomerDashboard, type CustomerDashboardView } from '../pages/CustomerDashboard';
import { EmployeeBookingDetailsPage, EmployeeBookingsPage } from '../pages/EmployeeBookingsPage';
import { EmployeeVehicleFormPage, EmployeeVehicleListPage } from '../pages/EmployeeVehiclePages';
import { EmployeeRentalDetailsPage, EmployeeRentalListPage, EmployeeRentalCreatePage } from '../pages/EmployeeRentalPages';
import {
  CustomerBookingDetailsPage,
  CustomerBookingFormPage,
  CustomerVehicleDetailsPage,
} from '../pages/CustomerBookingPages';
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
        <Route path="dashboard/rentals/new" element={<ProtectedRoute allowedRoles={['EMPLOYEE', 'ADMIN']}><EmployeeRentalCreatePage /></ProtectedRoute>} />
        <Route path="dashboard/rentals/manage/:rentalId" element={<ProtectedRoute allowedRoles={['EMPLOYEE', 'ADMIN']}><EmployeeRentalDetailsPage /></ProtectedRoute>} />
        <Route path="dashboard/vehicles/new" element={<ProtectedRoute allowedRoles={['EMPLOYEE', 'ADMIN']}><EmployeeVehicleFormPage /></ProtectedRoute>} />
        <Route path="dashboard/vehicles/manage/:vehicleId" element={<ProtectedRoute allowedRoles={['EMPLOYEE', 'ADMIN']}><EmployeeVehicleFormPage /></ProtectedRoute>} />
        <Route path="dashboard/vehicles/:vehicleId" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerVehicleDetailsPage /></ProtectedRoute>} />
        <Route path="dashboard/bookings/new" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerBookingFormPage /></ProtectedRoute>} />
        <Route path="dashboard/bookings/:bookingId" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerBookingDetailsPage /></ProtectedRoute>} />
        <Route path="dashboard/bookings/manage/:bookingId" element={<ProtectedRoute allowedRoles={['EMPLOYEE', 'ADMIN']}><EmployeeBookingDetailsPage /></ProtectedRoute>} />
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
  if (currentUser?.role === 'CUSTOMER') {
    return <CustomerDashboard view={(section ?? 'overview') as CustomerDashboardView} />;
  }
  if (currentUser?.role === 'EMPLOYEE') {
    if (section === 'vehicles') return <EmployeeVehicleListPage />;
    if (section === 'rentals') return <EmployeeRentalListPage />;
    return section === 'bookings' || section === undefined ? <EmployeeBookingsPage /> : <Navigate to="/dashboard" replace />;
  }
  if (currentUser?.role === 'ADMIN' && section === 'vehicles') {
    return <EmployeeVehicleListPage />;
  }
  if (currentUser?.role === 'ADMIN' && section === 'rentals') {
    return <EmployeeRentalListPage />;
  }
  if (currentUser?.role === 'ADMIN' && section === 'bookings') {
    return <EmployeeBookingsPage />;
  }
  return section ? <Navigate to="/dashboard" replace /> : <DashboardPlaceholder />;
}
