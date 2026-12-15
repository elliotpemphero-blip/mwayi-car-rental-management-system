import type { UserRole } from '../../types/user';

export function hasAnyRole(
  role: UserRole | null | undefined,
  allowedRoles: readonly UserRole[],
) {
  return role !== undefined && role !== null && allowedRoles.includes(role);
}
