import { useCallback, useEffect, useState } from 'react';

export type LeaveType = 'PAID_LEAVE' | 'CASUAL_LEAVE' | 'SICK_LEAVE' | 'HALF_DAY' | 'COMP_OFF';
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type HalfDaySession = 'FIRST_HALF' | 'SECOND_HALF';

export interface LeaveRequest {
  id: string;
  user_master_id: number;
  employee_name: string;
  employee_code: string | null;
  leave_type: LeaveType;
  from_date: string;
  to_date: string;
  days: number;
  session?: HalfDaySession;
  reason: string;
  status: LeaveRequestStatus;
  reviewer_note?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
}

const STORAGE_KEY = 'cpr.attendance.leave_requests';
const SYNC_EVENT = 'cpr:leave-requests';

export const LEAVE_TYPE_OPTIONS: { value: LeaveType; label: string }[] = [
  { value: 'PAID_LEAVE', label: 'Paid Leave' },
  { value: 'CASUAL_LEAVE', label: 'Casual Leave' },
  { value: 'SICK_LEAVE', label: 'Sick / Medical Leave' },
  { value: 'HALF_DAY', label: 'Half Day' },
  { value: 'COMP_OFF', label: 'Comp-Off' },
];

export function leaveTypeLabel(t: LeaveType): string {
  return LEAVE_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t;
}

export function newLeaveRequestId(): string {
  return `lv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function calculateLeaveDays(fromDate: string, toDate: string, leaveType: LeaveType): number {
  if (leaveType === 'HALF_DAY') return 0.5;
  if (!fromDate || !toDate) return 0;
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function expandDateRange(fromDate: string, toDate: string): string[] {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= end && dates.length < 60) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export function readLeaveRequests(): LeaveRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LeaveRequest[]) : [];
  } catch {
    return [];
  }
}

export function writeLeaveRequests(rows: LeaveRequest[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

export function useLeaveRequests() {
  const [rows, setRows] = useState<LeaveRequest[]>(() => readLeaveRequests());

  useEffect(() => {
    setRows(readLeaveRequests());
    const onSync = () => setRows(readLeaveRequests());
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, []);

  const persist = useCallback((next: LeaveRequest[]) => {
    writeLeaveRequests(next);
    setRows(next);
  }, []);

  const addRequest = useCallback(
    (req: Omit<LeaveRequest, 'id' | 'status' | 'created_at'>) => {
      const next: LeaveRequest = {
        ...req,
        id: newLeaveRequestId(),
        status: 'PENDING',
        created_at: new Date().toISOString(),
      };
      persist([next, ...readLeaveRequests()]);
      return next;
    },
    [persist],
  );

  const updateRequest = useCallback(
    (id: string, patch: Partial<LeaveRequest>) => {
      const cur = readLeaveRequests();
      persist(cur.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    },
    [persist],
  );

  return { rows, addRequest, updateRequest };
}
