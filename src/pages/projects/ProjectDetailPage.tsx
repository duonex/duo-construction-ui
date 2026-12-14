import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ClipboardList, IndianRupee, ListChecks, Pencil, Trash2, UserMinus, UserPlus, Wrench } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { hasRole, isAdmin, isClient, ROLE, SITE_ROLES } from '@/lib/access';
import { date, dateTime, humanize, money, toInputDate } from '@/lib/format';
import type { ExtraWork, MaterialRequest, Project, Task, ToolRequest } from '@/lib/types';
import {
  Button,
  Card,
  Column,
  DataTable,
  ErrorNote,
  IconButton,
  Input,
  KeyValue,
  Modal,
  Progress,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/erp/ui';
import { ProjectForm } from './ProjectForm';
import { confirmThen } from '@/components/erp/dialogs';

type Tab = 'tasks' | 'extra' | 'materials' | 'tools';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const admin = isAdmin(user);
  const client = isClient(user);
  const { data: p, isLoading, error } = useApiQuery<Project>(`/projects/${id}`);
  const [editing, setEditing] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>(client ? 'extra' : 'tasks');
  const act = useAction(['/projects']);

  if (isLoading) return <Spinner />;
  if (error || !p) return <ErrorNote error={error ?? new Error('Project not found')} />;

  const s = p.summary;
  const members = p.members ?? [];
  const canProgress = hasRole(user, ...SITE_ROLES);
  const openTasks = (s?.tasks_by_status.ASSIGNED ?? 0) + (s?.tasks_by_status.IN_PROGRESS ?? 0) + (s?.tasks_by_status.REOPENED ?? 0);

  const tabs: { value: Tab; label: string }[] = [
    ...(!client ? [{ value: 'tasks' as Tab, label: 'Tasks' }] : []),
    { value: 'extra', label: 'Extra works' },
    ...(!client ? [{ value: 'materials' as Tab, label: 'Material requests' }, { value: 'tools' as Tab, label: 'Tool requests' }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-start">
        <div>
          <Link to="/projects" className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> All projects
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-foreground">{p.name}</h1>
            <StatusBadge status={p.status} />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            <span className="font-mono">{p.code}</span> · {p.client?.name ?? 'No client'} {p.site_name && `· ${p.site_name}`}
          </p>
        </div>
        {admin && (
          <div className="flex gap-2">
            <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              variant="outline"
              icon={Trash2}
              onClick={() =>
                confirmThen('Delete this project? Only projects without tasks, requests or extra works can be deleted.', () => act.mutate({ method: 'del', path: `/projects/${p.id}`, success: 'Project deleted' }, { onSuccess: () => navigate('/projects') }))
              }
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Contract value" value={money(s?.contract_value ?? p.budget)} icon={IndianRupee} hint={`Budget ${money(p.budget)}`} />
        <StatCard label="Approved extra work" value={money(s?.approved_extra_work_value ?? 0)} icon={IndianRupee} tone="success" />
        {!client && <StatCard label="Open tasks" value={openTasks} icon={ListChecks} tone="info" hint={s?.overdue_tasks ? `${s.overdue_tasks} overdue` : 'None overdue'} />}
        {!client && (
          <StatCard
            label="Pending requests"
            value={(s?.pending_material_requests ?? 0) + (s?.open_tool_requests ?? 0)}
            icon={ClipboardList}
            tone="warning"
            hint={`${s?.pending_material_requests ?? 0} material · ${s?.open_tool_requests ?? 0} tool`}
          />
        )}
      </div>

      {s?.financials && hasRole(user, ROLE.ACCOUNTANT) && <Financials s={s} />}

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
            <p className="text-xs text-muted-foreground mb-2">Overall progress</p>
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
          title={`Site team (${members.filter((m) => m.is_active).length})`}
          actions={
            admin && (
              <Button size="sm" variant="outline" icon={UserPlus} onClick={() => setAddingMember(true)}>
                Add
              </Button>
            )
          }
        >
          <div className="space-y-3">
            {members.length === 0 && <p className="text-sm text-muted-foreground">No one assigned yet.</p>}
            {members.map((m) => (
              <div key={m.id} className={`flex items-center gap-3 ${m.is_active ? '' : 'opacity-50'}`}>
                <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0">
                  {m.user_master.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{m.user_master.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {m.project_role || m.user_master.roles.map((r) => r.name).join(', ') || humanize(m.user_master.master_type)}
                    {!m.is_active && ` · released ${date(m.released_date)}`}
                  </p>
                </div>
                {admin && m.is_active && (
                  <IconButton
                    icon={UserMinus}
                    title="Release from site"
                    danger
                    onClick={() =>
                      confirmThen(`Release ${m.user_master.name} from this site?`, () => act.mutate({ method: 'del', path: `/projects/${p.id}/members/${m.id}`, success: 'Released from site' }))
                    }
                  />
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Tabs<Tab> tabs={tabs} value={tab} onChange={setTab} />
        {tab === 'tasks' && <ProjectTasks projectId={p.id} />}
        {tab === 'extra' && <ProjectExtraWorks projectId={p.id} />}
        {tab === 'materials' && <ProjectMaterialRequests projectId={p.id} />}
        {tab === 'tools' && <ProjectToolRequests projectId={p.id} />}
      </div>

      {editing && <ProjectForm project={p} onClose={() => setEditing(false)} />}
      {addingMember && <AddMember projectId={p.id} onClose={() => setAddingMember(false)} />}
    </div>
  );
}

function AddMember({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const employees = useMasterOptions('EMPLOYEE');
  const subs = useMasterOptions('SUBCONTRACTOR');
  const act = useAction(['/projects', '/user-masters']);
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('');
  const [assigned, setAssigned] = useState(toInputDate(new Date()));
  return (
    <Modal
      title="Add to site team"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!userId}
            loading={act.isPending}
            onClick={() =>
              act.mutate(
                {
                  method: 'post',
                  path: `/projects/${projectId}/members`,
                  body: { user_master_id: Number(userId), project_role: role || null, assigned_date: assigned },
                  success: 'Added to site',
                },
                { onSuccess: onClose },
              )
            }
          >
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label="Person"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          placeholder="Select employee or sub contractor"
          options={[
            ...employees.rows.map((m) => ({ value: m.id, label: `${m.name} — ${m.roles.map((r) => r.name).join(', ') || m.designation || 'Employee'}` })),
            ...subs.rows.map((m) => ({ value: m.id, label: `${m.name} — Sub contractor${m.trade ? ` (${m.trade})` : ''}` })),
          ]}
        />
        <Input label="Role on this site" placeholder="e.g. Site Engineer, Electrical works" value={role} onChange={(e) => setRole(e.target.value)} />
        <Input label="Assigned from" type="date" value={assigned} onChange={(e) => setAssigned(e.target.value)} />
      </div>
    </Modal>
  );
}

/* Per-project lists (each links to its module page for actions) */

function ProjectTasks({ projectId }: { projectId: number }) {
  const navigate = useNavigate();
  const q = useApiQuery<Task[]>('/tasks', { project_id: projectId });
  const cols: Column<Task>[] = [
    { header: 'Task', cell: (t) => <TitleCell code={t.code} title={t.title} /> },
    { header: 'Assignee', cell: (t) => t.assignee.name },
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
  return <DataTable columns={cols} rows={q.data} loading={q.isLoading} error={q.error} onRowClick={(t) => navigate(`/tasks?open=${t.id}`)} />;
}

function ProjectExtraWorks({ projectId }: { projectId: number }) {
  const navigate = useNavigate();
  const q = useApiQuery<ExtraWork[]>('/extra-works', { project_id: projectId });
  const cols: Column<ExtraWork>[] = [
    { header: 'Extra work', cell: (w) => <TitleCell code={w.code} title={w.title} /> },
    { header: 'Qty', cell: (w) => `${w.quantity} ${w.unit ?? ''}` },
    { header: 'Amount', cell: (w) => money(w.amount) },
    { header: 'Raised by', cell: (w) => w.created_by_name ?? '—' },
    { header: 'Status', cell: (w) => <StatusBadge status={w.status} /> },
  ];
  return <DataTable columns={cols} rows={q.data} loading={q.isLoading} error={q.error} onRowClick={() => navigate(`/extra-works?project_id=${projectId}`)} />;
}

function ProjectMaterialRequests({ projectId }: { projectId: number }) {
  const navigate = useNavigate();
  const q = useApiQuery<MaterialRequest[]>('/material-requests', { project_id: projectId });
  const cols: Column<MaterialRequest>[] = [
    { header: 'Request', cell: (r) => <TitleCell code={r.code} title={r.items.map((i) => i.material.name).join(', ')} /> },
    { header: 'Requested by', cell: (r) => r.requester.name },
    { header: 'Needed by', cell: (r) => date(r.required_date) },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];
  return <DataTable columns={cols} rows={q.data} loading={q.isLoading} error={q.error} onRowClick={(r) => navigate(`/material-requests?open=${r.id}`)} />;
}

function ProjectToolRequests({ projectId }: { projectId: number }) {
  const navigate = useNavigate();
  const q = useApiQuery<ToolRequest[]>('/tool-requests', { project_id: projectId });
  const cols: Column<ToolRequest>[] = [
    {
      header: 'Request',
      cell: (r) => <TitleCell code={r.code} title={r.items.map((i) => `${i.tool.name} × ${i.approved_qty ?? i.requested_qty}`).join(', ')} />,
    },
    { header: 'Requested by', cell: (r) => r.requester.name },
    { header: 'Return by', cell: (r) => <span className={r.is_overdue ? 'text-destructive font-medium' : ''}>{date(r.expected_return_date)}</span> },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];
  return (
    <DataTable
      columns={cols}
      rows={q.data}
      loading={q.isLoading}
      error={q.error}
      onRowClick={(r) => navigate(`/tool-requests?open=${r.id}`)}
      empty={
        <div className="text-center py-10 text-sm text-muted-foreground">
          <Wrench className="w-8 h-8 mx-auto mb-2 opacity-40" />
          No tool requests for this site
        </div>
      }
    />
  );
}

function TitleCell({ code, title }: { code: string | null; title: string }) {
  return (
    <div>
      <p className="font-medium text-foreground">{title}</p>
      <p className="text-[11px] font-mono text-muted-foreground">{code}</p>
    </div>
  );
}

/** Money in and out for the site (accounts only). */
function Financials({ s }: { s: NonNullable<Project['summary']> }) {
  const f = s.financials!;
  const contract = s.contract_value || 0;
  const billedPct = contract ? Math.min(100, Math.round((f.invoiced / contract) * 100)) : 0;
  const outstanding = f.invoiced - f.received;
  const spend = f.purchases;
  const margin = f.received - f.purchases_paid;
  const Row = ({ label, value, tone }: { label: string; value: number; tone?: string }) => (
    <div className="flex justify-between text-sm py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className={`tabular-nums font-medium ${tone ?? ''}`}>{money(value)}</span>
    </div>
  );
  return (
    <Card
      title="Financials"
      actions={
        <div className="flex gap-3 text-xs">
          <Link to="/invoices" className="text-primary hover:underline">
            Invoices
          </Link>
          <Link to="/purchases" className="text-primary hover:underline">
            Purchases
          </Link>
        </div>
      }
    >
      <div className="grid md:grid-cols-3 gap-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Billing</p>
          <Row label="Contract value" value={contract} />
          <Row label="Invoiced" value={f.invoiced} />
          <div className="my-2">
            <Progress value={billedPct} />
            <p className="text-[11px] text-muted-foreground mt-1">{billedPct}% of contract billed</p>
          </div>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Collections</p>
          <Row label="Received from client" value={f.received} tone="text-emerald-600" />
          <Row label="Outstanding" value={outstanding} tone={outstanding > 0 ? 'text-destructive' : ''} />
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Costs</p>
          <Row label="Purchases for site" value={spend} />
          <Row label="Paid to suppliers" value={f.purchases_paid} />
          <Row label="Materials issued (value)" value={f.materials_issued} />
          <div className="border-t border-border mt-1 pt-1">
            <Row label="Cash position (received − paid)" value={margin} tone={margin >= 0 ? 'text-emerald-600' : 'text-destructive'} />
          </div>
        </div>
      </div>
    </Card>
  );
}
