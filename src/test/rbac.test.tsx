import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { can, ROLE } from '@/lib/access';
import { canAccess, navFor } from '@/lib/nav';
import type { AuthUser, PermissionMatrix, RbacModuleDefinition } from '@/lib/types';

let mockUser: AuthUser | null = null;
const mockReload = vi.fn().mockResolvedValue(undefined);
const mockMutate = vi.fn();
const mockConfirmThen = vi.fn((_opts: unknown, onConfirm: () => void) => onConfirm());

const MOCK_MODULES: RbacModuleDefinition[] = [
  { key: 'dashboard', name: 'Dashboard', description: 'Dashboard', standardPermissions: ['VIEW', 'EXPORT'], specialPermissions: [] },
  { key: 'employees', name: 'Employee Management', description: 'Employees', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'], specialPermissions: [] },
  { key: 'projects', name: 'Project Management', description: 'Projects', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'], specialPermissions: [{ key: 'ASSIGN_PROJECT', label: 'Assign Project', description: 'Assign' }] },
  { key: 'attendance', name: 'Attendance', description: 'Attendance', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'CHECK_IN', label: 'Check In', description: 'In' }, { key: 'CHECK_OUT', label: 'Check Out', description: 'Out' }, { key: 'MARK_MANUAL_ATTENDANCE', label: 'Mark Manual Attendance', description: 'Manual' }, { key: 'MANAGE_ATTENDANCE_SETTINGS', label: 'Manage Attendance Settings', description: 'Admin GPS settings' }] },
  { key: 'leaves', name: 'Leave Management', description: 'Leaves', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'APPROVE_LEAVE', label: 'Approve Leave', description: 'Approve leave' }] },
  { key: 'payroll', name: 'Payroll', description: 'Payroll', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'MANAGE_SALARY', label: 'Manage Salary', description: 'Manage salary' }] },
  { key: 'salary_advances', name: 'Salary Advances', description: 'Advances', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'APPROVE_PAYMENT', label: 'Approve Payment', description: 'Pay' }] },
  { key: 'accounts_finance', name: 'Accounts & Finance', description: 'Accounts', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'APPROVE_PAYMENT', label: 'Approve Payment', description: 'Pay' }] },
  { key: 'materials_inventory', name: 'Materials & Inventory', description: 'Materials', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'MANAGE_MATERIALS', label: 'Manage Materials', description: 'Stock' }] },
  { key: 'purchases_vendors', name: 'Purchase & Vendors', description: 'Purchases', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [{ key: 'APPROVE_PAYMENT', label: 'Approve Payment', description: 'Pay' }] },
  { key: 'boq_estimation', name: 'BOQ & Estimation', description: 'BOQ', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [] },
  { key: 'tasks_site_reports', name: 'Tasks & Site Reports', description: 'Tasks', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [] },
  { key: 'documents_contracts', name: 'Documents & Contracts', description: 'Docs', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'], specialPermissions: [] },
  { key: 'company_settings', name: 'Company Settings', description: 'Settings', standardPermissions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'], specialPermissions: [] },
];

const allTrueMatrix = Object.fromEntries(
  MOCK_MODULES.map((m) => [
    m.key,
    Object.fromEntries([...m.standardPermissions, ...m.specialPermissions.map((s) => s.key)].map((p) => [p, true])),
  ]),
) as PermissionMatrix;

const hrMatrix = {
  ...allTrueMatrix,
  employees: { VIEW: true, CREATE: true, EDIT: true, DELETE: false, EXPORT: true },
  attendance: { VIEW: true, CREATE: true, EDIT: true, DELETE: false, APPROVE: false, EXPORT: true, CHECK_IN: true, CHECK_OUT: true, MARK_MANUAL_ATTENDANCE: true, MANAGE_ATTENDANCE_SETTINGS: false },
  company_settings: { VIEW: false, CREATE: false, EDIT: false, DELETE: false, EXPORT: false },
} as PermissionMatrix;

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false, reload: mockReload }),
}));

vi.mock('@/components/erp/dialogs', () => ({
  confirmThen: (opts: unknown, fn: () => void) => mockConfirmThen(opts, fn),
}));

const ROLE_ROWS_MOCK = {
  data: [
    { id: 1, code: 'ADMIN', name: 'Admin', description: 'Full access', is_system: true, locked: true, _count: { users: 1 } },
    { id: 2, code: 'HR', name: 'HR', description: 'HR management', is_system: true, _count: { users: 1 } },
    { id: 3, code: 'SITE_ENGINEER', name: 'Site Engineer', description: 'Site ops', is_system: true, _count: { users: 2 } },
    { id: 4, code: 'EMPLOYEE', name: 'Employee', description: 'Self service', is_system: true, _count: { users: 3 } },
    { id: 5, code: 'FINANCE', name: 'Finance', description: 'Finance', is_system: true, _count: { users: 1 } },
  ],
  isLoading: false,
  error: null,
};

const ROLE_PERM_MOCKS = new Map<string, { data: unknown; isLoading: boolean; error: null }>();
const EMPTY_MOCK = { data: [], isLoading: false, error: null };

vi.mock('@/hooks/use-api', () => ({
  useApiQuery: (path: string) => {
    if (path === '/rbac/roles') {
      return ROLE_ROWS_MOCK;
    }
    if (path.startsWith('/rbac/roles/')) {
      const roleCode = path.split('/')[3];
      if (!ROLE_PERM_MOCKS.has(roleCode)) {
        ROLE_PERM_MOCKS.set(roleCode, {
          data: {
            role: { id: roleCode === 'ADMIN' ? 1 : 2, code: roleCode, name: roleCode, description: `${roleCode} description` },
            locked: roleCode === 'ADMIN',
            modules: MOCK_MODULES,
            permissions: roleCode === 'ADMIN' ? allTrueMatrix : hrMatrix,
          },
          isLoading: false,
          error: null,
        });
      }
      return ROLE_PERM_MOCKS.get(roleCode)!;
    }
    return EMPTY_MOCK;
  },
  useAction: () => ({
    mutate: (opts: unknown, hooks?: { onSuccess?: () => void }) => {
      mockMutate(opts);
      hooks?.onSuccess?.();
    },
    isPending: false,
  }),
}));

import RolesPermissionsPage from '@/pages/settings/RolesPermissionsPage';

function makeUser(roles: string[], permissions?: PermissionMatrix): AuthUser {
  return {
    id: 1,
    code: 'EMP-1',
    master_type: 'EMPLOYEE',
    name: 'Test User',
    email: 'test@example.com',
    username: 'test',
    roles,
    permissions,
  };
}

describe('RBAC permissions, navigation & route protection', () => {
  beforeEach(() => {
    mockMutate.mockReset();
    mockReload.mockClear();
  });

  it('controls sidebar nav and route access across the 5 application roles', () => {
    const hr = makeUser([ROLE.HR]);
    const eng = makeUser([ROLE.SITE_ENGINEER]);
    const emp = makeUser([ROLE.EMPLOYEE]);
    const fin = makeUser([ROLE.FINANCE]);
    const admin = makeUser([ROLE.ADMIN]);

    expect(canAccess(admin, '/settings/roles-permissions')).toBe(true);
    expect(canAccess(hr, '/settings/roles-permissions')).toBe(false);
    expect(canAccess(hr, '/masters/employees')).toBe(true);
    expect(canAccess(hr, '/attendance/company')).toBe(true);
    expect(canAccess(hr, '/invoices')).toBe(false);

    expect(canAccess(eng, '/tasks')).toBe(true);
    expect(canAccess(eng, '/payroll')).toBe(false);

    expect(canAccess(emp, '/attendance/my')).toBe(true);
    expect(canAccess(emp, '/payroll')).toBe(true);
    expect(can(emp, 'payroll', 'MANAGE_SALARY')).toBe(false);
    expect(canAccess(emp, '/masters/employees')).toBe(false);

    expect(canAccess(fin, '/invoices')).toBe(true);
    expect(canAccess(fin, '/purchases')).toBe(true);
    expect(canAccess(fin, '/payroll')).toBe(true);
    expect(canAccess(fin, '/settings/roles-permissions')).toBe(false);

    // Effective DB permissions dynamically hide nav items when disabled
    const restrictedFin = makeUser([ROLE.FINANCE], {
      ...hrMatrix,
      accounts_finance: { VIEW: false, CREATE: false, EDIT: false, DELETE: false, APPROVE: false, EXPORT: false, APPROVE_PAYMENT: false },
    });
    const navPaths = navFor(restrictedFin).flatMap((g) => g.items.map((i) => i.path));
    expect(navPaths).not.toContain('/invoices');
    expect(canAccess(restrictedFin, '/invoices')).toBe(false);
  });
});

describe('Settings -> Roles & Permissions UI', () => {
  beforeEach(() => {
    mockMutate.mockReset();
    mockReload.mockClear();
  });

  it('blocks non-Admin users from viewing the matrix', () => {
    mockUser = makeUser([ROLE.HR]);
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <RolesPermissionsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText(/Only Administrators can view or modify global Roles & Permissions/i)).toBeInTheDocument();
  });

  it('shows 5 role tabs, 14 modules, locks Admin checkboxes, and saves updated HR permissions with confirmation', async () => {
    mockUser = makeUser([ROLE.ADMIN]);
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <RolesPermissionsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // All 5 role tabs present
    expect(screen.getByRole('button', { name: /^Admin/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^HR/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Site Engineer/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Employee/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Finance/i })).toBeInTheDocument();

    // Admin checkboxes are locked/disabled
    expect(screen.getByText(/Admin role permissions are permanently locked/i)).toBeInTheDocument();
    for (const mod of MOCK_MODULES) {
      expect(screen.getByRole('heading', { name: mod.name })).toBeInTheDocument();
    }
    const adminCheckboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(adminCheckboxes.every((c) => c.checked && c.disabled)).toBe(true);

    // Switch to HR tab, toggle a permission, confirm & save
    fireEvent.click(screen.getByRole('button', { name: /^HR/i }));
    const deleteBoxes = screen.getAllByRole('checkbox', { name: /^Delete$/i }) as HTMLInputElement[];
    expect(deleteBoxes[0].checked).toBe(false);
    expect(deleteBoxes[0].disabled).toBe(false);

    fireEvent.click(deleteBoxes[0]);
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'put',
          path: '/rbac/roles/HR/permissions',
        }),
      );
      expect(mockReload).toHaveBeenCalled();
    });
  });
});
