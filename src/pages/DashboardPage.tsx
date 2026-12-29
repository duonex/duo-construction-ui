import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FolderKanban,
  IndianRupee,
  ListChecks,
  Package,
  Truck,
  UserCheck,
  Users,
  HardHat,
  CalendarCheck,
  Wallet,
  ShoppingCart,
  ReceiptText,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useApiQuery } from '@/hooks/use-api';
import { can, isAdmin, isClient, roleLabel } from '@/lib/access';
import { QUICK_ACTIONS } from '@/lib/nav';
import { monthName } from '@/components/erp/billing';
import { date, dateTime, humanize, money, qty, relative } from '@/lib/format';
import type { DashboardSummary } from '@/lib/types';
import { Card, Empty, ErrorNote, Progress, SkeletonRows, StatCard, StatusBadge } from '@/components/erp/ui';

const TASK_COLORS: Record<string, string> = {
  ASSIGNED: 'hsl(var(--chart-1))',
  IN_PROGRESS: 'hsl(var(--chart-2))',
  SUBMITTED: 'hsl(var(--chart-3))',
  REOPENED: 'hsl(var(--destructive))',
  COMPLETED: 'hsl(var(--success))',
  CANCELLED: 'hsl(var(--muted-foreground))',
};

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: d, isLoading, error } = useApiQuery<DashboardSummary>('/dashboard/summary');

  if (isLoading)
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 rounded-lg bg-muted animate-pulse" />
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
        <Card>
          <SkeletonRows rows={5} />
        </Card>
      </div>
    );
  if (error || !d) return <ErrorNote error={error} />;

  const admin = isAdmin(user);
  const client = isClient(user);
  const t = d.tasks;
  const openTasks = t ? (t.by_status.ASSIGNED ?? 0) + (t.by_status.IN_PROGRESS ?? 0) + (t.by_status.REOPENED ?? 0) : 0;
  const taskChart = t
    ? ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED', 'COMPLETED'].map((s) => ({ status: s, label: humanize(s), count: t.by_status[s] ?? 0 }))
    : [];
  const approvedQuotes = d.quotations?.find((q) => q.status === 'APPROVED');
  const pendingQuotes = d.quotations?.find((q) => q.status === 'SENT');
  const actions = user ? QUICK_ACTIONS.filter((a) => a.can(user)) : [];
  const acc = d.accounts;
  const att = d.attendance_today;
  const pay = d.payroll;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Welcome back, {user?.name?.split(' ')[0]}</h1>
        <p className="text-muted-foreground text-sm">{roleLabel(user)} · here is what needs attention today</p>
      </div>

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <Link
                key={a.label}
                to={a.path}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:border-primary/50 hover:text-primary hover:shadow-sm transition-all"
              >
                <Icon className="w-4 h-4 text-primary" />
                {a.label}
              </Link>
            );
          })}
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2">
            <Zap className="w-3.5 h-3.5" /> Tip: press <kbd className="font-mono bg-muted border border-border rounded px-1">Ctrl K</kbd> to jump anywhere
          </span>
        </div>
      )}

      {acc && !client && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="To receive from clients"
            value={money(acc.receivable.amount)}
            icon={TrendingUp}
            tone="success"
            hint={acc.receivable_overdue.amount ? `${money(acc.receivable_overdue.amount)} overdue (${acc.receivable_overdue.count})` : `${acc.receivable.count} open invoice(s)`}
            onClick={() => navigate('/invoices')}
          />
          {acc.payable && (
            <StatCard
              label="To pay suppliers"
              value={money(acc.payable.amount)}
              icon={ShoppingCart}
              tone="warning"
              hint={acc.payable_overdue?.amount ? `${money(acc.payable_overdue.amount)} overdue (${acc.payable_overdue.count})` : `${acc.payable.count} open bill(s)`}
              onClick={() => navigate('/purchases')}
            />
          )}
          <StatCard
            label="Invoiced this month"
            value={money(acc.invoiced_this_month)}
            icon={ReceiptText}
            tone="info"
            hint={`${money(acc.received_this_month)} received`}
            onClick={() => navigate('/invoices')}
          />
          {acc.purchases_this_month !== undefined && (
            <StatCard
              label="Purchases this month"
              value={money(acc.purchases_this_month)}
              icon={IndianRupee}
              tone="primary"
              hint={`${money(acc.paid_this_month ?? 0)} paid out`}
              onClick={() => navigate('/purchases')}
            />
          )}
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={client ? 'My projects' : 'Projects'}
          value={d.projects.total}
          icon={FolderKanban}
          hint={`${d.projects.by_status.ACTIVE ?? 0} active · ${d.projects.by_status.PLANNING ?? 0} planning`}
          onClick={() => navigate('/projects')}
        />
        {t && (
          <StatCard
            label={admin ? 'Open site tasks' : 'My open tasks'}
            value={openTasks}
            icon={ListChecks}
            tone="info"
            hint={`${t.due_today} due today`}
            onClick={() => navigate('/tasks')}
          />
        )}
        {t && <StatCard label="Overdue tasks" value={t.overdue} icon={AlertTriangle} tone="warning" hint="Past ETA" onClick={() => navigate('/tasks')} />}
        {t && (
          <StatCard
            label={admin ? 'Reports to review' : 'Awaiting review'}
            value={t.awaiting_review}
            icon={ClipboardCheck}
            tone="success"
            hint={`${t.by_status.COMPLETED ?? 0} completed`}
            onClick={() => navigate('/tasks')}
          />
        )}
        {client && (
          <StatCard
            label="Quotations to review"
            value={pendingQuotes?.count ?? 0}
            icon={FileText}
            tone="warning"
            hint={pendingQuotes ? money(pendingQuotes.value) : undefined}
            onClick={() => navigate('/quotations')}
          />
        )}
        {client && acc && (
          <StatCard
            label="Invoice amount due"
            value={money(acc.receivable.amount)}
            icon={ReceiptText}
            tone={acc.receivable_overdue.amount ? 'warning' : 'success'}
            hint={acc.receivable_overdue.amount ? `${money(acc.receivable_overdue.amount)} overdue` : `${acc.receivable.count} open invoice(s)`}
            onClick={() => navigate('/invoices')}
          />
        )}
        {client && <StatCard label="Approved value" value={money(approvedQuotes?.value ?? 0)} icon={IndianRupee} tone="success" hint={`${approvedQuotes?.count ?? 0} quotations`} />}
      </div>

      {(d.requests || d.inventory) && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {d.requests && (
            <StatCard
              label="Material requests"
              value={d.requests.material_pending_approval + d.requests.material_awaiting_issue}
              icon={ClipboardList}
              hint={`${d.requests.material_pending_approval} to approve · ${d.requests.material_awaiting_issue} to issue`}
              onClick={() => navigate('/material-requests')}
            />
          )}
          {d.requests && (
            <StatCard
              label="Tool requests"
              value={d.requests.tool_pending_approval + d.requests.tool_awaiting_release}
              icon={ArrowLeftRight}
              tone="info"
              hint={`${d.requests.tool_pending_approval} to approve · ${d.requests.tool_awaiting_release} to release · ${d.requests.tool_requests_on_site} on site`}
              onClick={() => navigate('/tool-requests')}
            />
          )}
          {d.inventory && (
            <StatCard label="Low stock materials" value={d.inventory.low_stock_count} icon={Package} tone="warning" hint="At or below minimum level" onClick={() => navigate('/materials')} />
          )}
          {d.inventory && (
            <StatCard
              label="Rented tools"
              value={d.inventory.active_rentals}
              icon={CalendarClock}
              tone="success"
              hint={`${d.inventory.overdue_rentals} overdue · unpaid purchases ${money(d.inventory.unpaid_purchases.amount)}`}
              onClick={() => navigate('/tool-rentals')}
            />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {t && (
          <Card
            title={admin ? 'Upcoming & pending tasks' : 'My tasks'}
            className="xl:col-span-2"
            actions={
              <Link to="/tasks" className="text-xs text-primary hover:underline">
                View all
              </Link>
            }
          >
            {!t.upcoming.length ? (
              <Empty title="No open tasks" hint={admin ? 'Assign a task to a site from Site Tasks.' : 'Nothing assigned to you right now.'} />
            ) : (
              <div className="divide-y divide-border">
                {t.upcoming.map((task) => (
                  <Link key={task.id} to={`/tasks?open=${task.id}`} className="flex items-center gap-4 py-3 hover:bg-muted/30 -mx-2 px-2 rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{task.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {task.project.name}
                        {admin && ` · ${task.assignee.name}`}
                      </p>
                    </div>
                    <div className={`text-xs text-right shrink-0 ${task.is_overdue ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
                      <p>{dateTime(task.eta)}</p>
                      <p>{relative(task.eta)}</p>
                    </div>
                    <div className="w-28 hidden sm:block">
                      <Progress value={task.progress} />
                    </div>
                    <StatusBadge status={task.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        )}

        {t && (
          <Card title="Tasks by status">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={taskChart} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))' }}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.75rem',
                      color: 'hsl(var(--foreground))',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {taskChart.map((e) => (
                      <Cell key={e.status} fill={TASK_COLORS[e.status]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <Card
          title={client ? 'My projects' : 'Recently updated projects'}
          className={t ? '' : 'xl:col-span-2'}
          actions={
            <Link to="/projects" className="text-xs text-primary hover:underline">
              All projects
            </Link>
          }
        >
          {!d.recent_projects.length ? (
            <Empty title="No projects yet" />
          ) : (
            <div className="space-y-4">
              {d.recent_projects.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="block hover:bg-muted/30 -mx-2 px-2 py-1 rounded-lg">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-xs text-muted-foreground mb-1.5">
                    {p.site_name ?? p.code} {p.expected_end_date && `· due ${date(p.expected_end_date)}`}
                  </p>
                  <Progress value={p.progress} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        {d.inventory && (
          <Card
            title="Low stock"
            actions={
              <Link to="/materials" className="text-xs text-primary hover:underline">
                Materials
              </Link>
            }
          >
            {!d.inventory.low_stock.length ? (
              <Empty title="All materials above minimum" />
            ) : (
              <ul className="space-y-3">
                {d.inventory.low_stock.map((m) => (
                  <li key={m.id} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      {m.name}
                    </span>
                    <span className="text-xs">
                      <span className="font-semibold text-destructive">{qty(m.current_stock)}</span>
                      <span className="text-muted-foreground">
                        {' '}
                        / min {qty(m.min_stock)} {m.unit}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {(d.quotations || d.extra_works) && !client && (
          <Card title="Commercial">
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Quotations</p>
                {(d.quotations ?? []).map((q) => (
                  <div key={q.status} className="flex justify-between py-1">
                    <StatusBadge status={q.status} label={`${humanize(q.status)} (${q.count})`} />
                    <span className="font-medium">{money(q.value)}</span>
                  </div>
                ))}
                {!d.quotations?.length && <p className="text-muted-foreground">None</p>}
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Extra works</p>
                {(d.extra_works ?? []).map((e) => (
                  <div key={e.status} className="flex justify-between py-1">
                    <StatusBadge status={e.status} label={`${humanize(e.status)} (${e.count})`} />
                    <span className="font-medium">{money(e.value)}</span>
                  </div>
                ))}
                {!d.extra_works?.length && <p className="text-muted-foreground">None</p>}
              </div>
            </div>
          </Card>
        )}


        {att && (
          <Card
            title="Today’s attendance"
            actions={
              <Link to={can(user, 'attendance', 'MARK_MANUAL_ATTENDANCE') ? '/attendance/company' : '/attendance/my'} className="text-xs text-primary hover:underline">
                {can(user, 'attendance', 'MARK_MANUAL_ATTENDANCE') ? (att.unmarked ? 'Mark now' : 'Open register') : 'My attendance'}
              </Link>
            }
          >
            <div className="flex items-end justify-between mb-2">
              <p className="text-3xl font-bold">
                {att.marked}
                <span className="text-base text-muted-foreground font-medium"> / {att.employees}</span>
              </p>
              <CalendarCheck className="w-8 h-8 text-primary/60" />
            </div>
            <Progress value={att.employees ? Math.round((att.marked / att.employees) * 100) : 0} />
            <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 py-2">
                <p className="text-lg font-bold text-emerald-700">{(att.by_status.PRESENT ?? 0) + (att.by_status.HALF_DAY ?? 0)}</p>
                <p className="text-muted-foreground">On duty</p>
              </div>
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 py-2">
                <p className="text-lg font-bold text-destructive">{att.by_status.ABSENT ?? 0}</p>
                <p className="text-muted-foreground">Absent</p>
              </div>
              <div className="rounded-lg bg-muted py-2">
                <p className="text-lg font-bold">{att.unmarked}</p>
                <p className="text-muted-foreground">Not marked</p>
              </div>
            </div>
          </Card>
        )}

        {pay && (
          <Card
            title={`Payroll · ${monthName(pay.month, pay.year)}`}
            actions={
              <Link to="/payroll" className="text-xs text-primary hover:underline">
                Open payroll
              </Link>
            }
          >
            {!pay.net_total ? (
              <Empty icon={Wallet} title="Not generated yet" hint="Generate payslips from attendance at month end." />
            ) : (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Net payroll</span>
                  <b>{money(pay.net_total)}</b>
                </div>
                {(['DRAFT', 'APPROVED', 'PAID'] as const).map((s) => (
                  <div key={s} className="flex justify-between items-center">
                    <StatusBadge status={s} label={`${humanize(s)} (${pay.by_status[s]?.count ?? 0})`} />
                    <span>{money(pay.by_status[s]?.net ?? 0)}</span>
                  </div>
                ))}
              </div>
            )}
            {pay.advances_outstanding > 0 && (
              <Link to="/advances" className="mt-4 flex justify-between text-xs rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 px-3 py-2 hover:underline">
                <span>Salary advances outstanding</span>
                <b>{money(pay.advances_outstanding)}</b>
              </Link>
            )}
          </Card>
        )}

        {d.masters && (
          <Card title="User masters">
            <div className="grid grid-cols-2 gap-3">
              {[
                { k: 'CLIENT', label: 'Clients', icon: UserCheck, to: '/masters/clients' },
                { k: 'EMPLOYEE', label: 'Employees', icon: Users, to: '/masters/employees' },
                { k: 'SUBCONTRACTOR', label: 'Sub contractors', icon: HardHat, to: '/masters/subcontractors' },
                { k: 'SUPPLIER', label: 'Suppliers', icon: Truck, to: '/masters/suppliers' },
              ].map(({ k, label, icon: Icon, to }) => (
                <Link key={k} to={to} className="rounded-xl bg-muted/50 hover:bg-muted p-3 flex items-center gap-3">
                  <Icon className="w-5 h-5 text-primary" />
                  <div>
                    <p className="text-lg font-bold leading-tight">{d.masters?.[k as keyof typeof d.masters] ?? 0}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
