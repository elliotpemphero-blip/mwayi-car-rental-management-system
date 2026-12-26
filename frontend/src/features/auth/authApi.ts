import { apiRequest } from '../../services/api/client';
import type { CurrentUser } from '../../types/user';
import type {
  AccessTokenResponse,
  LoginCredentials,
  RegisteredCustomer,
  RegistrationInput,
  TokenPair,
} from './types';
import { authenticatedApiRequest } from './authenticatedClient';

export function login(credentials: LoginCredentials) {
  return apiRequest<TokenPair, LoginCredentials>('/accounts/login/', {
    method: 'POST',
    body: credentials,
  });
}

export function registerCustomer(input: RegistrationInput) {
  return apiRequest<RegisteredCustomer, RegistrationInput>('/accounts/register/', {
    method: 'POST',
    body: input,
  });
}

export function refreshAccessToken(refresh: string) {
  return apiRequest<AccessTokenResponse, { refresh: string }>('/accounts/token/refresh/', {
    method: 'POST',
    body: { refresh },
  });
}

export function getCurrentUser() {
  return authenticatedApiRequest<CurrentUser>('/accounts/me/');
}
