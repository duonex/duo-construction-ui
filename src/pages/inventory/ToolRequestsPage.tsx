import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Ban, Check, PackageCheck, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useProjectOptions, useToolOptions } from '@/hooks/use-lookups';
import { can, isAdmin } from '@/lib/access';
import { date, dateTime, humanize, toInputDate } from '@/lib/format';
import type { ToolRequest } from '@/lib/types';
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

const STATUS = ['PENDING', 'APPROVED', 'ISSUED', 'PARTIALLY_RETURNED', 'RETURNED', 'REJECTED', 'CANCELLED'].map((s) => ({ value: s, label: humanize(s) }));

export default function ToolRequestsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [editing, setEditing] = useState<ToolRequest | 'new' | null>(null);
  const projects = useProjectOptions();
  const { data, isLoading, error } = useApiQuery<ToolRequest[]>('/tool-requests', { project_id: projectId, status, mine, overdue });
  const canRaise = can(user, 'materials_inventory', 'CREATE');

  const cols: Column<ToolRequest>[] = [
    {
      header: 'Request',
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.items.map((i) => `${i.tool.name} × ${i.approved_qty ?? i.requested_qty}`).join(', ')}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{r.code}</span> · {r.project.name}
          </p>
        </div>
      ),
    },
    { header: 'Requested by', cell: (r) => <div className="text-xs"><p>{r.requester.name}</p><p className="text-muted-foreground">{date(r.created_at)}</p></div> },
    { header: 'Needed', cell: (r) => date(r.required_date) },
    {
      header: 'Return by',
      cell: (r) => (
        <span className={r.is_overdue ? 'text-destructive font-semibold inline-flex items-center gap-1' : ''}>
          {r.is_overdue && <AlertTriangle className="w-3.5 h-3.5" />}
          {date(r.expected_return_date)}
        </span>
      ),
    },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tool Requests"
        subtitle="Site requests tools → admin approves → store releases them → site returns them"
        actions={
          canRaise && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Request tools
            </Button>
          )
        }
      />
      <FilterBar>
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="All sites" options={projects.options} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS} />
        <Checkbox label="My requests" checked={mine} onChange={setMine} />
        <Checkbox label="Overdue returns" checked={overdue} onChange={setOverdue} />
      </FilterBar>
      <DataTable columns={cols} rows={data} loading={isLoading} error={error} onRowClick={(r) => setParams({ open: String(r.id) })} />
      {openId && <ToolRequestDetail id={Number(openId)} onClose={() => setParams({})} onEdit={(r) => setEditing(r)} />}
      {editing && <ToolRequestForm request={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ToolRequestDetail({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (r: ToolRequest) => void }) {
  const { user } = useAuth();
  const { data: r, isLoading } = useApiQuery<ToolRequest>(`/tool-requests/${id}`);
  const act = useAction(['/tool-requests', '/tools', '/projects']);
  const [qtys, setQtys] = useState<Record<number, string>>({});
  const [remarks, setRemarks] = useState('');
  const admin = isAdmin(user);
  const canEditReq = can(user, 'materials_inventory', 'EDIT');
  const canApproveReq = can(user, 'materials_inventory', 'APPROVE');
  const canIssueReq = can(user, 'materials_inventory', 'MANAGE_MATERIALS');
  const canReturnReq = canRaise || canIssueReq;
  const own = r?.requested_by === user?.id;
  const out = r && (r.status === 'ISSUED' || r.status === 'PARTIALLY_RETURNED');

  useEffect(() => {
    if (!r) return;
    if (r.status === 'PENDING') setQtys(Object.fromEntries(r.items.map((i) => [i.id, String(i.requested_qty)])));
    else setQtys(Object.fromEntries(r.items.map((i) => [i.id, String(i.issued_qty - i.returned_qty)])));
  }, [r]);

  const footer = r && (
    <>
      {r.status === 'PENDING' && canEditReq && (own || admin) && (
        <Button variant="outline" icon={Pencil} onClick={() => (onClose(), onEdit(r))}>
          Edit
        </Button>
      )}
      {(r.status === 'PENDING' || r.status === 'APPROVED') && canEditReq && (own || admin) && (
        <Button variant="ghost" icon={Ban} onClick={() => confirmThen('Cancel this request?', () => act.mutate({ method: 'post', path: `/tool-requests/${id}/cancel`, success: 'Request cancelled' }))}>
          Cancel request
        </Button>
      )}
      {canApproveReq && r.status === 'PENDING' && (
        <>
          <Button
            variant="outline"
            icon={X}
            disabled={!remarks.trim()}
            onClick={() => act.mutate({ method: 'post', path: `/tool-requests/${id}/reject`, body: { admin_remarks: remarks }, success: 'Request rejected' })}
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
                path: `/tool-requests/${id}/approve`,
                body: { admin_remarks: remarks || null, items: r.items.map((i) => ({ id: i.id, approved_qty: Number(qtys[i.id] ?? i.requested_qty) })) },
                success: 'Request approved',
              })
            }
          >
            Approve
          </Button>
        </>
      )}
      {canIssueReq && r.status === 'APPROVED' && (
        <Button icon={PackageCheck} loading={act.isPending} onClick={() => act.mutate({ method: 'post', path: `/tool-requests/${id}/issue`, success: 'Tools released to site' })}>
          Release to site
        </Button>
      )}
      {out && canReturnReq && (
        <Button
          icon={Undo2}
          loading={act.isPending}
          onClick={() =>
            act.mutate({
              method: 'post',
              path: `/tool-requests/${id}/return`,
              body: { remarks: remarks || null, items: r.items.map((i) => ({ id: i.id, returned_qty: Number(qtys[i.id] || 0) })) },
              success: 'Return recorded',
            })
          }
        >
          Record return
        </Button>
      )}
    </>
  );

  return (
    <Modal title={r ? `Tool request ${r.code}` : 'Tool request'} onClose={onClose} size="lg" footer={footer}>
      {isLoading || !r ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="flex gap-2 flex-wrap">
            <StatusBadge status={r.status} />
            {r.is_overdue && <StatusBadge status="OVERDUE" label="Return overdue" />}
          </div>
          <KeyValue
            items={[
              ['Site', <Link to={`/projects/${r.project.id}`} className="text-primary hover:underline">{r.project.name}</Link>],
              ['Requested by', `${r.requester.name} · ${dateTime(r.created_at)}`],
              ['Needed on', date(r.required_date)],
              ['Return by', date(r.expected_return_date)],
              ['Approved', r.decided_by_name ? `${r.decided_by_name} · ${dateTime(r.decided_at)}` : '—'],
              ['Released', r.issued_by_name ? `${r.issued_by_name} · ${dateTime(r.issued_at)}` : '—'],
              ['Fully returned', dateTime(r.returned_at)],
            ]}
          />
          {r.remarks && <p className="text-sm bg-muted/50 rounded-xl p-3 whitespace-pre-line">{r.remarks}</p>}
          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>Tool</th>
                  <th className="text-right">Requested</th>
                  <th className="text-right">Approved</th>
                  <th className="text-right">Released</th>
                  <th className="text-right">Returned</th>
                  {(r.status === 'PENDING' && admin) || out ? <th className="text-right">{out ? 'Return now' : 'Approve'}</th> : <th className="text-right">In store</th>}
                </tr>
              </thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.tool.name}</td>
                    <td className="text-right">{i.requested_qty}</td>
                    <td className="text-right">{i.approved_qty ?? '—'}</td>
                    <td className="text-right">{i.issued_qty}</td>
                    <td className="text-right">{i.returned_qty}</td>
                    <td className="text-right">
                      {(r.status === 'PENDING' && admin) || out ? (
                        <input
                          type="number"
                          min={0}
                          max={out ? i.issued_qty - i.returned_qty : i.requested_qty}
                          step={1}
                          className={`${inputClass} !w-24 !py-1.5 text-right`}
                          value={qtys[i.id] ?? ''}
                          onChange={(e) => setQtys({ ...qtys, [i.id]: e.target.value })}
                        />
                      ) : (
                        <span className={i.tool.available_qty < (i.approved_qty ?? i.requested_qty) ? 'text-destructive font-semibold' : ''}>{i.tool.available_qty}</span>
                      )}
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
          {((admin && r.status === 'PENDING') || out) && (
            <TextArea label={out ? 'Return remarks (optional)' : 'Remarks (required to reject)'} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          )}
        </div>
      )}
    </Modal>
  );
}

type Line = { tool_id: string; requested_qty: string; remarks: string };

function ToolRequestForm({ request, onClose }: { request: ToolRequest | null; onClose: () => void }) {
  const projects = useProjectOptions({ openOnly: true });
  const tools = useToolOptions();
  const act = useAction(['/tool-requests', '/projects']);
  const [f, setF] = useState({
    project_id: request?.project_id?.toString() ?? '',
    required_date: toInputDate(request?.required_date ?? new Date()),
    expected_return_date: toInputDate(request?.expected_return_date),
    remarks: request?.remarks ?? '',
  });
  const [lines, setLines] = useState<Line[]>(
    request?.items.map((i) => ({ tool_id: String(i.tool_id), requested_qty: String(i.requested_qty), remarks: i.remarks ?? '' })) ?? [{ tool_id: '', requested_qty: '1', remarks: '' }],
  );
  const setLine = (i: number, k: keyof Line, v: string) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      project_id: Number(f.project_id),
      required_date: f.required_date || null,
      expected_return_date: f.expected_return_date || null,
      remarks: f.remarks || null,
      items: lines.filter((l) => l.tool_id).map((l) => ({ tool_id: Number(l.tool_id), requested_qty: Number(l.requested_qty), remarks: l.remarks || null })),
    };
    act.mutate(
      request ? { method: 'put', path: `/tool-requests/${request.id}`, body: { ...body, project_id: undefined }, success: 'Request updated' } : { method: 'post', path: '/tool-requests', body, success: 'Request sent for approval' },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      title={request ? `Edit ${request.code}` : 'Request tools'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="tr-form" loading={act.isPending}>
            {request ? 'Save' : 'Send request'}
          </Button>
        </>
      }
    >
      <form id="tr-form" onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label="Site" required disabled={!!request} value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="Select site" options={projects.options} />
          <Input label="Needed on" type="date" value={f.required_date} onChange={(e) => setF({ ...f, required_date: e.target.value })} />
          <Input label="Will return by" type="date" value={f.expected_return_date} onChange={(e) => setF({ ...f, expected_return_date: e.target.value })} />
        </div>
        <div>
          <SectionTitle>Tools</SectionTitle>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <select className={`${inputClass} col-span-12 sm:col-span-6`} required value={l.tool_id} onChange={(e) => setLine(i, 'tool_id', e.target.value)}>
                  <option value="">Select tool</option>
                  {tools.options.map((o) => (
                    <option key={o.value} value={o.value} disabled={lines.some((x, j) => j !== i && x.tool_id === String(o.value))}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input className={`${inputClass} col-span-4 sm:col-span-2`} type="number" min="1" step="1" required placeholder="Qty" value={l.requested_qty} onChange={(e) => setLine(i, 'requested_qty', e.target.value)} />
                <input className={`${inputClass} col-span-7 sm:col-span-3`} placeholder="Note" value={l.remarks} onChange={(e) => setLine(i, 'remarks', e.target.value)} />
                <div className="col-span-1 flex justify-end">
                  <IconButton icon={Trash2} danger title="Remove" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} />
                </div>
              </div>
            ))}
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setLines([...lines, { tool_id: '', requested_qty: '1', remarks: '' }])}>
              Add tool
            </Button>
          </div>
        </div>
        <TextArea label="Remarks" rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
      </form>
    </Modal>
  );
}
