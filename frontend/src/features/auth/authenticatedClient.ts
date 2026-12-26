import { apiRequest } from '../../services/api/client';
import { ApiRequestError, type ApiRequestOptions } from '../../types/api';
import type { AccessTokenResponse } from './types';
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
} from './tokenStorage';
import {
  getSessionGeneration,
  invalidateAuthSession,
  isCurrentAuthSession,
} from './session';

let refreshInFlight: { generation: number; promise: Promise<string | null> } | null = null;

function withBearerToken<TBody>(token: string, options: ApiRequestOptions<TBody>) {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return { ...options, headers };
}

async function refreshOnce() {
  const generation = getSessionGeneration();
  if (refreshInFlight?.generation === generation) return refreshInFlight.promise;

  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  const promise = apiRequest<AccessTokenResponse, { refresh: string }>(
    '/accounts/token/refresh/',
    { method: 'POST', body: { refresh: refreshToken } },
  )
    .then(({ access }) => {
      if (!isCurrentAuthSession(generation) || getRefreshToken() !== refreshToken) return null;
      setAccessToken(access);
      return access;
    })
    .catch(() => {
      if (isCurrentAuthSession(generation) && getRefreshToken() === refreshToken) {
        clearAuthTokens();
        invalidateAuthSession();
      }
      return null;
    })
    .finally(() => {
      if (refreshInFlight?.promise === promise) refreshInFlight = null;
    });

  refreshInFlight = { generation, promise };
  return promise;
}

export function clearAuthenticatedSession() {
  clearAuthTokens();
  invalidateAuthSession();
}

export function refreshAuthenticatedSession() {
  return refreshOnce();
}

export async function authenticatedApiRequest<TResponse, TBody = unknown>(
  path: string,
  options: ApiRequestOptions<TBody> = {},
): Promise<TResponse> {
  const token = getAccessToken();
  if (!token) {
    throw new ApiRequestError('Authentication is required.', {
      kind: 'http',
      status: 401,
    });
  }

  try {
    return await apiRequest<TResponse, TBody>(path, withBearerToken(token, options));
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status !== 401) throw error;

    const refreshedToken = await refreshOnce();
    if (!refreshedToken) throw error;

    return apiRequest<TResponse, TBody>(
      path,
      withBearerToken(refreshedToken, options),
    );
  }
}
