import { afterEach, describe, expect, it, vi } from 'vitest';

import { getCurrentUser, login, refreshAccessToken, registerCustomer } from './authApi';
import { setAccessToken } from './tokenStorage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  setAccessToken('');
});

describe('authentication API operations', () => {
  it('logs in with the backend credentials and returns tokens', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ access: 'access-token', refresh: 'refresh-token' }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(login({ username: 'customer', password: 'safe-password' })).resolves.toEqual({
      access: 'access-token',
      refresh: 'refresh-token',
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      username: 'customer',
      password: 'safe-password',
    });
  });

  it('registers customers with the exact backend fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ username: 'new-customer', first_name: 'New' }), { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const input = {
      username: 'new-customer', first_name: 'New', last_name: 'Customer',
      email: 'new@example.com', password: 'safe-password', phone_number: '+265888000000', address: '',
    };

    await expect(registerCustomer(input)).resolves.toMatchObject({ username: 'new-customer' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(input);
  });

  it('refreshes access tokens and sends the current access token to me', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access: 'new-access' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'customer', role: null }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(refreshAccessToken('refresh-token')).resolves.toEqual({ access: 'new-access' });
    setAccessToken('new-access');
    await getCurrentUser();

    expect(fetchMock.mock.calls[0][0]).toContain('/accounts/token/refresh/');
    expect(fetchMock.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer new-access');
  });
});
