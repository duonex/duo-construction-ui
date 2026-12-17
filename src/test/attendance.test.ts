import { beforeEach, describe, expect, it } from 'vitest';
import { ROLE } from '@/lib/access';
import {
  calculateOvertimeHours,
  calculateWorkedHours,
  DEFAULT_POLICY,
  defaultAttendanceRulesState,
  evaluateAttendancePunch,
  getLateMinutes,
  isDateLocked,
  readAttendanceRules,
  writeAttendanceRules,
} from '@/lib/attendance-rules';
import {
  calculateLeaveDays,
  expandDateRange,
} from '@/lib/leave-requests';
import { canAccess, navFor } from '@/lib/nav';
import type { AuthUser } from '@/lib/types';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    code: 'USR-1',
    master_type: 'EMPLOYEE',
    name: 'Test User',
    email: 'test@example.com',
    username: 'test',
    roles: [ROLE.ADMIN],
    ...overrides,
  };
}

describe('Attendance dropdown navigation & access control', () => {
  it('exposes My Attendance, Company Attendance and Attendance Rules under Attendance for Admin', () => {
    const groups = navFor(makeUser({ roles: [ROLE.ADMIN] }));
    const hrGroup = groups.find((g) => g.title === 'HR & Payroll');
    const attendance = hrGroup?.items.find((i) => i.path === '/attendance');

    expect(attendance).toBeDefined();
    expect(attendance?.children?.map((c) => c.label)).toEqual([
      'My Attendance',
      'Company Attendance',
      'Attendance Rules',
    ]);
    expect(attendance?.children?.map((c) => c.path)).toEqual([
      '/attendance/my',
      '/attendance/company',
      '/attendance/rules',
    ]);
    expect(canAccess(makeUser({ roles: [ROLE.ADMIN] }), '/attendance/company')).toBe(true);
  });

  it('hides Company Attendance from non-admin roles while keeping My Attendance and Attendance Rules', () => {
    for (const role of [ROLE.SITE_ENGINEER, ROLE.STORE_KEEPER, ROLE.ACCOUNTANT, ROLE.LABOUR]) {
      const staffUser = makeUser({ roles: [role] });
      const groups = navFor(staffUser);
      const hrGroup = groups.find((g) => g.title === 'HR & Payroll');
      const attendance = hrGroup?.items.find((i) => i.path === '/attendance');

      expect(attendance?.children?.map((c) => c.label)).toEqual([
        'My Attendance',
        'Attendance Rules',
      ]);
      expect(canAccess(staffUser, '/attendance/company')).toBe(false);
      expect(canAccess(staffUser, '/attendance/my')).toBe(true);
      expect(canAccess(staffUser, '/attendance/rules')).toBe(true);
    }
  });

  it('blocks Client users from all Attendance routes', () => {
    const client = makeUser({ master_type: 'CLIENT', roles: [ROLE.CLIENT] });

    expect(canAccess(client, '/attendance')).toBe(false);
    expect(canAccess(client, '/attendance/my')).toBe(false);
    expect(canAccess(client, '/attendance/company')).toBe(false);
    expect(canAccess(client, '/attendance/rules')).toBe(false);
  });
});

describe('Attendance Rules engine & storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists and reads Attendance Rules state cleanly', () => {
    const state = defaultAttendanceRulesState();
    state.policy.gracePeriodMinutes = 20;
    state.policy.overtimeMultiplier = 2;
    writeAttendanceRules(state);

    const loaded = readAttendanceRules();
    expect(loaded.policy.gracePeriodMinutes).toBe(20);
    expect(loaded.policy.overtimeMultiplier).toBe(2);
    expect(loaded.profiles.length).toBeGreaterThan(0);
  });

  it('evaluates on-time, grace period, late arrival, worked hours and overtime', () => {
    // 09:10 is within 15 min grace of 09:00
    expect(getLateMinutes('09:10', DEFAULT_POLICY)).toBe(0);
    // 09:20 exceeds 15 min grace
    expect(getLateMinutes('09:20', DEFAULT_POLICY)).toBe(20);

    // 09:00 to 18:00 = 9h gross - 1h break = 8h net
    expect(calculateWorkedHours('09:00', '18:00', 60)).toBe(8);
    // 09:00 to 20:00 = 11h gross - 1h break = 10h net -> 1.5h OT (above 8.5h threshold)
    const punch = evaluateAttendancePunch('09:00', '20:00', DEFAULT_POLICY);
    expect(punch.workedHours).toBe(10);
    expect(punch.isLate).toBe(false);
    expect(punch.overtimeHours).toBe(1.5);
    expect(punch.suggestedStatus).toBe('PRESENT');

    // Half day punch (5h worked < 8h fullDayHours, >= 4h halfDayHours)
    const half = evaluateAttendancePunch('09:00', '14:00', DEFAULT_POLICY);
    expect(half.suggestedStatus).toBe('HALF_DAY');

    // Capped overtime
    expect(calculateOvertimeHours(15, DEFAULT_POLICY)).toBe(DEFAULT_POLICY.maxOvertimeHours);
  });

  it('detects locked dates older than lockAfterDays', () => {
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 10);
    const oldStr = oldDate.toISOString().slice(0, 10);
    const todayStr = new Date().toISOString().slice(0, 10);

    expect(isDateLocked(oldStr, 7)).toBe(true);
    expect(isDateLocked(todayStr, 7)).toBe(false);
    expect(isDateLocked(oldStr, 0)).toBe(false);
  });

  it('computes leave request days and date ranges accurately', () => {
    expect(calculateLeaveDays('2026-12-17', '2026-12-19', 'PAID_LEAVE')).toBe(3);
    expect(calculateLeaveDays('2026-12-17', '2026-12-17', 'HALF_DAY')).toBe(0.5);
    expect(calculateLeaveDays('2026-12-19', '2026-12-17', 'CASUAL_LEAVE')).toBe(0);
    expect(expandDateRange('2026-12-17', '2026-12-19')).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ]);
  });
});
