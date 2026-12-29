import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, FolderPlus, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { can, isClient } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import { downloadQuotationPdf } from '@/lib/pdf';
import type { Quotation, QuotationItem } from '@/lib/types';
import {
  Button,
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
import { confirmThen, promptThen } from '@/components/erp/dialogs';

const STATUS_OPTIONS = ['DRAFT', 'SENT', 'APPROVED', 'REJECTED'].map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() }));
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function QuotationsPage() {
  const { user } = useAuth();
  const canCreate = !isClient(user) && can(user, 'boq_estimation', 'CREATE');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Quotation | 'new' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const { data, isLoading, error } = useApiQuery<Quotation[]>('/quotations', { status });

  const columns: Column<Quotation>[] = [
    {
      header: 'Quotation',
      cell: (q) => (
        <div>
          <p className="font-medium text-foreground">{q.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{q.code}</p>
        </div>
      ),
    },
    ...(!isClient(user) ? [{ header: 'Client', cell: (q: Quotation) => q.client.name }] : []),
    { header: 'Date', cell: (q) => date(q.quotation_date) },
    { header: 'Valid until', cell: (q) => date(q.valid_until) },
    { header: 'Total', className: 'text-right', cell: (q) => <span className="font-semibold">{money(q.total_amount)}</span> },
    { header: 'Project', cell: (q) => (q.project ? <span className="font-mono text-xs">{q.project.code}</span> : '—') },
    { header: 'Status', cell: (q) => <StatusBadge status={q.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotations"
        subtitle={isClient(user) ? 'Quotations sent to you — review and approve' : 'Estimate work for clients; approved quotations become projects'}
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              New quotation
            </Button>
          )
        }
      />
      <FilterBar>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS_OPTIONS} />
      </FilterBar>
      <DataTable columns={columns} rows={data} loading={isLoading} error={error} onRowClick={(q) => setViewing(q.id)} />
      {viewing && (
        <QuotationView
          id={viewing}
          onClose={() => setViewing(null)}
          onEdit={(q) => {
            setViewing(null);
            setEditing(q);
          }}
        />
      )}
      {editing && <QuotationForm quotation={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(id) => setViewing(id)} />}
    </div>
  );
}

function QuotationView({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (q: Quotation) => void }) {
  const { user } = useAuth();
  const { data: q, isLoading } = useApiQuery<Quotation>(`/quotations/${id}`);
  const act = useAction(['/quotations', '/projects']);
  const [convert, setConvert] = useState(false);
  const clientUser = isClient(user);
  const canEdit = !clientUser && can(user, 'boq_estimation', 'EDIT');
  const canDelete = !clientUser && can(user, 'boq_estimation', 'DELETE');
  const canApprove = !clientUser && can(user, 'boq_estimation', 'APPROVE');
  const canConvert = !clientUser && can(user, 'projects', 'CREATE');
  const ownerClient = clientUser && q?.client_id === user?.id;

  const footer = q && (
    <>
      <Button variant="outline" icon={Download} onClick={() => downloadQuotationPdf(q)}>
        PDF
      </Button>
      {canEdit && (q.status === 'DRAFT' || q.status === 'SENT') && (
        <Button variant="outline" icon={Pencil} onClick={() => onEdit(q)}>
          Edit
        </Button>
      )}
      {q.status === 'DRAFT' && (
        <>
          {canDelete && (
            <Button
              variant="outline"
              icon={Trash2}
              onClick={() => confirmThen('Delete this draft?', () => act.mutate({ method: 'del', path: `/quotations/${q.id}`, success: 'Draft deleted' }, { onSuccess: onClose }))}
            >
              Delete
            </Button>
          )}
          {canEdit && (
            <Button icon={Send} loading={act.isPending} onClick={() => act.mutate({ method: 'post', path: `/quotations/${q.id}/send`, success: 'Marked as sent to client' })}>
              Send to client
            </Button>
          )}
        </>
      )}
      {(canApprove || (ownerClient && q.status === 'SENT')) && (q.status === 'DRAFT' || q.status === 'SENT') && (
        <>
          <Button
            variant="outline"
            icon={X}
            onClick={() =>
              promptThen({ title: 'Reject this quotation?', label: 'Reason for rejecting', confirmLabel: 'Reject', danger: true }, (notes) =>
                act.mutate({ method: 'post', path: `/quotations/${q.id}/reject`, body: { notes }, success: 'Quotation rejected' }),
              )
            }
          >
            Reject
          </Button>
          <Button variant="success" icon={Check} onClick={() => act.mutate({ method: 'post', path: `/quotations/${q.id}/approve`, success: 'Quotation approved' })}>
            Approve
          </Button>
        </>
      )}
      {canConvert && q.status === 'APPROVED' && !q.project_id && (
        <Button icon={FolderPlus} onClick={() => setConvert(true)}>
          Convert to project
        </Button>
      )}
    </>
  );

  return (
    <Modal title={q?.title ?? 'Quotation'} subtitle={q && <span className="font-mono">{q.code}</span>} onClose={onClose} size="lg" footer={footer}>
      {isLoading || !q ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <StatusBadge status={q.status} />
            {q.decided_at && <span className="text-xs text-muted-foreground">on {date(q.decided_at)}</span>}
            {q.project && (
              <Link to={`/projects/${q.project.id}`} className="text-xs text-primary hover:underline ml-auto">
                Project {q.project.code} →
              </Link>
            )}
          </div>
          <KeyValue
            items={[
              ['Client', q.client.name],
              ['Phone', q.client.phone ?? '—'],
              ['Quotation date', date(q.quotation_date)],
              ['Valid until', date(q.valid_until)],
              ['Site address', q.site_address ?? '—'],
              ['GSTIN', q.client.gst_no ?? '—'],
            ]}
          />
          <ItemsTable items={q.items ?? []} />
          <Totals subtotal={q.subtotal} discount={q.discount_amount} taxPercent={q.tax_percent} tax={q.tax_amount} total={q.total_amount} />
          {q.terms && (
            <div>
              <SectionTitle>Terms</SectionTitle>
              <p className="text-sm whitespace-pre-line text-muted-foreground">{q.terms}</p>
            </div>
          )}
          {q.notes && (
            <div>
              <SectionTitle>Notes</SectionTitle>
              <p className="text-sm whitespace-pre-line text-muted-foreground">{q.notes}</p>
            </div>
          )}
        </div>
      )}
      {convert && q && <ConvertToProject q={q} onClose={() => setConvert(false)} />}
    </Modal>
  );
}

function ConvertToProject({ q, onClose }: { q: Quotation; onClose: () => void }) {
  const act = useAction(['/quotations', '/projects']);
  const [f, setF] = useState({ name: q.title, site_name: '', start_date: toInputDate(new Date()), expected_end_date: '' });
  return (
    <Modal
      title="Create project from quotation"
      subtitle={`Budget will be ${money(q.total_amount)}`}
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
                { method: 'post', path: `/quotations/${q.id}/convert-to-project`, body: { ...f, expected_end_date: f.expected_end_date || null }, success: 'Project created' },
                { onSuccess: onClose },
              )
            }
          >
            Create project
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Project name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input label="Site name" value={f.site_name} onChange={(e) => setF({ ...f, site_name: e.target.value })} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Start date" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
          <Input label="Expected completion" type="date" value={f.expected_end_date} onChange={(e) => setF({ ...f, expected_end_date: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}

function ItemsTable({ items }: { items: QuotationItem[] }) {
  return (
    <div className="overflow-x-auto border border-border rounded-xl">
      <table className="data-table text-sm">
        <thead>
          <tr>
            <th>#</th>
            <th>Description</th>
            <th>Unit</th>
            <th className="text-right">Qty</th>
            <th className="text-right">Rate</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={it.id ?? i}>
              <td>{i + 1}</td>
              <td>{it.description}</td>
              <td>{it.unit}</td>
              <td className="text-right">{it.quantity}</td>
              <td className="text-right">{money(it.rate)}</td>
              <td className="text-right font-medium">{money(it.amount ?? it.quantity * it.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Totals({ subtotal, discount, taxPercent, tax, total }: { subtotal: number; discount: number; taxPercent: number; tax: number; total: number }) {
  return (
    <div className="ml-auto max-w-xs space-y-1.5 text-sm">
      <Row label="Subtotal" value={money(subtotal)} />
      {!!discount && <Row label="Discount" value={`− ${money(discount)}`} />}
      {!!taxPercent && <Row label={`Tax (${taxPercent}%)`} value={money(tax)} />}
      <div className="border-t border-border pt-1.5">
        <Row label="Total" value={<span className="text-lg font-bold text-foreground">{money(total)}</span>} />
      </div>
    </div>
  );
}

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex justify-between gap-6">
    <span className="text-muted-foreground">{label}</span>
    <span>{value}</span>
  </div>
);

type ItemDraft = { description: string; unit: string; quantity: string; rate: string };
const blankItem = (): ItemDraft => ({ description: '', unit: '', quantity: '', rate: '' });

function QuotationForm({ quotation, onClose, onSaved }: { quotation: Quotation | null; onClose: () => void; onSaved: (id: number) => void }) {
  const clients = useMasterOptions('CLIENT');
  const full = useApiQuery<Quotation>(quotation ? `/quotations/${quotation.id}` : null);
  const act = useAction(['/quotations']);
  const source = full.data ?? quotation;
  const [f, setF] = useState(() => ({
    client_id: quotation?.client_id?.toString() ?? '',
    title: quotation?.title ?? '',
    site_address: quotation?.site_address ?? '',
    quotation_date: toInputDate(quotation?.quotation_date ?? new Date()),
    valid_until: toInputDate(quotation?.valid_until),
    discount_amount: quotation?.discount_amount?.toString() ?? '0',
    tax_percent: quotation?.tax_percent?.toString() ?? '18',
    terms: quotation?.terms ?? '',
    notes: quotation?.notes ?? '',
  }));
  const [items, setItems] = useState<ItemDraft[] | null>(quotation ? null : [blankItem()]);
  const rows: ItemDraft[] =
    items ??
    (source?.items?.map((i) => ({ description: i.description, unit: i.unit ?? '', quantity: String(i.quantity), rate: String(i.rate) })) || [blankItem()]);

  const totals = (() => {
    const subtotal = round2(rows.reduce((s, r) => s + round2((Number(r.quantity) || 0) * (Number(r.rate) || 0)), 0));
    const taxable = subtotal - (Number(f.discount_amount) || 0);
    const tax = round2((taxable * (Number(f.tax_percent) || 0)) / 100);
    return { subtotal, tax, total: round2(taxable + tax) };
  })();

  const setItem = (i: number, k: keyof ItemDraft, v: string) => setItems(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      client_id: Number(f.client_id),
      valid_until: f.valid_until || null,
      site_address: f.site_address || null,
      terms: f.terms || null,
      notes: f.notes || null,
      discount_amount: Number(f.discount_amount) || 0,
      tax_percent: Number(f.tax_percent) || 0,
      items: rows
        .filter((r) => r.description.trim())
        .map((r) => ({ description: r.description, unit: r.unit || null, quantity: Number(r.quantity), rate: Number(r.rate) })),
    };
    act.mutate(
      quotation
        ? { method: 'put', path: `/quotations/${quotation.id}`, body, success: 'Quotation updated' }
        : { method: 'post', path: '/quotations', body, success: 'Draft quotation created' },
      { onSuccess: (data) => (onClose(), onSaved(data?.id ?? quotation?.id)) },
    );
  };

  return (
    <Modal
      title={quotation ? `Edit ${quotation.code}` : 'New quotation'}
      size="xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="quotation-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="quotation-form" onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label="Client" required value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })} placeholder="Select client" options={clients.options} />
          <Input label="Title" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className="sm:col-span-2" placeholder="e.g. G+1 residence — civil works" />
          <Input label="Quotation date" type="date" required value={f.quotation_date} onChange={(e) => setF({ ...f, quotation_date: e.target.value })} />
          <Input label="Valid until" type="date" value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} />
          <Input label="Site address" value={f.site_address} onChange={(e) => setF({ ...f, site_address: e.target.value })} />
        </div>

        <div>
          <SectionTitle>Items</SectionTitle>
          {quotation && full.isLoading && !items ? (
            <Spinner />
          ) : (
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-12 gap-2 text-xs text-muted-foreground px-1">
                <span className="col-span-5">Description</span>
                <span className="col-span-2">Unit</span>
                <span className="col-span-1">Qty</span>
                <span className="col-span-2">Rate (₹)</span>
                <span className="col-span-2 text-right pr-10">Amount</span>
              </div>
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input className={`${inputClass} col-span-12 sm:col-span-5`} placeholder="Description" value={r.description} onChange={(e) => setItem(i, 'description', e.target.value)} required={i === 0} />
                  <input className={`${inputClass} col-span-3 sm:col-span-2`} placeholder="sqft" value={r.unit} onChange={(e) => setItem(i, 'unit', e.target.value)} />
                  <input className={`${inputClass} col-span-3 sm:col-span-1`} type="number" step="0.001" min="0" placeholder="0" value={r.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} required={!!r.description} />
                  <input className={`${inputClass} col-span-3 sm:col-span-2`} type="number" step="0.01" min="0" placeholder="0" value={r.rate} onChange={(e) => setItem(i, 'rate', e.target.value)} required={!!r.description} />
                  <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1">
                    <span className="text-sm font-medium">{money(round2((Number(r.quantity) || 0) * (Number(r.rate) || 0)))}</span>
                    <IconButton icon={Trash2} danger title="Remove" disabled={rows.length === 1} onClick={() => setItems(rows.filter((_, j) => j !== i))} />
                  </div>
                </div>
              ))}
              <Button size="sm" variant="outline" icon={Plus} onClick={() => setItems([...rows, blankItem()])}>
                Add item
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <TextArea label="Terms & conditions" rows={4} value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} />
            <TextArea label="Internal notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Discount (₹)" type="number" step="0.01" min="0" value={f.discount_amount} onChange={(e) => setF({ ...f, discount_amount: e.target.value })} />
              <Input label="Tax %" type="number" step="0.01" min="0" value={f.tax_percent} onChange={(e) => setF({ ...f, tax_percent: e.target.value })} />
            </div>
            <Totals subtotal={totals.subtotal} discount={Number(f.discount_amount) || 0} taxPercent={Number(f.tax_percent) || 0} tax={totals.tax} total={totals.total} />
          </div>
        </div>
      </form>
    </Modal>
  );
}
