import type { AuthUser, PermissionMatrix, RbacModuleKey } from './types';

/**
 * Five canonical application roles + CLIENT pseudo-role.
 * Legacy role codes (SUPERVISOR, STORE_KEEPER, ACCOUNTANT, LABOUR) are mapped
 * seamlessly onto the 5 roles for backward compatibility.
 */
export const ROLE = {
  ADMIN: 'ADMIN',
  HR: 'HR',
  SITE_ENGINEER: 'SITE_ENGINEER',
  EMPLOYEE: 'EMPLOYEE',
  FINANCE: 'FINANCE',
  SUPERVISOR: 'SUPERVISOR',
  STORE_KEEPER: 'STORE_KEEPER',
  ACCOUNTANT: 'ACCOUNTANT',
  LABOUR: 'LABOUR',
  CLIENT: 'CLIENT',
} as const;

export const APPLICATION_ROLES = [
  ROLE.ADMIN,
  ROLE.HR,
  ROLE.SITE_ENGINEER,
  ROLE.EMPLOYEE,
  ROLE.FINANCE,
] as const;

export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export const SITE_ROLES = [ROLE.SITE_ENGINEER, ROLE.SUPERVISOR];
export const STAFF_ROLES = [
  ROLE.HR,
  ROLE.FINANCE,
  ROLE.SITE_ENGINEER,
  ROLE.EMPLOYEE,
  ROLE.STORE_KEEPER,
  ROLE.ACCOUNTANT,
  ROLE.SUPERVISOR,
];

const LEGACY_MAP: Record<string, ApplicationRole> = {
  ADMIN: 'ADMIN',
  HR: 'HR',
  SITE_ENGINEER: 'SITE_ENGINEER',
  SUPERVISOR: 'SITE_ENGINEER',
  EMPLOYEE: 'EMPLOYEE',
  STORE_KEEPER: 'EMPLOYEE',
  LABOUR: 'EMPLOYEE',
  FINANCE: 'FINANCE',
  ACCOUNTANT: 'FINANCE',
};

const DEFAULT_FALLBACK_PERMISSIONS: Record<ApplicationRole, Partial<Record<RbacModuleKey, string[]>>> = {
  ADMIN: {},
  HR: {
    dashboard: ['VIEW'],
    employees: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    projects: ['VIEW'],
    attendance: ['VIEW', 'CREATE', 'EDIT', 'EXPORT', 'CHECK_IN', 'CHECK_OUT', 'MARK_MANUAL_ATTENDANCE'],
    leaves: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT', 'APPROVE_LEAVE'],
    payroll: ['VIEW'],
    salary_advances: ['VIEW'],
    tasks_site_reports: ['VIEW', 'EDIT'],
    documents_contracts: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
  },
  SITE_ENGINEER: {
    dashboard: ['VIEW'],
    projects: ['VIEW'],
    attendance: ['VIEW', 'CHECK_IN', 'CHECK_OUT'],
    leaves: ['VIEW', 'CREATE'],
    materials_inventory: ['VIEW', 'CREATE'],
    boq_estimation: ['VIEW', 'CREATE'],
    tasks_site_reports: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    documents_contracts: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
  },
  EMPLOYEE: {
    dashboard: ['VIEW'],
    projects: ['VIEW'],
    attendance: ['VIEW', 'CHECK_IN', 'CHECK_OUT'],
    leaves: ['VIEW', 'CREATE'],
    payroll: ['VIEW'],
    salary_advances: ['VIEW'],
    tasks_site_reports: ['VIEW', 'EDIT'],
    documents_contracts: ['VIEW', 'CREATE'],
  },
  FINANCE: {
    dashboard: ['VIEW', 'EXPORT'],
    employees: ['VIEW'],
    projects: ['VIEW', 'EXPORT'],
    attendance: ['VIEW', 'CHECK_IN', 'CHECK_OUT'],
    leaves: ['VIEW', 'CREATE'],
    payroll: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT', 'MANAGE_SALARY'],
    salary_advances: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT', 'APPROVE_PAYMENT'],
    accounts_finance: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT', 'APPROVE_PAYMENT'],
    materials_inventory: ['VIEW', 'EXPORT'],
    purchases_vendors: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT', 'APPROVE_PAYMENT'],
    boq_estimation: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
    documents_contracts: ['VIEW', 'EXPORT'],
  },
};

export function isAdmin(user: AuthUser | null | undefined) {
  return !!user?.roles.includes(ROLE.ADMIN);
}

export function isClient(user: AuthUser | null | undefined) {
  return user?.master_type === 'CLIENT';
}

export function normalizeRoles(user: AuthUser | null | undefined): ApplicationRole[] {
  if (!user) return [];
  const set = new Set<ApplicationRole>();
  for (const r of user.roles) {
    const mapped = LEGACY_MAP[r.toUpperCase()];
    if (mapped) set.add(mapped);
  }
  return [...set];
}

/** True for admins and for anyone holding one of the roles (normalized). */
export function hasRole(user: AuthUser | null | undefined, ...roles: string[]) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  const normalizedUser = normalizeRoles(user);
  return roles.some((r) => {
    if (user.roles.includes(r)) return true;
    const mapped = LEGACY_MAP[r.toUpperCase()];
    return mapped ? normalizedUser.includes(mapped) : false;
  });
}

/**
 * Checks effective permission from backend `/rbac/me` matrix (with safe default fallback
 * when an AuthUser was constructed without calling `/rbac/me`, e.g. in isolated unit tests).
 */
export function can(
  user: AuthUser | null | undefined,
  moduleKey: RbacModuleKey,
  permissionKey: string,
): boolean {
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (isClient(user)) return false;

  if (moduleKey === 'attendance' && permissionKey === 'MANAGE_ATTENDANCE_SETTINGS') {
    return false;
  }

  const matrix: PermissionMatrix | undefined = user.permissions;
  if (matrix && matrix[moduleKey]) {
    return Boolean(matrix[moduleKey][permissionKey]);
  }

  return normalizeRoles(user).some((role) =>
    (DEFAULT_FALLBACK_PERMISSIONS[role]?.[moduleKey] ?? []).includes(permissionKey),
  );
}

export function canAny(
  user: AuthUser | null | undefined,
  checks: readonly [RbacModuleKey, string][],
): boolean {
  return checks.some(([mod, perm]) => can(user, mod, perm));
}

export function roleLabel(user: AuthUser | null | undefined) {
  if (!user) return '';
  if (isClient(user)) return 'Client';
  const names: Record<string, string> = {
    ADMIN: 'Admin',
    HR: 'HR',
    SITE_ENGINEER: 'Site Engineer',
    EMPLOYEE: 'Employee',
    FINANCE: 'Finance',
    SUPERVISOR: 'Site Engineer',
    STORE_KEEPER: 'Employee',
    ACCOUNTANT: 'Finance',
    LABOUR: 'Employee',
  };
  const labels = [...new Set(user.roles.map((r) => names[r] ?? r.replace(/_/g, ' ')))];
  return labels.join(', ') || 'Employee';
}
