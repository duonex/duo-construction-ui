import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  CalendarCheck,
  Clock,
  Download,
  Info,
  List,
  LogIn,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useProjectOptions } from '@/hooks/use-lookups';
import { hasRole, ROLE, SITE_ROLES } from '@/lib/access';
import { evaluateAttendancePunch, useAttendanceRules, WEEKDAYS } from '@/lib/attendance-rules';
import { date as fmtDate, toInputDate } from '@/lib/format';
import type { Attendance, AttendanceStatus } from '@/lib/types';
import {
  Button,
  Callout,
  Card,
  DataTable,
  Empty,
  FilterBar,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Tabs,
  TextArea,
} from '@/components/erp/ui';
import { MonthPicker } from '@/components/erp/billing';

const CELL: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  HALF_DAY: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  ABSENT: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  LEAVE: 'bg-info/15 text-info dark:bg-info/25',
  HOLIDAY: 'bg-primary/10 text-primary dark:bg-primary/30 dark:text-foreground',
};

const SHORT: Record<AttendanceStatus, string> = {
  PRESENT: 'P',
  HALF_DAY: '½',
  ABSENT: 'A',
  LEAVE: 'L',
  HOLIDAY: 'H',
};

const STATUS_LABEL: { value: AttendanceStatus; title: string }[] = [
  { value: 'PRESENT', title: 'Present' },
  { value: 'HALF_DAY', title: 'Half day' },
  { value: 'ABSENT', title: 'Absent' },
  { value: 'LEAVE', title: 'Paid leave' },
  { value: 'HOLIDAY', title: 'Holiday / week off' },
];

const nowHHmm = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function MyAttendancePage() {
  const { user } = useAuth();
  const { policy } = useAttendanceRules();
  const marker = hasRole(user, ROLE.ACCOUNTANT, ...SITE_ROLES);
  const today = toInputDate(new Date());

  const now = new Date();
  const [view, setView] = useState<'records' | 'calendar'>('records');
  const [from, setFrom] = useState(toInputDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState('');
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [projectId, setProjectId] = useState('');
  const [leaveOpen, setLeaveOpen] = useState(false);

  const projects = useProjectOptions({ openOnly: true });
  const act = useAction(['/attendance', '/payroll', '/payslips']);

  const todayQ = useApiQuery<Attendance[]>('/attendance', { from: today, to: today });

  const calStart = toInputDate(new Date(calYear, calMonth - 1, 1));
  const calEnd = toInputDate(new Date(calYear, calMonth, 0));
  const listQ = useApiQuery<Attendance[]>('/attendance', {
    from: view === 'calendar' ? calStart : from,
    to: view === 'calendar' ? calEnd : to,
    status: view === 'records' ? status || undefined : undefined,
  });

  // Always scope to the logged-in user's own records (admins receive all users from /attendance)
  const ownOnly = (rows: Attendance[] | undefined) =>
    (rows ?? []).filter((r) => !user || r.user_master_id === user.id || r.employee?.id === user.id);

  const todayRecord = useMemo(() => ownOnly(todayQ.data)[0] ?? null, [todayQ.data, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => ownOnly(listQ.data), [listQ.data, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayEval = todayRecord ? evaluateAttendancePunch(todayRecord.check_in, todayRecord.check_out, policy) : null;
  const total = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;
  const totalOt = rows.reduce((sum, r) => sum + Number(r.overtime_hours || 0), 0);
  const lateCount = rows.filter(
    (r) => (r.status === 'PRESENT' || r.status === 'HALF_DAY') && r.check_in && evaluateAttendancePunch(r.check_in, r.check_out, policy).isLate,
  ).length;

  const canSelfMark = policy.allowSelfCheckIn && !!user;

  const handleCheckIn = () => {
    if (!user) return;
    if (policy.requireSiteOnMuster && !projectId) {
      return;
    }
    const checkIn = nowHHmm();
    const evalPunch = evaluateAttendancePunch(checkIn, null, policy);
    act.mutate({
      method: 'put',
      path: '/attendance',
      body: {
        date: today,
        project_id: projectId ? Number(projectId) : undefined,
        entries: [
          {
            user_master_id: user.id,
            status: evalPunch.suggestedStatus,
            check_in: checkIn,
            check_out: null,
            overtime_hours: 0,
            notes: null,
          },
        ],
      },
      success: `Checked in at ${checkIn}`,
    });
  };

  const handleCheckOut = () => {
    if (!user || !todayRecord) return;
    const checkOut = nowHHmm();
    const evalPunch = evaluateAttendancePunch(todayRecord.check_in, checkOut, policy);
    act.mutate({
      method: 'put',
      path: '/attendance',
      body: {
        date: today,
        project_id: todayRecord.project_id ?? (projectId ? Number(projectId) : undefined),
        entries: [
          {
            user_master_id: user.id,
            status: evalPunch.suggestedStatus,
            check_in: todayRecord.check_in,
            check_out: checkOut,
            overtime_hours: evalPunch.overtimeHours,
            notes: todayRecord.notes ?? null,
          },
        ],
      },
      success: `Checked out at ${checkOut}`,
    });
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
    a.download = `my-attendance-${from}-to-${to}.csv`;
    a.click();
  };

  const offLabels =
    WEEKDAYS.filter((w) => policy.weeklyOffDays.includes(w.value))
      .map((w) => w.short)
      .join(', ') || 'None';

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        subtitle="Personal check-in, daily muster status, monthly calendar and overtime summary."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/attendance/rules"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-secondary hover:text-primary transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Shift: {policy.shiftStart} – {policy.shiftEnd} ({policy.gracePeriodMinutes}m grace)
            </Link>
            <Button variant="outline" icon={Download} onClick={exportCsv} disabled={!rows.length}>
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Today's Self Check-In / Status Card */}
      <Card
        title={`Today · ${fmtDate(today)}`}
        actions={
          todayRecord ? (
            <StatusBadge status={todayRecord.status} />
          ) : (
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground">Not marked yet</span>
          )
        }
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
            <div>
              <p className="text-xs text-muted-foreground">Shift Window</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">
                {policy.shiftStart} – {policy.shiftEnd}
              </p>
              <p className="text-[11px] text-muted-foreground">Off: {offLabels}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check In</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">{todayRecord?.check_in ?? '—'}</p>
              {todayRecord?.check_in && todayEval && (
                <p className={`text-[11px] font-medium ${todayEval.isLate ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {todayEval.isLate ? `Late by ${todayEval.rawLateMinutes}m` : 'On time'}
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check Out</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">{todayRecord?.check_out ?? '—'}</p>
              {todayRecord?.project?.name && <p className="text-[11px] text-muted-foreground truncate">{todayRecord.project.name}</p>}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Worked / OT</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">
                {todayEval?.workedHours ? `${todayEval.workedHours} h` : '—'}
                {Number(todayRecord?.overtime_hours) > 0 && (
                  <span className="ml-1.5 text-xs text-primary">+{Number(todayRecord?.overtime_hours)}h OT</span>
                )}
              </p>
              <p className="text-[11px] text-muted-foreground">Full day ≥ {policy.fullDayHours}h</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!todayRecord && canSelfMark && (
              <Select
                options={projects.options}
                placeholder={policy.requireSiteOnMuster ? 'Select site (required)…' : 'Site (optional)'}
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="min-w-[180px]"
              />
            )}
            {canSelfMark ? (
              <>
                {!todayRecord?.check_in ? (
                  <Button
                    icon={LogIn}
                    loading={act.isPending}
                    disabled={policy.requireSiteOnMuster && !projectId}
                    onClick={handleCheckIn}
                  >
                    Check In
                  </Button>
                ) : !todayRecord.check_out ? (
                  <Button icon={LogOut} variant="success" loading={act.isPending} onClick={handleCheckOut}>
                    Check Out
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 rounded-xl">
                    <Clock className="w-3.5 h-3.5" /> Shift completed
                  </span>
                )}
                <Button variant="outline" onClick={() => setLeaveOpen(true)}>
                  Log Leave / Half Day
                </Button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Self check-in disabled by Attendance Rules</span>
            )}
          </div>
        </div>
        {!marker && canSelfMark && (
          <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            If your role does not allow direct attendance writes on the server, ask your Supervisor or HR to mark your muster.
          </p>
        )}
      </Card>

      {!policy.allowSelfCheckIn && (
        <Callout icon={Info}>
          Self check-in is currently turned off in <Link to="/attendance/rules" className="underline font-semibold">Attendance Rules</Link>. Your daily muster is recorded by your site supervisor or HR.
        </Callout>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STATUS_LABEL.map((s) => (
          <div key={s.value} className={`rounded-xl px-4 py-3 ${CELL[s.value]}`}>
            <p className="text-xs font-semibold">{s.title}</p>
            <p className="text-xl font-bold">{total(s.value)}</p>
          </div>
        ))}
        <div className="rounded-xl px-4 py-3 bg-muted text-foreground">
          <p className="text-xs font-semibold text-muted-foreground">OT / Late</p>
          <p className="text-xl font-bold">
            {totalOt}h <span className="text-xs font-medium text-amber-600">· {lateCount} late</span>
          </p>
        </div>
      </div>

      {/* View Switcher */}
      <Tabs<'records' | 'calendar'>
        tabs={[
          { value: 'records', label: 'Attendance Records' },
          { value: 'calendar', label: 'Monthly Calendar' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'records' ? (
        <div className="space-y-4">
          <FilterBar>
            <input type="date" className="px-3.5 py-2 rounded-xl border border-border bg-card text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
            <span className="text-muted-foreground text-sm">to</span>
            <input type="date" className="px-3.5 py-2 rounded-xl border border-border bg-card text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
            <Select
              options={STATUS_LABEL.map((s) => ({ value: s.value, label: s.title }))}
              placeholder="Any status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
          </FilterBar>

          <DataTable
            rows={rows}
            loading={listQ.isLoading}
            error={listQ.error}
            empty={<Empty title="No attendance records in this period" icon={CalendarCheck} />}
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
        </div>
      ) : (
        <MyMonthlyCalendar
          month={calMonth}
          year={calYear}
          onMonthChange={(m, y) => {
            setCalMonth(m);
            setCalYear(y);
          }}
          rows={rows}
          weeklyOffDays={policy.weeklyOffDays}
          loading={listQ.isLoading}
        />
      )}

      {leaveOpen && user && (
        <LeaveHalfDayModal
          defaultDate={today}
          userId={user.id}
          defaultStatus={todayRecord?.status === 'HALF_DAY' ? 'HALF_DAY' : 'LEAVE'}
          defaultNotes={todayRecord?.notes ?? ''}
          projectId={todayRecord?.project_id ?? (projectId ? Number(projectId) : undefined)}
          onClose={() => setLeaveOpen(false)}
          act={act}
        />
      )}
    </div>
  );
}

function MyMonthlyCalendar({
  month,
  year,
  onMonthChange,
  rows,
  weeklyOffDays,
  loading,
}: {
  month: number;
  year: number;
  onMonthChange: (m: number, y: number) => void;
  rows: Attendance[];
  weeklyOffDays: number[];
  loading: boolean;
}) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const byDay = useMemo(() => {
    const map = new Map<number, Attendance>();
    for (const r of rows) {
      const d = Number(r.date.slice(8, 10));
      if (d) map.set(d, r);
    }
    return map;
  }, [rows]);

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="space-y-4">
      <FilterBar>
        <MonthPicker month={month} year={year} onChange={onMonthChange} />
        <div className="flex flex-wrap gap-2 text-xs ml-auto">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <CalendarIcon className="w-3.5 h-3.5" />
            <List className="w-3.5 h-3.5 hidden" />
            {STATUS_LABEL.map((s) => (
              <span key={s.value} className={`rounded px-2 py-0.5 font-semibold ${CELL[s.value]}`}>
                {SHORT[s.value]} = {s.title}
              </span>
            ))}
          </span>
        </div>
      </FilterBar>

      <Card className="!p-4">
        {loading ? (
          <p className="text-sm text-muted-foreground py-8 text-center">Loading monthly calendar…</p>
        ) : (
          <div className="grid grid-cols-7 gap-2">
            {WEEKDAYS.map((w) => (
              <div
                key={w.value}
                className={`text-center text-xs font-semibold py-1.5 ${
                  weeklyOffDays.includes(w.value) ? 'text-destructive' : 'text-muted-foreground'
                }`}
              >
                {w.short}
              </div>
            ))}
            {cells.map((dayNum, idx) => {
              if (!dayNum) return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-muted/20" />;
              const rec = byDay.get(dayNum);
              const weekday = new Date(year, month - 1, dayNum).getDay();
              const isOff = weeklyOffDays.includes(weekday);
              return (
                <div
                  key={dayNum}
                  className={`h-20 rounded-xl border p-2 flex flex-col justify-between transition-colors ${
                    rec ? 'border-border bg-card' : isOff ? 'border-border/50 bg-muted/40' : 'border-border/60 bg-background'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isOff ? 'text-destructive' : 'text-foreground'}`}>{dayNum}</span>
                    {rec ? (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${CELL[rec.status]}`}>{SHORT[rec.status]}</span>
                    ) : isOff ? (
                      <span className="text-[10px] text-muted-foreground">Off</span>
                    ) : null}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {rec?.check_in ? `${rec.check_in}${rec.check_out ? `–${rec.check_out}` : ''}` : rec ? rec.status.toLowerCase() : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

function LeaveHalfDayModal({
  defaultDate,
  userId,
  defaultStatus,
  defaultNotes,
  projectId,
  onClose,
  act,
}: {
  defaultDate: string;
  userId: number;
  defaultStatus: 'LEAVE' | 'HALF_DAY';
  defaultNotes: string;
  projectId?: number;
  onClose: () => void;
  act: ReturnType<typeof useAction>;
}) {
  const [dateVal, setDateVal] = useState(defaultDate);
  const [status, setStatus] = useState<'LEAVE' | 'HALF_DAY'>(defaultStatus);
  const [notes, setNotes] = useState(defaultNotes);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    act.mutate(
      {
        method: 'put',
        path: '/attendance',
        body: {
          date: dateVal,
          project_id: projectId,
          entries: [
            {
              user_master_id: userId,
              status,
              check_in: null,
              check_out: null,
              overtime_hours: 0,
              notes: notes.trim() || null,
            },
          ],
        },
        success: status === 'LEAVE' ? 'Leave logged' : 'Half day logged',
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      title="Log Leave / Half Day"
      subtitle="Update your attendance status for a day"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="self-leave-form" loading={act.isPending}>
            Submit
          </Button>
        </>
      }
    >
      <form id="self-leave-form" onSubmit={submit} className="space-y-4">
        <Input label="Date" type="date" required value={dateVal} onChange={(e) => setDateVal(e.target.value)} />
        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as 'LEAVE' | 'HALF_DAY')}
          options={[
            { value: 'LEAVE', label: 'Paid Leave' },
            { value: 'HALF_DAY', label: 'Half Day' },
          ]}
        />
        <TextArea label="Reason / Notes" rows={3} placeholder="Optional note for supervisor / HR" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>
    </Modal>
  );
}
