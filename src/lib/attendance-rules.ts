import { useCallback, useEffect, useState } from 'react';
import type { AttendanceStatus } from './types';

export interface AttendanceRulePolicy {
  shiftStart: string;
  shiftEnd: string;
  breakMinutes: number;
  fullDayHours: number;
  halfDayHours: number;
  gracePeriodMinutes: number;
  lateHalfDayAfterMinutes: number;
  lateMarksPerHalfDay: number;
  earlyDepartureToleranceMinutes: number;
  overtimeEnabled: boolean;
  overtimeThresholdHours: number;
  overtimeMultiplier: number;
  maxOvertimeHours: number;
  weeklyOffDays: number[];
  allowSelfCheckIn: boolean;
  requireSiteOnMuster: boolean;
  lockAfterDays: number;
}

export interface AttendanceRuleProfile {
  id: string;
  name: string;
  appliesTo: string;
  shiftStart: string;
  shiftEnd: string;
  gracePeriodMinutes: number;
  fullDayHours: number;
  halfDayHours: number;
  overtimeMultiplier: number;
  active: boolean;
  isDefault?: boolean;
  notes?: string;
}

export interface AttendanceRulesState {
  policy: AttendanceRulePolicy;
  profiles: AttendanceRuleProfile[];
  updatedAt: string;
}

const STORAGE_KEY = 'cpr.attendance.rules';
const SYNC_EVENT = 'cpr:attendance-rules';

export const DEFAULT_POLICY: AttendanceRulePolicy = {
  shiftStart: '09:00',
  shiftEnd: '18:00',
  breakMinutes: 60,
  fullDayHours: 8,
  halfDayHours: 4,
  gracePeriodMinutes: 15,
  lateHalfDayAfterMinutes: 120,
  lateMarksPerHalfDay: 3,
  earlyDepartureToleranceMinutes: 15,
  overtimeEnabled: true,
  overtimeThresholdHours: 8.5,
  overtimeMultiplier: 1.5,
  maxOvertimeHours: 4,
  weeklyOffDays: [0], // Sunday
  allowSelfCheckIn: true,
  requireSiteOnMuster: false,
  lockAfterDays: 7,
};

export const DEFAULT_PROFILES: AttendanceRuleProfile[] = [
  {
    id: 'rule-office-std',
    name: 'Standard Office Shift',
    appliesTo: 'Admin, Accounts & Head Office',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    gracePeriodMinutes: 15,
    fullDayHours: 8,
    halfDayHours: 4,
    overtimeMultiplier: 1.5,
    active: true,
    isDefault: true,
    notes: '60 min lunch break; 3 late arrivals convert to 1 half-day.',
  },
  {
    id: 'rule-site-general',
    name: 'Site General Muster',
    appliesTo: 'Site Engineers, Supervisors & Labour',
    shiftStart: '08:00',
    shiftEnd: '17:30',
    gracePeriodMinutes: 15,
    fullDayHours: 8,
    halfDayHours: 4,
    overtimeMultiplier: 1.5,
    active: true,
    notes: 'Field shift with overtime eligibility after 8.5 net working hours.',
  },
  {
    id: 'rule-extended-pour',
    name: 'Extended Concrete / Night Shift',
    appliesTo: 'Assigned Site Crew',
    shiftStart: '18:00',
    shiftEnd: '03:00',
    gracePeriodMinutes: 10,
    fullDayHours: 8,
    halfDayHours: 4,
    overtimeMultiplier: 2,
    active: false,
    notes: 'Double overtime multiplier for approved night concreting shifts.',
  },
];

export function defaultAttendanceRulesState(): AttendanceRulesState {
  return {
    policy: { ...DEFAULT_POLICY, weeklyOffDays: [...DEFAULT_POLICY.weeklyOffDays] },
    profiles: DEFAULT_PROFILES.map((p) => ({ ...p })),
    updatedAt: new Date().toISOString(),
  };
}

export function readAttendanceRules(): AttendanceRulesState {
  const fallback = defaultAttendanceRulesState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AttendanceRulesState>;
    return {
      policy: { ...fallback.policy, ...(parsed.policy ?? {}) },
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : fallback.profiles,
      updatedAt: parsed.updatedAt ?? fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function writeAttendanceRules(next: AttendanceRulesState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

export function newRuleProfileId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Reactive Attendance Rules hook synced across components via localStorage + custom event. */
export function useAttendanceRules() {
  const [state, setState] = useState<AttendanceRulesState>(() => readAttendanceRules());

  useEffect(() => {
    setState(readAttendanceRules());
    const onSync = () => setState(readAttendanceRules());
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, []);

  const persist = useCallback((next: AttendanceRulesState) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    writeAttendanceRules(stamped);
    setState(stamped);
  }, []);

  const updatePolicy = useCallback(
    (patch: Partial<AttendanceRulePolicy>) => {
      const cur = readAttendanceRules();
      persist({ ...cur, policy: { ...cur.policy, ...patch } });
    },
    [persist],
  );

  const addProfile = useCallback(
    (profile: AttendanceRuleProfile) => {
      const cur = readAttendanceRules();
      const base = profile.isDefault ? cur.profiles.map((p) => ({ ...p, isDefault: false })) : cur.profiles;
      persist({ ...cur, profiles: [profile, ...base] });
    },
    [persist],
  );

  const updateProfile = useCallback(
    (id: string, patch: Partial<AttendanceRuleProfile>) => {
      const cur = readAttendanceRules();
      const profiles = cur.profiles.map((p) => {
        if (p.id === id) return { ...p, ...patch };
        return patch.isDefault ? { ...p, isDefault: false } : p;
      });
      persist({ ...cur, profiles });
    },
    [persist],
  );

  const deleteProfile = useCallback(
    (id: string) => {
      const cur = readAttendanceRules();
      persist({ ...cur, profiles: cur.profiles.filter((p) => p.id !== id) });
    },
    [persist],
  );

  const resetDefaults = useCallback(() => {
    persist(defaultAttendanceRulesState());
  }, [persist]);

  return {
    policy: state.policy,
    profiles: state.profiles,
    updatedAt: state.updatedAt,
    updatePolicy,
    addProfile,
    updateProfile,
    deleteProfile,
    resetDefaults,
  };
}

/* ───────────── Rule evaluation helpers ───────────── */

export function parseTimeMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/** Net worked hours between checkIn and checkOut (handles overnight shifts & break deduction). */
export function calculateWorkedHours(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
  breakMinutes = 0,
): number {
  const start = parseTimeMinutes(checkIn);
  const end = parseTimeMinutes(checkOut);
  if (start === null || end === null) return 0;
  let totalMin = end - start;
  if (totalMin <= 0) totalMin += 24 * 60; // overnight shift
  const netMin = Math.max(0, totalMin - (totalMin > breakMinutes + 60 ? breakMinutes : 0));
  return Math.round((netMin / 60) * 100) / 100;
}

/** Raw minutes after shift start (0 if on time or early). */
export function getMinutesAfterShiftStart(checkIn: string | null | undefined, shiftStart: string): number {
  const inMin = parseTimeMinutes(checkIn);
  const startMin = parseTimeMinutes(shiftStart);
  if (inMin === null || startMin === null) return 0;
  return Math.max(0, inMin - startMin);
}

/** Minutes late beyond the configured grace period (0 if within grace period). */
export function getLateMinutes(
  checkIn: string | null | undefined,
  policy: Pick<AttendanceRulePolicy, 'shiftStart' | 'gracePeriodMinutes'>,
): number {
  const rawLate = getMinutesAfterShiftStart(checkIn, policy.shiftStart);
  return rawLate > policy.gracePeriodMinutes ? rawLate : 0;
}

/** Overtime hours capped at maxOvertimeHours when overtime is enabled. */
export function calculateOvertimeHours(
  workedHours: number,
  policy: Pick<AttendanceRulePolicy, 'overtimeEnabled' | 'overtimeThresholdHours' | 'maxOvertimeHours'>,
): number {
  if (!policy.overtimeEnabled || workedHours <= policy.overtimeThresholdHours) return 0;
  const raw = workedHours - policy.overtimeThresholdHours;
  const capped = policy.maxOvertimeHours > 0 ? Math.min(raw, policy.maxOvertimeHours) : raw;
  return Math.round(capped * 2) / 2; // round to nearest 0.5h
}

export interface PunchEvaluation {
  workedHours: number;
  rawLateMinutes: number;
  withinGrace: boolean;
  isLate: boolean;
  overtimeHours: number;
  suggestedStatus: AttendanceStatus;
}

export function evaluateAttendancePunch(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
  policy: AttendanceRulePolicy,
): PunchEvaluation {
  const rawLateMinutes = getMinutesAfterShiftStart(checkIn, policy.shiftStart);
  const withinGrace = rawLateMinutes <= policy.gracePeriodMinutes;
  const isLate = rawLateMinutes > policy.gracePeriodMinutes;
  const workedHours = calculateWorkedHours(checkIn, checkOut, policy.breakMinutes);
  const overtimeHours = calculateOvertimeHours(workedHours, policy);

  let suggestedStatus: AttendanceStatus = 'PRESENT';
  if (checkIn && checkOut) {
    if (workedHours < policy.halfDayHours) {
      suggestedStatus = 'ABSENT';
    } else if (
      workedHours < policy.fullDayHours ||
      (policy.lateHalfDayAfterMinutes > 0 && rawLateMinutes >= policy.lateHalfDayAfterMinutes)
    ) {
      suggestedStatus = 'HALF_DAY';
    } else {
      suggestedStatus = 'PRESENT';
    }
  } else if (checkIn && policy.lateHalfDayAfterMinutes > 0 && rawLateMinutes >= policy.lateHalfDayAfterMinutes) {
    suggestedStatus = 'HALF_DAY';
  }

  return {
    workedHours,
    rawLateMinutes,
    withinGrace,
    isLate,
    overtimeHours,
    suggestedStatus,
  };
}

export function isDateLocked(dateStr: string, lockAfterDays: number): boolean {
  if (!lockAfterDays || lockAfterDays <= 0 || !dateStr) return false;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - target.getTime()) / 86_400_000);
  return diffDays > lockAfterDays;
}

export const WEEKDAYS = [
  { value: 0, short: 'Sun', label: 'Sunday' },
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
];
