const defaultApiBaseUrl = 'http://127.0.0.1:8000/api';

function resolveApiBaseUrl(value: string | undefined) {
  const candidate = value?.trim() || defaultApiBaseUrl;
  const normalized = candidate.replace(/\/+$/, '');

  try {
    const url = new URL(normalized);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
  } catch {
    throw new Error(
      'VITE_API_BASE_URL must be an absolute HTTP or HTTPS URL, for example http://127.0.0.1:8000/api.',
    );
  }

  return normalized;
}

const apiBaseUrl = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export const appConfig = {
  apiBaseUrl,
  appName: 'MCRMS',
  companyName: 'Mwayi Car Rentals',
} as const;
