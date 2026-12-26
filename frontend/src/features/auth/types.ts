import type { CurrentUser } from '../../types/user';

export type LoginCredentials = {
  username: string;
  password: string;
};

export type RegistrationInput = {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  phone_number: string;
  address?: string;
};

export type RegisteredCustomer = Omit<RegistrationInput, 'password'>;

export type TokenPair = {
  access: string;
  refresh: string;
};

export type AccessTokenResponse = Pick<TokenPair, 'access'>;

export type AuthenticatedUser = CurrentUser;
