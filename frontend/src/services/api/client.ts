import { appConfig } from '../../config/env';
import type { ApiError, RequestOptions } from '../../types/api';

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${appConfig.apiBaseUrl}${path}`, {
    ...options,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    headers,
  });

  if (!response.ok) {
    let details: unknown;
    try { details = await response.json(); } catch { details = undefined; }
    const error: ApiError = {
      message: `Request failed with status ${response.status}.`,
      status: response.status,
      details,
    };
    throw error;
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
