import { createContext } from 'react';

import type { CurrentUser } from '../../types/user';

export type AuthContextValue = {
  currentUser: CurrentUser | null;
  isAuthenticated: boolean;
  setCurrentUser: (user: CurrentUser | null) => void;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
