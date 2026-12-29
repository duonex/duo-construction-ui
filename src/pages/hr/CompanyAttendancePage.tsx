import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Lock,
  Save,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useProjectOptions } from '@/hooks/use-lookups';
import { can } from '@/lib/access';
import { api } from '@/lib/api';
import { evaluateAttendancePunch, isDateLocked, useAttendanceRules } from '@/lib/attendance-rules';
import { expandDateRange, leaveTypeLabel, useLeaveRequests, type LeaveRequest } from '@/lib/leave-requests';
import { date as fmtDate, toInputDate } from '@/lib/format';
import type { Attendance, AttendanceMonthly, AttendanceRoster, AttendanceStatus } from '@/lib/types';
import {
  Button,
  Callout,
  Card,
  DataTable,
  Empty,
  FilterBar,
  IconButton,
  inputClass,
  PageHeader,
  SearchBox,
  Segmented,
  Select,
  SkeletonRows,
  StatusBadge,
  Tabs,
} from '@/components/erp/ui';
import { MonthPicker } from '@/components/erp/billing';

const STATUS_OPTS: { value: AttendanceStatus; label: string; className: string; title: string }[] = [
  { value: 'PRESENT', label: 'P', className: 'bg-emerald-600 text-white', title: 'Present' },
  { value: 'HALF_DAY', label: '½', className: 'bg-amber-500 text-white', title: 'Half day' },
  { value: 'ABSENT', label: 'A', className: 'bg-red-600 text-white', title: 'Absent' },
  { value: 'LEAVE', label: 'L', className: 'bg-info text-info-foreground', title: 'Paid leave' },
  { value: 'HOLIDAY', label: 'H', className: 'bg-primary text-primary-foreground', title: 'Holiday / week off' },
];
const CELL: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  HALF_DAY: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  ABSENT: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  LEAVE: 'bg-info/15 text-info dark:bg-info/25',
  HOLIDAY: 'bg-primary/10 text-primary dark:bg-primary/30 dark:text-foreground',
};
const SHORT: Record<AttendanceStatus, string> = { PRESENT: 'P', HALF_DAY: '½', ABSENT: 'A', LEAVE: 'L', HOLIDAY: 'H' };

type Tab = 'daily' | 'monthly' | 'records' | 'leaves';

export default function CompanyAttendancePage() {
  const { user } = useAuth();
  const { policy } = useAttendanceRules();
  const { rows: leaveRequests } = useLeaveRequests();
  const pendingLeaves = leaveRequests.filter((l) => l.status === 'PENDING').length;
  const marker = can(user, 'attendance', 'MARK_MANUAL_ATTENDANCE');
  const canApproveLeave = can(user, 'leaves', 'APPROVE_LEAVE') || can(user, 'leaves', 'APPROVE');
  const [tab, setTab] = useState<Tab>(marker ? 'daily' : 'records');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Attendance"
        subtitle="Daily muster roll for staff and labour, company monthly sheet, attendance records and leave approvals."
        actions={
          <Link
            to="/attendance/rules"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-secondary hover:text-primary transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Rules: {policy.shiftStart}–{policy.shiftEnd} · {policy.gracePeriodMinutes}m grace
          </Link>
        }
      />
      <Tabs<Tab>
        tabs={[
          ...(marker
            ? [
                { value: 'daily' as Tab, label: 'Daily register' },
                { value: 'monthly' as Tab, label: 'Monthly sheet' },
              ]
            : []),
          { value: 'records', label: 'Company records' },
          { value: 'leaves', label: 'Leave requests', count: pendingLeaves || undefined },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'daily' && marker && <DailyRegister />}
      {tab === 'monthly' && marker && <MonthlySheet />}
      {tab === 'records' && <CompanyRecords marker={marker} />}
      {tab === 'leaves' && <LeaveRequestsTab canApproveLeave={canApproveLeave} />}
    </div>
  );
}

/* ───────────── Daily register ───────────── */

type Draft = { status: AttendanceStatus | null; check_in: string; check_out: string; overtime_hours: string; notes: string };
const fromRecord = (a: Attendance | null): Draft => ({
  status: a?.status ?? null,
  check_in: a?.check_in ?? '',
  check_out: a?.check_out ?? '',
  overtime_hours: a && Number(a.overtime_hours) ? String(Number(a.overtime_hours)) : '',
  notes: a?.notes ?? '',
});
const same = (a: Draft, b: Draft) =>
  a.status === b.status &&
  a.check_in === b.check_in &&
  a.check_out === b.check_out &&
  (Number(a.overtime_hours) || 0) === (Number(b.overtime_hours) || 0) &&
  a.notes === b.notes;

function DailyRegister() {
  const { policy } = useAttendanceRules();
  const [day, setDay] = useState(toInputDate(new Date()));
  const [projectId, setProjectId] = useState('');
  const [search, setSearch] = useState('');
  const projects = useProjectOptions({ openOnly: true });
  const roster = useApiQuery<AttendanceRoster>('/attendance/roster', { date: day, project_id: projectId || undefined });
  const act = useAction(['/attendance', '/payroll', '/payslips']);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});

  const saved = useMemo(() => Object.fromEntries((roster.data?.rows ?? []).map((r) => [r.employee.id, fromRecord(r.attendance)])), [roster.data]);
  useEffect(() => setDrafts(saved), [saved]);

  const rows = (roster.data?.rows ?? []).filter((r) => {
    const q = search.trim().toLowerCase();
    return !q || `${r.employee.name} ${r.employee.code ?? ''} ${r.employee.designation ?? ''}`.toLowerCase().includes(q);
  });
  const changed = Object.keys(drafts).filter((id) => drafts[+id]?.status && (!saved[+id] || !same(drafts[+id], saved[+id])));
  const locked = isDateLocked(day, policy.lockAfterDays);
  const canMark = !!roster.data?.can_mark && !locked;
  const today = toInputDate(new Date());
  const isWeeklyOff = policy.weeklyOffDays.includes(new Date(`${day}T00:00:00`).getDay());

  const set = (id: number, patch: Partial<Draft>) =>
    setDrafts((d) => {
      const cur = d[id] ?? fromRecord(null);
      const next = { ...cur, ...patch };
      if ((patch.check_in !== undefined || patch.check_out !== undefined) && next.check_in && next.check_out && policy.overtimeEnabled) {
        const ev = evaluateAttendancePunch(next.check_in, next.check_out, policy);
        if (!cur.overtime_hours || cur.overtime_hours === '0') {
          next.overtime_hours = ev.overtimeHours ? String(ev.overtimeHours) : '';
        }
      }
      return { ...d, [id]: next };
    });

  const markAll = (status: AttendanceStatus, onlyUnmarked: boolean) =>
    setDrafts((d) => {
      const next = { ...d };
      for (const r of rows) if (!onlyUnmarked || !next[r.employee.id]?.status) next[r.employee.id] = { ...(next[r.employee.id] ?? fromRecord(null)), status };
      return next;
    });

  const shift = (n: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() + n);
    setDay(toInputDate(d));
  };

  const counts = STATUS_OPTS.map((s) => ({ ...s, n: Object.values(drafts).filter((d) => d.status === s.value).length }));
  const unmarked = (roster.data?.rows ?? []).filter((r) => !drafts[r.employee.id]?.status).length;

  const save = () => {
    if (policy.requireSiteOnMuster && !projectId) {
      toast.error('Please select a site/project before saving (enforced by Attendance Rules).');
      return;
    }
    act.mutate({
      method: 'put',
      path: '/attendance',
      body: {
        date: day,
        project_id: projectId ? Number(projectId) : undefined,
        entries: changed.map((id) => {
          const d = drafts[+id];
          return {
            user_master_id: +id,
            status: d.status,
            check_in: d.check_in || null,
            check_out: d.check_out || null,
            overtime_hours: Number(d.overtime_hours) || 0,
            notes: d.notes || null,
          };
        }),
      },
      success: `Attendance saved for ${changed.length} ${changed.length === 1 ? 'person' : 'people'}`,
    });
  };

  return (
    <div className="space-y-4">
      <FilterBar>
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          <IconButton icon={ChevronLeft} title="Previous day" onClick={() => shift(-1)} />
          <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="bg-transparent text-sm font-semibold px-1 focus:outline-none" />
          <IconButton icon={ChevronRight} title="Next day" onClick={() => shift(1)} disabled={day >= today} />
          {day !== today && (
            <button type="button" onClick={() => setDay(today)} className="text-xs px-2 py-1 rounded-lg hover:bg-muted text-primary font-medium">
              Today
            </button>
          )}
        </div>
        <Select
          options={projects.options}
          placeholder={policy.requireSiteOnMuster ? 'Select site (required)' : 'All sites'}
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        />
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, code, designation…" />
      </FilterBar>

      <div className="flex flex-wrap items-center gap-2">
        {counts.map((c) => (
          <span key={c.value} className={`text-xs font-semibold rounded-full px-3 py-1 ${CELL[c.value]}`}>
            {c.title}: {c.n}
          </span>
        ))}
        <span className={`text-xs font-semibold rounded-full px-3 py-1 ${unmarked ? 'bg-muted text-foreground ring-1 ring-amber-400' : 'bg-muted text-muted-foreground'}`}>
          Not marked: {unmarked}
        </span>
        {isWeeklyOff && (
          <span className="text-xs font-semibold rounded-full px-3 py-1 bg-primary/10 text-primary">
            Weekly off day
          </span>
        )}
        {canMark && rows.length > 0 && (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" icon={CheckCheck} onClick={() => markAll('PRESENT', true)}>
              Unmarked → Present
            </Button>
            <Button variant="outline" size="sm" onClick={() => markAll('HOLIDAY', false)}>
              Whole day holiday
            </Button>
          </div>
        )}
      </div>

      {locked && (
        <Callout tone="warning" icon={Lock}>
          Attendance for {fmtDate(day)} is locked because it is older than {policy.lockAfterDays} days (configured in Attendance Rules).
        </Callout>
      )}
      {!locked && !roster.data?.can_mark && roster.data && <Callout icon={Info}>You can view this register but not change it.</Callout>}

      <div className="bg-card rounded-xl border border-border/60 overflow-hidden" style={{ boxShadow: 'var(--shadow-card)' }}>
        {roster.isLoading ? (
          <SkeletonRows rows={8} cols={5} />
        ) : !rows.length ? (
          <Empty title="No employees to mark" hint={projectId ? 'Nobody is assigned to this site. Add members on the project page.' : 'Add employees under User Masters → Employees.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Status</th>
                  <th className="w-32">In</th>
                  <th className="w-28">Out</th>
                  <th className="w-24">OT hrs</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ employee: e }) => {
                  const d = drafts[e.id] ?? fromRecord(null);
                  const dirty = d.status && (!saved[e.id] || !same(d, saved[e.id]));
                  const ev = d.check_in ? evaluateAttendancePunch(d.check_in, d.check_out, policy) : null;
                  return (
                    <tr key={e.id} className={dirty ? 'bg-primary/5' : ''}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">{e.name.charAt(0)}</div>
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate">
                              {e.name} {dirty && <span className="text-[10px] text-primary font-semibold ml-1">● unsaved</span>}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {[e.code, e.designation, e.salary_type ? `${e.salary_type.toLowerCase()}ly paid` : null].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        {canMark ? (
                          <Segmented size="sm" options={STATUS_OPTS} value={d.status} onChange={(v) => set(e.id, { status: v })} />
                        ) : (
                          <StatusBadge status={d.status} />
                        )}
                      </td>
                      <td>
                        <input type="time" disabled={!canMark} className={`${inputClass} !py-1.5 !px-2`} value={d.check_in} onChange={(evInput) => set(e.id, { check_in: evInput.target.value })} />
                        {ev?.isLate && (d.status === 'PRESENT' || d.status === 'HALF_DAY') && (
                          <p className="text-[10px] text-amber-600 font-medium mt-0.5">Late {ev.rawLateMinutes}m</p>
                        )}
                      </td>
                      <td>
                        <input type="time" disabled={!canMark} className={`${inputClass} !py-1.5 !px-2`} value={d.check_out} onChange={(evInput) => set(e.id, { check_out: evInput.target.value })} />
                      </td>
                      <td>
                        <input type="number" min="0" max="16" step="0.5" disabled={!canMark} className={`${inputClass} !py-1.5 !px-2 text-right`} value={d.overtime_hours} onChange={(evInput) => set(e.id, { overtime_hours: evInput.target.value })} />
                      </td>
                      <td>
                        <input disabled={!canMark} className={`${inputClass} !py-1.5 !px-2 min-w-[140px]`} value={d.notes} placeholder="—" onChange={(evInput) => set(e.id, { notes: evInput.target.value })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canMark && changed.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-4 lg:-mx-6 px-4 lg:px-6 py-3 bg-card/95 backdrop-blur border-t border-border flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            <b className="text-foreground">{changed.length}</b> unsaved {changed.length === 1 ? 'change' : 'changes'} for {fmtDate(day)}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDrafts(saved)}>
              Discard
            </Button>
            <Button icon={Save} loading={act.isPending} onClick={save}>
              Save attendance
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── Monthly sheet ───────────── */

function MonthlySheet() {
  const { policy } = useAttendanceRules();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [projectId, setProjectId] = useState('');
  const projects = useProjectOptions();
  const q = useApiQuery<AttendanceMonthly>('/attendance/monthly', { month, year, project_id: projectId || undefined });
  const days = q.data?.days_in_month ?? 0;
  const dayNums = Array.from({ length: days }, (_, i) => i + 1);
  const weekday = (d: number) => new Date(year, month - 1, d).getDay();

  const exportCsv = () => {
    if (!q.data) return;
    const head = ['Code', 'Name', ...dayNums.map(String), 'Present', 'Half', 'Absent', 'Leave', 'Holiday', 'OT hrs', 'Unmarked'];
    const lines = q.data.rows.map((r) => [
      r.employee.code ?? '',
      r.employee.name,
      ...dayNums.map((d) => (r.days[d] ? SHORT[r.days[d]] : '')),
      r.totals.PRESENT,
      r.totals.HALF_DAY,
      r.totals.ABSENT,
      r.totals.LEAVE,
      r.totals.HOLIDAY,
      r.totals.overtime_hours,
      r.unmarked,
    ]);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `company-attendance-${year}-${String(month).padStart(2, '0')}.csv`;
    a.click();
  };

  return (
    <div className="space-y-4">
      <FilterBar>
        <MonthPicker
          month={month}
          year={year}
          onChange={(m, y) => {
            setMonth(m);
            setYear(y);
          }}
        />
        <Select options={projects.options} placeholder="All sites" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        <div className="ml-auto">
          <Button variant="outline" icon={Download} onClick={exportCsv} disabled={!q.data?.rows.length}>
            Export CSV
          </Button>
        </div>
      </FilterBar>
      <div className="flex flex-wrap gap-2 text-xs">
        {STATUS_OPTS.map((s) => (
          <span key={s.value} className={`rounded px-2 py-0.5 font-semibold ${CELL[s.value]}`}>
            {s.label} = {s.title}
          </span>
        ))}
      </div>
      <Card className="!p-0 overflow-hidden">
        {q.isLoading ? (
          <SkeletonRows rows={8} cols={8} />
        ) : !q.data?.rows.length ? (
          <Empty title="No employees" />
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs border-collapse w-full">
              <thead>
                <tr className="bg-muted/50">
                  <th className="sticky left-0 bg-muted z-10 text-left px-3 py-2 min-w-[180px] font-semibold">Employee</th>
                  {dayNums.map((d) => (
                    <th key={d} className={`px-0.5 py-2 w-7 text-center font-semibold ${policy.weeklyOffDays.includes(weekday(d)) ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {d}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-center font-semibold" title="Present">P</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Half days">½</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Absent">A</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Leave">L</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Holiday">H</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Overtime hours">OT</th>
                  <th className="px-2 py-2 text-center font-semibold" title="Days not marked">?</th>
                </tr>
              </thead>
              <tbody>
                {q.data.rows.map((r) => (
                  <tr key={r.employee.id} className="border-t border-border hover:bg-muted/30">
                    <td className="sticky left-0 bg-card z-10 px-3 py-1.5">
                      <p className="font-medium text-foreground text-sm truncate">{r.employee.name}</p>
                      <p className="text-muted-foreground">{r.employee.designation ?? r.employee.code}</p>
                    </td>
                    {dayNums.map((d) => {
                      const s = r.days[d];
                      const isOff = policy.weeklyOffDays.includes(weekday(d));
                      return (
                        <td key={d} className="p-0.5 text-center">
                          <span className={`inline-flex w-6 h-6 items-center justify-center rounded font-bold ${s ? CELL[s] : isOff ? 'bg-muted/60 text-muted-foreground/40' : 'text-muted-foreground/30'}`}>
                            {s ? SHORT[s] : '·'}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-2 text-center font-semibold text-emerald-700">{r.totals.PRESENT}</td>
                    <td className="px-2 text-center">{r.totals.HALF_DAY}</td>
                    <td className="px-2 text-center text-destructive">{r.totals.ABSENT}</td>
                    <td className="px-2 text-center">{r.totals.LEAVE}</td>
                    <td className="px-2 text-center">{r.totals.HOLIDAY}</td>
                    <td className="px-2 text-center">{r.totals.overtime_hours}</td>
                    <td className={`px-2 text-center ${r.unmarked ? 'text-amber-600 font-semibold' : 'text-muted-foreground'}`}>{r.unmarked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ───────────── Company records list ───────────── */

function CompanyRecords({ marker }: { marker: boolean }) {
  const { policy } = useAttendanceRules();
  const now = new Date();
  const [from, setFrom] = useState(toInputDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(toInputDate(now));
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const q = useApiQuery<Attendance[]>('/attendance', { from, to, status: status || undefined });

  const rows = (q.data ?? []).filter((r) => {
    const term = search.trim().toLowerCase();
    return !term || `${r.employee?.name ?? ''} ${r.employee?.code ?? ''} ${r.project?.name ?? ''}`.toLowerCase().includes(term);
  });
  const total = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;

  return (
    <div className="space-y-4">
      {!marker && (
        <Callout icon={Info}>
          You have view-only access to attendance records permitted for your role.
        </Callout>
      )}
      <FilterBar>
        <input type="date" className={`${inputClass} !w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-muted-foreground text-sm">to</span>
        <input type="date" className={`${inputClass} !w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
        <Select options={STATUS_OPTS.map((s) => ({ value: s.value, label: s.title }))} placeholder="Any status" value={status} onChange={(e) => setStatus(e.target.value)} />
        <SearchBox value={search} onChange={setSearch} placeholder="Search employee or site…" />
      </FilterBar>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {STATUS_OPTS.map((s) => (
          <div key={s.value} className={`rounded-xl px-4 py-3 ${CELL[s.value]}`}>
            <p className="text-xs font-semibold">{s.title}</p>
            <p className="text-xl font-bold">{total(s.value)}</p>
          </div>
        ))}
      </div>
      <DataTable
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        empty={<Empty title="No attendance in this period" icon={CalendarCheck} />}
        columns={[
          { header: 'Date', cell: (r) => fmtDate(r.date), sort: (r) => r.date },
          { header: 'Employee', cell: (r) => r.employee?.name ?? '—', sort: (r) => r.employee?.name },
          { header: 'Status', cell: (r) => <StatusBadge status={r.status} />, sort: (r) => r.status },
          { header: 'Site', cell: (r) => r.project?.name ?? '—' },
          { header: 'In / Out', cell: (r) => (r.check_in || r.check_out ? `${r.check_in ?? '—'} – ${r.check_out ?? '—'}` : '—') },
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
      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5" /> Showing records you are allowed to see.
      </p>
    </div>
  );
}

/* ───────────── Leave requests approval ───────────── */

function LeaveRequestsTab({ canApproveLeave }: { canApproveLeave: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { rows, updateRequest } = useLeaveRequests();
  const [status, setStatus] = useState('PENDING');
  const [search, setSearch] = useState('');

  const filtered = rows.filter((r) => {
    if (status && r.status !== status) return false;
    const term = search.trim().toLowerCase();
    return !term || `${r.employee_name} ${r.employee_code ?? ''} ${r.reason}`.toLowerCase().includes(term);
  });

  const approve = async (req: LeaveRequest) => {
    updateRequest(req.id, {
      status: 'APPROVED',
      reviewed_by: user?.name ?? 'Admin',
      reviewed_at: new Date().toISOString(),
    });
    const dates = expandDateRange(req.from_date, req.to_date);
    const attStatus: AttendanceStatus = req.leave_type === 'HALF_DAY' ? 'HALF_DAY' : 'LEAVE';
    let synced = 0;
    for (const d of dates) {
      try {
        await api.put('/attendance', {
          date: d,
          entries: [
            {
              user_master_id: req.user_master_id,
              status: attStatus,
              check_in: null,
              check_out: null,
              overtime_hours: 0,
              notes: `${leaveTypeLabel(req.leave_type)}: ${req.reason}`,
            },
          ],
        });
        synced++;
      } catch {
        // Leave request remains approved even if attendance API is offline
      }
    }
    if (synced > 0) {
      qc.invalidateQueries({ queryKey: ['/attendance'] });
      qc.invalidateQueries({ queryKey: ['/dashboard'] });
    }
    toast.success(`Approved ${req.employee_name}'s leave request`);
  };

  const reject = (req: LeaveRequest) => {
    updateRequest(req.id, {
      status: 'REJECTED',
      reviewed_by: user?.name ?? 'Admin',
      reviewed_at: new Date().toISOString(),
      reviewer_note: 'Declined by Admin',
    });
    toast.success(`Rejected ${req.employee_name}'s leave request`);
  };

  return (
    <div className="space-y-4">
      <FilterBar>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          placeholder="All statuses"
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'APPROVED', label: 'Approved' },
            { value: 'REJECTED', label: 'Rejected' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ]}
        />
        <SearchBox value={search} onChange={setSearch} placeholder="Search employee or reason…" />
      </FilterBar>

      <DataTable<LeaveRequest>
        rows={filtered}
        empty={<Empty title="No leave requests matching this filter" icon={CalendarCheck} />}
        columns={[
          {
            header: 'Employee',
            sort: (r) => r.employee_name,
            cell: (r) => (
              <div>
                <p className="font-medium text-foreground">{r.employee_name}</p>
                {r.employee_code && <p className="text-xs font-mono text-muted-foreground">{r.employee_code}</p>}
              </div>
            ),
          },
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
            cell: (r) => (r.from_date === r.to_date ? fmtDate(r.from_date) : `${fmtDate(r.from_date)} – ${fmtDate(r.to_date)}`),
          },
          { header: 'Days', cell: (r) => `${r.days} ${r.days === 1 ? 'day' : 'days'}` },
          { header: 'Reason', cell: (r) => <span className="text-muted-foreground">{r.reason}</span> },
          {
            header: 'Status',
            sort: (r) => r.status,
            cell: (r) => (
              <div>
                <StatusBadge status={r.status} />
                {r.reviewed_by && <p className="text-[11px] text-muted-foreground mt-0.5">by {r.reviewed_by}</p>}
              </div>
            ),
          },
          {
            header: '',
            className: 'text-right',
            cell: (r) =>
              canApproveLeave && r.status === 'PENDING' ? (
                <div className="flex justify-end gap-1">
                  <IconButton icon={Check} title="Approve leave" onClick={() => approve(r)} />
                  <IconButton icon={X} danger title="Reject leave" onClick={() => reject(r)} />
                </div>
              ) : null,
          },
        ]}
      />
    </div>
  );
}
