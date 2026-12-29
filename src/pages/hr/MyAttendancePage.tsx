import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  MapPin,
  Rows3,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { can, isAdmin } from '@/lib/access';
import { evaluateAttendancePunch, useAttendanceRules } from '@/lib/attendance-rules';
import {
  calculateLeaveDays,
  LEAVE_TYPE_OPTIONS,
  leaveTypeLabel,
  useLeaveRequests,
  type HalfDaySession,
  type LeaveRequest,
  type LeaveType,
} from '@/lib/leave-requests';
import { date as fmtDate, toInputDate } from '@/lib/format';
import type { Attendance, AttendanceAssignedProject, AttendanceStatus, AttendanceTodayResponse } from '@/lib/types';
import { AttendancePunchModal, type GpsReading } from '@/components/hr/AttendancePunchModal';
import {
  Button,
  DataTable,
  Empty,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

type ViewMode = 'month' | 'week' | 'list' | 'leaves';

const MON_FIRST_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const LEGEND_ITEMS: { label: string; dot: string }[] = [
  { label: 'Present', dot: 'bg-emerald-500' },
  { label: 'Late', dot: 'bg-amber-500' },
  { label: 'Half day', dot: 'bg-orange-500' },
  { label: 'Absent', dot: 'bg-rose-500' },
  { label: 'On leave', dot: 'bg-blue-500' },
  { label: 'Holiday', dot: 'bg-violet-500' },
  { label: 'Weekend', dot: 'bg-slate-300 dark:bg-slate-600' },
];

const STATUS_DOT: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-500',
  HALF_DAY: 'bg-orange-500',
  ABSENT: 'bg-rose-500',
  LEAVE: 'bg-blue-500',
  HOLIDAY: 'bg-violet-500',
};

const STATUS_PILL: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  HALF_DAY: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60',
  ABSENT: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
  LEAVE: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
  HOLIDAY: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/60',
};

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  HALF_DAY: 'Half day',
  ABSENT: 'Absent',
  LEAVE: 'On leave',
  HOLIDAY: 'Holiday',
};

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function buildMonthGrid(year: number, month: number) {
  const firstOfMonth = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const totalCells = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;
  const start = new Date(year, month - 1, 1 - mondayOffset);

  return Array.from({ length: totalCells }, (_, idx) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx);
    return {
      dateStr: toInputDate(d),
      dayNum: d.getDate(),
      inCurrentMonth: d.getMonth() === month - 1 && d.getFullYear() === year,
      weekday: d.getDay(),
    };
  });
}

function buildWeekDays(focusYmd: string) {
  const d = parseYmd(focusYmd);
  const mondayOffset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, idx) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    return {
      dateStr: toInputDate(day),
      dayNum: day.getDate(),
      weekday: day.getDay(),
      label: MON_FIRST_DAYS[idx],
    };
  });
}

export default function MyAttendancePage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const canCheckIn = !admin && can(user, 'attendance', 'CHECK_IN');
  const canCheckOut = !admin && can(user, 'attendance', 'CHECK_OUT');
  const canRequestLeave = !admin && can(user, 'leaves', 'CREATE');
  const { policy } = useAttendanceRules();
  const { rows: allLeaves, addRequest: addLeaveRequest, updateRequest: updateLeaveRequest } = useLeaveRequests();
  const today = toInputDate(new Date());

  const [view, setView] = useState<ViewMode>('month');
  const [focusDate, setFocusDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState('');
  const [projectId, setProjectId] = useState('');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [punchMode, setPunchMode] = useState<'check-in' | 'check-out' | null>(null);
  const [punchError, setPunchError] = useState<string | null>(null);

  const focusObj = useMemo(() => parseYmd(focusDate), [focusDate]);
  const month = focusObj.getMonth() + 1;
  const year = focusObj.getFullYear();

  const weekDays = useMemo(() => buildWeekDays(focusDate), [focusDate]);
  const monthGrid = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const queryFrom = view === 'week' ? weekDays[0].dateStr : toInputDate(new Date(year, month - 1, 1));
  const queryTo = view === 'week' ? weekDays[6].dateStr : toInputDate(new Date(year, month, 0));

  const act = useAction(['/attendance', '/payroll', '/payslips']);

  const todayQ = useApiQuery<AttendanceTodayResponse>('/attendance/today', undefined, { enabled: !admin });
  const periodQ = useApiQuery<Attendance[]>('/attendance', {
    from: queryFrom,
    to: queryTo,
    status: view === 'list' ? statusFilter || undefined : undefined,
  });

  const todayData = useMemo(
    () => (todayQ.data && !Array.isArray(todayQ.data) ? todayQ.data : null),
    [todayQ.data],
  );
  const assignedProjects = useMemo(() => todayData?.assigned_projects ?? [], [todayData]);

  useEffect(() => {
    if (assignedProjects.length === 1 && !projectId) {
      setProjectId(String(assignedProjects[0].id));
    }
  }, [assignedProjects, projectId]);

  const projectOptions = useMemo(
    () =>
      assignedProjects.map((p) => ({
        value: p.id,
        label: p.code ? `${p.code} · ${p.name}` : p.name,
      })),
    [assignedProjects],
  );

  const ownOnly = (rows: Attendance[] | undefined) =>
    (rows ?? []).filter((r) => !user || r.user_master_id === user.id || r.employee?.id === user.id);

  const todayRecord = todayData?.attendance ?? null;
  const rows = useMemo(() => ownOnly(periodQ.data), [periodQ.data, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCheckInProject = useMemo(
    () => assignedProjects.find((p) => String(p.id) === projectId) ?? null,
    [assignedProjects, projectId],
  );

  const selectedCheckOutProject = useMemo<AttendanceAssignedProject | null>(() => {
    if (!todayRecord) return null;
    const byRecord = assignedProjects.find((p) => p.id === todayRecord.project_id);
    if (byRecord) return byRecord;
    if (todayRecord.project_id) {
      return {
        id: todayRecord.project_id,
        code: todayRecord.project?.code ?? null,
        name: todayRecord.project?.name ?? 'Assigned Project',
        check_in_method: 'SELFIE_AND_LOCATION',
        check_in_time: todayData?.configured_timing?.check_in_time ?? null,
        check_out_time: todayData?.configured_timing?.check_out_time ?? null,
        has_gps_configured: true,
      };
    }
    return selectedCheckInProject;
  }, [assignedProjects, selectedCheckInProject, todayData?.configured_timing, todayRecord]);

  const myLeaves = useMemo(
    () => (user ? allLeaves.filter((l) => l.user_master_id === user.id) : []),
    [allLeaves, user],
  );
  const pendingLeavesCount = myLeaves.filter((l) => l.status === 'PENDING').length;

  const byDate = useMemo(() => {
    const map = new Map<string, Attendance>();
    for (const r of rows) {
      map.set(r.date.slice(0, 10), r);
    }
    return map;
  }, [rows]);

  const presentCount = rows.filter((r) => r.status === 'PRESENT').length;
  const lateCount = rows.filter(
    (r) => (r.status === 'PRESENT' || r.status === 'HALF_DAY') && r.check_in && evaluateAttendancePunch(r.check_in, r.check_out, policy).isLate,
  ).length;
  const halfDayCount = rows.filter((r) => r.status === 'HALF_DAY').length;
  const absentCount = rows.filter((r) => r.status === 'ABSENT').length;
  const leaveCount = rows.filter((r) => r.status === 'LEAVE').length;

  const summaryStats = [
    { label: 'Present', value: presentCount, dot: 'bg-emerald-500' },
    { label: 'Late', value: lateCount, dot: 'bg-amber-500' },
    { label: 'Half day', value: halfDayCount, dot: 'bg-orange-500' },
    { label: 'Absent', value: absentCount, dot: 'bg-rose-500' },
    { label: 'On leave', value: leaveCount, dot: 'bg-blue-500' },
  ];

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === 'week') {
      const next = new Date(focusObj.getFullYear(), focusObj.getMonth(), focusObj.getDate() + dir * 7);
      setFocusDate(toInputDate(next));
    } else {
      const next = new Date(year, month - 1 + dir, 1);
      setFocusDate(toInputDate(next));
    }
  };

  const periodTitle =
    view === 'week'
      ? `${fmtDate(weekDays[0].dateStr)} – ${fmtDate(weekDays[6].dateStr)}`
      : `${MONTH_NAMES[month - 1]} ${year}`;

  const handleCheckIn = () => {
    if (!user || act.isPending) return;
    if (todayRecord?.check_in) {
      toast.error('Check-in already completed for today.');
      return;
    }
    if (todayData?.permissions && !todayData.permissions.can_check_in) {
      toast.error('You do not have permission to check in.');
      return;
    }
    if (!selectedCheckInProject) {
      toast.error(
        assignedProjects.length === 0
          ? 'No active project is assigned to your account.'
          : 'Please select a site before checking in.',
      );
      return;
    }
    setPunchError(null);
    setPunchMode('check-in');
  };

  const handleCheckOut = () => {
    if (!user || !todayRecord?.check_in || act.isPending) return;
    if (todayRecord.check_out) {
      toast.error('Check-out already completed for today.');
      return;
    }
    if (todayData?.permissions && !todayData.permissions.can_check_out) {
      toast.error('You do not have permission to check out.');
      return;
    }
    if (!selectedCheckOutProject) {
      toast.error('Project information is required for check-out.');
      return;
    }
    setPunchError(null);
    setPunchMode('check-out');
  };

  const handlePunchSubmit = ({ gps, selfieFile, notes }: { gps: GpsReading; selfieFile: File | null; notes: string }) => {
    const targetProject = punchMode === 'check-in' ? selectedCheckInProject : selectedCheckOutProject;
    if (!punchMode || !targetProject || act.isPending) return;

    const formData = new FormData();
    formData.append('project_id', String(targetProject.id));
    formData.append('latitude', String(gps.latitude));
    formData.append('longitude', String(gps.longitude));
    formData.append('gps_accuracy', String(gps.accuracy));
    if (selfieFile) {
      formData.append('selfie', selfieFile);
    }
    if (notes.trim()) {
      formData.append('notes', notes.trim());
    }

    setPunchError(null);
    act.mutate(
      {
        method: 'post',
        path: punchMode === 'check-in' ? '/attendance/check-in' : '/attendance/check-out',
        body: formData,
        success: punchMode === 'check-in' ? 'Checked in successfully' : 'Checked out successfully',
      },
      {
        onSuccess: () => {
          setPunchMode(null);
          setPunchError(null);
        },
        onError: (err) => {
          setPunchError(err.message);
        },
      },
    );
  };

  const exportCsv = () => {
    if (!rows.length) return;
    const head = ['Date', 'Status', 'Site', 'Check In', 'Check Out', 'Worked Hrs', 'OT Hrs', 'Notes'];
    const lines = rows.map((r) => {
      const ev = evaluateAttendancePunch(r.check_in, r.check_out, policy);
      return [
        r.date,
        r.status,
        r.project?.name ?? '',
        r.check_in ?? '',
        r.check_out ?? '',
        ev.workedHours || '',
        Number(r.overtime_hours) || 0,
        r.notes ?? '',
      ];
    });
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `my-attendance-${queryFrom}-to-${queryTo}.csv`;
    a.click();
  };

  const todayEval = todayRecord ? evaluateAttendancePunch(todayRecord.check_in, todayRecord.check_out, policy) : null;

  const viewTabs: { id: ViewMode; label: string; icon: typeof LayoutGrid; badge?: number }[] = [
    { id: 'month', label: 'Month', icon: LayoutGrid },
    { id: 'week', label: 'Week', icon: Rows3 },
    { id: 'list', label: 'List', icon: List },
    ...(!admin ? [{ id: 'leaves' as ViewMode, label: 'My leaves', icon: FileText, badge: pendingLeavesCount || undefined }] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My attendance"
        subtitle={
          admin
            ? "See every day you've worked, been late or taken leave."
            : "Check in for today's shift, request leave, and see every day you've worked, been late or taken leave."
        }
      />

      {/* Today's shifts card: Employees only (Admin does not need check-in / check-out) */}
      {!admin && (
        <div
          className="bg-card rounded-2xl border border-border/80 p-6"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-foreground">Today&apos;s shifts</h3>
            {todayRecord && <StatusBadge status={todayRecord.status} />}
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/60 p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
              <div>
                <p className="text-xs text-muted-foreground">Shift</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">
                  {(selectedCheckInProject?.check_in_time ?? todayData?.configured_timing?.check_in_time) &&
                  (selectedCheckInProject?.check_out_time ?? todayData?.configured_timing?.check_out_time)
                    ? `${selectedCheckInProject?.check_in_time ?? todayData?.configured_timing?.check_in_time} – ${selectedCheckInProject?.check_out_time ?? todayData?.configured_timing?.check_out_time}`
                    : 'Configured per site'}
                </p>
                {(selectedCheckInProject ?? selectedCheckOutProject) && (
                  <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1 mt-0.5">
                    {(selectedCheckInProject ?? selectedCheckOutProject)?.check_in_method === 'SELFIE_AND_LOCATION' ? (
                      <>
                        <Camera className="w-3 h-3" /> Selfie + GPS
                      </>
                    ) : (
                      <>
                        <MapPin className="w-3 h-3" /> GPS Location
                      </>
                    )}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Check In</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{todayRecord?.check_in ?? '—'}</p>
                {todayRecord?.check_in_latitude != null && todayRecord?.check_in_longitude != null && (
                  <p className="text-[11px] text-emerald-600 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> GPS verified
                    {todayRecord.check_in_selfie_path ? ' · Selfie' : ''}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Check Out</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{todayRecord?.check_out ?? '—'}</p>
                {todayRecord?.project?.name && (
                  <p className="text-[11px] text-muted-foreground truncate">{todayRecord.project.name}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Worked / OT</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">
                  {todayEval?.workedHours ? `${todayEval.workedHours} h` : '—'}
                  {Number(todayRecord?.overtime_hours) > 0 && (
                    <span className="ml-1.5 text-xs text-primary">+{Number(todayRecord?.overtime_hours)}h OT</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!todayRecord?.check_in && (
                <Select
                  options={projectOptions}
                  placeholder={assignedProjects.length ? 'Select site (required)…' : 'No active site assigned'}
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="min-w-[200px]"
                />
              )}
              {!todayRecord?.check_in ? (
                canCheckIn && (
                  <Button
                    icon={LogIn}
                    loading={act.isPending}
                    disabled={
                      todayData?.permissions?.can_check_in === false ||
                      (assignedProjects.length > 0 && !projectId)
                    }
                    onClick={handleCheckIn}
                  >
                    Check in
                  </Button>
                )
              ) : !todayRecord.check_out ? (
                canCheckOut && (
                  <Button
                    icon={LogOut}
                    variant="success"
                    loading={act.isPending}
                    disabled={todayData?.permissions?.can_check_out === false}
                    onClick={handleCheckOut}
                  >
                    Check out
                  </Button>
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 rounded-xl">
                  <Clock className="w-3.5 h-3.5" /> Shift completed
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Attendance Card: 5-stat strip + toolbar + Month/Week/List/(My leaves) + Legend */}
      <div
        className="bg-card rounded-2xl border border-border/80 overflow-hidden"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        {/* 5 KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 px-6 py-5 border-b border-border">
          {summaryStats.map((stat) => (
            <div key={stat.label}>
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className={`w-2 h-2 rounded-full ${stat.dot}`} />
                <span>{stat.label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1.5">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Calendar / View Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          {view !== 'leaves' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFocusDate(today)}
                className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                Today
              </button>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Previous period"
                  onClick={() => shiftPeriod(-1)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next period"
                  onClick={() => shiftPeriod(1)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <h3 className="text-base font-bold text-foreground ml-1">{periodTitle}</h3>
            </div>
          ) : (
            <div>
              <h3 className="text-base font-bold text-foreground">My leave requests</h3>
              <p className="text-xs text-muted-foreground">Track pending, approved and rejected leave applications</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-border bg-muted/40 p-0.5">
              {viewTabs.map(({ id, label, icon: Icon, badge }) => {
                const active = view === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setView(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-card text-foreground shadow-sm border border-border/60'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                    {badge !== undefined && (
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {view === 'list' && (
              <>
                <Select
                  options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
                  placeholder="Any status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="!py-1.5 !text-xs w-auto min-w-[130px]"
                />
                <Button size="sm" variant="outline" icon={Download} onClick={exportCsv} disabled={!rows.length}>
                  CSV
                </Button>
              </>
            )}

            {canRequestLeave && (
              <button
                type="button"
                onClick={() => setLeaveOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary hover:text-primary transition-colors"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Request leave</span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="px-6 pb-5">
          {view === 'month' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid grid-cols-7 bg-muted/40 border-b border-border">
                  {MON_FIRST_DAYS.map((d) => (
                    <div key={d} className="py-2.5 text-center text-xs font-medium text-muted-foreground">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {monthGrid.map((cell, idx) => {
                    const rec = byDate.get(cell.dateStr);
                    const isToday = cell.dateStr === today;
                    const isWeekend = policy.weeklyOffDays.includes(cell.weekday);
                    const ev = rec?.check_in ? evaluateAttendancePunch(rec.check_in, rec.check_out, policy) : null;
                    const isLate = !!ev?.isLate && (rec?.status === 'PRESENT' || rec?.status === 'HALF_DAY');
                    const dotColor = isLate ? 'bg-amber-500' : rec ? STATUS_DOT[rec.status] : '';

                    return (
                      <div
                        key={cell.dateStr}
                        className={`min-h-[84px] p-2.5 border-b border-r border-border/70 flex flex-col justify-between transition-colors ${
                          idx % 7 === 6 ? 'border-r-0' : ''
                        } ${
                          isToday
                            ? 'ring-2 ring-inset ring-primary/80 bg-primary/[0.02]'
                            : !cell.inCurrentMonth
                              ? 'bg-muted/20 text-muted-foreground/60'
                              : isWeekend && !rec
                                ? 'bg-muted/15'
                                : 'bg-card'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex items-center justify-center text-xs font-semibold ${
                              isToday
                                ? 'w-6 h-6 rounded-full bg-amber-500 text-white'
                                : cell.inCurrentMonth
                                  ? 'text-foreground'
                                  : 'text-muted-foreground/60'
                            }`}
                          >
                            {cell.dayNum}
                          </span>
                          {rec && <span className={`w-2 h-2 rounded-full ${dotColor}`} title={isLate ? 'Late' : STATUS_LABEL[rec.status]} />}
                        </div>

                        {rec ? (
                          <div className="space-y-0.5 mt-1">
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                isLate
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                                  : STATUS_PILL[rec.status]
                              }`}
                            >
                              {isLate ? `Late (${ev?.rawLateMinutes}m)` : STATUS_LABEL[rec.status]}
                            </span>
                            {(rec.check_in || rec.check_out) && (
                              <p className="text-[10px] text-muted-foreground truncate">
                                {rec.check_in ?? '—'}–{rec.check_out ?? '—'}
                              </p>
                            )}
                          </div>
                        ) : isWeekend && cell.inCurrentMonth ? (
                          <span className="text-[10px] text-muted-foreground/70">Weekend</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
                {LEGEND_ITEMS.map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {view === 'week' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
                {weekDays.map((day) => {
                  const rec = byDate.get(day.dateStr);
                  const isToday = day.dateStr === today;
                  const isWeekend = policy.weeklyOffDays.includes(day.weekday);
                  const ev = rec?.check_in ? evaluateAttendancePunch(rec.check_in, rec.check_out, policy) : null;
                  const isLate = !!ev?.isLate && (rec?.status === 'PRESENT' || rec?.status === 'HALF_DAY');

                  return (
                    <div
                      key={day.dateStr}
                      className={`rounded-xl border p-3.5 min-h-[140px] flex flex-col justify-between ${
                        isToday
                          ? 'border-primary ring-1 ring-primary/40 bg-primary/[0.02]'
                          : isWeekend && !rec
                            ? 'border-border/60 bg-muted/20'
                            : 'border-border bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">{day.label}</span>
                        <span
                          className={`inline-flex items-center justify-center text-xs font-semibold ${
                            isToday ? 'w-6 h-6 rounded-full bg-amber-500 text-white' : 'text-foreground'
                          }`}
                        >
                          {day.dayNum}
                        </span>
                      </div>
                      {rec ? (
                        <div className="space-y-1.5">
                          <StatusBadge status={rec.status} label={isLate ? 'Late' : STATUS_LABEL[rec.status]} />
                          {(rec.check_in || rec.check_out) && (
                            <p className="text-xs text-muted-foreground">
                              {rec.check_in ?? '—'} – {rec.check_out ?? '—'}
                            </p>
                          )}
                          {ev?.workedHours ? (
                            <p className="text-[11px] text-muted-foreground">{ev.workedHours}h worked</p>
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">{isWeekend ? 'Weekend' : 'No record'}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
                {LEGEND_ITEMS.map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {view === 'list' && (
            <DataTable
              rows={rows}
              loading={periodQ.isLoading}
              error={periodQ.error}
              empty={<Empty title="No attendance records in this month" hint="Use the arrows above to browse other months." />}
              columns={[
                { header: 'Date', sort: (r) => r.date, cell: (r) => fmtDate(r.date) },
                { header: 'Status', sort: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
                { header: 'Site', cell: (r) => r.project?.name ?? '—' },
                {
                  header: 'In / Out',
                  cell: (r) => (r.check_in || r.check_out ? `${r.check_in ?? '—'} – ${r.check_out ?? '—'}` : '—'),
                },
                {
                  header: 'Worked',
                  cell: (r) => {
                    const ev = evaluateAttendancePunch(r.check_in, r.check_out, policy);
                    return ev.workedHours ? `${ev.workedHours} h` : '—';
                  },
                },
                {
                  header: 'Punctuality',
                  cell: (r) => {
                    if (!r.check_in || (r.status !== 'PRESENT' && r.status !== 'HALF_DAY')) return '—';
                    const ev = evaluateAttendancePunch(r.check_in, r.check_out, policy);
                    return ev.isLate ? (
                      <span className="text-xs font-medium text-amber-600">Late {ev.rawLateMinutes}m</span>
                    ) : (
                      <span className="text-xs font-medium text-emerald-600">On time</span>
                    );
                  },
                },
                { header: 'OT', cell: (r) => (Number(r.overtime_hours) ? `${Number(r.overtime_hours)} h` : '—') },
                { header: 'Notes', cell: (r) => <span className="text-muted-foreground">{r.notes ?? ''}</span> },
              ]}
            />
          )}

          {view === 'leaves' && !admin && (
            <DataTable<LeaveRequest>
              rows={myLeaves}
              empty={
                <Empty
                  icon={CalendarPlus}
                  title="No leave requests yet"
                  hint="Click Request leave to apply for full-day, sick, casual or half-day leave."
                  action={
                    <Button size="sm" icon={CalendarPlus} onClick={() => setLeaveOpen(true)}>
                      Request leave
                    </Button>
                  }
                />
              }
              columns={[
                {
                  header: 'Leave type',
                  sort: (r) => r.leave_type,
                  cell: (r) => (
                    <div>
                      <p className="font-medium text-foreground">{leaveTypeLabel(r.leave_type)}</p>
                      {r.session && (
                        <p className="text-[11px] text-muted-foreground">
                          {r.session === 'FIRST_HALF' ? 'First half' : 'Second half'}
                        </p>
                      )}
                    </div>
                  ),
                },
                {
                  header: 'Dates',
                  sort: (r) => r.from_date,
                  cell: (r) =>
                    r.from_date === r.to_date ? fmtDate(r.from_date) : `${fmtDate(r.from_date)} – ${fmtDate(r.to_date)}`,
                },
                {
                  header: 'Days',
                  cell: (r) => `${r.days} ${r.days === 1 ? 'day' : 'days'}`,
                },
                {
                  header: 'Reason / Details',
                  cell: (r) => <span className="text-muted-foreground">{r.reason}</span>,
                },
                {
                  header: 'Status',
                  sort: (r) => r.status,
                  cell: (r) => (
                    <div>
                      <StatusBadge status={r.status} />
                      {r.reviewer_note && <p className="text-[11px] text-muted-foreground mt-0.5">{r.reviewer_note}</p>}
                    </div>
                  ),
                },
                {
                  header: '',
                  className: 'text-right',
                  cell: (r) =>
                    r.status === 'PENDING' ? (
                      <IconButton
                        icon={Ban}
                        danger
                        title="Cancel leave request"
                        onClick={() =>
                          confirmThen('Cancel this pending leave request?', () => {
                            updateLeaveRequest(r.id, { status: 'CANCELLED' });
                            toast.success('Leave request cancelled');
                          })
                        }
                      />
                    ) : null,
                },
              ]}
            />
          )}
        </div>
      </div>

      {!admin && punchMode && (punchMode === 'check-in' ? selectedCheckInProject : selectedCheckOutProject) && (
        <AttendancePunchModal
          mode={punchMode}
          project={(punchMode === 'check-in' ? selectedCheckInProject : selectedCheckOutProject)!}
          isSubmitting={act.isPending}
          serverError={punchError}
          onClose={() => {
            setPunchMode(null);
            setPunchError(null);
          }}
          onSubmit={handlePunchSubmit}
        />
      )}

      {!admin && leaveOpen && user && (
        <RequestLeaveModal
          defaultDate={today}
          onClose={() => setLeaveOpen(false)}
          onSubmit={(req) => {
            addLeaveRequest({
              user_master_id: user.id,
              employee_name: user.name,
              employee_code: user.code ?? null,
              ...req,
            });
            toast.success('Leave request submitted for approval');
            setLeaveOpen(false);
            setView('leaves');
          }}
        />
      )}
    </div>
  );
}

function RequestLeaveModal({
  defaultDate,
  onClose,
  onSubmit,
}: {
  defaultDate: string;
  onClose: () => void;
  onSubmit: (data: {
    leave_type: LeaveType;
    from_date: string;
    to_date: string;
    days: number;
    session?: HalfDaySession;
    reason: string;
  }) => void;
}) {
  const [leaveType, setLeaveType] = useState<LeaveType>('PAID_LEAVE');
  const [fromDate, setFromDate] = useState(defaultDate);
  const [toDate, setToDate] = useState(defaultDate);
  const [session, setSession] = useState<HalfDaySession>('FIRST_HALF');
  const [reason, setReason] = useState('');

  const isHalf = leaveType === 'HALF_DAY';
  const effectiveTo = isHalf ? fromDate : toDate;
  const days = calculateLeaveDays(fromDate, effectiveTo, leaveType);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!days) {
      toast.error('End date must be on or after the start date.');
      return;
    }
    if (!reason.trim()) {
      toast.error('Please provide a reason for your leave request.');
      return;
    }
    onSubmit({
      leave_type: leaveType,
      from_date: fromDate,
      to_date: effectiveTo,
      days,
      session: isHalf ? session : undefined,
      reason: reason.trim(),
    });
  };

  return (
    <Modal
      title="Request leave"
      subtitle="Submit leave details for Admin approval"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="request-leave-form">
            Submit leave request
          </Button>
        </>
      }
    >
      <form id="request-leave-form" onSubmit={submit} className="space-y-4">
        <Select
          label="Leave type"
          value={leaveType}
          onChange={(e) => setLeaveType(e.target.value as LeaveType)}
          options={LEAVE_TYPE_OPTIONS}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={isHalf ? 'Date' : 'From date'}
            type="date"
            required
            value={fromDate}
            onChange={(e) => {
              const v = e.target.value;
              setFromDate(v);
              if (!isHalf && v > toDate) setToDate(v);
            }}
          />
          {isHalf ? (
            <Select
              label="Half-day session"
              value={session}
              onChange={(e) => setSession(e.target.value as HalfDaySession)}
              options={[
                { value: 'FIRST_HALF', label: 'First half (Morning)' },
                { value: 'SECOND_HALF', label: 'Second half (Afternoon)' },
              ]}
            />
          ) : (
            <Input
              label="To date"
              type="date"
              required
              min={fromDate}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          )}
        </div>

        <div className="rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs flex items-center justify-between">
          <span className="text-muted-foreground">Requested duration</span>
          <span className="font-semibold text-foreground">{days ? `${days} ${days === 1 ? 'day' : 'days'}` : 'Invalid range'}</span>
        </div>

        <TextArea
          label="Reason / Details"
          required
          rows={3}
          placeholder="Explain the reason for your leave request"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </form>
    </Modal>
  );
}
