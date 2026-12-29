import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Ban, FileDown, IndianRupee, Pencil, Plus, ReceiptText, Send, Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions, useProjectOptions } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { can, isClient } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import { downloadInvoicePdf } from '@/lib/pdf';
import type { ExtraWork, Invoice, Quotation } from '@/lib/types';
import { Button, Callout, Checkbox, DataTable, Empty, FilterBar, IconButton, Input, KeyValue, Modal, PageHeader, SearchBox, SectionTitle, Select, Spinner, StatCard, TextArea } from '@/components/erp/ui';
import { BillView, calcTotals, LineDraft, LineItemsEditor, linesToBody, methodLabel, newLine, PaymentModal, SettlementBadge, TotalsEditor } from '@/components/erp/billing';
import { confirmThen, promptThen } from '@/components/erp/dialogs';

const DEFAULT_TERMS = 'Payment due within the agreed period. Interest may apply on overdue amounts.\nPlease quote the invoice number with your payment.';
const STATUS = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'CANCELLED', label: 'Cancelled' },
];
const SETTLEMENT = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partly received' },
  { value: 'PAID', label: 'Fully received' },
];
const addDays = (d: string, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return toInputDate(x);
};

export default function InvoicesPage() {
  const { user } = useAuth();
  const canCreate = !isClient(user) && can(user, 'accounts_finance', 'CREATE');
  const manager = canCreate || (!isClient(user) && can(user, 'accounts_finance', 'EDIT'));
  const client = isClient(user);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [project, setProject] = useState('');
  const [status, setStatus] = useState('');
  const [settlement, setSettlement] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [form, setForm] = useState<Invoice | 'new' | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const clients = useMasterOptions('CLIENT', {}, manager);
  const projects = useProjectOptions();
  const q = useApiQuery<Invoice[]>('/invoices', {
    search: search || undefined,
    client_id: clientId || undefined,
    project_id: project || undefined,
    status: status || undefined,
    settlement: settlement || undefined,
    overdue: overdue || undefined,
  });

  useEffect(() => {
    if (params.get('new') && manager) {
      setForm('new');
      setParams({}, { replace: true });
    }
  }, [params, manager, setParams]);

  const rows = q.data ?? [];
  const issued = rows.filter((i) => i.status === 'ISSUED');
  const receivable = issued.reduce((s, i) => s + i.balance, 0);
  const overdueAmt = issued.filter((i) => i.is_overdue).reduce((s, i) => s + i.balance, 0);
  const received = issued.reduce((s, i) => s + Number(i.paid_amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={client ? 'My invoices' : 'Sales invoices'}
        subtitle={client ? 'Invoices raised for your projects and what is still due.' : 'Bill clients for work done, track receipts and outstanding amounts.'}
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setForm('new')}>
              New invoice
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label={client ? 'Amount due' : 'Receivable (listed)'} value={money(receivable)} icon={IndianRupee} tone="warning" hint={`${issued.filter((i) => i.balance > 0).length} open invoice(s)`} />
        <StatCard label="Overdue" value={money(overdueAmt)} icon={AlertTriangle} tone={overdueAmt ? 'warning' : 'success'} onClick={() => setOverdue(true)} hint="Click to filter" />
        <StatCard label={client ? 'Paid so far' : 'Received (listed)'} value={money(received)} icon={Wallet} tone="success" />
      </div>
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Invoice no, title, client…" />
        {manager && <Select options={clients.options} placeholder="All clients" value={clientId} onChange={(e) => setClientId(e.target.value)} />}
        <Select options={projects.options} placeholder="All projects" value={project} onChange={(e) => setProject(e.target.value)} />
        {manager && <Select options={STATUS} placeholder="Any status" value={status} onChange={(e) => setStatus(e.target.value)} />}
        <Select options={SETTLEMENT} placeholder="Any payment status" value={settlement} onChange={(e) => setSettlement(e.target.value)} />
        <Checkbox label="Overdue only" checked={overdue} onChange={setOverdue} />
      </FilterBar>
      <DataTable
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        onRowClick={(i) => setOpen(i.id)}
        rowClassName={(i) => (i.status === 'CANCELLED' ? 'opacity-50' : '')}
        empty={
          <Empty
            icon={ReceiptText}
            title="No invoices found"
            hint={manager ? 'Create an invoice, or import items from an approved quotation or extra works.' : undefined}
            action={
              canCreate && (
                <Button icon={Plus} onClick={() => setForm('new')}>
                  New invoice
                </Button>
              )
            }
          />
        }
        columns={[
          { header: 'Invoice', sort: (i) => i.id, cell: (i) => <span className="font-mono text-xs">{i.code}</span> },
          { header: 'Date', sort: (i) => i.invoice_date, cell: (i) => date(i.invoice_date) },
          {
            header: 'Client / title',
            sort: (i) => i.client.name,
            cell: (i) => (
              <div className="max-w-[320px]">
                <p className="font-medium truncate">{i.title}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {i.client.company_name ?? i.client.name}
                  {i.project ? ` · ${i.project.name}` : ''}
                </p>
              </div>
            ),
          },
          { header: 'Total', className: 'text-right', sort: (i) => Number(i.total_amount), cell: (i) => <span className="tabular-nums">{money(i.total_amount)}</span> },
          {
            header: 'Balance',
            className: 'text-right',
            sort: (i) => i.balance,
            cell: (i) => (i.status === 'ISSUED' ? <b className={`tabular-nums ${i.balance > 0 ? 'text-destructive' : 'text-emerald-600'}`}>{money(i.balance)}</b> : <span className="text-muted-foreground">—</span>),
          },
          { header: 'Due', sort: (i) => i.due_date, cell: (i) => <span className={i.is_overdue ? 'text-destructive font-medium' : ''}>{date(i.due_date)}</span> },
          { header: 'Status', cell: (i) => <SettlementBadge settlement={i.settlement} overdue={i.is_overdue} status={i.status === 'ISSUED' ? undefined : i.status} /> },
        ]}
      />
      {form && <InvoiceForm invoice={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(id) => setOpen(id)} />}
      {open !== null && <InvoiceDetail id={open} onClose={() => setOpen(null)} onEdit={(inv) => setForm(inv)} />}
    </div>
  );
}

/* ───────────── Create / edit draft ───────────── */

const toDraft = (items: { description: string; unit: string | null; quantity: number; rate: number }[]): LineDraft[] =>
  items.map((it) => ({ ...newLine(), description: it.description, unit: it.unit ?? '', quantity: String(Number(it.quantity)), rate: String(Number(it.rate)) }));

function InvoiceForm({ invoice, onClose, onSaved }: { invoice: Invoice | null; onClose: () => void; onSaved: (id: number) => void }) {
  const clients = useMasterOptions('CLIENT');
  const projects = useProjectOptions();
  const act = useAction(['/invoices', '/projects']);
  const today = toInputDate(new Date());
  const [h, setH] = useState({
    client_id: invoice ? String(invoice.client_id) : '',
    project_id: invoice?.project_id ? String(invoice.project_id) : '',
    title: invoice?.title ?? '',
    invoice_date: toInputDate(invoice?.invoice_date ?? today),
    due_date: invoice ? toInputDate(invoice.due_date) : addDays(today, 15),
    billing_address: invoice?.billing_address ?? '',
    terms: invoice?.terms ?? DEFAULT_TERMS,
    notes: invoice?.notes ?? '',
  });
  const [lines, setLines] = useState<LineDraft[]>(invoice?.items?.length ? toDraft(invoice.items) : [newLine()]);
  const [discount, setDiscount] = useState(invoice ? String(Number(invoice.discount_amount) || '') : '');
  const [tax, setTax] = useState(invoice ? String(Number(invoice.tax_percent)) : '18');
  const totals = calcTotals(lines, discount, tax);
  const body = linesToBody(lines);

  const clientProjects = useMemo(
    () => projects.rows.filter((p) => !h.client_id || p.client_id === Number(h.client_id)).map((p) => ({ value: p.id, label: `${p.code ?? ''} · ${p.name}` })),
    [projects.rows, h.client_id],
  );
  const quotes = useApiQuery<Quotation[]>('/quotations', { client_id: h.client_id, status: 'APPROVED' }, { enabled: !!h.client_id });
  const works = useApiQuery<ExtraWork[]>('/extra-works', { project_id: h.project_id }, { enabled: !!h.project_id });
  const billableWorks = (works.data ?? []).filter((w) => w.status === 'APPROVED' || w.status === 'COMPLETED');

  const replaceOrAppend = (incoming: LineDraft[]) => setLines((cur) => (cur.length === 1 && !linesToBody(cur).length ? incoming : [...cur, ...incoming]));
  const importQuote = async (id: string) => {
    if (!id) return;
    try {
      const q = await api.get<Quotation>(`/quotations/${id}`);
      replaceOrAppend(toDraft(q.items ?? []));
      setDiscount(String(Number(q.discount_amount) || ''));
      setTax(String(Number(q.tax_percent)));
      if (!h.title) setH((x) => ({ ...x, title: q.title, project_id: x.project_id || (q.project_id ? String(q.project_id) : '') }));
      toast.success(`Imported ${q.items?.length ?? 0} line(s) from ${q.code}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const importWorks = () => {
    replaceOrAppend(billableWorks.map((w) => ({ ...newLine(), description: `Extra work: ${w.title}`, unit: w.unit ?? '', quantity: String(Number(w.quantity) || 1), rate: String(Number(w.rate) || Number(w.amount)) })));
    toast.success(`Imported ${billableWorks.length} extra work item(s)`);
  };

  const invalid = !h.client_id || !h.title.trim() || !body.length || body.some((l) => !l.description || !(l.quantity > 0));
  const save = () =>
    act.mutate(
      {
        method: invoice ? 'put' : 'post',
        path: invoice ? `/invoices/${invoice.id}` : '/invoices',
        body: {
          ...h,
          client_id: Number(h.client_id),
          project_id: h.project_id ? Number(h.project_id) : null,
          due_date: h.due_date || null,
          billing_address: h.billing_address || undefined,
          items: body,
          discount_amount: Number(discount) || 0,
          tax_percent: Number(tax) || 0,
        },
        success: invoice ? 'Invoice updated' : 'Draft invoice saved',
      },
      {
        onSuccess: (data) => {
          onClose();
          if (data?.id) onSaved(data.id);
        },
      },
    );

  return (
    <Modal
      title={invoice ? `Edit ${invoice.code}` : 'New sales invoice'}
      subtitle="Saved as a draft. Issue it when it is ready to send to the client."
      size="xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ReceiptText} loading={act.isPending} disabled={invalid} onClick={save}>
            Save draft · {money(totals.total)}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Select label="Client *" options={clients.options} placeholder="Select client…" value={h.client_id} onChange={(e) => setH({ ...h, client_id: e.target.value, project_id: '', billing_address: '' })} />
          <Select label="Project" options={clientProjects} placeholder="Not linked to a project" value={h.project_id} onChange={(e) => setH({ ...h, project_id: e.target.value })} />
          <Input label="Title *" placeholder="e.g. RA Bill 2 — slab work" value={h.title} onChange={(e) => setH({ ...h, title: e.target.value })} />
          <Input label="Invoice date" type="date" value={h.invoice_date} onChange={(e) => setH({ ...h, invoice_date: e.target.value })} />
          <div>
            <Input label="Due date" type="date" min={h.invoice_date} value={h.due_date} onChange={(e) => setH({ ...h, due_date: e.target.value })} />
            <div className="flex gap-1.5 mt-1.5">
              {[7, 15, 30, 45].map((n) => (
                <button key={n} type="button" onClick={() => setH({ ...h, due_date: addDays(h.invoice_date, n) })} className="text-[11px] px-2 py-0.5 rounded-md border border-border hover:bg-muted">
                  {n} days
                </button>
              ))}
            </div>
          </div>
          <TextArea label="Billing address" placeholder="Defaults to the client’s address" value={h.billing_address} onChange={(e) => setH({ ...h, billing_address: e.target.value })} />
        </div>

        {(h.client_id || h.project_id) && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-border p-3 bg-muted/20">
            <span className="text-sm font-medium w-full sm:w-auto">Import items from:</span>
            <Select
              options={(quotes.data ?? []).map((q) => ({ value: q.id, label: `${q.code} · ${q.title} (${money(q.total_amount)})` }))}
              placeholder={quotes.data?.length ? 'An approved quotation…' : 'No approved quotations'}
              value=""
              disabled={!quotes.data?.length}
              onChange={(e) => void importQuote(e.target.value)}
              className="!w-auto min-w-[260px]"
            />
            <Button variant="outline" size="sm" disabled={!billableWorks.length} onClick={importWorks}>
              Approved extra works ({billableWorks.length})
            </Button>
          </div>
        )}

        <div>
          <SectionTitle>Items</SectionTitle>
          <LineItemsEditor lines={lines} onChange={setLines} />
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 space-y-4">
            <TextArea label="Terms & conditions" value={h.terms} onChange={(e) => setH({ ...h, terms: e.target.value })} />
            <TextArea label="Internal notes" value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} />
          </div>
          <TotalsEditor lines={lines} discount={discount} taxPercent={tax} onDiscount={setDiscount} onTax={setTax} />
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── Detail ───────────── */

function InvoiceDetail({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (inv: Invoice) => void }) {
  const { user } = useAuth();
  const clientUser = isClient(user);
  const canEdit = !clientUser && can(user, 'accounts_finance', 'EDIT');
  const canDelete = !clientUser && can(user, 'accounts_finance', 'DELETE');
  const canApprove = !clientUser && can(user, 'accounts_finance', 'APPROVE');
  const canPay = !clientUser && can(user, 'accounts_finance', 'APPROVE_PAYMENT');
  const q = useApiQuery<Invoice>(`/invoices/${id}`);
  const act = useAction(['/invoices', '/projects']);
  const [receiving, setReceiving] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const inv = q.data;

  return (
    <Modal
      title={inv ? `${inv.code} · ${inv.title}` : 'Invoice'}
      subtitle={inv && `${inv.client.company_name ?? inv.client.name} · ${date(inv.invoice_date)}`}
      size="xl"
      onClose={onClose}
      footer={
        inv && (
          <>
            <Button variant="outline" icon={FileDown} onClick={() => downloadInvoicePdf(inv)}>
              PDF
            </Button>
            {inv.status === 'DRAFT' && (
              <>
                {canDelete && (
                  <Button
                    variant="ghost"
                    icon={Trash2}
                    onClick={() => confirmThen(`Delete draft ${inv.code}?`, () => act.mutate({ method: 'del', path: `/invoices/${inv.id}`, success: 'Draft deleted' }, { onSuccess: onClose }))}
                  >
                    Delete
                  </Button>
                )}
                {canEdit && (
                  <Button
                    variant="outline"
                    icon={Pencil}
                    onClick={() => {
                      onClose();
                      onEdit(inv);
                    }}
                  >
                    Edit
                  </Button>
                )}
                {canApprove && (
                  <Button
                    icon={Send}
                    onClick={() =>
                      confirmThen(
                        { title: `Issue ${inv.code} for ${money(inv.total_amount)}?`, message: 'Once issued, the client can see it and the amounts can no longer be changed.', confirmLabel: 'Issue invoice' },
                        () => act.mutate({ method: 'post', path: `/invoices/${inv.id}/issue`, success: 'Invoice issued' }),
                      )
                    }
                  >
                    Issue
                  </Button>
                )}
              </>
            )}
            {inv.status === 'ISSUED' && (
              <>
                {canApprove && !inv.payments?.length && (
                  <Button
                    variant="ghost"
                    icon={Ban}
                    onClick={() =>
                      promptThen({ title: `Cancel invoice ${inv.code}?`, label: 'Reason', confirmLabel: 'Cancel invoice', danger: true }, (reason) =>
                        act.mutate({ method: 'post', path: `/invoices/${inv.id}/cancel`, body: { reason }, success: 'Invoice cancelled' }),
                      )
                    }
                  >
                    Cancel invoice
                  </Button>
                )}
                {canEdit && (
                  <Button variant="outline" icon={Pencil} onClick={() => setFollowUp(true)}>
                    Due date & notes
                  </Button>
                )}
                {canPay && inv.balance > 0 && (
                  <Button variant="success" icon={Wallet} onClick={() => setReceiving(true)}>
                    Record receipt
                  </Button>
                )}
              </>
            )}
          </>
        )
      }
    >
      {!inv ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <SettlementBadge settlement={inv.settlement} overdue={inv.is_overdue} status={inv.status === 'ISSUED' ? undefined : inv.status} />
            {inv.status === 'ISSUED' && <span className="text-sm text-muted-foreground">Issued {date(inv.issued_at)}</span>}
            {inv.is_overdue && <span className="text-sm text-destructive">· was due {date(inv.due_date)}</span>}
          </div>
          {inv.status === 'DRAFT' && <Callout>This is a draft. The client cannot see it until it is issued.</Callout>}
          <KeyValue
            items={[
              ['Bill to', <span className="whitespace-pre-line" key="a">{inv.billing_address ?? inv.client.name}</span>],
              ['Client GSTIN', inv.client.gst_no],
              ['Project', inv.project?.name ?? '—'],
              ['Due date', date(inv.due_date)],
            ]}
          />
          <BillView items={inv.items ?? []} bill={inv} />
          {inv.status !== 'DRAFT' && (
            <div>
              <SectionTitle>Receipts</SectionTitle>
              {!inv.payments?.length ? (
                <p className="text-sm text-muted-foreground">No payments received yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border">
                  {inv.payments.map((pay) => (
                    <div key={pay.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div>
                        <b className="text-emerald-600">{money(pay.amount)}</b>{' '}
                        <span className="text-muted-foreground">
                          on {date(pay.received_on)} · {methodLabel(pay.method)}
                        </span>
                        {(pay.reference || pay.notes) && <p className="text-xs text-muted-foreground">{[pay.reference, pay.notes].filter(Boolean).join(' · ')}</p>}
                      </div>
                      {manager && (
                        <IconButton
                          icon={Trash2}
                          title="Delete receipt"
                          danger
                          onClick={() => confirmThen(`Delete receipt of ${money(pay.amount)}?`, () => act.mutate({ method: 'del', path: `/invoices/${inv.id}/payments/${pay.id}`, success: 'Receipt deleted' }))}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {inv.terms && (
            <div>
              <SectionTitle>Terms</SectionTitle>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{inv.terms}</p>
            </div>
          )}
          {manager && inv.notes && <p className="text-sm text-muted-foreground whitespace-pre-line">Notes: {inv.notes}</p>}
        </div>
      )}
      {receiving && inv && (
        <PaymentModal
          title={`Receipt from ${inv.client.company_name ?? inv.client.name}`}
          balance={inv.balance}
          dateField="received_on"
          saving={act.isPending}
          onClose={() => setReceiving(false)}
          onSubmit={(body) => act.mutate({ method: 'post', path: `/invoices/${inv.id}/payments`, body, success: 'Receipt recorded' }, { onSuccess: () => setReceiving(false) })}
        />
      )}
      {followUp && inv && <FollowUp invoice={inv} onClose={() => setFollowUp(false)} />}
    </Modal>
  );
}

function FollowUp({ invoice: inv, onClose }: { invoice: Invoice; onClose: () => void }) {
  const act = useAction(['/invoices']);
  const [f, setF] = useState({ due_date: toInputDate(inv.due_date), notes: inv.notes ?? '', terms: inv.terms ?? '' });
  return (
    <Modal
      title={`Update ${inv.code}`}
      subtitle="Amounts are locked on issued invoices."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={act.isPending} onClick={() => act.mutate({ method: 'put', path: `/invoices/${inv.id}`, body: { ...f, due_date: f.due_date || null }, success: 'Invoice updated' }, { onSuccess: onClose })}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Due date" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
        <TextArea label="Terms" value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} />
        <TextArea label="Internal notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
    </Modal>
  );
}
