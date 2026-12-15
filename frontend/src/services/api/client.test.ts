import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiRequestError } from '../../types/api';
import { apiRequest } from './client';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('returns successful JSON and normalizes the API path', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest<{ id: number }>('/vehicles/')).resolves.toEqual({ id: 1 });
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8000/api/vehicles/');
    expect(fetchMock.mock.calls[0][1].headers.get('Accept')).toBe('application/json');
  });

  it('serializes JSON bodies and query parameters', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest<{ ok: boolean }, { status: string }>('/vehicles', {
      method: 'POST',
      body: { status: 'AVAILABLE' },
      query: { page: 2, active: true, omitted: undefined },
    });

    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8000/api/vehicles?page=2&active=true');
    expect(request.method).toBe('POST');
    expect(request.query).toBeUndefined();
    expect(request.headers.get('Content-Type')).toBe('application/json');
    expect(request.body).toBe(JSON.stringify({ status: 'AVAILABLE' }));
  });

  it('supports no-content, empty, and non-JSON responses', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response('created', { status: 200 })));

    await expect(apiRequest<void>('/one')).resolves.toBeUndefined();
    await expect(apiRequest<void>('/two')).resolves.toBeUndefined();
    await expect(apiRequest<string>('/three')).resolves.toBe('created');
  });

  it('preserves DRF validation details and field errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ amount: ['A valid number is required.'] }), {
        status: 400,
        statusText: 'Bad Request',
        headers: { 'content-type': 'application/json' },
      }),
    ));

    const request = apiRequest('/payments/', { method: 'POST', body: {} });
    await expect(request).rejects.toMatchObject({
      kind: 'http',
      status: 400,
      fieldErrors: { amount: ['A valid number is required.'] },
    });
    await expect(request).rejects.toBeInstanceOf(ApiRequestError);
  });

  it('handles non-JSON HTTP errors without throwing a parser error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response('Service unavailable', { status: 503, statusText: 'Unavailable' }),
    ));

    await expect(apiRequest('/health/')).rejects.toMatchObject({
      message: 'Service unavailable',
      kind: 'http',
      status: 503,
      details: 'Service unavailable',
    });
  });

  it('reports network failures and aborts consistently', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce({ name: 'AbortError', message: 'Aborted' }));

    await expect(apiRequest('/network/')).rejects.toMatchObject({ kind: 'network' });
    await expect(apiRequest('/cancelled/')).rejects.toMatchObject({ kind: 'aborted' });
  });

  it('distinguishes response-processing failures from network failures', async () => {
    const response = new Response('not readable', { status: 200 });
    vi.spyOn(response, 'text').mockRejectedValue(new Error('body stream failed'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

    await expect(apiRequest('/broken-response/')).rejects.toMatchObject({
      kind: 'response',
      message: 'Unable to process the API response.',
    });
  });

  it('passes FormData through without forcing JSON content type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const formData = new FormData();
    formData.append('document', 'example');

    await apiRequest<void, FormData>('/documents/', { method: 'POST', body: formData });

    const [, request] = fetchMock.mock.calls[0];
    expect(request.body).toBe(formData);
    expect(request.headers.get('Content-Type')).toBeNull();
  });
});
