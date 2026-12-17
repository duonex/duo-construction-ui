import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ROLE } from '@/lib/access';
import type { AuthUser } from '@/lib/types';

let mockUser: AuthUser | null = null;

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false }),
}));

vi.mock('@/hooks/use-api', () => ({
  useApiQuery: () => ({ data: [], isLoading: false, error: null }),
  useAction: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/use-lookups', () => ({
  useProjectOptions: () => ({ options: [] }),
}));

import MyAttendancePage from '@/pages/hr/MyAttendancePage';
import AttendanceRulesPage from '@/pages/hr/AttendanceRulesPage';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MyAttendancePage role behavior', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hides Check in/out and Request leave / My leaves for Admin users', () => {
    mockUser = {
      id: 1,
      code: 'ADM-1',
      master_type: 'EMPLOYEE',
      name: 'Admin User',
      email: 'admin@example.com',
      username: 'admin',
      roles: [ROLE.ADMIN],
    };

    renderWithProviders(<MyAttendancePage />);

    expect(screen.getByText('My attendance')).toBeInTheDocument();
    expect(screen.queryByText("Today's shifts")).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /request leave/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /my leaves/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /month/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /week/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /list/i })).toBeInTheDocument();
  });

  it('shows Check in, Request leave and My leaves for Employee users', () => {
    mockUser = {
      id: 2,
      code: 'EMP-2',
      master_type: 'EMPLOYEE',
      name: 'Site Engineer',
      email: 'eng@example.com',
      username: 'engineer',
      roles: [ROLE.SITE_ENGINEER],
    };

    renderWithProviders(<MyAttendancePage />);

    expect(screen.getByText("Today's shifts")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /check in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request leave/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /my leaves/i })).toBeInTheDocument();
  });
});

describe('AttendanceRulesPage read-only vs Admin permissions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows edit controls only to Admin users', () => {
    mockUser = {
      id: 1,
      code: 'ADM-1',
      master_type: 'EMPLOYEE',
      name: 'Admin User',
      email: 'admin@example.com',
      username: 'admin',
      roles: [ROLE.ADMIN],
    };

    renderWithProviders(<AttendanceRulesPage />);

    expect(screen.getByRole('button', { name: /save policy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /new shift rule/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset defaults/i })).toBeInTheDocument();
  });

  it('renders Attendance Rules strictly read-only for non-admin employees (including Accountant)', () => {
    mockUser = {
      id: 3,
      code: 'ACC-3',
      master_type: 'EMPLOYEE',
      name: 'Accountant User',
      email: 'acc@example.com',
      username: 'accountant',
      roles: [ROLE.ACCOUNTANT],
    };

    renderWithProviders(<AttendanceRulesPage />);

    expect(screen.getByText(/read-only for employees/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save policy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new shift rule/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reset defaults/i })).not.toBeInTheDocument();
  });
});
