export type UserRole = 'ADMIN' | 'EMPLOYEE' | 'CUSTOMER';

export type CurrentUser = {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  role: UserRole | null;
};
