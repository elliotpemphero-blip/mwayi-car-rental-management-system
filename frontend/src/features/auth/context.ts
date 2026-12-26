import { createContext } from 'react';

import type { CurrentUser } from '../../types/user';
import type {
  LoginCredentials,
  RegisteredCustomer,
  RegistrationInput,
} from './types';

export type AuthContextValue = {
  currentUser: CurrentUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (input: RegistrationInput) => Promise<RegisteredCustomer>;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
