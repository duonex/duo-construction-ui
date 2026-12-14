import type { AuthUser } from './types';

/** Role codes used by the API. ADMIN passes every check. */
export const ROLE = {
  ADMIN: 'ADMIN',
  SITE_ENGINEER: 'SITE_ENGINEER',
  SUPERVISOR: 'SUPERVISOR',
  STORE_KEEPER: 'STORE_KEEPER',
  ACCOUNTANT: 'ACCOUNTANT',
  LABOUR: 'LABOUR',
  CLIENT: 'CLIENT',
} as const;

export const SITE_ROLES = [ROLE.SITE_ENGINEER, ROLE.SUPERVISOR];
export const STAFF_ROLES = [ROLE.STORE_KEEPER, ROLE.ACCOUNTANT, ROLE.SITE_ENGINEER, ROLE.SUPERVISOR];

export function isAdmin(user: AuthUser | null | undefined) {
  return !!user?.roles.includes(ROLE.ADMIN);
}

export function isClient(user: AuthUser | null | undefined) {
  return user?.master_type === 'CLIENT';
}

/** True for admins and for anyone holding one of the roles. */
export function hasRole(user: AuthUser | null | undefined, ...roles: string[]) {
  if (!user) return false;
  return isAdmin(user) || roles.some((r) => user.roles.includes(r));
}

export function roleLabel(user: AuthUser | null | undefined) {
  if (!user) return '';
  if (isClient(user)) return 'Client';
  const names: Record<string, string> = {
    ADMIN: 'Admin',
    SITE_ENGINEER: 'Site Engineer',
    SUPERVISOR: 'Supervisor',
    STORE_KEEPER: 'Store Keeper',
    ACCOUNTANT: 'Accountant',
    LABOUR: 'Labour',
  };
  return user.roles.map((r) => names[r] ?? r.replace(/_/g, ' ').toLowerCase()).join(', ') || 'Employee';
}
