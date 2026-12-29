import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Ban, IndianRupee, Pencil, Plus, ShoppingCart, Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions, useMaterialOptions, useProjectOptions } from '@/hooks/use-lookups';
import { can } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import type { Purchase } from '@/lib/types';
import { Button, Callout, Checkbox, DataTable, Empty, FilterBar, IconButton, Input, KeyValue, Modal, PageHeader, SearchBox, SectionTitle, Select, Spinner, StatCard, TextArea } from '@/components/erp/ui';
import { BillView, calcTotals, LineDraft, LineItemsEditor, linesToBody, methodLabel, newLine, PAYMENT_METHODS, PaymentModal, SettlementBadge, TotalsEditor } from '@/components/erp/billing';
import { confirmThen, promptThen } from '@/components/erp/dialogs';

const SETTLEMENT = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partly paid' },
  { value: 'PAID', label: 'Paid' },
];
const addDays = (d: string, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return toInputDate(x);
};

function useSupplierOptions() {
  const s = useMasterOptions('SUPPLIER');
  const c = useMasterOptions('SUBCONTRACTOR');
  return {
    options: [...s.options, ...c.options.map((o) => ({ ...o, label: `${o.label} — sub contractor` }))],
    isLoading: s.isLoading || c.isLoading,
  };
}

export default function PurchasesPage() {
  const { user } = useAuth();
  const canCreate = can(user, 'purchases_vendors', 'CREATE');
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [supplier, setSupplier] = useState('');
  const [project, setProject] = useState('');
  const [settlement, setSettlement] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const suppliers = useSupplierOptions();
  const projects = useProjectOptions();
  const q = useApiQuery<Purchase[]>('/purchases', {
    search: search || undefined,
    supplier_id: supplier || undefined,
    project_id: project || undefined,
    settlement: settlement || undefined,
    overdue: overdue || undefined,
    status: showCancelled ? undefined : 'RECORDED',
  });

  useEffect(() => {
    if (params.get('new')) {
      setCreating(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const rows = q.data ?? [];
  const live = rows.filter((p) => p.status === 'RECORDED');
  const payable = live.reduce((s, p) => s + p.balance, 0);
  const overdueAmt = live.filter((p) => p.is_overdue).reduce((s, p) => s + p.balance, 0);
  const monthStart = toInputDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const thisMonth = live.filter((p) => p.bill_date.slice(0, 10) >= monthStart).reduce((s, p) => s + Number(p.total_amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase entry"
        subtitle="Supplier bills. Lines linked to a material add stock automatically; record payments as they are made."
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New purchase
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Payable (listed)" value={money(payable)} icon={IndianRupee} tone="warning" hint={`${live.filter((p) => p.balance > 0).length} open bill(s)`} />
        <StatCard label="Overdue" value={money(overdueAmt)} icon={AlertTriangle} tone={overdueAmt ? 'warning' : 'success'} onClick={() => setOverdue(true)} hint="Click to filter" />
        <StatCard label="Purchased this month" value={money(thisMonth)} icon={ShoppingCart} tone="info" />
      </div>
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Bill no, code, supplier…" />
        <Select options={suppliers.options} placeholder="All suppliers" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
        <Select options={projects.options} placeholder="All projects" value={project} onChange={(e) => setProject(e.target.value)} />
        <Select options={SETTLEMENT} placeholder="Any payment status" value={settlement} onChange={(e) => setSettlement(e.target.value)} />
        <Checkbox label="Overdue only" checked={overdue} onChange={setOverdue} />
        <Checkbox label="Show cancelled" checked={showCancelled} onChange={setShowCancelled} />
      </FilterBar>
      <DataTable
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        onRowClick={(p) => setOpen(p.id)}
        rowClassName={(p) => (p.status === 'CANCELLED' ? 'opacity-50' : '')}
        empty={
          <Empty
            icon={ShoppingCart}
            title="No purchases found"
            hint="Record a supplier bill to track what you owe and add the materials to stock."
            action={
              canCreate && (
                <Button icon={Plus} onClick={() => setCreating(true)}>
                  New purchase
                </Button>
              )
            }
          />
        }
        columns={[
          { header: 'Code', sort: (p) => p.id, cell: (p) => <span className="font-mono text-xs">{p.code}</span> },
          { header: 'Bill date', sort: (p) => p.bill_date, cell: (p) => date(p.bill_date) },
          {
            header: 'Supplier',
            sort: (p) => p.supplier.name,
            cell: (p) => (
              <div>
                <p className="font-medium">{p.supplier.company_name ?? p.supplier.name}</p>
                <p className="text-xs text-muted-foreground">{p.bill_no ? `Bill ${p.bill_no}` : 'No bill no.'}</p>
              </div>
            ),
          },
          { header: 'Project', cell: (p) => p.project?.name ?? <span className="text-muted-foreground">General stock</span> },
          { header: 'Total', className: 'text-right', sort: (p) => Number(p.total_amount), cell: (p) => <span className="tabular-nums">{money(p.total_amount)}</span> },
          { header: 'Balance', className: 'text-right', sort: (p) => p.balance, cell: (p) => <b className={`tabular-nums ${p.balance > 0 ? 'text-destructive' : 'text-emerald-600'}`}>{money(p.balance)}</b> },
          { header: 'Due', sort: (p) => p.due_date, cell: (p) => <span className={p.is_overdue ? 'text-destructive font-medium' : ''}>{date(p.due_date)}</span> },
          { header: 'Status', cell: (p) => <SettlementBadge settlement={p.settlement} overdue={p.is_overdue} status={p.status === 'CANCELLED' ? 'CANCELLED' : undefined} /> },
        ]}
      />
      {creating && <PurchaseForm onClose={() => setCreating(false)} onCreated={(id) => setOpen(id)} />}
      {open !== null && <PurchaseDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/* ───────────── New purchase ───────────── */

function PurchaseForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const { user } = useAuth();
  const canPay = can(user, 'purchases_vendors', 'APPROVE_PAYMENT');
  const suppliers = useSupplierOptions();
  const projects = useProjectOptions({ openOnly: true });
  const materials = useMaterialOptions();
  const act = useAction(['/purchases', '/materials']);
  const today = toInputDate(new Date());
  const [h, setH] = useState({ supplier_id: '', project_id: '', bill_no: '', bill_date: today, due_date: addDays(today, 30), notes: '' });
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [discount, setDiscount] = useState('');
  const [tax, setTax] = useState('18');
  const [paidNow, setPaidNow] = useState('');
  const [method, setMethod] = useState('CASH');
  const totals = calcTotals(lines, discount, tax);
  const body = linesToBody(lines);
  const stockLines = body.filter((l) => l.material_id).length;
  const invalid = !h.supplier_id || !body.length || body.some((l) => !(l.quantity > 0) || !(l.rate >= 0) || (!l.description && !l.material_id)) || Number(paidNow) > totals.total;

  const save = () =>
    act.mutate(
      {
        method: 'post',
        path: '/purchases',
        body: {
          ...h,
          supplier_id: Number(h.supplier_id),
          project_id: h.project_id ? Number(h.project_id) : undefined,
          bill_no: h.bill_no || undefined,
          due_date: h.due_date || undefined,
          notes: h.notes || undefined,
          items: body,
          discount_amount: Number(discount) || 0,
          tax_percent: Number(tax) || 0,
          paid_now: Number(paidNow) || 0,
          method,
        },
        success: stockLines ? `Purchase saved — stock added for ${stockLines} material(s)` : 'Purchase saved',
      },
      {
        onSuccess: (data) => {
          onClose();
          if (data?.id) onCreated(data.id);
        },
      },
    );

  return (
    <Modal
      title="New purchase entry"
      subtitle="Enter the supplier bill exactly as received."
      size="xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ShoppingCart} loading={act.isPending} disabled={invalid} onClick={save}>
            Save purchase · {money(totals.total)}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Select label="Supplier / sub contractor *" options={suppliers.options} placeholder="Select…" value={h.supplier_id} onChange={(e) => setH({ ...h, supplier_id: e.target.value })} />
          <Select label="Project" options={projects.options} placeholder="General stock (no project)" value={h.project_id} onChange={(e) => setH({ ...h, project_id: e.target.value })} />
          <Input label="Supplier bill no." value={h.bill_no} onChange={(e) => setH({ ...h, bill_no: e.target.value })} />
          <Input label="Bill date" type="date" max={today} value={h.bill_date} onChange={(e) => setH({ ...h, bill_date: e.target.value })} />
          <div>
            <Input label="Payment due" type="date" min={h.bill_date} value={h.due_date} onChange={(e) => setH({ ...h, due_date: e.target.value })} />
            <div className="flex gap-1.5 mt-1.5">
              {[0, 15, 30, 45].map((n) => (
                <button key={n} type="button" onClick={() => setH({ ...h, due_date: addDays(h.bill_date, n) })} className="text-[11px] px-2 py-0.5 rounded-md border border-border hover:bg-muted">
                  {n ? `${n} days` : 'Immediate'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <SectionTitle>Items</SectionTitle>
          <LineItemsEditor lines={lines} onChange={setLines} materials={materials.rows} />
          {stockLines > 0 && <p className="text-xs text-emerald-700 mt-2">{stockLines} line(s) will be added to material stock on save.</p>}
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 space-y-4">
            <TextArea label="Notes" value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} />
            {canPay && (
              <div className="rounded-xl border border-border p-4 space-y-3">
                <p className="text-sm font-semibold">Paid at the time of purchase?</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Amount paid now (₹)" type="number" min="0" value={paidNow} placeholder="0" onChange={(e) => setPaidNow(e.target.value)} />
                  <Select label="Method" options={PAYMENT_METHODS} value={method} onChange={(e) => setMethod(e.target.value)} />
                </div>
                <button type="button" className="text-xs text-primary font-medium" onClick={() => setPaidNow(String(totals.total))}>
                  Paid in full
                </button>
              </div>
            )}
          </div>
          <TotalsEditor lines={lines} discount={discount} taxPercent={tax} onDiscount={setDiscount} onTax={setTax} />
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── Detail ───────────── */

function PurchaseDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { user } = useAuth();
  const canPay = can(user, 'purchases_vendors', 'APPROVE_PAYMENT');
  const canEdit = can(user, 'purchases_vendors', 'EDIT');
  const canCancel = can(user, 'purchases_vendors', 'APPROVE');
  const q = useApiQuery<Purchase>(`/purchases/${id}`);
  const act = useAction(['/purchases', '/materials']);
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const p = q.data;

  return (
    <Modal
      title={p ? `${p.code} · ${p.supplier.company_name ?? p.supplier.name}` : 'Purchase'}
      subtitle={p && `Bill ${p.bill_no ?? '—'} dated ${date(p.bill_date)}`}
      size="xl"
      onClose={onClose}
      footer={
        p &&
        p.status === 'RECORDED' && (
          <>
            {canCancel && !p.payments?.length && (
              <Button
                variant="ghost"
                icon={Ban}
                onClick={() =>
                  promptThen({ title: `Cancel purchase ${p.code}?`, label: 'Reason', confirmLabel: 'Cancel purchase', danger: true }, (reason) =>
                    act.mutate({ method: 'post', path: `/purchases/${p.id}/cancel`, body: { reason }, success: 'Purchase cancelled; stock reversed' }),
                  )
                }
              >
                Cancel purchase
              </Button>
            )}
            {canEdit && (
              <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                Edit details
              </Button>
            )}
            {canPay && p.balance > 0 && (
              <Button variant="success" icon={Wallet} onClick={() => setPaying(true)}>
                Record payment
              </Button>
            )}
          </>
        )
      }
    >
      {!p ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <SettlementBadge settlement={p.settlement} overdue={p.is_overdue} status={p.status === 'CANCELLED' ? 'CANCELLED' : undefined} />
            {p.is_overdue && <span className="text-sm text-destructive">Payment was due {date(p.due_date)}</span>}
          </div>
          {p.status === 'CANCELLED' && <Callout tone="danger">This purchase was cancelled and its stock reversed.</Callout>}
          <KeyValue
            items={[
              ['Supplier', [p.supplier.company_name ?? p.supplier.name, p.supplier.phone].filter(Boolean).join(' · ')],
              ['GSTIN', p.supplier.gst_no],
              ['Project', p.project?.name ?? 'General stock'],
              ['Due date', date(p.due_date)],
            ]}
          />
          <BillView items={p.items ?? []} bill={p} />
          <div>
            <SectionTitle>Payments</SectionTitle>
            {!p.payments?.length ? (
              <p className="text-sm text-muted-foreground">No payments yet.</p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {p.payments.map((pay) => (
                  <div key={pay.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div>
                      <b>{money(pay.amount)}</b> <span className="text-muted-foreground">on {date(pay.paid_on)} · {methodLabel(pay.method)}</span>
                      {(pay.reference || pay.notes) && <p className="text-xs text-muted-foreground">{[pay.reference, pay.notes].filter(Boolean).join(' · ')}</p>}
                    </div>
                    {canPay && (
                      <IconButton
                        icon={Trash2}
                        title="Delete payment"
                        danger
                        onClick={() => confirmThen(`Delete payment of ${money(pay.amount)}?`, () => act.mutate({ method: 'del', path: `/purchases/${p.id}/payments/${pay.id}`, success: 'Payment deleted' }))}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          {p.notes && <p className="text-sm text-muted-foreground whitespace-pre-line">{p.notes}</p>}
        </div>
      )}
      {paying && p && (
        <PaymentModal
          title={`Pay ${p.supplier.company_name ?? p.supplier.name}`}
          balance={p.balance}
          saving={act.isPending}
          onClose={() => setPaying(false)}
          onSubmit={(body) => act.mutate({ method: 'post', path: `/purchases/${p.id}/payments`, body, success: 'Payment recorded' }, { onSuccess: () => setPaying(false) })}
        />
      )}
      {editing && p && <EditHeader purchase={p} onClose={() => setEditing(false)} />}
    </Modal>
  );
}

function EditHeader({ purchase: p, onClose }: { purchase: Purchase; onClose: () => void }) {
  const projects = useProjectOptions();
  const act = useAction(['/purchases']);
  const [f, setF] = useState({ bill_no: p.bill_no ?? '', due_date: toInputDate(p.due_date), project_id: p.project_id ? String(p.project_id) : '', notes: p.notes ?? '' });
  return (
    <Modal
      title={`Edit ${p.code}`}
      subtitle="Items and amounts are fixed once stock is posted. Cancel and re-enter to change them."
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
                { method: 'put', path: `/purchases/${p.id}`, body: { bill_no: f.bill_no, due_date: f.due_date || null, project_id: f.project_id ? Number(f.project_id) : null, notes: f.notes }, success: 'Purchase updated' },
                { onSuccess: onClose },
              )
            }
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Input label="Bill no." value={f.bill_no} onChange={(e) => setF({ ...f, bill_no: e.target.value })} />
        <Input label="Due date" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
        <Select label="Project" className="sm:col-span-2" options={projects.options} placeholder="General stock" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} />
        <TextArea label="Notes" className="sm:col-span-2" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
    </Modal>
  );
}

