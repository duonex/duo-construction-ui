import { useState } from 'react';
import { AlertTriangle, CalendarClock, IndianRupee, Pencil, Plus, Undo2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions, useProjectOptions, useToolOptions } from '@/hooks/use-lookups';
import { can } from '@/lib/access';
import { date, humanize, money, toInputDate } from '@/lib/format';
import type { ToolRental } from '@/lib/types';
import { Button, Checkbox, Column, DataTable, FilterBar, IconButton, Input, Modal, PageHeader, Select, StatCard, StatusBadge, TextArea } from '@/components/erp/ui';

const PERIOD = [
  { value: 'DAY', label: 'Per day' },
  { value: 'WEEK', label: 'Per week' },
  { value: 'MONTH', label: 'Per month' },
];
const PER: Record<string, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month' };
const PERIOD_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30 };

export default function ToolRentalsPage() {
  const { user } = useAuth();
  const store = can(user, 'materials_inventory', 'MANAGE_MATERIALS');
  const [status, setStatus] = useState('ACTIVE');
  const [payment, setPayment] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [editing, setEditing] = useState<ToolRental | 'new' | null>(null);
  const [returning, setReturning] = useState<ToolRental | null>(null);
  const { data, isLoading, error } = useApiQuery<ToolRental[]>('/tool-rentals', { status, payment_status: payment, overdue });
  const all = useApiQuery<ToolRental[]>('/tool-rentals', { status: 'ACTIVE' });
  const act = useAction(['/tool-rentals']);
  const active = all.data ?? [];

  const cols: Column<ToolRental>[] = [
    {
      header: 'Rental',
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">
            {r.tool.name} × {r.quantity}
          </p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{r.code}</span>
            {r.project && ` · ${r.project.name}`}
          </p>
        </div>
      ),
    },
    { header: 'Vendor', cell: (r) => <div className="text-xs"><p>{r.vendor.name}</p><p className="text-muted-foreground">{r.vendor.phone}</p></div> },
    { header: 'Rate', cell: (r) => <span className="text-xs whitespace-nowrap">{money(r.rate)}/{PER[r.rate_type]} per unit</span> },
    {
      header: 'Period',
      cell: (r) => (
        <div className="text-xs">
          <p>{date(r.start_date)} →</p>
          <p className={r.is_overdue ? 'text-destructive font-semibold inline-flex items-center gap-1' : 'text-muted-foreground'}>
            {r.is_overdue && <AlertTriangle className="w-3 h-3" />}
            {r.status === 'RETURNED' ? `returned ${date(r.returned_date)}` : `due ${date(r.expected_return_date)}`}
          </p>
        </div>
      ),
    },
    {
      header: 'Charges',
      className: 'text-right',
      cell: (r) =>
        r.status === 'RETURNED' ? (
          <span className="font-semibold">{money(r.total_amount)}</span>
        ) : (
          <div className="text-xs">
            <p className="font-semibold">{money(r.accrued_amount)}</p>
            <p className="text-muted-foreground">so far</p>
          </div>
        ),
    },
    {
      header: 'Payment',
      cell: (r) => (
        <button
          title="Toggle payment status"
          onClick={() =>
            act.mutate({ method: 'patch', path: `/tool-rentals/${r.id}/payment-status`, body: { payment_status: r.payment_status === 'PAID' ? 'PENDING' : 'PAID' }, success: 'Payment status updated' })
          }
        >
          <StatusBadge status={r.payment_status} />
        </button>
      ),
    },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
    ...(store
      ? [
          {
            header: '',
            className: 'text-right whitespace-nowrap',
            cell: (r: ToolRental) =>
              r.status === 'ACTIVE' && (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="outline" icon={Undo2} onClick={() => setReturning(r)}>
                    Return
                  </Button>
                  <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(r)} />
                </div>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rental Tools"
        subtitle="Tools hired from vendors — received units join the store; return them to the vendor when done"
        actions={
          store && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Record rental
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Active rentals" value={active.length} icon={CalendarClock} hint={`${active.reduce((s, r) => s + r.quantity, 0)} units hired`} />
        <StatCard label="Overdue to return" value={active.filter((r) => r.is_overdue).length} icon={AlertTriangle} tone="warning" onClick={() => setOverdue(true)} />
        <StatCard label="Accrued charges" value={money(active.reduce((s, r) => s + Number(r.accrued_amount ?? 0), 0))} icon={IndianRupee} tone="info" />
      </div>
      <FilterBar>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          placeholder="All rentals"
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'RETURNED', label: 'Returned' },
          ]}
        />
        <Select
          value={payment}
          onChange={(e) => setPayment(e.target.value)}
          placeholder="Any payment"
          options={[
            { value: 'PENDING', label: 'Unpaid' },
            { value: 'PAID', label: 'Paid' },
          ]}
        />
        <Checkbox label="Overdue only" checked={overdue} onChange={setOverdue} />
      </FilterBar>
      <DataTable columns={cols} rows={data} loading={isLoading} error={error} />
      {editing && <RentalForm rental={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {returning && <ReturnRental rental={returning} onClose={() => setReturning(null)} />}
    </div>
  );
}

function RentalForm({ rental, onClose }: { rental: ToolRental | null; onClose: () => void }) {
  const tools = useToolOptions();
  const vendors = useMasterOptions('SUPPLIER');
  const projects = useProjectOptions({ openOnly: true });
  const act = useAction(['/tool-rentals', '/tools']);
  const [f, setF] = useState({
    tool_id: rental?.tool_id?.toString() ?? '',
    vendor_id: rental?.vendor_id?.toString() ?? '',
    project_id: rental?.project_id?.toString() ?? '',
    quantity: rental?.quantity?.toString() ?? '1',
    rate: rental?.rate?.toString() ?? '',
    rate_type: rental?.rate_type ?? 'DAY',
    start_date: toInputDate(rental?.start_date ?? new Date()),
    expected_return_date: toInputDate(rental?.expected_return_date),
    deposit_amount: rental?.deposit_amount?.toString() ?? '',
    payment_status: rental?.payment_status ?? 'PENDING',
    notes: rental?.notes ?? '',
  });
  const rentedTools = tools.rows.filter((t) => t.ownership === 'RENTED');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      vendor_id: Number(f.vendor_id),
      project_id: f.project_id ? Number(f.project_id) : null,
      rate: Number(f.rate),
      rate_type: f.rate_type,
      start_date: f.start_date,
      expected_return_date: f.expected_return_date || null,
      deposit_amount: f.deposit_amount === '' ? null : Number(f.deposit_amount),
      payment_status: f.payment_status,
      notes: f.notes || null,
    };
    if (!rental) {
      body.tool_id = Number(f.tool_id);
      body.quantity = Number(f.quantity);
    }
    act.mutate(
      rental ? { method: 'put', path: `/tool-rentals/${rental.id}`, body, success: 'Rental updated' } : { method: 'post', path: '/tool-rentals', body, success: 'Rental recorded — units added to store' },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      title={rental ? `Edit ${rental.code}` : 'Record a tool rental'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rent-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="rent-form" onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          label="Tool"
          required
          disabled={!!rental}
          value={f.tool_id}
          onChange={(e) => setF({ ...f, tool_id: e.target.value })}
          placeholder="Select rented tool"
          options={(rental ? tools.rows.filter((t) => t.id === rental.tool_id) : rentedTools).map((t) => ({ value: t.id, label: t.name }))}
          hint={!rental && !rentedTools.length ? 'Create a tool with ownership "Rented" first (Tools page).' : undefined}
        />
        <Input label="Units" type="number" min="1" step="1" required disabled={!!rental} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        <Select label="Vendor (supplier)" required value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })} placeholder="Select vendor" options={vendors.options} />
        <Select label="For site (optional)" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="—" options={projects.options} />
        <Input label="Rate per unit (₹)" type="number" min="0" step="0.01" required value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
        <Select label="Charged" value={f.rate_type} onChange={(e) => setF({ ...f, rate_type: e.target.value as ToolRental['rate_type'] })} options={PERIOD} />
        <Input label="Received on" type="date" required value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
        <Input label="Return by" type="date" value={f.expected_return_date} onChange={(e) => setF({ ...f, expected_return_date: e.target.value })} />
        <Input label="Deposit (₹)" type="number" min="0" step="0.01" value={f.deposit_amount} onChange={(e) => setF({ ...f, deposit_amount: e.target.value })} />
        <Select
          label="Payment"
          value={f.payment_status}
          onChange={(e) => setF({ ...f, payment_status: e.target.value as ToolRental['payment_status'] })}
          options={[
            { value: 'PENDING', label: 'Unpaid' },
            { value: 'PAID', label: 'Paid' },
          ]}
        />
        <TextArea label="Notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="sm:col-span-2" />
      </form>
    </Modal>
  );
}

function ReturnRental({ rental, onClose }: { rental: ToolRental; onClose: () => void }) {
  const act = useAction(['/tool-rentals', '/tools']);
  const [returnedDate, setReturnedDate] = useState(toInputDate(new Date()));
  const [override, setOverride] = useState('');
  const [paid, setPaid] = useState(rental.payment_status === 'PAID');

  const days = Math.max(1, Math.ceil((new Date(returnedDate).getTime() - new Date(toInputDate(rental.start_date)).getTime()) / 86400000));
  const periods = Math.max(1, Math.ceil(days / PERIOD_DAYS[rental.rate_type]));
  const computed = Math.round(rental.quantity * rental.rate * periods * 100) / 100;

  return (
    <Modal
      title={`Return ${rental.code} to vendor`}
      subtitle={`${rental.tool.name} × ${rental.quantity} → ${rental.vendor.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={act.isPending}
            onClick={() =>
              act.mutate(
                {
                  method: 'post',
                  path: `/tool-rentals/${rental.id}/return`,
                  body: { returned_date: returnedDate, total_amount: override === '' ? undefined : Number(override), payment_status: paid ? 'PAID' : 'PENDING' },
                  success: 'Rental returned',
                },
                { onSuccess: onClose },
              )
            }
          >
            Confirm return
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          All {rental.quantity} units must be back in the store (returned from site) before they can go back to the vendor. In store now: {rental.tool.available_qty}.
        </p>
        <Input label="Returned on" type="date" value={returnedDate} onChange={(e) => setReturnedDate(e.target.value)} />
        <div className="rounded-xl bg-muted/50 p-3 text-sm">
          {rental.quantity} units × {money(rental.rate)} × {periods} {humanize(PER[rental.rate_type])}
          {periods > 1 ? 's' : ''} = <span className="font-bold">{money(computed)}</span>
        </div>
        <Input label="Final amount (₹) — leave blank to use the calculation" type="number" min="0" step="0.01" value={override} onChange={(e) => setOverride(e.target.value)} />
        <Checkbox label="Paid to vendor" checked={paid} onChange={setPaid} />
      </div>
    </Modal>
  );
}
