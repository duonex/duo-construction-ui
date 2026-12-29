import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CheckCheck, CheckCircle2, Clock, IndianRupee, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useProjectOptions } from '@/hooks/use-lookups';
import { can, isAdmin, isClient } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import type { ExtraWork } from '@/lib/types';
import { Button, Column, DataTable, FilterBar, IconButton, Input, Modal, PageHeader, Select, StatCard, StatusBadge, TextArea } from '@/components/erp/ui';
import { confirmThen, promptThen } from '@/components/erp/dialogs';

const STATUS = ['PENDING', 'APPROVED', 'REJECTED', 'COMPLETED'].map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() }));

export default function ExtraWorksPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project_id') ?? '';
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<ExtraWork | 'new' | null>(null);
  const projects = useProjectOptions();
  const { data, isLoading, error } = useApiQuery<ExtraWork[]>('/extra-works', { project_id: projectId, status });
  const act = useAction(['/extra-works', '/projects']);

  const canRaise = isClient(user) || can(user, 'boq_estimation', 'CREATE');
  const canDecide = (w: ExtraWork) =>
    (!isClient(user) && can(user, 'boq_estimation', 'APPROVE')) ||
    (isClient(user) && w.project.client_id === user?.id);
  const canEdit = (w: ExtraWork) =>
    w.status === 'PENDING' &&
    (isAdmin(user) || (w.created_by === user?.id && (isClient(user) || can(user, 'boq_estimation', 'EDIT'))));
  const canDelete = (w: ExtraWork) =>
    w.status === 'PENDING' &&
    (isAdmin(user) || (w.created_by === user?.id && (isClient(user) || can(user, 'boq_estimation', 'DELETE'))));
  const canComplete = !isClient(user) && (can(user, 'tasks_site_reports', 'EDIT') || can(user, 'boq_estimation', 'EDIT'));

  const sum = (s: string) => (data ?? []).filter((w) => w.status === s).reduce((a, w) => a + Number(w.amount), 0);

  const decide = (w: ExtraWork, decision: 'approve' | 'reject') => {
    promptThen(
      decision === 'approve'
        ? { title: `Approve "${w.title}"?`, label: 'Remarks', confirmLabel: 'Approve' }
        : { title: `Reject "${w.title}"?`, label: 'Reason for rejecting', confirmLabel: 'Reject', danger: true },
      (remarks) =>
        act.mutate({ method: 'post', path: `/extra-works/${w.id}/${decision}`, body: { remarks }, success: decision === 'approve' ? 'Extra work approved' : 'Extra work rejected' }),
    );
  };

  const columns: Column<ExtraWork>[] = [
    {
      header: 'Extra work',
      cell: (w) => (
        <div>
          <p className="font-medium text-foreground">{w.title}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{w.code}</span> · {w.project.name}
          </p>
          {w.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{w.description}</p>}
        </div>
      ),
    },
    { header: 'Qty × rate', cell: (w) => <span className="text-xs whitespace-nowrap">{w.quantity} {w.unit} × {money(w.rate)}</span> },
    { header: 'Amount', className: 'text-right', cell: (w) => <span className="font-semibold">{money(w.amount)}</span> },
    {
      header: 'Raised',
      cell: (w) => (
        <div className="text-xs">
          <p>{w.created_by_name ?? '—'}</p>
          <p className="text-muted-foreground">{date(w.requested_on)}</p>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (w) => (
        <div className="space-y-0.5">
          <StatusBadge status={w.status} />
          {w.decided_by_name && <p className="text-[11px] text-muted-foreground">by {w.decided_by_name}</p>}
          {w.remarks && <p className="text-[11px] text-muted-foreground italic line-clamp-2">“{w.remarks}”</p>}
        </div>
      ),
    },
    {
      header: '',
      className: 'text-right whitespace-nowrap',
      cell: (w) => (
        <div className="flex justify-end gap-1">
          {w.status === 'PENDING' && canDecide(w) && (
            <>
              <Button size="sm" variant="success" icon={Check} onClick={() => decide(w, 'approve')}>
                Approve
              </Button>
              <IconButton icon={X} title="Reject" danger onClick={() => decide(w, 'reject')} />
            </>
          )}
          {w.status === 'APPROVED' && canComplete && (
            <Button
              size="sm"
              variant="outline"
              icon={CheckCheck}
              onClick={() => confirmThen('Mark this extra work as completed?', () => act.mutate({ method: 'post', path: `/extra-works/${w.id}/complete`, success: 'Marked completed' }))}
            >
              Complete
            </Button>
          )}
          {(canEdit(w) || canDelete(w)) && (
            <>
              {canEdit(w) && <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(w)} />}
              {canDelete(w) && (
                <IconButton
                  icon={Trash2}
                  title="Delete"
                  danger
                  onClick={() => confirmThen('Delete this extra work request?', () => act.mutate({ method: 'del', path: `/extra-works/${w.id}`, success: 'Deleted' }))}
                />
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Extra Works"
        subtitle="Work beyond the original scope — raised from site, approved by the client or office, then completed"
        actions={
          canRaise && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Raise extra work
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Awaiting approval" value={money(sum('PENDING'))} icon={Clock} tone="warning" />
        <StatCard label="Approved (to do)" value={money(sum('APPROVED'))} icon={IndianRupee} tone="info" />
        <StatCard label="Completed" value={money(sum('COMPLETED'))} icon={CheckCircle2} tone="success" />
      </div>
      <FilterBar>
        <Select
          value={projectId}
          onChange={(e) => setParams(e.target.value ? { project_id: e.target.value } : {})}
          placeholder="All projects"
          options={projects.options}
        />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS} />
      </FilterBar>
      <DataTable columns={columns} rows={data} loading={isLoading} error={error} />
      {editing && <ExtraWorkForm work={editing === 'new' ? null : editing} defaultProject={projectId} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ExtraWorkForm({ work, defaultProject, onClose }: { work: ExtraWork | null; defaultProject: string; onClose: () => void }) {
  const projects = useProjectOptions({ openOnly: true });
  const act = useAction(['/extra-works', '/projects']);
  const [f, setF] = useState({
    project_id: work?.project_id?.toString() ?? defaultProject,
    title: work?.title ?? '',
    description: work?.description ?? '',
    unit: work?.unit ?? '',
    quantity: work?.quantity?.toString() ?? '1',
    rate: work?.rate?.toString() ?? '',
    requested_on: toInputDate(work?.requested_on ?? new Date()),
    remarks: work?.remarks ?? '',
  });
  const amount = (Number(f.quantity) || 0) * (Number(f.rate) || 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      project_id: Number(f.project_id),
      quantity: Number(f.quantity),
      rate: Number(f.rate),
      description: f.description || null,
      unit: f.unit || null,
      remarks: f.remarks || null,
    };
    act.mutate(
      work ? { method: 'put', path: `/extra-works/${work.id}`, body, success: 'Extra work updated' } : { method: 'post', path: '/extra-works', body, success: 'Extra work raised for approval' },
      { onSuccess: onClose },
    );
  };
  return (
    <Modal
      title={work ? `Edit ${work.code}` : 'Raise extra work'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="ew-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="ew-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Select label="Project" required disabled={!!work} value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="Select project" options={projects.options} className="col-span-2" />
        <Input label="Title" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className="col-span-2" />
        <TextArea label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="col-span-2" />
        <Input label="Quantity" type="number" step="0.001" min="0" required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        <Input label="Unit" placeholder="sqft, nos, job…" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        <Input label="Rate (₹)" type="number" step="0.01" min="0" required value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
        <Input label="Requested on" type="date" value={f.requested_on} onChange={(e) => setF({ ...f, requested_on: e.target.value })} />
        <TextArea label="Remarks" rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} className="col-span-2" />
        <p className="col-span-2 text-right text-sm">
          Amount <span className="text-lg font-bold">{money(amount)}</span>
        </p>
      </form>
    </Modal>
  );
}
