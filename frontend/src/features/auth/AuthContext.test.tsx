import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthProvider } from './AuthContext';
import { useAuth } from './useAuth';

function Probe() {
  const auth = useAuth();
  return <div>
    <output data-testid="loading">{String(auth.isLoading)}</output>
    <output data-testid="authenticated">{String(auth.isAuthenticated)}</output>
    <output data-testid="username">{auth.currentUser?.username ?? ''}</output>
    <button onClick={() => void auth.login({ username: 'customer', password: 'safe-password' })}>login</button>
    <button onClick={() => auth.logout()}>logout</button>
  </div>;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('AuthProvider', () => {
  it('starts unauthenticated when no refresh token exists', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
  });

  it('logs in, restores the current user, and logs out locally', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access: 'access', refresh: 'refresh' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'customer', role: 'CUSTOMER' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));

    fireEvent.click(screen.getByText('login'));
    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('true'));
    expect(screen.getByTestId('username')).toHaveTextContent('customer');
    fireEvent.click(screen.getByText('logout'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(sessionStorage.getItem('mcrms.refresh-token')).toBeNull();
  });

  it('restores a session after a reload and clears failed restoration data', async () => {
    sessionStorage.setItem('mcrms.refresh-token', 'refresh');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access: 'access' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'restored', role: null }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('username')).toHaveTextContent('restored'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
  });

  it('clears React authentication state when refresh fails', async () => {
    sessionStorage.setItem('mcrms.refresh-token', 'refresh');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'invalid refresh' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(sessionStorage.getItem('mcrms.refresh-token')).toBeNull();
  });

  it('does not let a stale restoration response overwrite a logout', async () => {
    sessionStorage.setItem('mcrms.refresh-token', 'refresh');
    let resolveRefresh!: (response: Response) => void;
    const refreshResponse = new Promise<Response>((resolve) => { resolveRefresh = resolve; });
    const fetchMock = vi.fn().mockReturnValueOnce(refreshResponse);
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('logout'));
    resolveRefresh(new Response(JSON.stringify({ access: 'stale-access' }), { status: 200 }));

    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('false'));
    expect(screen.getByTestId('username')).toHaveTextContent('');
  });

  it('does not let stale restoration cleanup overwrite a newer login', async () => {
    sessionStorage.setItem('mcrms.refresh-token', 'old-refresh');
    let resolveRestoration!: (response: Response) => void;
    let resolveLogin!: (response: Response) => void;
    const restorationResponse = new Promise<Response>((resolve) => { resolveRestoration = resolve; });
    const loginResponse = new Promise<Response>((resolve) => { resolveLogin = resolve; });
    const fetchMock = vi.fn()
      .mockReturnValueOnce(restorationResponse)
      .mockReturnValueOnce(loginResponse)
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'new-user', role: 'CUSTOMER' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('login'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    resolveRestoration(new Response(JSON.stringify({ access: 'stale-access' }), { status: 200 }));
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('true'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');

    resolveLogin(new Response(JSON.stringify({ access: 'new-access', refresh: 'new-refresh' }), { status: 200 }));
    await waitFor(() => expect(screen.getByTestId('username')).toHaveTextContent('new-user'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });
});
