export type NavigationItem = {
  label: string;
  path: string;
  icon: string;
};

export const primaryNavigation: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: '⌂' },
  { label: 'Browse vehicles', path: '/dashboard/vehicles', icon: '◈' },
  { label: 'My bookings', path: '/dashboard/bookings', icon: '▤' },
  { label: 'My rentals', path: '/dashboard/rentals', icon: '↗' },
  { label: 'Payments', path: '/dashboard/payments', icon: '$' },
];

export const employeeNavigation: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: '⌂' },
  { label: 'Booking requests', path: '/dashboard/bookings', icon: '▤' },
  { label: 'Vehicles', path: '/dashboard/vehicles', icon: '▰' },
  { label: 'Rentals', path: '/dashboard/rentals', icon: '↗' },
];

export const adminNavigation: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: '⌂' },
  { label: 'Booking requests', path: '/dashboard/bookings', icon: '▤' },
  { label: 'Vehicles', path: '/dashboard/vehicles', icon: '▰' },
  { label: 'Rentals', path: '/dashboard/rentals', icon: '↗' },
];
