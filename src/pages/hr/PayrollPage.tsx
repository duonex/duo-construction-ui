import { useState } from 'react';
import { toast } from 'sonner';
import { BadgeCheck, Calculator, Download, FileDown, Info, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { can } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import { downloadPayslipPdf } from '@/lib/pdf';
import type { Payslip, PayrollSummary } from '@/lib/types';
import { Button, Callout, Card, DataTable, Empty, FilterBar, Input, KeyValue, Metric, Modal, PageHeader, SearchBox, Select, Spinner, StatusBadge, TextArea } from '@/components/erp/ui';
import { MonthPicker, methodLabel, monthName, PAYMENT_METHODS } from '@/components/erp/billing';
import { confirmThen } from '@/components/erp/dialogs';

const per = (t: string) => ({ DAY: 'day', WEEK: 'week', MONTH: 'month' })[t] ?? t.toLowerCase();

export default function PayrollPage() {
  const { user } = useAuth();
  return can(user, 'payroll', 'MANAGE_SALARY') ? <PayrollAdmin /> : <MyPayslips />;
}

function PayrollAdmin() {
  const { user } = useAuth();
  const canGenerate = can(user, 'payroll', 'CREATE');
  const canApprove = can(user, 'payroll', 'APPROVE');
  const canPay = can(user, 'payroll', 'MANAGE_SALARY');
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [payAll, setPayAll] = useState(false);
  const slips = useApiQuery<Payslip[]>('/payslips', { month, year, status: status || undefined });
  const summary = useApiQuery<PayrollSummary>('/payroll/summary', { month, year });
  const act = useAction(['/payslips', '/payroll', '/salary-advances']);
  const s = summary.data;
  const drafts = s?.by_status.DRAFT.count ?? 0;
  const approved = s?.by_status.APPROVED.count ?? 0;

  const rows = (slips.data ?? []).filter((p) => {
    const q = search.trim().toLowerCase();
    return !q || `${p.employee.name} ${p.employee.code ?? ''} ${p.employee.designation ?? ''}`.toLowerCase().includes(q);
  });

  const generate = () =>
    act.mutate(
      { method: 'post', path: '/payroll/generate', body: { month, year }, success: false },
      {
        onSuccess: (data) => {
          const r = data as unknown as { created: number; updated: number; skipped: { name: string; reason: string }[] };
          const parts = [r.created && `${r.created} created`, r.updated && `${r.updated} recalculated`, r.skipped.length && `${r.skipped.length} already approved/paid`].filter(Boolean);
          toast.success(`Payroll for ${monthName(month, year)}: ${parts.join(', ') || 'nothing to do'}`);
        },
      },
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        subtitle="Generate payslips from attendance, adjust, approve and record salary payments."
        actions={
          <>
            {canGenerate && (
              <Button
                icon={Calculator}
                loading={act.isPending && act.variables?.path === '/payroll/generate'}
                onClick={() =>
                  confirmThen(
                    {
                      title: `Calculate payroll for ${monthName(month, year)}?`,
                      message: 'Creates payslips for every active employee with a salary rate. Draft payslips are recalculated from the latest attendance; approved and paid ones are left untouched.',
                      confirmLabel: 'Calculate',
                    },
                    generate,
                  )
                }
              >
                {s?.payslips ? 'Recalculate drafts' : 'Generate payroll'}
              </Button>
            )}
            {canApprove && drafts > 0 && (
              <Button
                variant="outline"
                icon={BadgeCheck}
                onClick={() =>
                  confirmThen({ title: `Approve ${drafts} draft payslip(s)?`, message: 'Approved payslips can no longer be edited unless moved back to draft.', confirmLabel: 'Approve all' }, () =>
                    act.mutate({ method: 'post', path: '/payroll/approve-all', body: { month, year }, success: 'Payslips approved' }),
                  )
                }
              >
                Approve all ({drafts})
              </Button>
            )}
            {canPay && approved > 0 && (
              <Button variant="success" icon={Wallet} onClick={() => setPayAll(true)}>
                Pay all approved ({approved})
              </Button>
            )}
          </>
        }
      />

      <FilterBar>
        <MonthPicker
          month={month}
          year={year}
          onChange={(m, y) => {
            setMonth(m);
            setYear(y);
          }}
        />
        <Select
          options={['DRAFT', 'APPROVED', 'PAID'].map((v) => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase() }))}
          placeholder="All statuses"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
        <SearchBox value={search} onChange={setSearch} placeholder="Search employee…" />
      </FilterBar>

      {s && (
        <Card>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <Metric label="Employees on payroll" value={`${s.payslips} / ${s.eligible_employees}`} />
            <Metric label="Gross" value={money(s.gross_total)} />
            <Metric label="Net payable" value={money(s.net_total)} />
            <Metric label="Advance recovered" value={money(s.advance_recovery_total)} />
            <Metric label="Paid" value={money(s.paid_total)} tone="success" />
            <Metric label="Still to pay" value={money(s.net_total - s.paid_total)} tone={s.net_total - s.paid_total > 0 ? 'danger' : 'muted'} />
          </div>
          {s.payslips > 0 && (
            <div className="mt-4 h-2 rounded-full bg-muted overflow-hidden flex">
              <div className="bg-emerald-500" style={{ width: `${(s.by_status.PAID.count / s.payslips) * 100}%` }} title="Paid" />
              <div className="bg-info" style={{ width: `${(s.by_status.APPROVED.count / s.payslips) * 100}%` }} title="Approved" />
            </div>
          )}
        </Card>
      )}

      {s && s.eligible_employees > s.payslips && s.payslips > 0 && (
        <Callout tone="warning" icon={Info}>
          {s.eligible_employees - s.payslips} employee(s) with a salary rate have no payslip for this month yet. Click <b>Recalculate drafts</b> to add them.
        </Callout>
      )}

      <DataTable
        rows={rows}
        loading={slips.isLoading}
        error={slips.error}
        onRowClick={(p) => setOpen(p.id)}
        empty={
          <Empty
            icon={Wallet}
            title={`No payslips for ${monthName(month, year)}`}
            hint="Mark attendance during the month, then generate payroll. Employees need a salary type and amount on their master record."
            action={
              <Button icon={Calculator} onClick={generate}>
                Generate payroll
              </Button>
            }
          />
        }
        columns={[
          {
            header: 'Employee',
            sort: (p) => p.employee.name,
            cell: (p) => (
              <div>
                <p className="font-medium text-foreground">{p.employee.name}</p>
                <p className="text-xs text-muted-foreground">{[p.employee.code, p.employee.designation].filter(Boolean).join(' · ')}</p>
              </div>
            ),
          },
          { header: 'Pay basis', cell: (p) => <span className="whitespace-nowrap">{money(p.salary_rate)} / {per(p.salary_type)}</span> },
          {
            header: 'Payable days',
            sort: (p) => Number(p.payable_days),
            cell: (p) => (
              <div className="whitespace-nowrap">
                <b>{Number(p.payable_days)}</b>
                <span className="text-xs text-muted-foreground"> / {p.days_in_month}</span>
                <p className="text-[11px] text-muted-foreground">
                  P{p.present_days} · ½{p.half_days} · L{p.leave_days} · A{p.absent_days}
                </p>
              </div>
            ),
          },
          { header: 'OT', cell: (p) => (Number(p.overtime_hours) ? `${Number(p.overtime_hours)} h` : '—') },
          { header: 'Gross', className: 'text-right', sort: (p) => Number(p.gross_amount), cell: (p) => <span className="tabular-nums">{money(p.gross_amount)}</span> },
          {
            header: 'Deductions',
            className: 'text-right',
            cell: (p) => {
              const d = Number(p.deductions) + Number(p.advance_recovery);
              return <span className="tabular-nums text-destructive">{d ? `− ${money(d)}` : '—'}</span>;
            },
          },
          { header: 'Net pay', className: 'text-right', sort: (p) => Number(p.net_amount), cell: (p) => <b className="tabular-nums">{money(p.net_amount)}</b> },
          { header: 'Status', sort: (p) => p.status, cell: (p) => <StatusBadge status={p.status} /> },
        ]}
      />

      {open !== null && <PayslipModal id={open} onClose={() => setOpen(null)} />}
      {payAll && (
        <PayForm
          title={`Pay ${approved} approved payslip(s)`}
          subtitle={`Total ${money(s?.by_status.APPROVED.net ?? 0)} for ${monthName(month, year)}`}
          saving={act.isPending}
          onClose={() => setPayAll(false)}
          onSubmit={(body) => act.mutate({ method: 'post', path: '/payroll/pay-all', body: { ...body, month, year }, success: 'Salaries marked as paid' }, { onSuccess: () => setPayAll(false) })}
        />
      )}
    </div>
  );
}

/* ───────────── Payslip detail ───────────── */

function PayslipModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { user } = useAuth();
  const canEdit = can(user, 'payroll', 'EDIT');
  const canDelete = can(user, 'payroll', 'DELETE');
  const canApprove = can(user, 'payroll', 'APPROVE');
  const canPay = can(user, 'payroll', 'MANAGE_SALARY');
  const q = useApiQuery<Payslip>(`/payslips/${id}`);
  const act = useAction(['/payslips', '/payroll', '/salary-advances']);
  const [edit, setEdit] = useState<{ allowances: string; deductions: string; advance_recovery: string; notes: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const p = q.data;

  const startEdit = () =>
    p && setEdit({ allowances: String(Number(p.allowances) || ''), deductions: String(Number(p.deductions) || ''), advance_recovery: String(Number(p.advance_recovery) || ''), notes: p.notes ?? '' });

  const preview = p && edit ? Number(p.basic_amount) + Number(p.overtime_amount) + (Number(edit.allowances) || 0) - (Number(edit.deductions) || 0) - (Number(edit.advance_recovery) || 0) : null;

  return (
    <Modal
      title={p ? `${p.employee.name} — ${monthName(p.month, p.year)}` : 'Payslip'}
      subtitle={p && <span className="font-mono">{p.code}</span>}
      size="lg"
      onClose={onClose}
      footer={
        p && (
          <>
            <Button variant="outline" icon={FileDown} onClick={() => downloadPayslipPdf(p)}>
              PDF
            </Button>
            {p.status === 'DRAFT' && !edit && (
              <>
                {canDelete && (
                  <Button
                    variant="ghost"
                    icon={Trash2}
                    onClick={() => confirmThen('Delete this draft payslip?', () => act.mutate({ method: 'del', path: `/payslips/${p.id}`, success: 'Payslip deleted' }, { onSuccess: onClose }))}
                  >
                    Delete
                  </Button>
                )}
                {canEdit && (
                  <Button variant="outline" onClick={startEdit}>
                    Adjust
                  </Button>
                )}
                {canApprove && (
                  <Button icon={BadgeCheck} loading={act.isPending} onClick={() => act.mutate({ method: 'post', path: `/payslips/${p.id}/approve`, success: 'Payslip approved' })}>
                    Approve
                  </Button>
                )}
              </>
            )}
            {canEdit && edit && (
              <>
                <Button variant="outline" onClick={() => setEdit(null)}>
                  Cancel
                </Button>
                <Button
                  loading={act.isPending}
                  disabled={preview !== null && preview < 0}
                  onClick={() =>
                    act.mutate(
                      {
                        method: 'put',
                        path: `/payslips/${p.id}`,
                        body: { allowances: Number(edit.allowances) || 0, deductions: Number(edit.deductions) || 0, advance_recovery: Number(edit.advance_recovery) || 0, notes: edit.notes },
                        success: 'Payslip updated',
                      },
                      { onSuccess: () => setEdit(null) },
                    )
                  }
                >
                  Save adjustments
                </Button>
              </>
            )}
            {p.status === 'APPROVED' && (
              <>
                {canEdit && (
                  <Button variant="outline" icon={RotateCcw} onClick={() => act.mutate({ method: 'post', path: `/payslips/${p.id}/revert`, success: 'Moved back to draft' })}>
                    Back to draft
                  </Button>
                )}
                {canPay && (
                  <Button variant="success" icon={Wallet} onClick={() => setPaying(true)}>
                    Pay {money(p.net_amount)}
                  </Button>
                )}
              </>
            )}
          </>
        )
      }
    >
      {!p ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={p.status} />
            {p.status === 'PAID' && (
              <span className="text-sm text-muted-foreground">
                Paid {date(p.paid_on)} by {methodLabel(p.payment_method)}
                {p.payment_ref ? ` · ref ${p.payment_ref}` : ''}
              </span>
            )}
          </div>
          {!!p.unmarked_days && p.status === 'DRAFT' && (
            <Callout tone="warning" icon={Info}>
              {p.unmarked_days} day(s) of this month have no attendance and are not paid. Mark them on the Attendance page and recalculate if needed.
            </Callout>
          )}
          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary mb-3">Attendance</p>
              <KeyValue
                items={[
                  ['Pay basis', `${money(p.salary_rate)} per ${per(p.salary_type)}`],
                  ['Days in month', p.days_in_month],
                  ['Present', p.present_days],
                  ['Half days', p.half_days],
                  ['Paid leave / holidays', `${p.leave_days} / ${p.holiday_days}`],
                  ['Absent', p.absent_days],
                  ['Payable days', <b key="pd">{Number(p.payable_days)}</b>],
                  ['Overtime', `${Number(p.overtime_hours)} h`],
                ]}
              />
            </div>
            <div className="rounded-xl border border-border p-4 space-y-2 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">Earnings & deductions</p>
              <Line label="Basic pay" value={money(p.basic_amount)} />
              <Line label="Overtime" value={money(p.overtime_amount)} />
              {edit ? (
                <>
                  <Input label="Allowances (₹)" type="number" min="0" value={edit.allowances} onChange={(e) => setEdit({ ...edit, allowances: e.target.value })} />
                  <Input label="Deductions (₹)" type="number" min="0" value={edit.deductions} hint="PF, ESI, damages, etc." onChange={(e) => setEdit({ ...edit, deductions: e.target.value })} />
                  <Input
                    label="Advance recovery (₹)"
                    type="number"
                    min="0"
                    max={p.advance_balance}
                    value={edit.advance_recovery}
                    hint={`Outstanding advance: ${money(p.advance_balance ?? 0)}`}
                    onChange={(e) => setEdit({ ...edit, advance_recovery: e.target.value })}
                  />
                  <TextArea label="Notes" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
                  <div className="border-t border-border pt-2">
                    <Line label={<b>Net pay</b>} value={<b className={preview! < 0 ? 'text-destructive' : ''}>{money(preview)}</b>} />
                  </div>
                </>
              ) : (
                <>
                  <Line label="Allowances" value={money(p.allowances)} />
                  <div className="border-t border-border pt-2">
                    <Line label="Gross" value={<b>{money(p.gross_amount)}</b>} />
                  </div>
                  <Line label="Deductions" value={<span className="text-destructive">− {money(p.deductions)}</span>} />
                  <Line label="Advance recovery" value={<span className="text-destructive">− {money(p.advance_recovery)}</span>} />
                  <div className="border-t border-border pt-2">
                    <Line label={<b>Net pay</b>} value={<b className="text-lg">{money(p.net_amount)}</b>} />
                  </div>
                  {!!p.advance_balance && <p className="text-xs text-muted-foreground">Outstanding advance before this payslip: {money(p.advance_balance)}</p>}
                  {p.notes && <p className="text-xs text-muted-foreground whitespace-pre-line">{p.notes}</p>}
                </>
              )}
            </div>
          </div>
          {(p.employee.bank_account || p.employee.bank_name) && (
            <p className="text-xs text-muted-foreground">
              Bank: {[p.employee.bank_name, p.employee.bank_account, p.employee.bank_ifsc].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      )}
      {paying && p && (
        <PayForm
          title={`Pay ${p.employee.name}`}
          subtitle={`Net pay ${money(p.net_amount)}`}
          saving={act.isPending}
          onClose={() => setPaying(false)}
          onSubmit={(body) => act.mutate({ method: 'post', path: `/payslips/${p.id}/pay`, body, success: 'Salary paid' }, { onSuccess: () => setPaying(false) })}
        />
      )}
    </Modal>
  );
}

function Line({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function PayForm({ title, subtitle, onClose, onSubmit, saving }: { title: string; subtitle?: string; onClose: () => void; onSubmit: (body: Record<string, unknown>) => void; saving?: boolean }) {
  const [paidOn, setPaidOn] = useState(toInputDate(new Date()));
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [ref, setRef] = useState('');
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="success" icon={Wallet} loading={saving} onClick={() => onSubmit({ paid_on: paidOn, payment_method: method, payment_ref: ref || undefined })}>
            Mark as paid
          </Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Input label="Paid on" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        <Select label="Method" options={PAYMENT_METHODS} value={method} onChange={(e) => setMethod(e.target.value)} />
        <Input label="Reference" className="sm:col-span-2" placeholder="UTR / cheque no. (optional)" value={ref} onChange={(e) => setRef(e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground mt-3">Any advance recovery on the payslip is deducted from the employee’s open advances when it is paid.</p>
    </Modal>
  );
}

/* ───────────── Employee view ───────────── */

function MyPayslips() {
  const q = useApiQuery<Payslip[]>('/payslips');
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="space-y-6">
      <PageHeader title="My payslips" subtitle="Your approved and paid salary slips." />
      <DataTable
        rows={q.data}
        loading={q.isLoading}
        error={q.error}
        onRowClick={(p) => setOpen(p.id)}
        empty={<Empty icon={Wallet} title="No payslips yet" hint="Payslips appear here once the accounts team approves them." />}
        columns={[
          { header: 'Month', cell: (p) => <b>{monthName(p.month, p.year)}</b>, sort: (p) => p.year * 100 + p.month },
          { header: 'Payable days', cell: (p) => `${Number(p.payable_days)} / ${p.days_in_month}` },
          { header: 'Gross', className: 'text-right', cell: (p) => money(p.gross_amount) },
          { header: 'Net pay', className: 'text-right', cell: (p) => <b>{money(p.net_amount)}</b> },
          { header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
          { header: 'Paid on', cell: (p) => date(p.paid_on) },
          {
            header: '',
            cell: (p) => (
              <Button
                size="sm"
                variant="outline"
                icon={Download}
                onClick={(e) => {
                  e.stopPropagation();
                  downloadPayslipPdf(p);
                }}
              >
                PDF
              </Button>
            ),
          },
        ]}
      />
      {open !== null && <PayslipModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
