import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, Flag, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useApiQuery } from '@/hooks/use-api';
import { hasRole, isAdmin, isClient, ROLE, SITE_ROLES } from '@/lib/access';
import { date, dateTime, money, toInputDate } from '@/lib/format';
import { newWorkspaceId, useWorkspaceList } from '@/lib/project-workspace';
import type { ExtraWork, MilestoneStatus, Project, ProjectMilestone, Quotation, Task } from '@/lib/types';
import {
  Button,
  Callout,
  Card,
  Checkbox,
  Column,
  DataTable,
  Empty,
  IconButton,
  Input,
  Metric,
  Modal,
  Progress,
  Select,
  StatusBadge,
  Tabs,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

/* ───────────── 1. BOQ & Scope ───────────── */

export function BoqScopeModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const [sub, setSub] = useState<'extra' | 'quotations'>('extra');
  const quotesQ = useApiQuery<Quotation[]>('/quotations', undefined, {
    enabled: hasRole(user, ROLE.ACCOUNTANT) || isClient(user),
  });
  const extraQ = useApiQuery<ExtraWork[]>('/extra-works', { project_id: project.id });
  const navigate = useNavigate();

  const projectQuotes = (quotesQ.data ?? []).filter(
    (q) => q.project_id === project.id || q.project?.id === project.id,
  );
  const approvedQuoteValue = projectQuotes
    .filter((q) => q.status === 'APPROVED')
    .reduce((sum, q) => sum + Number(q.total_amount), 0);

  const extraWorks = extraQ.data ?? [];
  const approvedExtraValue = extraWorks
    .filter((w) => w.status === 'APPROVED' || w.status === 'COMPLETED')
    .reduce((sum, w) => sum + Number(w.amount), 0);
  const contractValue = project.summary?.contract_value ?? project.budget + approvedExtraValue;

  const extraCols: Column<ExtraWork>[] = [
    {
      header: 'Variation / Extra work',
      cell: (w) => (
        <div>
          <p className="font-medium text-foreground">{w.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{w.code}</p>
        </div>
      ),
    },
    { header: 'Qty', cell: (w) => `${w.quantity} ${w.unit ?? ''}` },
    { header: 'Rate', className: 'text-right', cell: (w) => money(w.rate) },
    { header: 'Amount', className: 'text-right', cell: (w) => <span className="font-semibold">{money(w.amount)}</span> },
    { header: 'Raised by', cell: (w) => w.created_by_name ?? '—' },
    { header: 'Status', cell: (w) => <StatusBadge status={w.status} /> },
  ];

  const quoteCols: Column<Quotation>[] = [
    {
      header: 'Quotation / BOQ',
      cell: (q) => (
        <div>
          <p className="font-medium text-foreground">{q.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{q.code}</p>
        </div>
      ),
    },
    { header: 'Date', cell: (q) => date(q.quotation_date) },
    { header: 'Total', className: 'text-right', cell: (q) => <span className="font-semibold">{money(q.total_amount)}</span> },
    { header: 'Status', cell: (q) => <StatusBadge status={q.status} /> },
  ];

  const canSeeQuotes = hasRole(user, ROLE.ACCOUNTANT) || isClient(user);

  return (
    <div className="space-y-6">
      <Card title="Contract & scope baseline">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Original budget" value={money(project.budget)} />
          <Metric label="Approved quotation" value={money(project.summary?.approved_quotation_value ?? approvedQuoteValue)} />
          <Metric label="Approved extra work" value={money(project.summary?.approved_extra_work_value ?? approvedExtraValue)} tone="success" />
          <Metric label="Revised contract value" value={money(contractValue)} tone="success" />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'extra' as const, label: 'Extra works & variations', count: extraWorks.length },
            ...(canSeeQuotes ? [{ value: 'quotations' as const, label: 'Linked quotations (BOQ)', count: projectQuotes.length }] : []),
          ]}
          value={sub}
          onChange={setSub}
        />
        <div className="flex gap-2">
          <Link to={`/extra-works?project_id=${project.id}`}>
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Manage in Extra Works
            </Button>
          </Link>
          {canSeeQuotes && (
            <Link to="/quotations">
              <Button size="sm" variant="outline" icon={ExternalLink}>
                Open Quotations
              </Button>
            </Link>
          )}
        </div>
      </div>

      {sub === 'extra' && (
        <DataTable
          columns={extraCols}
          rows={extraWorks}
          loading={extraQ.isLoading}
          error={extraQ.error}
          onRowClick={() => navigate(`/extra-works?project_id=${project.id}`)}
          empty={<Empty title="No extra works raised" hint="Client variations and scope additions appear here from the Extra Works module." />}
        />
      )}

      {sub === 'quotations' && canSeeQuotes && (
        <DataTable
          columns={quoteCols}
          rows={projectQuotes}
          loading={quotesQ.isLoading}
          error={quotesQ.error}
          onRowClick={() => navigate('/quotations')}
          empty={<Empty title="No linked quotations" hint="Approve a quotation and link or convert it to this project to track its BOQ here." />}
        />
      )}
    </div>
  );
}

/* ───────────── 2. Milestones ───────────── */

const MILESTONE_STATUS_OPTS = [
  { value: 'NOT_STARTED', label: 'Not started' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DELAYED', label: 'Delayed' },
];

export function MilestonesModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const canEdit = isAdmin(user) || hasRole(user, ...SITE_ROLES);
  const { rows, add, update, remove } = useWorkspaceList(project.id, 'milestones');
  const tasksQ = useApiQuery<Task[]>('/tasks', { project_id: project.id }, { enabled: !isClient(user) });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectMilestone | null>(null);

  const totalWeightage = rows.reduce((sum, m) => sum + Number(m.weightage), 0);
  const weightedProgress = Math.round(
    rows.reduce((sum, m) => sum + (Number(m.weightage) * Number(m.progress)) / 100, 0),
  );
  const completedCount = rows.filter((m) => m.status === 'COMPLETED').length;

  const cols: Column<ProjectMilestone>[] = [
    {
      header: 'Phase / Milestone',
      sort: (m) => m.phase_code,
      cell: (m) => (
        <div>
          <p className="font-medium text-foreground">{m.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {m.phase_code}
            {m.billing_linked ? ' · Billing gate' : ''}
          </p>
        </div>
      ),
    },
    { header: 'Planned window', cell: (m) => `${date(m.planned_start)} → ${date(m.planned_end)}` },
    { header: 'Weightage', className: 'text-right', sort: (m) => m.weightage, cell: (m) => `${m.weightage}%` },
    { header: 'Progress', sort: (m) => m.progress, cell: (m) => <Progress value={m.progress} /> },
    { header: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
    ...(canEdit
      ? [
          {
            header: '',
            className: 'text-right w-28',
            cell: (m: ProjectMilestone) => (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {m.status !== 'COMPLETED' && (
                  <IconButton
                    icon={CheckCircle2}
                    title="Mark completed"
                    onClick={() =>
                      update(m.id, {
                        status: 'COMPLETED',
                        progress: 100,
                        actual_end: toInputDate(new Date()),
                      })
                    }
                  />
                )}
                <IconButton
                  icon={Trash2}
                  title="Delete milestone"
                  danger
                  onClick={() => confirmThen(`Delete milestone "${m.title}"?`, () => remove(m.id))}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Milestones & schedule gates"
        actions={
          canEdit && (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              Add milestone
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total phases" value={rows.length} />
          <Metric label="Completed" value={`${completedCount} / ${rows.length}`} tone="success" />
          <Metric label="Allocated weightage" value={`${totalWeightage}%`} tone={totalWeightage === 100 ? 'success' : 'warning'} />
          <Metric label="Weighted completion" value={`${weightedProgress}%`} />
        </div>
      </Card>

      {totalWeightage > 0 && totalWeightage !== 100 && (
        <Callout tone="warning" icon={AlertTriangle}>
          Total milestone weightage is <b>{totalWeightage}%</b>. Adjust phase weightages to sum to 100% for accurate S-curve tracking.
        </Callout>
      )}

      <DataTable
        columns={cols}
        rows={rows}
        onRowClick={
          canEdit
            ? (m) => {
                setEditing(m);
                setModalOpen(true);
              }
            : undefined
        }
        empty={
          <Empty
            icon={Flag}
            title="No milestones planned yet"
            hint="Break the project into construction phases (Excavation, Foundation, Plinth, Slabs, MEP, Finishing, Handover)."
            action={
              canEdit && (
                <Button
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setEditing(null);
                    setModalOpen(true);
                  }}
                >
                  Create first milestone
                </Button>
              )
            }
          />
        }
      />

      {!isClient(user) && (tasksQ.data?.length ?? 0) > 0 && (
        <p className="text-xs text-muted-foreground">
          {tasksQ.data?.length} active site task(s) are tracked under <b>Tasks & Schedule</b>.
        </p>
      )}

      {modalOpen && (
        <MilestoneModal
          projectId={project.id}
          initial={editing}
          nextIndex={rows.length + 1}
          onClose={() => setModalOpen(false)}
          onSave={(item) => {
            if (editing) update(editing.id, item);
            else add(item);
            setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function MilestoneModal({
  projectId,
  initial,
  nextIndex,
  onClose,
  onSave,
}: {
  projectId: number;
  initial: ProjectMilestone | null;
  nextIndex: number;
  onClose: () => void;
  onSave: (item: ProjectMilestone) => void;
}) {
  const [phaseCode, setPhaseCode] = useState(initial?.phase_code ?? `MS-${String(nextIndex).padStart(2, '0')}`);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [plannedStart, setPlannedStart] = useState(initial?.planned_start ?? toInputDate(new Date()));
  const [plannedEnd, setPlannedEnd] = useState(initial?.planned_end ?? toInputDate(new Date()));
  const [weightage, setWeightage] = useState(String(initial?.weightage ?? 10));
  const [progress, setProgress] = useState(String(initial?.progress ?? 0));
  const [status, setStatus] = useState<MilestoneStatus>(initial?.status ?? 'NOT_STARTED');
  const [billingLinked, setBillingLinked] = useState(initial?.billing_linked ?? false);
  const [notes, setNotes] = useState(initial?.notes ?? '');

  return (
    <Modal
      title={initial ? 'Edit milestone' : 'New milestone'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim()}
            onClick={() =>
              onSave({
                id: initial?.id ?? newWorkspaceId('ms'),
                project_id: projectId,
                phase_code: phaseCode.trim() || `MS-${nextIndex}`,
                title: title.trim(),
                planned_start: plannedStart,
                planned_end: plannedEnd,
                actual_end: status === 'COMPLETED' ? initial?.actual_end ?? toInputDate(new Date()) : undefined,
                weightage: Math.max(0, Math.min(100, Number(weightage) || 0)),
                progress: status === 'COMPLETED' ? 100 : Math.max(0, Math.min(100, Number(progress) || 0)),
                status,
                billing_linked: billingLinked,
                notes: notes.trim() || undefined,
              })
            }
          >
            Save milestone
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Input label="Phase code" value={phaseCode} onChange={(e) => setPhaseCode(e.target.value)} />
          <Input className="col-span-2" label="Milestone title" placeholder="e.g. Ground Floor Slab Casting" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Planned start" type="date" value={plannedStart} onChange={(e) => setPlannedStart(e.target.value)} />
          <Input label="Planned end" type="date" value={plannedEnd} onChange={(e) => setPlannedEnd(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Input label="Weightage (%)" type="number" min={0} max={100} value={weightage} onChange={(e) => setWeightage(e.target.value)} />
          <Input label="Progress (%)" type="number" min={0} max={100} value={progress} onChange={(e) => setProgress(e.target.value)} />
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as MilestoneStatus)} options={MILESTONE_STATUS_OPTS} />
        </div>
        <Checkbox label="Billing milestone (triggers client RA invoice on completion)" checked={billingLinked} onChange={setBillingLinked} />
        <TextArea label="Notes / deliverables" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}

/* ───────────── 3. Tasks & Schedule ───────────── */

export function TasksModule({ project }: { project: Project }) {
  const navigate = useNavigate();
  const q = useApiQuery<Task[]>('/tasks', { project_id: project.id });
  const rows = q.data ?? [];
  const overdue = rows.filter((t) => t.is_overdue).length;
  const inProgress = rows.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED').length;
  const awaiting = rows.filter((t) => t.status === 'SUBMITTED').length;
  const completed = rows.filter((t) => t.status === 'COMPLETED').length;

  const cols: Column<Task>[] = [
    {
      header: 'Task',
      cell: (t) => (
        <div>
          <p className="font-medium text-foreground">{t.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{t.code}</p>
        </div>
      ),
    },
    { header: 'Assignee', cell: (t) => t.assignee.name },
    { header: 'Priority', cell: (t) => <StatusBadge status={t.priority} /> },
    {
      header: 'ETA',
      cell: (t) => (
        <span className={t.is_overdue ? 'text-destructive font-medium inline-flex items-center gap-1' : ''}>
          {t.is_overdue && <AlertTriangle className="w-3.5 h-3.5" />}
          {dateTime(t.eta)}
        </span>
      ),
    },
    { header: 'Progress', cell: (t) => <Progress value={t.progress} /> },
    { header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Site tasks & execution schedule"
        actions={
          <Link to="/tasks">
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Open Site Tasks
            </Button>
          </Link>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total tasks" value={rows.length} />
          <Metric label="Active / assigned" value={inProgress} />
          <Metric label="Awaiting review" value={awaiting} tone={awaiting ? 'warning' : 'muted'} />
          <Metric label="Overdue / completed" value={`${overdue} overdue · ${completed} done`} tone={overdue ? 'danger' : 'success'} />
        </div>
      </Card>

      <DataTable
        columns={cols}
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        onRowClick={(t) => navigate(`/tasks?open=${t.id}`)}
        empty={<Empty icon={ListChecks} title="No tasks assigned to this site" hint="Create and assign site tasks from the Site Tasks module." />}
      />
    </div>
  );
}
