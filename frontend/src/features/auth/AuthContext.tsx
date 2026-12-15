import { useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';

import { AuthContext } from './context';
import type { CurrentUser } from '../../types/user';

export function AuthProvider({ children }: PropsWithChildren) {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const value = useMemo(
    () => ({ currentUser, isAuthenticated: currentUser !== null, setCurrentUser }),
    [currentUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
