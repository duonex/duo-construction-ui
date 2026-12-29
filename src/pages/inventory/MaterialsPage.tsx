import { useState } from 'react';
import { AlertTriangle, ArrowDownToLine, IndianRupee, Package, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions, useProjectOptions } from '@/hooks/use-lookups';
import { can } from '@/lib/access';
import { date, money, qty, toInputDate } from '@/lib/format';
import type { Material, MaterialTransaction } from '@/lib/types';
import {
  Button,
  Checkbox,
  Column,
  DataTable,
  FilterBar,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SearchBox,
  Select,
  StatCard,
  StatusBadge,
  Tabs,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

export default function MaterialsPage() {
  const { user } = useAuth();
  const store = can(user, 'materials_inventory', 'MANAGE_MATERIALS');
  const canLedger = store || can(user, 'purchases_vendors', 'VIEW') || can(user, 'accounts_finance', 'VIEW');
  const [tab, setTab] = useState<'stock' | 'ledger'>('stock');
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<Material | 'new' | null>(null);
  const [stockIn, setStockIn] = useState<Material | null>(null);
  const [adjust, setAdjust] = useState<Material | null>(null);
  const { data, isLoading, error } = useApiQuery<Material[]>('/materials', { search: search.trim(), low_stock: lowOnly });
  const act = useAction(['/materials', '/material-transactions']);

  const all = data ?? [];
  const stockValue = all.reduce((s, m) => s + Number(m.current_stock) * Number(m.standard_rate ?? 0), 0);

  const columns: Column<Material>[] = [
    {
      header: 'Material',
      cell: (m) => (
        <div>
          <p className="font-medium text-foreground">{m.name}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{m.code}</span>
            {m.category && ` · ${m.category}`}
          </p>
        </div>
      ),
    },
    {
      header: 'In stock',
      cell: (m) => (
        <span className={`font-semibold ${m.is_low_stock ? 'text-destructive' : ''} inline-flex items-center gap-1`}>
          {m.is_low_stock && <AlertTriangle className="w-3.5 h-3.5" />}
          {qty(m.current_stock)} {m.unit}
        </span>
      ),
    },
    { header: 'Min. level', cell: (m) => `${qty(m.min_stock)} ${m.unit}` },
    { header: 'Std. rate', cell: (m) => (m.standard_rate != null ? `${money(m.standard_rate)}/${m.unit}` : '—') },
    { header: 'Status', cell: (m) => <StatusBadge status={m.is_active ? 'ACTIVE' : 'INACTIVE'} /> },
    ...(store
      ? [
          {
            header: '',
            className: 'text-right whitespace-nowrap',
            cell: (m: Material) => (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="outline" icon={ArrowDownToLine} onClick={() => setStockIn(m)}>
                  Stock in
                </Button>
                <IconButton icon={SlidersHorizontal} title="Adjust stock" onClick={() => setAdjust(m)} />
                <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(m)} />
                <IconButton
                  icon={Trash2}
                  title="Delete"
                  danger
                  onClick={() => confirmThen(`Delete ${m.name}? Materials with stock history cannot be deleted — deactivate them instead.`, () => act.mutate({ method: 'del', path: `/materials/${m.id}`, success: 'Material deleted' }))}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Materials"
        subtitle="Material master, current stock and the stock ledger"
        actions={
          store && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              New material
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Materials" value={all.length} icon={Package} />
        <StatCard label="Below minimum level" value={all.filter((m) => m.is_low_stock).length} icon={AlertTriangle} tone="warning" onClick={() => setLowOnly(true)} />
        <StatCard label="Stock value (std. rate)" value={money(stockValue)} icon={IndianRupee} tone="success" />
      </div>

      {canLedger && (
        <Tabs<'stock' | 'ledger'>
          tabs={[
            { value: 'stock', label: 'Stock' },
            { value: 'ledger', label: 'Stock ledger' },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}

      {tab === 'stock' ? (
        <>
          <FilterBar>
            <SearchBox value={search} onChange={setSearch} placeholder="Search material, code or category…" />
            <Checkbox label="Low stock only" checked={lowOnly} onChange={setLowOnly} />
          </FilterBar>
          <DataTable columns={columns} rows={data} loading={isLoading} error={error} />
        </>
      ) : (
        <Ledger materials={all} />
      )}

      {editing && <MaterialForm material={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {stockIn && <StockIn material={stockIn} onClose={() => setStockIn(null)} />}
      {adjust && <Adjust material={adjust} onClose={() => setAdjust(null)} />}
    </div>
  );
}

function Ledger({ materials }: { materials: Material[] }) {
  const { user } = useAuth();
  const [materialId, setMaterialId] = useState('');
  const [type, setType] = useState('');
  const [payment, setPayment] = useState('');
  const projects = useProjectOptions();
  const [projectId, setProjectId] = useState('');
  const q = useApiQuery<MaterialTransaction[]>('/material-transactions', { material_id: materialId, type, payment_status: payment, project_id: projectId });
  const act = useAction(['/material-transactions']);
  const canPay = can(user, 'purchases_vendors', 'APPROVE_PAYMENT') || can(user, 'accounts_finance', 'APPROVE_PAYMENT');

  const cols: Column<MaterialTransaction>[] = [
    { header: 'Date', cell: (t) => date(t.txn_date) },
    { header: 'Material', cell: (t) => t.material.name },
    { header: 'Type', cell: (t) => <StatusBadge status={t.txn_type} label={t.txn_type === 'ADJUSTMENT' ? 'Adjust' : t.txn_type} /> },
    { header: 'Qty', className: 'text-right', cell: (t) => `${t.txn_type === 'OUT' ? '−' : ''}${qty(t.quantity)} ${t.material.unit}` },
    { header: 'Balance', className: 'text-right', cell: (t) => qty(t.balance_after) },
    { header: 'Amount', className: 'text-right', cell: (t) => money(t.amount) },
    {
      header: 'Reference',
      cell: (t) => (
        <div className="text-xs">
          {t.supplier && <p>{t.supplier.name}</p>}
          {t.invoice_no && <p className="text-muted-foreground">Inv. {t.invoice_no}</p>}
          {t.project && <p>{t.project.name}</p>}
          {t.material_request && <p className="font-mono text-muted-foreground">{t.material_request.code}</p>}
          {t.notes && <p className="text-muted-foreground italic">{t.notes}</p>}
        </div>
      ),
    },
    {
      header: 'Payment',
      cell: (t) =>
        t.txn_type !== 'IN' ? (
          '—'
        ) : canPay ? (
          <button
            title="Toggle payment status"
            onClick={() =>
              act.mutate({
                method: 'patch',
                path: `/material-transactions/${t.id}/payment-status`,
                body: { payment_status: t.payment_status === 'PAID' ? 'PENDING' : 'PAID' },
                success: 'Payment status updated',
              })
            }
          >
            <StatusBadge status={t.payment_status ?? 'PENDING'} />
          </button>
        ) : (
          <StatusBadge status={t.payment_status ?? 'PENDING'} />
        ),
    },
  ];

  return (
    <>
      <FilterBar>
        <Select value={materialId} onChange={(e) => setMaterialId(e.target.value)} placeholder="All materials" options={materials.map((m) => ({ value: m.id, label: m.name }))} />
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="All projects" options={projects.options} />
        <Select
          value={type}
          onChange={(e) => setType(e.target.value)}
          placeholder="All movements"
          options={[
            { value: 'IN', label: 'Stock in' },
            { value: 'OUT', label: 'Issued' },
            { value: 'ADJUSTMENT', label: 'Adjustments' },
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
      </FilterBar>
      <DataTable columns={cols} rows={q.data} loading={q.isLoading} error={q.error} />
    </>
  );
}

function MaterialForm({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const act = useAction(['/materials', '/material-transactions']);
  const [f, setF] = useState({
    name: material?.name ?? '',
    category: material?.category ?? '',
    unit: material?.unit ?? '',
    min_stock: material?.min_stock?.toString() ?? '0',
    standard_rate: material?.standard_rate?.toString() ?? '',
    opening_stock: '',
    description: material?.description ?? '',
    is_active: material?.is_active ?? true,
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      name: f.name,
      category: f.category || null,
      unit: f.unit,
      min_stock: Number(f.min_stock) || 0,
      standard_rate: f.standard_rate === '' ? null : Number(f.standard_rate),
      description: f.description || null,
      is_active: f.is_active,
    };
    if (!material && f.opening_stock) body.opening_stock = Number(f.opening_stock);
    act.mutate(
      material ? { method: 'put', path: `/materials/${material.id}`, body, success: 'Material updated' } : { method: 'post', path: '/materials', body, success: 'Material created' },
      { onSuccess: onClose },
    );
  };
  return (
    <Modal
      title={material ? `Edit ${material.name}` : 'New material'}
      subtitle={material?.code}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="mat-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="mat-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="col-span-2" />
        <Input label="Category" placeholder="Cement, Steel…" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <Input label="Unit" required placeholder="bag, kg, cft, nos" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        <Input label="Minimum stock level" type="number" step="0.001" min="0" value={f.min_stock} onChange={(e) => setF({ ...f, min_stock: e.target.value })} />
        <Input label="Standard rate (₹)" type="number" step="0.01" min="0" value={f.standard_rate} onChange={(e) => setF({ ...f, standard_rate: e.target.value })} />
        {!material && (
          <Input label="Opening stock" type="number" step="0.001" min="0" value={f.opening_stock} onChange={(e) => setF({ ...f, opening_stock: e.target.value })} hint="Recorded as an adjustment in the ledger" />
        )}
        <TextArea label="Description" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="col-span-2" />
        <Checkbox label="Active" checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} />
        {material && <p className="col-span-2 text-xs text-muted-foreground">Stock can only change through stock-in, issues and adjustments.</p>}
      </form>
    </Modal>
  );
}

function StockIn({ material, onClose }: { material: Material; onClose: () => void }) {
  const suppliers = useMasterOptions('SUPPLIER');
  const projects = useProjectOptions({ openOnly: true });
  const act = useAction(['/materials', '/material-transactions']);
  const [f, setF] = useState({
    quantity: '',
    supplier_id: '',
    rate: material.standard_rate?.toString() ?? '',
    invoice_no: '',
    payment_status: 'PENDING',
    txn_date: toInputDate(new Date()),
    project_id: '',
    notes: '',
  });
  const total = (Number(f.quantity) || 0) * (Number(f.rate) || 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    act.mutate(
      {
        method: 'post',
        path: `/materials/${material.id}/stock-in`,
        body: {
          ...f,
          quantity: Number(f.quantity),
          supplier_id: f.supplier_id ? Number(f.supplier_id) : null,
          rate: f.rate === '' ? null : Number(f.rate),
          project_id: f.project_id ? Number(f.project_id) : null,
          invoice_no: f.invoice_no || null,
          notes: f.notes || null,
        },
        success: `${f.quantity} ${material.unit} added`,
      },
      { onSuccess: onClose },
    );
  };
  return (
    <Modal
      title={`Stock in — ${material.name}`}
      subtitle={`Current stock ${qty(material.current_stock)} ${material.unit}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="in-form" loading={act.isPending}>
            Receive
          </Button>
        </>
      }
    >
      <form id="in-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Input label={`Quantity (${material.unit})`} type="number" step="0.001" min="0" required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        <Input label="Rate (₹)" type="number" step="0.01" min="0" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
        <Select label="Supplier" value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })} placeholder="—" options={suppliers.options} className="col-span-2" />
        <Input label="Invoice no." value={f.invoice_no} onChange={(e) => setF({ ...f, invoice_no: e.target.value })} />
        <Input label="Received on" type="date" value={f.txn_date} onChange={(e) => setF({ ...f, txn_date: e.target.value })} />
        <Select
          label="Payment"
          value={f.payment_status}
          onChange={(e) => setF({ ...f, payment_status: e.target.value })}
          options={[
            { value: 'PENDING', label: 'Unpaid' },
            { value: 'PAID', label: 'Paid' },
          ]}
        />
        <Select label="Delivered for site (optional)" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} placeholder="Central store" options={projects.options} />
        <TextArea label="Notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="col-span-2" />
        <p className="col-span-2 text-right text-sm">
          Amount <span className="font-bold text-lg">{money(total)}</span>
        </p>
      </form>
    </Modal>
  );
}

function Adjust({ material, onClose }: { material: Material; onClose: () => void }) {
  const act = useAction(['/materials', '/material-transactions']);
  const [direction, setDirection] = useState<'add' | 'remove'>('remove');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const delta = (Number(amount) || 0) * (direction === 'remove' ? -1 : 1);
  return (
    <Modal
      title={`Adjust stock — ${material.name}`}
      subtitle={`Current stock ${qty(material.current_stock)} ${material.unit} → ${qty(Number(material.current_stock) + delta)} ${material.unit}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!delta || !notes.trim()}
            loading={act.isPending}
            onClick={() => act.mutate({ method: 'post', path: `/materials/${material.id}/adjust`, body: { quantity: delta, notes }, success: 'Stock adjusted' }, { onSuccess: onClose })}
          >
            Adjust
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label="Adjustment"
          value={direction}
          onChange={(e) => setDirection(e.target.value as 'add' | 'remove')}
          options={[
            { value: 'remove', label: 'Remove (damage, wastage, count shortfall)' },
            { value: 'add', label: 'Add (count surplus, returned from site)' },
          ]}
        />
        <Input label={`Quantity (${material.unit})`} type="number" step="0.001" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <TextArea label="Reason (required)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
