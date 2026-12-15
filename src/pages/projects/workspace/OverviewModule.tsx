import { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  Flag,
  IndianRupee,
  ListChecks,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction } from '@/hooks/use-api';
import { hasRole, isClient, ROLE, SITE_ROLES } from '@/lib/access';
import { date, humanize, money } from '@/lib/format';
import { useWorkspaceList } from '@/lib/project-workspace';
import type { Project, ProjectModuleKey } from '@/lib/types';
import { Button, Card, KeyValue, Metric, Progress, StatCard, StatusBadge } from '@/components/erp/ui';

export function OverviewModule({
  project: p,
  onNavigateModule,
}: {
  project: Project;
  onNavigateModule: (key: ProjectModuleKey) => void;
}) {
  const { user } = useAuth();
  const client = isClient(user);
  const canProgress = hasRole(user, ...SITE_ROLES);
  const [progress, setProgress] = useState<number | null>(null);
  const act = useAction(['/projects']);

  const milestones = useWorkspaceList(p.id, 'milestones').rows;
  const siteUpdates = useWorkspaceList(p.id, 'siteUpdates').rows;
  const snags = useWorkspaceList(p.id, 'snags').rows;
  const safety = useWorkspaceList(p.id, 'safety').rows;
  const expenses = useWorkspaceList(p.id, 'expenses').rows;

  const s = p.summary;
  const members = (p.members ?? []).filter((m) => m.is_active);
  const openTasks =
    (s?.tasks_by_status.ASSIGNED ?? 0) + (s?.tasks_by_status.IN_PROGRESS ?? 0) + (s?.tasks_by_status.REOPENED ?? 0);
  const completedMilestones = milestones.filter((m) => m.status === 'COMPLETED').length;
  const delayedMilestones = milestones.filter((m) => m.status === 'DELAYED').length;
  const openSnags = snags.filter((x) => x.status !== 'CLOSED').length;
  const criticalSnags = snags.filter((x) => x.status !== 'CLOSED' && x.severity === 'CRITICAL').length;
  const openSafety = safety.filter((x) => x.status === 'OPEN').length;
  const approvedSiteExpenses = expenses
    .filter((e) => e.status === 'APPROVED' || e.status === 'REIMBURSED')
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const weightedProgress = milestones.length
    ? Math.round(
        milestones.reduce((sum, m) => sum + (Number(m.weightage) * Number(m.progress)) / 100, 0),
      )
    : null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Contract value"
          value={money(s?.contract_value ?? p.budget)}
          icon={IndianRupee}
          hint={`Budget ${money(p.budget)}`}
          onClick={() => onNavigateModule('boq')}
        />
        <StatCard
          label="Approved extra work"
          value={money(s?.approved_extra_work_value ?? 0)}
          icon={FileSpreadsheet}
          tone="success"
          hint="View BOQ & variations"
          onClick={() => onNavigateModule('boq')}
        />
        {!client ? (
          <StatCard
            label="Open tasks"
            value={openTasks}
            icon={ListChecks}
            tone="info"
            hint={s?.overdue_tasks ? `${s.overdue_tasks} overdue` : 'None overdue'}
            onClick={() => onNavigateModule('tasks')}
          />
        ) : (
          <StatCard
            label="Milestones"
            value={`${completedMilestones}/${milestones.length}`}
            icon={Flag}
            tone="info"
            hint={delayedMilestones ? `${delayedMilestones} delayed` : 'On track'}
            onClick={() => onNavigateModule('milestones')}
          />
        )}
        {!client ? (
          <StatCard
            label="Pending requests"
            value={(s?.pending_material_requests ?? 0) + (s?.open_tool_requests ?? 0)}
            icon={ClipboardList}
            tone="warning"
            hint={`${s?.pending_material_requests ?? 0} material · ${s?.open_tool_requests ?? 0} tool`}
            onClick={() => onNavigateModule('materials')}
          />
        ) : (
          <StatCard
            label="Site updates"
            value={siteUpdates.length}
            icon={CheckSquare}
            tone="warning"
            hint="Daily progress reports"
            onClick={() => onNavigateModule('site-updates')}
          />
        )}
      </div>

      {/* Site Health Strip */}
      <Card title="Project pulse & quick access">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-border">
          <Metric label="Milestones" value={`${completedMilestones} / ${milestones.length}`} tone={delayedMilestones ? 'warning' : 'success'} />
          <Metric label="Site DPR logs" value={siteUpdates.length} />
          <Metric label="Open QA/Snags" value={openSnags} tone={criticalSnags ? 'danger' : openSnags ? 'warning' : 'success'} />
          {!client ? (
            <Metric label="Site petty cash" value={money(approvedSiteExpenses)} />
          ) : (
            <Metric label="Overall progress" value={`${p.progress}%`} tone="success" />
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
          <button
            type="button"
            onClick={() => onNavigateModule('milestones')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-muted/40 text-left transition-colors"
          >
            <Flag className="w-4 h-4 text-primary shrink-0" />
            <div>
              <p className="text-xs font-semibold text-foreground">Milestones</p>
              <p className="text-[11px] text-muted-foreground">{milestones.length} phases tracked</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('site-updates')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-muted/40 text-left transition-colors"
          >
            <CheckSquare className="w-4 h-4 text-primary shrink-0" />
            <div>
              <p className="text-xs font-semibold text-foreground">Site Updates</p>
              <p className="text-[11px] text-muted-foreground">Log daily DPR</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('gallery')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-muted/40 text-left transition-colors"
          >
            <Camera className="w-4 h-4 text-primary shrink-0" />
            <div>
              <p className="text-xs font-semibold text-foreground">Gallery</p>
              <p className="text-[11px] text-muted-foreground">Visual site feed</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('qa-qc')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-muted/40 text-left transition-colors"
          >
            <ClipboardCheck className="w-4 h-4 text-primary shrink-0" />
            <div>
              <p className="text-xs font-semibold text-foreground">QA/QC & Snags</p>
              <p className="text-[11px] text-muted-foreground">{openSnags} open items</p>
            </div>
          </button>
        </div>
        {!client && openSafety > 0 && (
          <div className="mt-4 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {openSafety} open safety item(s) require attention.{' '}
              <button type="button" onClick={() => onNavigateModule('safety')} className="underline font-semibold">
                Open Safety (HSE)
              </button>
            </span>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title="Site details" className="xl:col-span-2">
          <KeyValue
            items={[
              ['Project type', p.project_type ?? '—'],
              ['City', p.city ?? '—'],
              ['Site address', p.site_address ?? '—'],
              ['Built-up area', p.total_sqft ? `${p.total_sqft} sq.ft` : '—'],
              ['Start date', date(p.start_date)],
              ['Expected completion', date(p.expected_end_date)],
              ['Actual completion', date(p.actual_end_date)],
              ['Client phone', p.client?.phone ?? '—'],
            ]}
          />
          {p.description && <p className="text-sm text-muted-foreground mt-4 whitespace-pre-line">{p.description}</p>}

          <div className="mt-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground">Overall physical progress</p>
              {weightedProgress !== null && (
                <span className="text-[11px] text-muted-foreground">
                  Milestone weighted: <b className="text-foreground">{weightedProgress}%</b>
                </span>
              )}
            </div>
            <Progress value={progress ?? p.progress} />
            {canProgress && (
              <div className="flex items-center gap-3 mt-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress ?? p.progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="flex-1 accent-primary"
                />
                <Button
                  size="sm"
                  disabled={progress === null || progress === p.progress}
                  loading={act.isPending}
                  onClick={() =>
                    act.mutate(
                      { method: 'patch', path: `/projects/${p.id}/progress`, body: { progress }, success: 'Progress updated' },
                      { onSuccess: () => setProgress(null) },
                    )
                  }
                >
                  Update progress
                </Button>
              </div>
            )}
          </div>
        </Card>

        <Card
          title={`Active site team (${members.length})`}
          actions={
            !client && (
              <Button size="sm" variant="outline" onClick={() => onNavigateModule('workers')}>
                Manage
              </Button>
            )
          }
        >
          <div className="space-y-3">
            {members.length === 0 && <p className="text-sm text-muted-foreground">No one assigned yet.</p>}
            {members.slice(0, 6).map((m) => (
              <div key={m.id} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                  {m.user_master.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{m.user_master.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {m.project_role || m.user_master.roles.map((r) => r.name).join(', ') || humanize(m.user_master.master_type)}
                  </p>
                </div>
              </div>
            ))}
            {members.length > 6 && (
              <button type="button" onClick={() => onNavigateModule('workers')} className="text-xs text-primary hover:underline">
                View all {members.length} members →
              </button>
            )}
          </div>
        </Card>
      </div>

      {hasRole(user, ROLE.ACCOUNTANT) && s?.financials && (
        <Card
          title="Financial snapshot"
          actions={
            <Button size="sm" variant="outline" onClick={() => onNavigateModule('expenses')}>
              Open Expenses & P&L
            </Button>
          }
        >
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Metric label="Invoiced" value={money(s.financials.invoiced)} />
            <Metric label="Received" value={money(s.financials.received)} tone="success" />
            <Metric label="Purchases" value={money(s.financials.purchases)} />
            <Metric
              label="Cash position"
              value={money(s.financials.received - s.financials.purchases_paid - approvedSiteExpenses)}
              tone={s.financials.received - s.financials.purchases_paid - approvedSiteExpenses >= 0 ? 'success' : 'danger'}
            />
          </div>
        </Card>
      )}

      {!client && (s?.overdue_tasks ?? 0) > 0 && (
        <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-4 py-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {s?.overdue_tasks} task(s) are overdue.{' '}
            <button type="button" onClick={() => onNavigateModule('tasks')} className="underline font-semibold">
              Review Tasks & Schedule
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

export function MilestoneStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}
