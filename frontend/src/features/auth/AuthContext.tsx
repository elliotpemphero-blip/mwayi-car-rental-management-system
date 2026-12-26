import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';

import {
  getCurrentUser,
  login as loginRequest,
  registerCustomer,
} from './authApi';
import { AuthContext } from './context';
import {
  clearAuthenticatedSession,
  refreshAuthenticatedSession,
} from './authenticatedClient';
import type { CurrentUser } from '../../types/user';
import type { LoginCredentials, RegistrationInput } from './types';
import {
  beginAuthSession,
  getSessionGeneration,
  isCurrentAuthSession,
  subscribeToSessionInvalidation,
} from './session';
import {
  clearAuthTokens,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from './tokenStorage';

export function AuthProvider({ children }: PropsWithChildren) {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const login = useCallback(async (credentials: LoginCredentials) => {
    const generation = beginAuthSession();
    clearAuthTokens();
    setCurrentUser(null);
    setIsLoading(true);
    try {
      const tokens = await loginRequest(credentials);
      if (!isCurrentAuthSession(generation)) return;
      setAccessToken(tokens.access);
      setRefreshToken(tokens.refresh);
      const user = await getCurrentUser();
      if (isCurrentAuthSession(generation)) setCurrentUser(user);
    } catch (error) {
      if (isCurrentAuthSession(generation)) {
        clearAuthTokens();
        setCurrentUser(null);
      }
      throw error;
    } finally {
      if (isCurrentAuthSession(generation)) setIsLoading(false);
    }
  }, []);

  const register = useCallback((input: RegistrationInput) => registerCustomer(input), []);

  const logout = useCallback(() => {
    clearAuthenticatedSession();
    setCurrentUser(null);
  }, []);

  useEffect(() => {
    return subscribeToSessionInvalidation(() => {
      setCurrentUser(null);
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    const generation = getSessionGeneration();
    const restoreSession = async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) {
        if (mounted) setIsLoading(false);
        return;
      }

      try {
        const access = await refreshAuthenticatedSession();
        if (!access || !isCurrentAuthSession(generation)) return;
        const user = await getCurrentUser();
        if (mounted && isCurrentAuthSession(generation)) setCurrentUser(user);
      } catch {
        if (mounted && isCurrentAuthSession(generation)) {
          clearAuthTokens();
          setCurrentUser(null);
        }
      } finally {
        if (mounted && isCurrentAuthSession(generation)) setIsLoading(false);
      }
    };

    void restoreSession();
    return () => { mounted = false; };
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      isAuthenticated: currentUser !== null,
      isLoading,
      login,
      register,
      logout,
    }),
    [currentUser, isLoading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
