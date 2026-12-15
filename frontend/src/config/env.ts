const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api';

export const appConfig = {
  apiBaseUrl,
  appName: 'MCRMS',
  companyName: 'Mwayi Car Rentals',
} as const;
