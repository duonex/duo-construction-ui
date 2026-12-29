import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, Check, PackageCheck, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMaterialOptions, useProjectOptions } from '@/hooks/use-lookups';
import { can, isAdmin } from '@/lib/access';
import { date, dateTime, humanize, qty, toInputDate } from '@/lib/format';
import type { MaterialRequest } from '@/lib/types';
import {
  Button,
  Checkbox,
  Column,
  DataTable,
  FilterBar,
  IconButton,
  Input,
  inputClass,
  KeyValue,
  Modal,
  PageHeader,
  SectionTitle,
  Select,
  Spinner,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

const STATUS = ['PENDING', 'APPROVED', 'ISSUED', 'REJECTED', 'CANCELLED'].map((s) => ({ value: s, label: humanize(s) }));
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((s) => ({ value: s, label: humanize(s) }));

export default function MaterialRequestsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [editing, setEditing] = useState<MaterialRequest | 'new' | null>(null);
  const projects = useProjectOptions();
  const { data, isLoading, error } = useApiQuery<MaterialRequest[]>('/material-requests', { project_id: projectId, status, mine });
  const canRaise = can(user, 'materials_inventory', 'CREATE');

  const cols: Column<MaterialRequest>[] = [
    {
      header: 'Request',
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.items.map((i) => i.material.name).join(', ')}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{r.code}</span> · {r.project.name}
          </p>
        </div>
      ),
    },
    { header: 'Requested by', cell: (r) => <div className="text-xs"><p>{r.requester.name}</p><p className="text-muted-foreground">{date(r.created_at)}</p></div> },
    { header: 'Needed by', cell: (r) => date(r.required_date) },
    { header: 'Priority', cell: (r) => <StatusBadge status={r.priority} /> },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Material Requests"
        subtitle="Site requests materials → admin approves → store issues from stock"
        actions={
          canRaise && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Request materials
            </Button>
          )
        }
      />
      <FilterBar>
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="All sites" options={projects.options} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS} />
        <Checkbox label="My requests" checked={mine} onChange={setMine} />
      </FilterBar>
      <DataTable columns={cols} rows={data} loading={isLoading} error={error} onRowClick={(r) => setParams({ open: String(r.id) })} />
      {openId && <RequestDetail id={Number(openId)} onClose={() => setParams({})} onEdit={(r) => setEditing(r)} />}
      {editing && <RequestForm request={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RequestDetail({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (r: MaterialRequest) => void }) {
  const { user } = useAuth();
  const { data: r, isLoading } = useApiQuery<MaterialRequest>(`/material-requests/${id}`);
  const act = useAction(['/material-requests', '/materials', '/material-transactions', '/projects']);
  const [approved, setApproved] = useState<Record<number, string>>({});
  const [remarks, setRemarks] = useState('');
  const admin = isAdmin(user);
  const canEditReq = can(user, 'materials_inventory', 'EDIT');
  const canApproveReq = can(user, 'materials_inventory', 'APPROVE');
  const canIssueReq = can(user, 'materials_inventory', 'MANAGE_MATERIALS');
  const own = r?.requested_by === user?.id;

  useEffect(() => {
    if (r) setApproved(Object.fromEntries(r.items.map((i) => [i.id, String(i.approved_qty ?? i.requested_qty)])));
  }, [r]);

  const footer = r && (
    <>
      {r.status === 'PENDING' && canEditReq && (own || admin) && (
        <Button variant="outline" icon={Pencil} onClick={() => (onClose(), onEdit(r))}>
          Edit
        </Button>
      )}
      {(r.status === 'PENDING' || r.status === 'APPROVED') && canEditReq && (own || admin) && (
        <Button
          variant="ghost"
          icon={Ban}
          onClick={() => confirmThen('Cancel this request?', () => act.mutate({ method: 'post', path: `/material-requests/${id}/cancel`, success: 'Request cancelled' }))}
        >
          Cancel request
        </Button>
      )}
      {canApproveReq && r.status === 'PENDING' && (
        <>
          <Button
            variant="outline"
            icon={X}
            disabled={!remarks.trim()}
            title={remarks.trim() ? '' : 'Write a reason in remarks first'}
            onClick={() => act.mutate({ method: 'post', path: `/material-requests/${id}/reject`, body: { admin_remarks: remarks }, success: 'Request rejected' })}
          >
            Reject
          </Button>
          <Button
            variant="success"
            icon={Check}
            loading={act.isPending}
            onClick={() =>
              act.mutate({
                method: 'post',
                path: `/material-requests/${id}/approve`,
                body: { admin_remarks: remarks || null, items: r.items.map((i) => ({ id: i.id, approved_qty: Number(approved[i.id] ?? i.requested_qty) })) },
                success: 'Request approved',
              })
            }
          >
            Approve
          </Button>
        </>
      )}
      {canIssueReq && r.status === 'APPROVED' && (
        <Button icon={PackageCheck} loading={act.isPending} onClick={() => act.mutate({ method: 'post', path: `/material-requests/${id}/issue`, success: 'Materials issued — stock updated' })}>
          Issue materials
        </Button>
      )}
    </>
  );

  return (
    <Modal title={r ? `Material request ${r.code}` : 'Material request'} onClose={onClose} size="lg" footer={footer}>
      {isLoading || !r ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="flex gap-2">
            <StatusBadge status={r.status} />
            <StatusBadge status={r.priority} label={`${humanize(r.priority)} priority`} />
          </div>
          <KeyValue
            items={[
              ['Site', <Link to={`/projects/${r.project.id}`} className="text-primary hover:underline">{r.project.name}</Link>],
              ['Requested by', `${r.requester.name} · ${dateTime(r.created_at)}`],
              ['Needed by', date(r.required_date)],
              ['Decided', r.decided_by_name ? `${r.decided_by_name} · ${dateTime(r.decided_at)}` : '—'],
              ['Issued', r.issued_by_name ? `${r.issued_by_name} · ${dateTime(r.issued_at)}` : '—'],
            ]}
          />
          {r.remarks && <p className="text-sm bg-muted/50 rounded-xl p-3 whitespace-pre-line">{r.remarks}</p>}
          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="text-right">Requested</th>
                  <th className="text-right">Approved</th>
                  <th className="text-right">Issued</th>
                  <th className="text-right">In stock</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      {i.material.name}
                      {i.remarks && <p className="text-xs text-muted-foreground">{i.remarks}</p>}
                    </td>
                    <td className="text-right">{qty(i.requested_qty)} {i.material.unit}</td>
                    <td className="text-right">
                      {admin && r.status === 'PENDING' ? (
                        <input
                          type="number"
                          min={0}
                          max={i.requested_qty}
                          step="0.001"
                          className={`${inputClass} !w-28 !py-1.5 text-right`}
                          value={approved[i.id] ?? ''}
                          onChange={(e) => setApproved({ ...approved, [i.id]: e.target.value })}
                        />
                      ) : (
                        `${i.approved_qty != null ? qty(i.approved_qty) : '—'}`
                      )}
                    </td>
                    <td className="text-right">{qty(i.issued_qty)}</td>
                    <td className={`text-right ${Number(i.material.current_stock) < Number(i.approved_qty ?? i.requested_qty) ? 'text-destructive font-semibold' : ''}`}>
                      {qty(i.material.current_stock)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.admin_remarks && (
            <div className="alert-warning text-sm !p-3">
              <p className="text-[11px] font-bold uppercase">Admin remarks</p>
              {r.admin_remarks}
            </div>
          )}
          {admin && r.status === 'PENDING' && <TextArea label="Remarks (required to reject)" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
        </div>
      )}
    </Modal>
  );
}

type Line = { material_id: string; requested_qty: string; remarks: string };

function RequestForm({ request, onClose }: { request: MaterialRequest | null; onClose: () => void }) {
  const projects = useProjectOptions({ openOnly: true });
  const materials = useMaterialOptions();
  const act = useAction(['/material-requests', '/projects']);
  const [f, setF] = useState({
    project_id: request?.project_id?.toString() ?? '',
    required_date: toInputDate(request?.required_date),
    priority: request?.priority ?? 'MEDIUM',
    remarks: request?.remarks ?? '',
  });
  const [lines, setLines] = useState<Line[]>(
    request?.items.map((i) => ({ material_id: String(i.material_id), requested_qty: String(i.requested_qty), remarks: i.remarks ?? '' })) ?? [{ material_id: '', requested_qty: '', remarks: '' }],
  );
  const setLine = (i: number, k: keyof Line, v: string) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const unitOf = (id: string) => materials.rows.find((m) => String(m.id) === id)?.unit ?? '';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      project_id: Number(f.project_id),
      required_date: f.required_date || null,
      remarks: f.remarks || null,
      items: lines.filter((l) => l.material_id).map((l) => ({ material_id: Number(l.material_id), requested_qty: Number(l.requested_qty), remarks: l.remarks || null })),
    };
    act.mutate(
      request ? { method: 'put', path: `/material-requests/${request.id}`, body: { ...body, project_id: undefined }, success: 'Request updated' } : { method: 'post', path: '/material-requests', body, success: 'Request sent for approval' },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      title={request ? `Edit ${request.code}` : 'Request materials'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="mr-form" loading={act.isPending}>
            {request ? 'Save' : 'Send request'}
          </Button>
        </>
      }
    >
      <form id="mr-form" onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label="Site" required disabled={!!request} value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="Select site" options={projects.options} />
          <Input label="Needed by" type="date" value={f.required_date} onChange={(e) => setF({ ...f, required_date: e.target.value })} />
          <Select label="Priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as MaterialRequest['priority'] })} options={PRIORITY} />
        </div>
        <div>
          <SectionTitle>Materials</SectionTitle>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <select className={`${inputClass} col-span-12 sm:col-span-6`} required value={l.material_id} onChange={(e) => setLine(i, 'material_id', e.target.value)}>
                  <option value="">Select material</option>
                  {materials.options.map((o) => (
                    <option key={o.value} value={o.value} disabled={lines.some((x, j) => j !== i && x.material_id === String(o.value))}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <div className="col-span-4 sm:col-span-2 relative">
                  <input className={inputClass} type="number" min="0" step="0.001" required placeholder="Qty" value={l.requested_qty} onChange={(e) => setLine(i, 'requested_qty', e.target.value)} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unitOf(l.material_id)}</span>
                </div>
                <input className={`${inputClass} col-span-7 sm:col-span-3`} placeholder="Note" value={l.remarks} onChange={(e) => setLine(i, 'remarks', e.target.value)} />
                <div className="col-span-1 flex justify-end">
                  <IconButton icon={Trash2} danger title="Remove" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} />
                </div>
              </div>
            ))}
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setLines([...lines, { material_id: '', requested_qty: '', remarks: '' }])}>
              Add material
            </Button>
          </div>
        </div>
        <TextArea label="Remarks" rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
      </form>
    </Modal>
  );
}
