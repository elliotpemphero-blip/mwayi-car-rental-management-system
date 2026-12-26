import { ApiRequestError } from '../../types/api';

export function getAuthErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiRequestError)) return fallback;
  if (error.status === 401) return 'The username or password is incorrect.';
  if (typeof error.details === 'string') return error.details;
  if (error.details && typeof error.details === 'object' && 'detail' in error.details) {
    const detail = error.details.detail;
    if (typeof detail === 'string') return detail;
  }
  return fallback;
}

export function getFieldError(error: unknown, field: string) {
  if (!(error instanceof ApiRequestError)) return undefined;
  const value = error.fieldErrors?.[field];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string').join(' ');
  return typeof value === 'string' ? value : undefined;
}
