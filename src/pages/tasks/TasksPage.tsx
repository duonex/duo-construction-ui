import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  ClipboardCheck,
  ListChecks,
  MessageSquare,
  Paperclip,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions, useProjectOptions } from '@/hooks/use-lookups';
import { can, isAdmin } from '@/lib/access';
import { dateTime, humanize, relative, toInputDate, toInputDateTime } from '@/lib/format';
import type { Task, TaskSummary } from '@/lib/types';
import {
  Button,
  Checkbox,
  Column,
  DataTable,
  FilterBar,
  Input,
  KeyValue,
  Modal,
  PageHeader,
  Progress,
  SectionTitle,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen, promptThen } from '@/components/erp/dialogs';

const STATUS = ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED', 'COMPLETED', 'CANCELLED'].map((s) => ({ value: s, label: humanize(s) }));
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((s) => ({ value: s, label: humanize(s) }));
const WORKABLE = ['ASSIGNED', 'IN_PROGRESS', 'REOPENED'];

export default function TasksPage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const canCreateTask = can(user, 'tasks_site_reports', 'CREATE');
  const [params, setParams] = useSearchParams();
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const openId = params.get('open');

  const projects = useProjectOptions();
  const engineers = useMasterOptions('EMPLOYEE', {}, canCreateTask && can(user, 'employees', 'VIEW'));
  const summary = useApiQuery<TaskSummary>('/tasks/summary', { project_id: projectId });
  const { data, isLoading, error } = useApiQuery<Task[]>('/tasks', { project_id: projectId, status, priority, assigned_to: assignee, overdue });

  const open = (id: number | null) => setParams(id ? { open: String(id) } : {});

  const columns: Column<Task>[] = [
    {
      header: 'Task',
      cell: (t) => (
        <div>
          <p className="font-medium text-foreground">{t.title}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{t.code}</span> · {t.project.name}
          </p>
        </div>
      ),
    },
    ...(canCreateTask ? [{ header: 'Assigned to', cell: (t: Task) => t.assignee.name }] : []),
    { header: 'Priority', cell: (t) => <StatusBadge status={t.priority} /> },
    {
      header: 'ETA',
      cell: (t) => (
        <div className={`text-xs ${t.is_overdue ? 'text-destructive font-semibold' : ''}`}>
          <p className="flex items-center gap-1">
            {t.is_overdue && <AlertTriangle className="w-3.5 h-3.5" />}
            {dateTime(t.eta)}
          </p>
          <p className={t.is_overdue ? '' : 'text-muted-foreground'}>
            {t.status === 'COMPLETED'
              ? t.completed_on_time
                ? 'Completed on time'
                : `Late by ${t.delay_hours}h`
              : t.status === 'CANCELLED'
                ? ''
                : relative(t.eta)}
          </p>
        </div>
      ),
    },
    { header: 'Progress', cell: (t) => <Progress value={t.progress} /> },
    { header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
  ];

  const s = summary.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Site Tasks"
        subtitle={canCreateTask ? 'Assign work to each site with an ETA and review what engineers report back' : 'Tasks assigned to you — start, update progress and submit for review'}
        actions={
          canCreateTask && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Assign task
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Open"
          value={(s?.by_status.ASSIGNED ?? 0) + (s?.by_status.IN_PROGRESS ?? 0) + (s?.by_status.REOPENED ?? 0)}
          icon={ListChecks}
          tone="info"
          hint={`${s?.by_status.IN_PROGRESS ?? 0} in progress`}
          onClick={() => setStatus('')}
        />
        <StatCard label="Overdue" value={s?.overdue ?? 0} icon={AlertTriangle} tone="warning" hint="Past ETA, not submitted" onClick={() => setOverdue(true)} />
        <StatCard label="Due today" value={s?.due_today ?? 0} icon={CalendarClock} tone="primary" />
        <StatCard
          label={admin ? 'Awaiting your review' : 'Submitted for review'}
          value={s?.awaiting_review ?? 0}
          icon={ClipboardCheck}
          tone="success"
          hint={`${s?.by_status.COMPLETED ?? 0} completed`}
          onClick={() => setStatus('SUBMITTED')}
        />
      </div>

      <FilterBar>
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="All sites" options={projects.options} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS} />
        <Select value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Any priority" options={PRIORITY} />
        {admin && <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Anyone" options={engineers.options} />}
        <Checkbox label="Overdue only" checked={overdue} onChange={setOverdue} />
      </FilterBar>

      <DataTable columns={columns} rows={data} loading={isLoading} error={error} onRowClick={(t) => open(t.id)} />

      {openId && <TaskDetail id={Number(openId)} onClose={() => open(null)} onEdit={(t) => setEditing(t)} />}
      {editing && <TaskForm task={editing === 'new' ? null : editing} defaultProject={projectId} onClose={() => setEditing(null)} onSaved={(id) => open(id)} />}
    </div>
  );
}

/* ───────────── Detail & actions ───────────── */

function TaskDetail({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (t: Task) => void }) {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const canEditTask = can(user, 'tasks_site_reports', 'EDIT');
  const canDeleteTask = can(user, 'tasks_site_reports', 'DELETE');
  const canApproveTask = can(user, 'tasks_site_reports', 'APPROVE');
  const { data: t, isLoading, error } = useApiQuery<Task>(`/tasks/${id}`);
  const act = useAction(['/tasks', '/projects']);
  const [panel, setPanel] = useState<'progress' | 'submit' | 'reopen' | 'comment' | null>(null);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [eta, setEta] = useState('');

  useEffect(() => {
    if (t) setProgress(t.progress);
  }, [t]);

  const isAssignee = t?.assigned_to === user?.id;
  const canWork = !!t && (isAssignee || admin) && WORKABLE.includes(t.status) && canEditTask;
  const go = (path: string, body: unknown, success: string) =>
    act.mutate(
      { method: 'post', path: `/tasks/${id}/${path}`, body, success },
      {
        onSuccess: () => {
          setPanel(null);
          setText('');
          setLink('');
          setEta('');
        },
      },
    );

  const footer = t && (
    <>
      {canEditTask && (admin || can(user, 'tasks_site_reports', 'CREATE')) && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
        <Button variant="outline" icon={Pencil} onClick={() => (onClose(), onEdit(t))}>
          Edit
        </Button>
      )}
      {canDeleteTask && (
        <Button
          variant="ghost"
          icon={Trash2}
          onClick={() => confirmThen('Delete this task and its history?', () => act.mutate({ method: 'del', path: `/tasks/${id}`, success: 'Task deleted' }, { onSuccess: onClose }))}
        >
          Delete
        </Button>
      )}
      <Button variant="outline" icon={MessageSquare} onClick={() => setPanel('comment')}>
        Comment
      </Button>
      {canWork && (t.status === 'ASSIGNED' || t.status === 'REOPENED') && (
        <Button icon={Play} loading={act.isPending} onClick={() => go('start', {}, 'Task started')}>
          Start
        </Button>
      )}
      {canWork && (
        <>
          <Button variant="outline" onClick={() => setPanel('progress')}>
            Update progress
          </Button>
          <Button variant="success" icon={Send} onClick={() => setPanel('submit')}>
            Submit report
          </Button>
        </>
      )}
      {canApproveTask && (t.status === 'SUBMITTED' || t.status === 'COMPLETED') && (
        <Button variant="outline" icon={RotateCcw} onClick={() => (setEta(toInputDateTime(t.eta)), setPanel('reopen'))}>
          Reopen
        </Button>
      )}
      {canApproveTask && t.status === 'SUBMITTED' && (
        <Button variant="success" icon={ThumbsUp} loading={act.isPending} onClick={() => go('approve', { review_note: text || null }, 'Task approved')}>
          Approve
        </Button>
      )}
      {admin && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
        <Button
          variant="ghost"
          icon={Ban}
          onClick={() =>
            promptThen({ title: 'Cancel this task?', label: 'Reason for cancelling', confirmLabel: 'Cancel task', danger: true }, (note) =>
              go('cancel', { review_note: note || null }, 'Task cancelled'),
            )
          }
        >
          Cancel task
        </Button>
      )}
    </>
  );

  return (
    <Modal title={t?.title ?? 'Task'} subtitle={t && <span className="font-mono">{t.code}</span>} onClose={onClose} size="lg" footer={footer}>
      {isLoading ? (
        <Spinner />
      ) : error || !t ? (
        <p className="text-destructive text-sm">{(error as Error)?.message ?? 'Task not found'}</p>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={t.status} />
            <StatusBadge status={t.priority} label={`${humanize(t.priority)} priority`} />
            {t.is_overdue && <StatusBadge status="OVERDUE" label={`Overdue · due ${relative(t.eta)}`} />}
            {t.status === 'COMPLETED' && <StatusBadge status={t.completed_on_time ? 'ACTIVE' : 'REJECTED'} label={t.completed_on_time ? 'On time' : `Late by ${t.delay_hours}h`} />}
          </div>

          <KeyValue
            items={[
              ['Site', <Link to={`/projects/${t.project.id}`} className="text-primary hover:underline">{t.project.name}</Link>],
              ['Assigned to', `${t.assignee.name}${t.assignee.phone ? ` · ${t.assignee.phone}` : ''}`],
              ['ETA', dateTime(t.eta)],
              ['Assigned by', t.assigner.name],
              ['Started', dateTime(t.started_at)],
              ['Submitted', dateTime(t.submitted_at)],
            ]}
          />
          <Progress value={t.progress} />
          {t.description && <p className="text-sm whitespace-pre-line text-muted-foreground">{t.description}</p>}

          {(t.completion_note || t.review_note) && (
            <div className="grid sm:grid-cols-2 gap-3">
              {t.completion_note && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                  <p className="text-[11px] font-bold uppercase tracking-wide mb-1">Engineer's report</p>
                  <p className="whitespace-pre-line">{t.completion_note}</p>
                </div>
              )}
              {t.review_note && (
                <div className="alert-warning text-sm !p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide mb-1">Admin review</p>
                  <p className="whitespace-pre-line">{t.review_note}</p>
                </div>
              )}
            </div>
          )}

          {panel && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
              {panel === 'progress' && (
                <>
                  <p className="text-sm font-semibold">Progress: {progress}%</p>
                  <input type="range" min={0} max={99} value={Math.min(progress, 99)} onChange={(e) => setProgress(Number(e.target.value))} className="w-full accent-primary" />
                  <TextArea placeholder="What was done? (optional)" value={text} onChange={(e) => setText(e.target.value)} />
                  <Input placeholder="Photo / document link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />
                  <PanelButtons onCancel={() => setPanel(null)} loading={act.isPending} onSave={() => go('progress', { progress, comment: text || null, attachment_url: link || null }, 'Progress updated')} />
                </>
              )}
              {panel === 'submit' && (
                <>
                  <p className="text-sm font-semibold">Report completion to the admin</p>
                  <TextArea placeholder="Describe the completed work (required)" value={text} onChange={(e) => setText(e.target.value)} />
                  <Input placeholder="Photo / document link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />
                  <PanelButtons
                    onCancel={() => setPanel(null)}
                    loading={act.isPending}
                    disabled={!text.trim()}
                    saveLabel="Submit for review"
                    onSave={() => go('submit', { completion_note: text, attachment_url: link || null }, 'Submitted for review')}
                  />
                </>
              )}
              {panel === 'reopen' && (
                <>
                  <p className="text-sm font-semibold">Send back to the engineer</p>
                  <TextArea placeholder="What needs to be fixed? (required)" value={text} onChange={(e) => setText(e.target.value)} />
                  <Input label="New ETA" type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} />
                  <PanelButtons
                    onCancel={() => setPanel(null)}
                    loading={act.isPending}
                    disabled={!text.trim()}
                    saveLabel="Reopen task"
                    onSave={() => go('reopen', { review_note: text, eta: eta ? new Date(eta).toISOString() : undefined }, 'Task reopened')}
                  />
                </>
              )}
              {panel === 'comment' && (
                <>
                  <TextArea placeholder="Write a comment" value={text} onChange={(e) => setText(e.target.value)} />
                  <Input placeholder="Link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />
                  <PanelButtons onCancel={() => setPanel(null)} loading={act.isPending} disabled={!text.trim()} saveLabel="Post" onSave={() => go('comments', { comment: text, attachment_url: link || null }, 'Comment added')} />
                </>
              )}
            </div>
          )}

          <div>
            <SectionTitle>Timeline</SectionTitle>
            <ol className="relative border-l border-border ml-2 space-y-4">
              {[...(t.updates ?? [])].reverse().map((u) => (
                <li key={u.id} className="ml-4">
                  <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-primary" />
                  <p className="text-sm">
                    <span className="font-semibold">{u.user_master.name}</span>{' '}
                    <span className="text-muted-foreground">{humanize(u.action).toLowerCase()}</span>
                    {u.status_to && u.status_from !== u.status_to && (
                      <span className="text-muted-foreground"> → {humanize(u.status_to)}</span>
                    )}
                    {u.progress != null && <span className="text-muted-foreground"> · {u.progress}%</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{dateTime(u.created_at)}</p>
                  {u.comment && <p className="text-sm mt-1 whitespace-pre-line bg-muted/50 rounded-lg px-3 py-2">{u.comment}</p>}
                  {u.attachment_url && (
                    <a href={u.attachment_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1">
                      <Paperclip className="w-3 h-3" /> Attachment
                    </a>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}

function PanelButtons({ onCancel, onSave, loading, disabled, saveLabel = 'Save' }: { onCancel: () => void; onSave: () => void; loading: boolean; disabled?: boolean; saveLabel?: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button size="sm" loading={loading} disabled={disabled} onClick={onSave}>
        {saveLabel}
      </Button>
    </div>
  );
}

/* ───────────── Create / edit (Admin) ───────────── */

function TaskForm({ task, defaultProject, onClose, onSaved }: { task: Task | null; defaultProject: string; onClose: () => void; onSaved: (id: number) => void }) {
  const projects = useProjectOptions({ openOnly: true });
  const employees = useMasterOptions('EMPLOYEE');
  const act = useAction(['/tasks', '/projects']);
  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setHours(18, 0, 0, 0);
  const [f, setF] = useState({
    project_id: task?.project_id?.toString() ?? defaultProject,
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'MEDIUM',
    assigned_to: task?.assigned_to?.toString() ?? '',
    start_date: toInputDate(task?.start_date),
    eta: toInputDateTime(task?.eta ?? tomorrow),
  });

  const assignable = employees.rows.filter((e) => e.can_login);
  const siteFirst = [...assignable].sort((a, b) => Number(b.role_codes.some((r) => r === 'SITE_ENGINEER' || r === 'SUPERVISOR')) - Number(a.role_codes.some((r) => r === 'SITE_ENGINEER' || r === 'SUPERVISOR')));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      project_id: Number(f.project_id),
      assigned_to: Number(f.assigned_to),
      description: f.description || null,
      start_date: f.start_date || null,
      eta: new Date(f.eta).toISOString(),
    };
    act.mutate(
      task ? { method: 'put', path: `/tasks/${task.id}`, body: { ...body, project_id: undefined }, success: 'Task updated' } : { method: 'post', path: '/tasks', body, success: 'Task assigned' },
      { onSuccess: (data) => (onClose(), onSaved(data?.id ?? task?.id)) },
    );
  };

  return (
    <Modal
      title={task ? `Edit ${task.code}` : 'Assign a site task'}
      subtitle={!task && 'The engineer is added to the site team automatically'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="task-form" loading={act.isPending}>
            {task ? 'Save' : 'Assign'}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Select label="Site / project" required disabled={!!task} value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="Select project" options={projects.options} className="col-span-2" />
        <Input label="Task" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Slab shuttering — first floor" className="col-span-2" />
        <TextArea label="Instructions" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="col-span-2" />
        <Select
          label="Assign to"
          required
          value={f.assigned_to}
          onChange={(e) => setF({ ...f, assigned_to: e.target.value })}
          placeholder="Select engineer"
          options={siteFirst.map((m) => ({ value: m.id, label: `${m.name} — ${m.roles.map((r) => r.name).join(', ') || 'Employee'}` }))}
          className="col-span-2"
          hint="Only employees with login access can receive tasks"
        />
        <Select label="Priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Task['priority'] })} options={PRIORITY} />
        <Input label="Start date" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
        <Input label="ETA (due by)" type="datetime-local" required value={f.eta} onChange={(e) => setF({ ...f, eta: e.target.value })} className="col-span-2" />
      </form>
    </Modal>
  );
}

