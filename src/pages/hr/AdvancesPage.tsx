import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HandCoins, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { can } from '@/lib/access';
import { date, money, toInputDate } from '@/lib/format';
import type { SalaryAdvance } from '@/lib/types';
import { Button, DataTable, Empty, FilterBar, IconButton, Input, Modal, PageHeader, Select, StatCard, TextArea } from '@/components/erp/ui';
import { methodLabel, PAYMENT_METHODS } from '@/components/erp/billing';
import { confirmThen } from '@/components/erp/dialogs';

export default function AdvancesPage() {
  const { user } = useAuth();
  const canCreate = can(user, 'salary_advances', 'CREATE');
  const canEdit = can(user, 'salary_advances', 'EDIT');
  const canDelete = can(user, 'salary_advances', 'DELETE');
  const manager = canCreate || canEdit || can(user, 'salary_advances', 'APPROVE_PAYMENT');
  const [params, setParams] = useSearchParams();
  const [employee, setEmployee] = useState('');
  const [openOnly, setOpenOnly] = useState('open');
  const [editing, setEditing] = useState<SalaryAdvance | 'new' | null>(null);
  const employees = useMasterOptions('EMPLOYEE', {}, manager);
  const q = useApiQuery<SalaryAdvance[]>('/salary-advances', { user_master_id: employee || undefined, open: openOnly === 'open' || undefined });
  const act = useAction(['/salary-advances', '/payslips', '/payroll']);

  useEffect(() => {
    if (params.get('new') && manager) {
      setEditing('new');
      setParams({}, { replace: true });
    }
  }, [params, manager, setParams]);

  const rows = q.data ?? [];
  const outstanding = rows.reduce((s, a) => s + a.balance, 0);
  const given = rows.reduce((s, a) => s + Number(a.amount), 0);
  const people = new Set(rows.filter((a) => a.balance > 0).map((a) => a.user_master_id)).size;

  return (
    <div className="space-y-6">
      <PageHeader
        title={manager ? 'Salary advances' : 'My advances'}
        subtitle="Money paid ahead of salary. Recover it from payslips through Payroll → Adjust."
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Give advance
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Outstanding" value={money(outstanding)} icon={HandCoins} tone="warning" hint="Still to be recovered" />
        <StatCard label="Given (listed)" value={money(given)} icon={HandCoins} tone="info" />
        <StatCard label="Employees with balance" value={people} icon={HandCoins} tone="primary" />
      </div>
      <FilterBar>
        {manager && <Select options={employees.options} placeholder="All employees" value={employee} onChange={(e) => setEmployee(e.target.value)} />}
        <Select
          options={[
            { value: 'open', label: 'Only with balance' },
            { value: 'all', label: 'All advances' },
          ]}
          value={openOnly}
          onChange={(e) => setOpenOnly(e.target.value)}
        />
      </FilterBar>
      <DataTable
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        empty={
          <Empty
            icon={HandCoins}
            title="No advances"
            hint={openOnly === 'open' ? 'Nothing is outstanding.' : undefined}
            action={
              canCreate && (
                <Button icon={Plus} onClick={() => setEditing('new')}>
                  Give advance
                </Button>
              )
            }
          />
        }
        columns={[
          { header: 'Code', cell: (a) => <span className="font-mono text-xs">{a.code}</span>, sort: (a) => a.id },
          { header: 'Date', cell: (a) => date(a.advance_date), sort: (a) => a.advance_date },
          {
            header: 'Employee',
            sort: (a) => a.employee.name,
            cell: (a) => (
              <div>
                <p className="font-medium">{a.employee.name}</p>
                <p className="text-xs text-muted-foreground">{a.employee.designation}</p>
              </div>
            ),
          },
          { header: 'Reason', cell: (a) => <span className="text-muted-foreground">{a.reason ?? '—'}</span> },
          { header: 'Method', cell: (a) => methodLabel(a.method) },
          { header: 'Amount', className: 'text-right', sort: (a) => Number(a.amount), cell: (a) => money(a.amount) },
          {
            header: 'Recovered',
            className: 'text-right',
            cell: (a) => (
              <div className="min-w-[110px]">
                <span className="text-emerald-600">{money(a.recovered_amount)}</span>
                <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (Number(a.recovered_amount) / Number(a.amount)) * 100)}%` }} />
                </div>
              </div>
            ),
          },
          { header: 'Balance', className: 'text-right', sort: (a) => a.balance, cell: (a) => <b className={a.balance > 0 ? 'text-destructive' : 'text-emerald-600'}>{a.balance > 0 ? money(a.balance) : 'Settled'}</b> },
          ...(canEdit || canDelete
            ? [
                {
                  header: '',
                  cell: (a: SalaryAdvance) => (
                    <div className="flex justify-end">
                      {canEdit && <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(a)} />}
                      <IconButton
                        icon={Trash2}
                        title={Number(a.recovered_amount) > 0 ? 'Partly recovered — cannot delete' : 'Delete'}
                        danger
                        disabled={Number(a.recovered_amount) > 0}
                        onClick={() => confirmThen(`Delete advance ${a.code}?`, () => act.mutate({ method: 'del', path: `/salary-advances/${a.id}`, success: 'Advance deleted' }))}
                      />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      {editing && <AdvanceForm advance={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AdvanceForm({ advance, onClose }: { advance: SalaryAdvance | null; onClose: () => void }) {
  const employees = useMasterOptions('EMPLOYEE');
  const act = useAction(['/salary-advances', '/payslips', '/payroll']);
  const [f, setF] = useState({
    user_master_id: advance ? String(advance.user_master_id) : '',
    amount: advance ? String(Number(advance.amount)) : '',
    advance_date: toInputDate(advance?.advance_date ?? new Date()),
    method: advance?.method ?? 'CASH',
    reason: advance?.reason ?? '',
  });
  const save = () =>
    act.mutate(
      advance
        ? { method: 'put', path: `/salary-advances/${advance.id}`, body: { amount: Number(f.amount), advance_date: f.advance_date, method: f.method, reason: f.reason }, success: 'Advance updated' }
        : { method: 'post', path: '/salary-advances', body: { ...f, user_master_id: Number(f.user_master_id), amount: Number(f.amount) }, success: 'Advance recorded' },
      { onSuccess: onClose },
    );
  return (
    <Modal
      title={advance ? `Edit ${advance.code}` : 'Give salary advance'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={act.isPending} disabled={!f.user_master_id || !(Number(f.amount) > 0)} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Select
          label="Employee"
          className="sm:col-span-2"
          options={employees.options}
          placeholder="Select employee…"
          value={f.user_master_id}
          disabled={!!advance}
          onChange={(e) => setF({ ...f, user_master_id: e.target.value })}
        />
        <Input
          label="Amount (₹)"
          type="number"
          min="1"
          value={f.amount}
          onChange={(e) => setF({ ...f, amount: e.target.value })}
          hint={advance && Number(advance.recovered_amount) > 0 ? `At least ${money(advance.recovered_amount)} (already recovered)` : undefined}
        />
        <Input label="Date" type="date" value={f.advance_date} onChange={(e) => setF({ ...f, advance_date: e.target.value })} />
        <Select label="Paid by" options={PAYMENT_METHODS} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as typeof f.method })} />
        <TextArea label="Reason" className="sm:col-span-2" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      </div>
    </Modal>
  );
}
