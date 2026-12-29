import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ROLE } from '@/lib/access';
import type { AttendanceTodayResponse, AuthUser } from '@/lib/types';

let mockUser: AuthUser | null = null;
let mockTodayData: AttendanceTodayResponse | [] = [];
const mockMutate = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false }),
}));

vi.mock('@/hooks/use-api', () => ({
  useApiQuery: (path: string) => ({
    data: path === '/attendance/today' ? mockTodayData : [],
    isLoading: false,
    error: null,
  }),
  useAction: () => ({ mutate: mockMutate, isPending: false }),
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
    mockTodayData = [];
    mockMutate.mockReset();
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
    mockTodayData = [];
    mockMutate.mockReset();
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

describe('MyAttendancePage GPS + Selfie check-in/out workflow', () => {
  const employeeUser: AuthUser = {
    id: 17,
    code: 'EMP-0017',
    master_type: 'EMPLOYEE',
    name: 'Veera',
    email: 'veera@example.com',
    username: 'veera',
    roles: [ROLE.SITE_ENGINEER],
  };

  beforeEach(() => {
    localStorage.clear();
    mockUser = employeeUser;
    mockMutate.mockReset();
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-selfie');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
  });

  it('requires GPS and camera selfie capture in SELFIE_AND_LOCATION mode and submits FormData to POST /attendance/check-in', async () => {
    mockTodayData = {
      date: '2026-12-21',
      attendance: null,
      configured_timing: { check_in_time: '09:00', check_out_time: '18:00' },
      assigned_projects: [
        {
          id: 1,
          code: 'PRJ-0001',
          name: 'Anitha Residence',
          check_in_method: 'SELFIE_AND_LOCATION',
          check_in_time: '09:00',
          check_out_time: '18:00',
          has_gps_configured: true,
        },
      ],
      permissions: { can_check_in: true, can_check_out: true },
    };

    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 11.0168, longitude: 76.9558, accuracy: 8.5 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const stopTrack = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: stopTrack }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['fake-jpeg'], { type: 'image/jpeg' }));
    });

    renderWithProviders(<MyAttendancePage />);

    const checkInBtn = await screen.findByRole('button', { name: /^check in$/i });
    fireEvent.click(checkInBtn);

    expect(await screen.findByText(/verify check-in/i)).toBeInTheDocument();
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true }),
    );
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());

    const confirmBtn = screen.getByRole('button', { name: /confirm check in/i });
    expect(confirmBtn).toBeDisabled();

    const videoEl = document.querySelector('video')!;
    Object.defineProperty(videoEl, 'videoWidth', { value: 640 });
    Object.defineProperty(videoEl, 'videoHeight', { value: 480 });

    fireEvent.click(screen.getByRole('button', { name: /capture selfie/i }));

    await waitFor(() => expect(confirmBtn).toBeEnabled());
    fireEvent.click(confirmBtn);

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const call = mockMutate.mock.calls[0][0];
    expect(call.method).toBe('post');
    expect(call.path).toBe('/attendance/check-in');
    expect(call.body).toBeInstanceOf(FormData);
    expect((call.body as FormData).get('project_id')).toBe('1');
    expect((call.body as FormData).get('latitude')).toBe('11.0168');
    expect((call.body as FormData).get('longitude')).toBe('76.9558');
    expect((call.body as FormData).get('gps_accuracy')).toBe('8.5');
    expect((call.body as FormData).get('selfie')).toBeInstanceOf(File);
    expect(stopTrack).toHaveBeenCalled();
  });

  it('allows GPS-only check-out without selfie when project uses LOCATION mode', async () => {
    mockTodayData = {
      date: '2026-12-21',
      attendance: {
        id: 14,
        user_master_id: 17,
        date: '2026-12-21',
        status: 'PRESENT',
        project_id: 1,
        check_in: '09:05',
        check_out: null,
        overtime_hours: 0,
        notes: null,
        marked_by: 17,
        project: { id: 1, code: 'PRJ-0001', name: 'Anitha Residence' },
      },
      configured_timing: { check_in_time: '09:00', check_out_time: '18:00' },
      assigned_projects: [
        {
          id: 1,
          code: 'PRJ-0001',
          name: 'Anitha Residence',
          check_in_method: 'LOCATION',
          check_in_time: '09:00',
          check_out_time: '18:00',
          has_gps_configured: true,
        },
      ],
      permissions: { can_check_in: true, can_check_out: true },
    };

    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 11.0169, longitude: 76.9559, accuracy: 6 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    renderWithProviders(<MyAttendancePage />);

    fireEvent.click(screen.getByRole('button', { name: /^check out$/i }));
    expect(await screen.findByText(/verify check-out/i)).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /open camera/i })).not.toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /confirm check out/i });
    await waitFor(() => expect(confirmBtn).toBeEnabled());
    fireEvent.click(confirmBtn);

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const call = mockMutate.mock.calls[0][0];
    expect(call.method).toBe('post');
    expect(call.path).toBe('/attendance/check-out');
    expect(call.body).toBeInstanceOf(FormData);
    expect((call.body as FormData).get('selfie')).toBeNull();
    expect((call.body as FormData).get('latitude')).toBe('11.0169');
  });
});
