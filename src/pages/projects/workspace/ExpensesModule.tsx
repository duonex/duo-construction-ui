import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ExternalLink, IndianRupee, Plus, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useApiQuery } from '@/hooks/use-api';
import { can, isClient } from '@/lib/access';
import { date, humanize, money, toInputDate } from '@/lib/format';
import { newWorkspaceId, useWorkspaceList } from '@/lib/project-workspace';
import type { ExpenseCategory, Invoice, PaymentMethod, Project, Purchase, SiteExpense } from '@/lib/types';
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
  Progress,
  Select,
  StatusBadge,
  Tabs,
  TextArea,
} from '@/components/erp/ui';
import { PAYMENT_METHODS, SettlementBadge } from '@/components/erp/billing';
import { confirmThen } from '@/components/erp/dialogs';

const EXPENSE_CAT_OPTS: { value: ExpenseCategory; label: string }[] = [
  { value: 'PETTY_CASH', label: 'Site Petty Cash' },
  { value: 'TRANSPORT', label: 'Transport / Freight' },
  { value: 'LABOUR_MISC', label: 'Labour Welfare / Tea / Misc' },
  { value: 'SITE_UTILITY', label: 'Water / Power / Diesel' },
  { value: 'LOCAL_MATERIAL', label: 'Local Hardware / Consumables' },
  { value: 'PERMIT_FEE', label: 'Inspection / Permit Fee' },
  { value: 'OTHER', label: 'Other' },
];

export function ExpensesModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const client = isClient(user);
  const accounts = !client && can(user, 'accounts_finance', 'VIEW');
  const canSubmit = !client && (can(user, 'tasks_site_reports', 'CREATE') || can(user, 'accounts_finance', 'CREATE'));
  const canApprove = !client && can(user, 'accounts_finance', 'APPROVE');

  const [sub, setSub] = useState<'petty' | 'ledger' | 'bills'>(client ? 'bills' : accounts ? 'ledger' : 'petty');
  const [creating, setCreating] = useState(false);

  const expensesStore = useWorkspaceList(project.id, 'expenses');
  const subcontracts = useWorkspaceList(project.id, 'subcontracts').rows;

  const purchasesQ = useApiQuery<Purchase[]>('/purchases', { project_id: project.id }, { enabled: accounts });
  const invoicesQ = useApiQuery<Invoice[]>('/invoices', { project_id: project.id }, { enabled: accounts || client });
  const navigate = useNavigate();

  const expenses = expensesStore.rows;
  const approvedPetty = expenses
    .filter((e) => e.status === 'APPROVED' || e.status === 'REIMBURSED')
    .reduce((s, e) => s + Number(e.amount), 0);
  const pendingPetty = expenses.filter((e) => e.status === 'SUBMITTED').reduce((s, e) => s + Number(e.amount), 0);
  const subBilled = subcontracts.reduce((s, w) => s + Number(w.billed_value), 0);

  const f = project.summary?.financials;
  const contract = project.summary?.contract_value ?? project.budget;
  const invoiced = f?.invoiced ?? (invoicesQ.data ?? []).filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + Number(i.total_amount), 0);
  const received = f?.received ?? (invoicesQ.data ?? []).filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + Number(i.paid_amount), 0);
  const purchasesTotal = f?.purchases ?? 0;
  const purchasesPaid = f?.purchases_paid ?? 0;
  const materialsIssued = f?.materials_issued ?? 0;
  const totalOutflow = purchasesPaid + approvedPetty + subBilled;
  const cashPosition = received - totalOutflow;
  const billedPct = contract ? Math.min(100, Math.round((invoiced / contract) * 100)) : 0;

  if (client) {
    const clientInvoices = (invoicesQ.data ?? []).filter((i) => i.status !== 'CANCELLED');
    return (
      <div className="space-y-6">
        <Card title="Contract billing & payments">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Metric label="Contract value" value={money(contract)} />
            <Metric label="Billed to date" value={money(invoiced)} />
            <Metric label="Paid" value={money(received)} tone="success" />
            <Metric label="Balance due" value={money(invoiced - received)} tone={invoiced - received > 0 ? 'danger' : 'success'} />
          </div>
          <div className="mt-4">
            <Progress value={billedPct} />
          </div>
        </Card>
        <DataTable
          columns={[
            { header: 'Invoice', cell: (i) => <span className="font-mono font-medium">{i.code}</span> },
            { header: 'Title', cell: (i) => i.title },
            { header: 'Date', cell: (i) => date(i.invoice_date) },
            { header: 'Total', className: 'text-right', cell: (i) => money(i.total_amount) },
            { header: 'Balance', className: 'text-right', cell: (i) => money(i.balance) },
            { header: 'Settlement', cell: (i) => <SettlementBadge s={i.settlement} /> },
          ]}
          rows={clientInvoices}
          loading={invoicesQ.isLoading}
          error={invoicesQ.error}
          onRowClick={() => navigate('/invoices')}
        />
      </div>
    );
  }

  const pettyCols: Column<SiteExpense>[] = [
    { header: 'Date', cell: (e) => date(e.date) },
    {
      header: 'Expense',
      cell: (e) => (
        <div>
          <p className="font-medium text-foreground">{e.title}</p>
          <p className="text-[11px] text-muted-foreground">
            {humanize(e.category)} · {e.payee} {e.receipt_ref ? `· Ref ${e.receipt_ref}` : ''}
          </p>
        </div>
      ),
    },
    { header: 'Submitted by', cell: (e) => e.submitted_by },
    { header: 'Amount', className: 'text-right', cell: (e) => <span className="font-semibold">{money(e.amount)}</span> },
    { header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
    {
      header: '',
      className: 'text-right w-32',
      cell: (e) => (
        <div className="flex justify-end gap-1" onClick={(ev) => ev.stopPropagation()}>
          {canApprove && e.status === 'SUBMITTED' && (
            <>
              <IconButton icon={CheckCircle2} title="Approve expense" onClick={() => expensesStore.update(e.id, { status: 'APPROVED' })} />
              <IconButton icon={XCircle} title="Reject expense" danger onClick={() => expensesStore.update(e.id, { status: 'REJECTED' })} />
            </>
          )}
          {canApprove && e.status === 'APPROVED' && (
            <Button size="sm" variant="outline" onClick={() => expensesStore.update(e.id, { status: 'REIMBURSED' })}>
              Reimburse
            </Button>
          )}
          {(canApprove || e.status === 'SUBMITTED') && (
            <IconButton
              icon={Trash2}
              title="Delete expense"
              danger
              onClick={() => confirmThen(`Delete expense "${e.title}"?`, () => expensesStore.remove(e.id))}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            ...(accounts ? [{ value: 'ledger' as const, label: 'Cost ledger & P&L' }] : []),
            { value: 'petty' as const, label: 'Site petty cash & expenses', count: expenses.length },
            ...(accounts ? [{ value: 'bills' as const, label: 'Supplier bills & client invoices' }] : []),
          ]}
          value={sub}
          onChange={setSub}
        />
        <div className="flex gap-2">
          {canSubmit && (
            <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
              Log site expense
            </Button>
          )}
          {accounts && (
            <>
              <Link to="/purchases">
                <Button size="sm" variant="outline" icon={ExternalLink}>
                  Purchases
                </Button>
              </Link>
              <Link to="/invoices">
                <Button size="sm" variant="outline" icon={ExternalLink}>
                  Invoices
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {sub === 'ledger' && accounts && (
        <div className="space-y-6">
          <Card title="Project cost ledger & cash position">
            <div className="grid md:grid-cols-3 gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Client Billing</p>
                <div className="space-y-1.5 text-sm">
                  <Row label="Revised contract value" value={contract} />
                  <Row label="Invoiced (RA bills)" value={invoiced} />
                  <Row label="Received from client" value={received} tone="text-emerald-600" />
                  <Row label="Receivable balance" value={invoiced - received} tone={invoiced - received > 0 ? 'text-destructive' : ''} />
                </div>
                <div className="mt-3">
                  <Progress value={billedPct} />
                  <p className="text-[11px] text-muted-foreground mt-1">{billedPct}% of contract billed</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Direct & Site Costs</p>
                <div className="space-y-1.5 text-sm">
                  <Row label="Supplier purchases (billed)" value={purchasesTotal} />
                  <Row label="Supplier purchases (paid)" value={purchasesPaid} />
                  <Row label="Central materials issued" value={materialsIssued} />
                  <Row label="Approved site petty cash" value={approvedPetty} />
                  <Row label="Subcontractor billed" value={subBilled} />
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Summary Position</p>
                <div className="space-y-1.5 text-sm">
                  <Row label="Total cash collected" value={received} tone="text-emerald-600" />
                  <Row label="Total cash outflow" value={totalOutflow} />
                  <Row label="Pending petty cash approvals" value={pendingPetty} tone={pendingPetty ? 'text-amber-600' : ''} />
                  <div className="border-t border-border pt-2 mt-2">
                    <Row
                      label="Net cash position"
                      value={cashPosition}
                      tone={cashPosition >= 0 ? 'text-emerald-600 font-bold' : 'text-destructive font-bold'}
                    />
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {sub === 'petty' && (
        <div className="space-y-4">
          <Card title="Site petty cash & direct vouchers">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Metric label="Total vouchers" value={expenses.length} />
              <Metric label="Pending approval" value={money(pendingPetty)} tone={pendingPetty ? 'warning' : 'muted'} />
              <Metric label="Approved / reimbursed" value={money(approvedPetty)} tone="success" />
            </div>
          </Card>
          <DataTable
            columns={pettyCols}
            rows={expenses}
            empty={
              <Empty
                icon={IndianRupee}
                title="No site petty cash expenses logged"
                hint="Log day-to-day site transport, local hardware, fuel, and misc. vouchers here without duplicating supplier purchase bills."
              />
            }
          />
        </div>
      )}

      {sub === 'bills' && accounts && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Supplier purchase bills</h3>
            <DataTable
              columns={[
                { header: 'Bill', cell: (p: Purchase) => <span className="font-mono text-xs">{p.code ?? p.bill_no}</span> },
                { header: 'Supplier', cell: (p: Purchase) => p.supplier.name },
                { header: 'Date', cell: (p: Purchase) => date(p.bill_date) },
                { header: 'Total', className: 'text-right', cell: (p: Purchase) => money(p.total_amount) },
                { header: 'Status', cell: (p: Purchase) => <SettlementBadge s={p.settlement} /> },
              ]}
              rows={purchasesQ.data}
              loading={purchasesQ.isLoading}
              error={purchasesQ.error}
              onRowClick={() => navigate('/purchases')}
              empty={<Empty title="No supplier bills linked to this site" />}
            />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Client sales invoices (RA bills)</h3>
            <DataTable
              columns={[
                { header: 'Invoice', cell: (i: Invoice) => <span className="font-mono text-xs">{i.code}</span> },
                { header: 'Title', cell: (i: Invoice) => i.title },
                { header: 'Date', cell: (i: Invoice) => date(i.invoice_date) },
                { header: 'Total', className: 'text-right', cell: (i: Invoice) => money(i.total_amount) },
                { header: 'Status', cell: (i: Invoice) => <SettlementBadge s={i.settlement} /> },
              ]}
              rows={invoicesQ.data}
              loading={invoicesQ.isLoading}
              error={invoicesQ.error}
              onRowClick={() => navigate('/invoices')}
              empty={<Empty title="No client invoices raised for this site" />}
            />
          </div>
        </div>
      )}

      {creating && (
        <ExpenseModal
          projectId={project.id}
          submittedBy={user?.name ?? 'Site Engineer'}
          onClose={() => setCreating(false)}
          onSave={(item) => {
            expensesStore.add(item);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function Row({ label, value, tone = '' }: { label: string; value: number; tone?: string }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span className={`tabular-nums font-medium ${tone}`}>{money(value)}</span>
    </div>
  );
}

function ExpenseModal({
  projectId,
  submittedBy,
  onClose,
  onSave,
}: {
  projectId: number;
  submittedBy: string;
  onClose: () => void;
  onSave: (item: SiteExpense) => void;
}) {
  const [expDate, setExpDate] = useState(toInputDate(new Date()));
  const [category, setCategory] = useState<ExpenseCategory>('PETTY_CASH');
  const [title, setTitle] = useState('');
  const [payee, setPayee] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');

  return (
    <Modal
      title="Log site expense / petty cash"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim() || !payee.trim() || !(Number(amount) > 0)}
            onClick={() =>
              onSave({
                id: newWorkspaceId('exp'),
                project_id: projectId,
                date: expDate,
                category,
                title: title.trim(),
                payee: payee.trim(),
                amount: Number(amount),
                payment_method: method,
                receipt_ref: receiptRef.trim() || undefined,
                status: 'SUBMITTED',
                submitted_by: submittedBy,
                notes: notes.trim() || undefined,
              })
            }
          >
            Submit expense
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} options={EXPENSE_CAT_OPTS} />
        </div>
        <Input label="Description" placeholder="e.g. Sand unloading & local auto freight" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Paid to / Vendor" placeholder="Payee name" value={payee} onChange={(e) => setPayee(e.target.value)} />
          <Input label="Amount (INR)" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Payment mode" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={PAYMENT_METHODS} />
          <Input label="Voucher / Receipt ref" placeholder="Optional" value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} />
        </div>
        <TextArea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
