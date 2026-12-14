import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { money } from '@/lib/format';
import { toInputDate } from '@/lib/format';
import { Button, IconButton, Input, inputClass, Modal, Option, Select, StatusBadge, TextArea } from './ui';

export const PAYMENT_METHODS: Option[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];
export const methodLabel = (m: string | null | undefined) => PAYMENT_METHODS.find((p) => p.value === m)?.label ?? m ?? '—';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: number, y?: number) => `${MONTHS[m - 1]}${y ? ` ${y}` : ''}`;

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ───────────── Line items ───────────── */

export type LineDraft = { key: string; material_id?: string; description: string; unit: string; quantity: string; rate: string };
export const newLine = (): LineDraft => ({ key: Math.random().toString(36).slice(2), description: '', unit: '', quantity: '', rate: '' });

export function lineAmount(l: LineDraft) {
  return r2((Number(l.quantity) || 0) * (Number(l.rate) || 0));
}

export function calcTotals(lines: LineDraft[], discount: string, taxPercent: string) {
  const subtotal = r2(lines.reduce((s, l) => s + lineAmount(l), 0));
  const disc = Number(discount) || 0;
  const tax = r2(((subtotal - disc) * (Number(taxPercent) || 0)) / 100);
  return { subtotal, discount: disc, tax, total: r2(subtotal - disc + tax) };
}

/** Lines → API body; blank rows are dropped. */
export function linesToBody(lines: LineDraft[]) {
  return lines
    .filter((l) => l.description.trim() || l.material_id || Number(l.quantity) || Number(l.rate))
    .map((l) => ({
      material_id: l.material_id ? Number(l.material_id) : undefined,
      description: l.description.trim() || undefined,
      unit: l.unit.trim() || undefined,
      quantity: Number(l.quantity),
      rate: Number(l.rate),
    }));
}

/**
 * Editable bill lines. With `materials`, each row can be linked to a material
 * (purchases): the description and unit fill in from the material.
 */
export function LineItemsEditor({
  lines,
  onChange,
  materials,
}: {
  lines: LineDraft[];
  onChange: (lines: LineDraft[]) => void;
  materials?: { id: number; name: string; unit: string }[];
}) {
  const set = (key: string, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const cell = 'px-2.5 py-2 rounded-lg border border-border bg-background text-sm w-full focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left font-semibold px-3 py-2 w-8">#</th>
              {materials && <th className="text-left font-semibold px-2 py-2 min-w-[180px]">Material (adds stock)</th>}
              <th className="text-left font-semibold px-2 py-2 min-w-[200px]">Description</th>
              <th className="text-left font-semibold px-2 py-2 w-24">Unit</th>
              <th className="text-right font-semibold px-2 py-2 w-28">Qty</th>
              <th className="text-right font-semibold px-2 py-2 w-32">Rate (₹)</th>
              <th className="text-right font-semibold px-3 py-2 w-32">Amount</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.key} className="border-t border-border align-top">
                <td className="px-3 py-2.5 text-muted-foreground text-xs">{i + 1}</td>
                {materials && (
                  <td className="px-1.5 py-1.5">
                    <select
                      className={cell}
                      value={l.material_id ?? ''}
                      onChange={(e) => {
                        const m = materials.find((x) => String(x.id) === e.target.value);
                        set(l.key, { material_id: e.target.value || undefined, description: m ? m.name : l.description, unit: m ? m.unit : l.unit });
                      }}
                    >
                      <option value="">— Not a stock item —</option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </td>
                )}
                <td className="px-1.5 py-1.5">
                  <input className={cell} value={l.description} placeholder="Item / work description" onChange={(e) => set(l.key, { description: e.target.value })} />
                </td>
                <td className="px-1.5 py-1.5">
                  <input className={cell} value={l.unit} placeholder="bag, sqft…" onChange={(e) => set(l.key, { unit: e.target.value })} />
                </td>
                <td className="px-1.5 py-1.5">
                  <input className={`${cell} text-right`} type="number" min="0" step="any" value={l.quantity} onChange={(e) => set(l.key, { quantity: e.target.value })} />
                </td>
                <td className="px-1.5 py-1.5">
                  <input className={`${cell} text-right`} type="number" min="0" step="any" value={l.rate} onChange={(e) => set(l.key, { rate: e.target.value })} />
                </td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums">{money(lineAmount(l))}</td>
                <td className="px-1 py-1.5">
                  <IconButton icon={Trash2} title="Remove line" danger disabled={lines.length === 1} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button variant="outline" size="sm" icon={Plus} onClick={() => onChange([...lines, newLine()])}>
        Add line
      </Button>
    </div>
  );
}

/** Subtotal / discount / tax / total block with the two editable inputs. */
export function TotalsEditor({
  lines,
  discount,
  taxPercent,
  onDiscount,
  onTax,
  extra,
}: {
  lines: LineDraft[];
  discount: string;
  taxPercent: string;
  onDiscount: (v: string) => void;
  onTax: (v: string) => void;
  extra?: React.ReactNode;
}) {
  const t = calcTotals(lines, discount, taxPercent);
  return (
    <div className="ml-auto w-full sm:w-80 rounded-xl border border-border bg-muted/30 p-4 space-y-2 text-sm">
      <Row label="Subtotal" value={money(t.subtotal)} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">Discount (₹)</span>
        <input className={`${inputClass} !w-32 !py-1.5 text-right`} type="number" min="0" step="any" value={discount} onChange={(e) => onDiscount(e.target.value)} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">GST / tax (%)</span>
        <select className={`${inputClass} !w-32 !py-1.5 text-right`} value={taxPercent} onChange={(e) => onTax(e.target.value)}>
          {['0', '5', '12', '18', '28'].map((v) => (
            <option key={v} value={v}>
              {v}%
            </option>
          ))}
        </select>
      </div>
      <Row label="Tax amount" value={money(t.tax)} />
      <div className="border-t border-border pt-2">
        <Row label={<b>Total</b>} value={<b className="text-base">{money(t.total)}</b>} />
      </div>
      {extra}
    </div>
  );
}

function Row({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Read-only bill lines + totals (detail views). */
export function BillView({
  items,
  bill,
}: {
  items: { id: number; description: string; unit: string | null; quantity: number; rate: number; amount: number; material?: { name: string } | null }[];
  bill: { subtotal: number; discount_amount: number; tax_percent: number; tax_amount: number; total_amount: number; paid_amount: number; balance: number };
}) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left px-3 py-2">#</th>
              <th className="text-left px-3 py-2">Description</th>
              <th className="text-right px-3 py-2">Qty</th>
              <th className="text-right px-3 py-2">Rate</th>
              <th className="text-right px-3 py-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.id} className="border-t border-border">
                <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                <td className="px-3 py-2">
                  {it.description}
                  {it.material && <span className="ml-2 text-[10px] font-semibold uppercase text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 rounded px-1.5 py-0.5">stock</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {it.quantity} {it.unit}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{money(it.rate)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-medium">{money(it.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ml-auto w-full sm:w-80 rounded-xl border border-border bg-muted/30 p-4 space-y-1.5 text-sm">
        <Row label="Subtotal" value={money(bill.subtotal)} />
        {Number(bill.discount_amount) > 0 && <Row label="Discount" value={`− ${money(bill.discount_amount)}`} />}
        <Row label={`Tax (${Number(bill.tax_percent)}%)`} value={money(bill.tax_amount)} />
        <div className="border-t border-border pt-1.5">
          <Row label={<b>Total</b>} value={<b>{money(bill.total_amount)}</b>} />
        </div>
        <Row label="Paid" value={<span className="text-emerald-600">{money(bill.paid_amount)}</span>} />
        <Row label={<b>Balance</b>} value={<b className={bill.balance > 0 ? 'text-destructive' : 'text-emerald-600'}>{money(bill.balance)}</b>} />
      </div>
    </div>
  );
}

/** Balance badge with overdue flag. */
export function SettlementBadge({ settlement, overdue, status }: { settlement: string; overdue?: boolean; status?: string }) {
  if (status === 'CANCELLED') return <StatusBadge status="CANCELLED" />;
  if (status === 'DRAFT') return <StatusBadge status="DRAFT" />;
  return (
    <span className="inline-flex gap-1">
      <StatusBadge status={settlement} />
      {overdue && <StatusBadge status="OVERDUE" />}
    </span>
  );
}

/* ───────────── Payment dialog ───────────── */

export function PaymentModal({
  title,
  balance,
  dateField = 'paid_on',
  onClose,
  onSubmit,
  saving,
}: {
  title: string;
  balance: number;
  dateField?: 'paid_on' | 'received_on';
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
  saving?: boolean;
}) {
  const [amount, setAmount] = useState(String(balance));
  const [on, setOn] = useState(toInputDate(new Date()));
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const amt = Number(amount);
  const invalid = !(amt > 0) || amt > balance + 0.005;
  return (
    <Modal
      title={title}
      subtitle={`Balance due ${money(balance)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={saving}
            disabled={invalid}
            onClick={() => onSubmit({ amount: amt, [dateField]: on, method, reference: reference || undefined, notes: notes || undefined })}
          >
            Save {amt > 0 ? money(amt) : ''}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Amount (₹)" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} hint={amt > balance + 0.005 ? 'More than the balance' : undefined} autoFocus />
        <Input label="Date" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
        <Select label="Method" options={PAYMENT_METHODS} value={method} onChange={(e) => setMethod(e.target.value)} />
        <Input label="Reference" placeholder="UTR / cheque no." value={reference} onChange={(e) => setReference(e.target.value)} />
        <TextArea label="Notes" className="sm:col-span-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex gap-2 mt-3">
        {[0.25, 0.5, 1].map((f) => (
          <button key={f} type="button" onClick={() => setAmount(String(r2(balance * f)))} className="text-xs px-2.5 py-1 rounded-lg border border-border hover:bg-muted">
            {f === 1 ? 'Full balance' : `${f * 100}%`}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/* ───────────── Month picker ───────────── */

export function MonthPicker({ month, year, onChange }: { month: number; year: number; onChange: (m: number, y: number) => void }) {
  const shift = (d: number) => {
    const dt = new Date(year, month - 1 + d, 1);
    onChange(dt.getMonth() + 1, dt.getFullYear());
  };
  const now = new Date();
  const isCurrent = month === now.getMonth() + 1 && year === now.getFullYear();
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
      <IconButton icon={ChevronLeft} title="Previous month" onClick={() => shift(-1)} />
      <span className="px-2 text-sm font-semibold min-w-[130px] text-center">{monthName(month, year)}</span>
      <IconButton icon={ChevronRight} title="Next month" onClick={() => shift(1)} disabled={isCurrent} />
      {!isCurrent && (
        <button type="button" className="text-xs px-2 py-1 rounded-lg hover:bg-muted text-primary font-medium" onClick={() => onChange(now.getMonth() + 1, now.getFullYear())}>
          This month
        </button>
      )}
    </div>
  );
}
