import { appConfig } from '../../config/env';
import {
  ApiRequestError,
  type ApiErrorDetails,
  type ApiRequestOptions,
  type QueryParams,
} from '../../types/api';

function buildUrl(path: string, query?: QueryParams) {
  const url = new URL(`${appConfig.apiBaseUrl}/${path.replace(/^\/+/, '')}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      const values = Array.isArray(value) ? value : [value];
      values.forEach((item) => {
        if (item !== undefined && item !== null) url.searchParams.append(key, String(item));
      });
    });
  }
  return url.toString();
}

function isJsonBody(body: unknown): boolean {
  if (body === undefined || body === null) return false;
  if (typeof body === 'string') return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return false;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return false;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return false;
  if (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) return false;
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function errorMessage(details: ApiErrorDetails, response: Response) {
  if (typeof details === 'string') return details;
  if (isRecord(details)) {
    if (typeof details.detail === 'string') return details.detail;
    if (typeof details.message === 'string') return details.message;
  }
  return response.statusText || `Request failed with status ${response.status}.`;
}

function fieldErrors(details: ApiErrorDetails) {
  if (!isRecord(details)) return undefined;
  const entries = Object.entries(details).filter(
    ([key]) => !['detail', 'message', 'code'].includes(key),
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function isAbortError(error: unknown): error is { name: 'AbortError' } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function responseProcessingError(error: unknown): never {
  if (isAbortError(error)) {
    throw new ApiRequestError('The request was aborted.', { kind: 'aborted' });
  }
  throw new ApiRequestError('Unable to process the API response.', {
    kind: 'response',
  });
}

export async function apiRequest<TResponse, TBody = unknown>(
  path: string,
  options: ApiRequestOptions<TBody> = {},
): Promise<TResponse> {
  const { body, query, ...requestInit } = options;
  const headers = new Headers(requestInit.headers);
  headers.set('Accept', 'application/json');
  if (isJsonBody(body)) headers.set('Content-Type', 'application/json');

  const requestBody = isJsonBody(body)
    ? JSON.stringify(body)
    : body as BodyInit | null | undefined;
  const request: RequestInit = {
    ...requestInit,
    body: requestBody,
    headers,
    method: requestInit.method ?? 'GET',
  };

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), request);
  } catch (error) {
    if (isAbortError(error)) {
      throw new ApiRequestError('The request was aborted.', { kind: 'aborted' });
    }
    throw new ApiRequestError('Unable to reach the API.', { kind: 'network' });
  }

  try {
    const details = await readResponseBody(response);
    if (!response.ok) {
      throw new ApiRequestError(errorMessage(details as ApiErrorDetails, response), {
        kind: 'http',
        status: response.status,
        details: (details as ApiErrorDetails) ?? null,
        fieldErrors: fieldErrors(details as ApiErrorDetails),
      });
    }

    return (details === undefined ? undefined : details) as TResponse;
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;
    responseProcessingError(error);
  }
}
