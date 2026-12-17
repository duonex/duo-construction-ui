import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, HardHat, Package, Plus, Trash2, UserMinus, UserPlus, Wrench } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { hasRole, isAdmin, ROLE } from '@/lib/access';
import { date, humanize, money, qty, toInputDate } from '@/lib/format';
import { newWorkspaceId, useWorkspaceList } from '@/lib/project-workspace';
import type {
  AttendanceRoster,
  MaterialRequest,
  MaterialTransaction,
  Project,
  SubcontractPackage,
  ToolRental,
  ToolRequest,
} from '@/lib/types';
import {
  Button,
  Card,
  Column,
  DataTable,
  Empty,
  IconButton,
  Input,
  Metric,
  Modal,
  Select,
  StatusBadge,
  Tabs,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

/* ───────────── 7. Workers (Team, Attendance & Subcontractors) ───────────── */

export function WorkersModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [sub, setSub] = useState<'team' | 'attendance' | 'subcontractors'>('team');
  const [addingMember, setAddingMember] = useState(false);
  const [day, setDay] = useState(toInputDate(new Date()));
  const act = useAction(['/projects']);

  const members = project.members ?? [];
  const activeMembers = members.filter((m) => m.is_active);
  const rosterQ = useApiQuery<AttendanceRoster>('/attendance/roster', { date: day, project_id: project.id }, { enabled: sub === 'attendance' });
  const subcontracts = useWorkspaceList(project.id, 'subcontracts');
  const [addingSub, setAddingSub] = useState(false);
  const [editingSub, setEditingSub] = useState<SubcontractPackage | null>(null);

  const rosterRows = (rosterQ.data?.rows ?? []).map((r) => ({
    id: r.employee.id,
    employee: r.employee,
    attendance: r.attendance,
  }));

  const markedPresent = rosterRows.filter((r) => r.attendance?.status === 'PRESENT' || r.attendance?.status === 'HALF_DAY').length;

  const subCols: Column<SubcontractPackage>[] = [
    {
      header: 'Subcontractor & trade',
      cell: (s) => (
        <div>
          <p className="font-medium text-foreground">{s.subcontractor_name}</p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {s.work_order_no} · {s.trade}
          </p>
        </div>
      ),
    },
    { header: 'Contract value', className: 'text-right', cell: (s) => money(s.contract_value) },
    { header: 'Measured (MB)', className: 'text-right', cell: (s) => money(s.measured_value) },
    { header: 'Billed', className: 'text-right', cell: (s) => money(s.billed_value) },
    { header: 'Retention', className: 'text-right', cell: (s) => `${s.retention_pct}%` },
    { header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
    ...(admin || hasRole(user, ROLE.ACCOUNTANT)
      ? [
          {
            header: '',
            className: 'text-right w-14',
            cell: (s: SubcontractPackage) => (
              <div onClick={(e) => e.stopPropagation()}>
                <IconButton
                  icon={Trash2}
                  title="Delete work order"
                  danger
                  onClick={() => confirmThen(`Delete work order ${s.work_order_no}?`, () => subcontracts.remove(s.id))}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'team' as const, label: 'Site team', count: activeMembers.length },
            { value: 'attendance' as const, label: 'Site muster' },
            { value: 'subcontractors' as const, label: 'Subcontractors', count: subcontracts.rows.length },
          ]}
          value={sub}
          onChange={setSub}
        />
        {sub === 'team' && admin && (
          <Button size="sm" icon={UserPlus} onClick={() => setAddingMember(true)}>
            Add to site team
          </Button>
        )}
        {sub === 'attendance' && (
          <div className="flex items-center gap-2">
            <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="w-auto" />
            {admin && (
              <Link to="/attendance/company">
                <Button size="sm" variant="outline" icon={ExternalLink}>
                  Mark in Attendance
                </Button>
              </Link>
            )}
          </div>
        )}
        {sub === 'subcontractors' && (admin || hasRole(user, ROLE.ACCOUNTANT, ROLE.SITE_ENGINEER)) && (
          <Button
            size="sm"
            icon={Plus}
            onClick={() => {
              setEditingSub(null);
              setAddingSub(true);
            }}
          >
            Add work order
          </Button>
        )}
      </div>

      {sub === 'team' && (
        <Card title={`Assigned staff & supervisors (${activeMembers.length} active)`}>
          {members.length === 0 ? (
            <Empty icon={HardHat} title="No team members assigned" hint="Assign employees or subcontractors to this project." />
          ) : (
            <div className="divide-y divide-border">
              {members.map((m) => (
                <div key={m.id} className={`flex items-center gap-3 py-3 ${m.is_active ? '' : 'opacity-55'}`}>
                  <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0">
                    {m.user_master.name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{m.user_master.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {m.project_role || m.user_master.roles.map((r) => r.name).join(', ') || humanize(m.user_master.master_type)}
                      {m.assigned_date && ` · from ${date(m.assigned_date)}`}
                      {!m.is_active && ` · released ${date(m.released_date)}`}
                    </p>
                  </div>
                  {m.user_master.phone && <span className="text-xs text-muted-foreground hidden sm:inline">{m.user_master.phone}</span>}
                  {admin && m.is_active && (
                    <IconButton
                      icon={UserMinus}
                      title="Release from site"
                      danger
                      onClick={() =>
                        confirmThen(`Release ${m.user_master.name} from this site?`, () =>
                          act.mutate({ method: 'del', path: `/projects/${project.id}/members/${m.id}`, success: 'Released from site' }),
                        )
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {sub === 'attendance' && (
        <div className="space-y-4">
          <Card title="Site attendance snapshot (synced with HR & Payroll)">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Metric label="Roster date" value={date(day)} />
              <Metric label="Employees listed" value={rosterRows.length} />
              <Metric label="Present / Half-day" value={markedPresent} tone="success" />
            </div>
          </Card>
          <DataTable
            columns={[
              {
                header: 'Employee',
                cell: (r) => (
                  <div>
                    <p className="font-medium text-foreground">{r.employee.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">{r.employee.designation ?? r.employee.code ?? 'Staff'}</p>
                  </div>
                ),
              },
              { header: 'Status', cell: (r) => <StatusBadge status={r.attendance?.status ?? null} /> },
              { header: 'Check in / out', cell: (r) => (r.attendance?.check_in ? `${r.attendance.check_in} – ${r.attendance.check_out ?? '—'}` : '—') },
              { header: 'OT hrs', className: 'text-right', cell: (r) => (r.attendance?.overtime_hours ? `${r.attendance.overtime_hours}h` : '—') },
            ]}
            rows={rosterRows}
            loading={rosterQ.isLoading}
            error={rosterQ.error}
            empty={<Empty title="No attendance records for this site on selected date" hint="Mark daily muster in HR & Payroll → Attendance." />}
          />
        </div>
      )}

      {sub === 'subcontractors' && (
        <div className="space-y-4">
          <Card title="Subcontractor work packages & measurement summary">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Metric label="Work orders" value={subcontracts.rows.length} />
              <Metric label="Total contracted" value={money(subcontracts.rows.reduce((s, r) => s + Number(r.contract_value), 0))} />
              <Metric label="Measured (MB)" value={money(subcontracts.rows.reduce((s, r) => s + Number(r.measured_value), 0))} />
              <Metric label="Total billed" value={money(subcontracts.rows.reduce((s, r) => s + Number(r.billed_value), 0))} tone="success" />
            </div>
          </Card>
          <DataTable
            columns={subCols}
            rows={subcontracts.rows}
            onRowClick={(s) => {
              setEditingSub(s);
              setAddingSub(true);
            }}
            empty={<Empty icon={HardHat} title="No subcontractor work orders" hint="Assign trade packages (Electrical, Plumbing, Masonry, Painting) and track MB vs billed value." />}
          />
        </div>
      )}

      {addingMember && <AddMemberModal projectId={project.id} onClose={() => setAddingMember(false)} />}
      {addingSub && (
        <SubcontractModal
          projectId={project.id}
          initial={editingSub}
          nextIdx={subcontracts.rows.length + 1}
          onClose={() => setAddingSub(false)}
          onSave={(item) => {
            if (editingSub) subcontracts.update(editingSub.id, item);
            else subcontracts.add(item);
            setAddingSub(false);
          }}
        />
      )}
    </div>
  );
}

function AddMemberModal({ projectId, onClose }: { projectId: number; onClose: () => void }) {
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
            ...employees.rows.map((m) => ({
              value: m.id,
              label: `${m.name} — ${m.roles.map((r) => r.name).join(', ') || m.designation || 'Employee'}`,
            })),
            ...subs.rows.map((m) => ({
              value: m.id,
              label: `${m.name} — Sub contractor${m.trade ? ` (${m.trade})` : ''}`,
            })),
          ]}
        />
        <Input label="Role on this site" placeholder="e.g. Site Engineer, Electrical works" value={role} onChange={(e) => setRole(e.target.value)} />
        <Input label="Assigned from" type="date" value={assigned} onChange={(e) => setAssigned(e.target.value)} />
      </div>
    </Modal>
  );
}

function SubcontractModal({
  projectId,
  initial,
  nextIdx,
  onClose,
  onSave,
}: {
  projectId: number;
  initial: SubcontractPackage | null;
  nextIdx: number;
  onClose: () => void;
  onSave: (item: SubcontractPackage) => void;
}) {
  const { user } = useAuth();
  const canQueryMasters = hasRole(user, ROLE.ACCOUNTANT, ROLE.STORE_KEEPER);
  const subs = useMasterOptions('SUBCONTRACTOR', {}, canQueryMasters);
  const [subId, setSubId] = useState(initial ? String(initial.subcontractor_id) : '');
  const [customName, setCustomName] = useState(initial?.subcontractor_name ?? '');
  const [trade, setTrade] = useState(initial?.trade ?? '');
  const [woNo, setWoNo] = useState(initial?.work_order_no ?? `WO-${String(nextIdx).padStart(3, '0')}`);
  const [contractVal, setContractVal] = useState(String(initial?.contract_value ?? ''));
  const [measuredVal, setMeasuredVal] = useState(String(initial?.measured_value ?? '0'));
  const [billedVal, setBilledVal] = useState(String(initial?.billed_value ?? '0'));
  const [retention, setRetention] = useState(String(initial?.retention_pct ?? '5'));
  const [status, setStatus] = useState<SubcontractPackage['status']>(initial?.status ?? 'ACTIVE');
  const [startDate, setStartDate] = useState(initial?.start_date ?? toInputDate(new Date()));
  const [notes, setNotes] = useState(initial?.notes ?? '');

  const pickedSub = subs.rows.find((s) => String(s.id) === subId);
  const resolvedName = pickedSub?.name ?? customName.trim();

  return (
    <Modal
      title={initial ? 'Edit subcontractor work order' : 'New subcontractor work order'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!resolvedName || !trade.trim()}
            onClick={() =>
              onSave({
                id: initial?.id ?? newWorkspaceId('wo'),
                project_id: projectId,
                subcontractor_id: pickedSub?.id ?? initial?.subcontractor_id ?? 0,
                subcontractor_name: resolvedName,
                trade: trade.trim(),
                work_order_no: woNo.trim() || `WO-${nextIdx}`,
                contract_value: Number(contractVal) || 0,
                measured_value: Number(measuredVal) || 0,
                billed_value: Number(billedVal) || 0,
                retention_pct: Number(retention) || 0,
                status,
                start_date: startDate,
                notes: notes.trim() || undefined,
              })
            }
          >
            Save work order
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {canQueryMasters && subs.rows.length > 0 ? (
          <Select
            label="Subcontractor"
            placeholder="Select subcontractor master"
            value={subId}
            onChange={(e) => {
              setSubId(e.target.value);
              const found = subs.rows.find((r) => String(r.id) === e.target.value);
              if (found?.trade && !trade) setTrade(found.trade);
            }}
            options={subs.options}
          />
        ) : (
          <Input label="Subcontractor name" value={customName} onChange={(e) => setCustomName(e.target.value)} />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Work order no." value={woNo} onChange={(e) => setWoNo(e.target.value)} />
          <Input label="Trade / package" placeholder="e.g. MEP, Tile work" value={trade} onChange={(e) => setTrade(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Input label="Contract value" type="number" value={contractVal} onChange={(e) => setContractVal(e.target.value)} />
          <Input label="Measured (MB)" type="number" value={measuredVal} onChange={(e) => setMeasuredVal(e.target.value)} />
          <Input label="Billed value" type="number" value={billedVal} onChange={(e) => setBilledVal(e.target.value)} />
          <Input label="Retention %" type="number" value={retention} onChange={(e) => setRetention(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as SubcontractPackage['status'])}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'ON_HOLD', label: 'On hold' },
            ]}
          />
        </div>
        <TextArea label="Scope & terms" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}

/* ───────────── 8. Materials (Requests & Site Consumption) ───────────── */

export function MaterialsModule({ project }: { project: Project }) {
  const navigate = useNavigate();
  const [sub, setSub] = useState<'requests' | 'ledger'>('requests');
  const reqQ = useApiQuery<MaterialRequest[]>('/material-requests', { project_id: project.id });
  const txnQ = useApiQuery<MaterialTransaction[]>('/material-transactions', { project_id: project.id }, { enabled: sub === 'ledger' });

  const reqs = reqQ.data ?? [];
  const txns = txnQ.data ?? [];
  const pending = reqs.filter((r) => r.status === 'PENDING' || r.status === 'APPROVED').length;
  const issuedValue = project.summary?.financials?.materials_issued ?? txns.filter((t) => t.txn_type === 'OUT').reduce((s, t) => s + Number(t.amount ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'requests' as const, label: 'Material requests (indents)', count: reqs.length },
            { value: 'ledger' as const, label: 'Site receipts & issues', count: sub === 'ledger' ? txns.length : undefined },
          ]}
          value={sub}
          onChange={setSub}
        />
        <div className="flex gap-2">
          <Link to="/material-requests">
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Request materials
            </Button>
          </Link>
          <Link to="/materials">
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Central stock
            </Button>
          </Link>
        </div>
      </div>

      <Card title="Site material summary">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Metric label="Total indents" value={reqs.length} />
          <Metric label="Pending / awaiting issue" value={pending} tone={pending ? 'warning' : 'success'} />
          <Metric label="Materials issued value" value={money(issuedValue)} />
        </div>
      </Card>

      {sub === 'requests' && (
        <DataTable
          columns={[
            {
              header: 'Request',
              cell: (r) => (
                <div>
                  <p className="font-medium text-foreground">{r.items.map((i) => i.material.name).join(', ')}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{r.code}</p>
                </div>
              ),
            },
            { header: 'Requested by', cell: (r) => r.requester.name },
            { header: 'Needed by', cell: (r) => date(r.required_date) },
            { header: 'Priority', cell: (r) => <StatusBadge status={r.priority} /> },
            { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          ]}
          rows={reqs}
          loading={reqQ.isLoading}
          error={reqQ.error}
          onRowClick={(r) => navigate(`/material-requests?open=${r.id}`)}
          empty={<Empty icon={Package} title="No material requests for this site" hint="Raise material indents from Materials & Tools → Material Requests." />}
        />
      )}

      {sub === 'ledger' && (
        <DataTable
          columns={[
            { header: 'Date', cell: (t) => date(t.txn_date) },
            {
              header: 'Material',
              cell: (t) => (
                <div>
                  <p className="font-medium text-foreground">{t.material.name}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{t.material_request?.code ?? t.invoice_no ?? 'Stock movement'}</p>
                </div>
              ),
            },
            { header: 'Type', cell: (t) => <StatusBadge status={t.txn_type} /> },
            { header: 'Quantity', className: 'text-right', cell: (t) => `${qty(t.quantity)} ${t.material.unit}` },
            { header: 'Value', className: 'text-right', cell: (t) => money(t.amount) },
          ]}
          rows={txns}
          loading={txnQ.isLoading}
          error={txnQ.error}
          empty={<Empty icon={Package} title="No site material movements yet" hint="Issued indents and site purchases appear here automatically." />}
        />
      )}
    </div>
  );
}

/* ───────────── 9. Equipment & Tools ───────────── */

export function EquipmentModule({ project }: { project: Project }) {
  const navigate = useNavigate();
  const [sub, setSub] = useState<'requests' | 'rentals'>('requests');
  const toolQ = useApiQuery<ToolRequest[]>('/tool-requests', { project_id: project.id });
  const rentalsQ = useApiQuery<ToolRental[]>('/tool-rentals', undefined, { enabled: sub === 'rentals' });

  const toolReqs = toolQ.data ?? [];
  const siteRentals = (rentalsQ.data ?? []).filter((r) => r.project_id === project.id || r.project?.id === project.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'requests' as const, label: 'Tool requests & custody', count: toolReqs.length },
            { value: 'rentals' as const, label: 'Hired machinery & rentals', count: sub === 'rentals' ? siteRentals.length : undefined },
          ]}
          value={sub}
          onChange={setSub}
        />
        <div className="flex gap-2">
          <Link to="/tool-requests">
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Tool Requests
            </Button>
          </Link>
          <Link to="/tool-rentals">
            <Button size="sm" variant="outline" icon={ExternalLink}>
              Rental Tools
            </Button>
          </Link>
        </div>
      </div>

      {sub === 'requests' && (
        <DataTable
          columns={[
            {
              header: 'Tools',
              cell: (r) => (
                <div>
                  <p className="font-medium text-foreground">{r.items.map((i) => `${i.tool.name} × ${i.approved_qty ?? i.requested_qty}`).join(', ')}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{r.code}</p>
                </div>
              ),
            },
            { header: 'Requested by', cell: (r) => r.requester.name },
            {
              header: 'Return by',
              cell: (r) => <span className={r.is_overdue ? 'text-destructive font-medium' : ''}>{date(r.expected_return_date)}</span>,
            },
            { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          ]}
          rows={toolReqs}
          loading={toolQ.isLoading}
          error={toolQ.error}
          onRowClick={(r) => navigate(`/tool-requests?open=${r.id}`)}
          empty={<Empty icon={Wrench} title="No tool requests for this site" hint="Request tools or machinery from Materials & Tools → Tool Requests." />}
        />
      )}

      {sub === 'rentals' && (
        <DataTable
          columns={[
            {
              header: 'Equipment',
              cell: (r) => (
                <div>
                  <p className="font-medium text-foreground">
                    {r.tool.name} × {r.quantity}
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground">
                    {r.code} · {r.vendor.name}
                  </p>
                </div>
              ),
            },
            { header: 'Rate', cell: (r) => `${money(r.rate)} / ${humanize(r.rate_type)}` },
            { header: 'Period', cell: (r) => `${date(r.start_date)} → ${date(r.expected_return_date)}` },
            { header: 'Accrued / Total', className: 'text-right', cell: (r) => money(r.total_amount ?? r.accrued_amount) },
            { header: 'Status', cell: (r) => <StatusBadge status={r.is_overdue ? 'OVERDUE' : r.status} /> },
          ]}
          rows={siteRentals}
          loading={rentalsQ.isLoading}
          error={rentalsQ.error}
          onRowClick={() => navigate('/tool-rentals')}
          empty={<Empty icon={Wrench} title="No hired machinery assigned to this site" hint="Rentals linked to this project appear here automatically." />}
        />
      )}
    </div>
  );
}
