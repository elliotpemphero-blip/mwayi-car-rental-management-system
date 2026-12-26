import { afterEach, describe, expect, it, vi } from 'vitest';

import { authenticatedApiRequest, clearAuthenticatedSession } from './authenticatedClient';
import { getAccessToken, setAccessToken, setRefreshToken } from './tokenStorage';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearAuthenticatedSession();
});

describe('authenticatedApiRequest', () => {
  it('adds a Bearer token, refreshes after 401, and retries once', async () => {
    setAccessToken('expired-access');
    setRefreshToken('refresh-token');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'token expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ access: 'fresh-access' }))
      .mockResolvedValueOnce(jsonResponse({ id: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(authenticatedApiRequest<{ id: number }>('/vehicles/')).resolves.toEqual({ id: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer expired-access');
    expect(fetchMock.mock.calls[1][0]).toContain('/accounts/token/refresh/');
    expect(fetchMock.mock.calls[1][1].headers.get('Authorization')).toBeNull();
    expect(fetchMock.mock.calls[2][1].headers.get('Authorization')).toBe('Bearer fresh-access');
  });

  it('shares one refresh request between concurrent unauthorized calls', async () => {
    setAccessToken('expired-access');
    setRefreshToken('refresh-token');
    let resourceCalls = 0;
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/token/refresh/')) return Promise.resolve(jsonResponse({ access: 'fresh-access' }));
      resourceCalls += 1;
      return Promise.resolve(resourceCalls <= 2 ? jsonResponse({ detail: 'expired' }, 401) : jsonResponse({ ok: true }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(Promise.all([
      authenticatedApiRequest('/vehicles/'),
      authenticatedApiRequest('/bookings/'),
    ])).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('/token/refresh/'))).toHaveLength(1);
  });

  it('clears authentication and preserves the original 401 when refresh fails', async () => {
    setAccessToken('expired-access');
    setRefreshToken('refresh-token');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ detail: 'invalid refresh' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(authenticatedApiRequest('/vehicles/')).rejects.toMatchObject({ status: 401, kind: 'http' });
    expect(sessionStorage.getItem('mcrms.refresh-token')).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('does not restore a token when logout happens during refresh', async () => {
    setAccessToken('expired-access');
    setRefreshToken('refresh-token');
    let resolveRefresh!: (response: Response) => void;
    const refreshResponse = new Promise<Response>((resolve) => { resolveRefresh = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'expired' }, 401))
      .mockReturnValueOnce(refreshResponse);
    vi.stubGlobal('fetch', fetchMock);

    const request = authenticatedApiRequest('/vehicles/');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    clearAuthenticatedSession();
    resolveRefresh(jsonResponse({ access: 'stale-access' }));

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBeNull();
    expect(sessionStorage.getItem('mcrms.refresh-token')).toBeNull();
  });

  it('allows a newer session to start while an older refresh is pending', async () => {
    setAccessToken('old-access');
    setRefreshToken('old-refresh');
    let resolveOldRefresh!: (response: Response) => void;
    const oldRefresh = new Promise<Response>((resolve) => { resolveOldRefresh = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'expired' }, 401))
      .mockReturnValueOnce(oldRefresh)
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    const oldRequest = authenticatedApiRequest('/vehicles/');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    clearAuthenticatedSession();
    setAccessToken('new-access');
    setRefreshToken('new-refresh');
    resolveOldRefresh(jsonResponse({ access: 'stale-access' }));

    await expect(oldRequest).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBe('new-access');
    expect(sessionStorage.getItem('mcrms.refresh-token')).toBe('new-refresh');
  });

  it('fails without making a request when no access token exists', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(authenticatedApiRequest('/accounts/me/')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
