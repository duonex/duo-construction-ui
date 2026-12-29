import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { can } from '@/lib/access';
import { date, humanize, money } from '@/lib/format';
import type { Tool, ToolRental } from '@/lib/types';
import {
  Button,
  Checkbox,
  Column,
  DataTable,
  FilterBar,
  IconButton,
  Input,
  KeyValue,
  Modal,
  PageHeader,
  SearchBox,
  SectionTitle,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

const CONDITION = ['GOOD', 'NEEDS_REPAIR', 'DAMAGED'].map((c) => ({ value: c, label: humanize(c) }));

export default function ToolsPage() {
  const { user } = useAuth();
  const store = can(user, 'materials_inventory', 'MANAGE_MATERIALS');
  const [search, setSearch] = useState('');
  const [ownership, setOwnership] = useState('');
  const [editing, setEditing] = useState<Tool | 'new' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const { data, isLoading, error } = useApiQuery<Tool[]>('/tools', { search: search.trim(), ownership });
  const act = useAction(['/tools']);
  const all = data ?? [];

  const cols: Column<Tool>[] = [
    {
      header: 'Tool',
      cell: (t) => (
        <div>
          <p className="font-medium text-foreground">{t.name}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-mono">{t.code}</span>
            {t.category && ` · ${t.category}`}
          </p>
        </div>
      ),
    },
    { header: 'Type', cell: (t) => <StatusBadge status={t.ownership === 'OWNED' ? 'ACTIVE' : 'PENDING'} label={t.ownership === 'OWNED' ? 'Owned' : 'Rented'} /> },
    { header: 'Total', className: 'text-right', cell: (t) => t.total_qty },
    { header: 'In store', className: 'text-right', cell: (t) => <span className={t.available_qty === 0 ? 'text-destructive font-semibold' : 'font-semibold'}>{t.available_qty}</span> },
    { header: 'On site', className: 'text-right', cell: (t) => t.issued_qty },
    { header: 'Condition', cell: (t) => <StatusBadge status={t.condition} /> },
    ...(store
      ? [
          {
            header: '',
            className: 'text-right whitespace-nowrap',
            cell: (t: Tool) => (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(t)} />
                <IconButton
                  icon={Trash2}
                  danger
                  title="Delete"
                  onClick={() => confirmThen(`Delete ${t.name}? Tools with request or rental history cannot be deleted.`, () => act.mutate({ method: 'del', path: `/tools/${t.id}`, success: 'Tool deleted' }))}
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
        title="Tools"
        subtitle="Owned and rented tools — what's in the store and what's out on site"
        actions={
          store && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              New tool
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Tool units" value={all.reduce((s, t) => s + t.total_qty, 0)} icon={Wrench} hint={`${all.length} tool types`} />
        <StatCard label="In store" value={all.reduce((s, t) => s + t.available_qty, 0)} icon={Wrench} tone="success" />
        <StatCard label="Out on site" value={all.reduce((s, t) => s + t.issued_qty, 0)} icon={Wrench} tone="info" />
      </div>
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search tool, code or category…" />
        <Select
          value={ownership}
          onChange={(e) => setOwnership(e.target.value)}
          placeholder="Owned & rented"
          options={[
            { value: 'OWNED', label: 'Owned' },
            { value: 'RENTED', label: 'Rented' },
          ]}
        />
      </FilterBar>
      <DataTable columns={cols} rows={data} loading={isLoading} error={error} onRowClick={(t) => setViewing(t.id)} />
      {viewing && <ToolDetail id={viewing} onClose={() => setViewing(null)} />}
      {editing && <ToolForm tool={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ToolDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: t, isLoading } = useApiQuery<Tool>(`/tools/${id}`);
  const rentals: ToolRental[] = Array.isArray(t?.active_rentals) ? t.active_rentals : [];
  return (
    <Modal title={t?.name ?? 'Tool'} subtitle={t?.code} onClose={onClose} size="lg">
      {isLoading || !t ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <KeyValue
            items={[
              ['Ownership', humanize(t.ownership)],
              ['Condition', humanize(t.condition)],
              ['Total units', t.total_qty],
              ['In store', t.available_qty],
              ['Purchase price', money(t.purchase_price)],
              ['Category', t.category ?? '—'],
            ]}
          />
          <div>
            <SectionTitle>On site now</SectionTitle>
            {!t.on_site?.length ? (
              <p className="text-sm text-muted-foreground">Nothing is out on site.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {t.on_site.map((o) => (
                  <li key={o.id} className="flex justify-between gap-4">
                    <Link to={`/tool-requests?open=${o.id}`} className="text-primary hover:underline">
                      {o.code} · {o.project.name}
                    </Link>
                    <span>
                      {o.qty_out} unit(s) · return by {date(o.expected_return_date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {t.ownership === 'RENTED' && (
            <div>
              <SectionTitle>Active rentals</SectionTitle>
              {!rentals.length ? (
                <p className="text-sm text-muted-foreground">No active rentals.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {rentals.map((r) => (
                    <li key={r.id} className="flex justify-between gap-4">
                      <span>
                        {r.code} · {r.vendor?.name}
                      </span>
                      <span>
                        {r.quantity} unit(s) · due {date(r.expected_return_date)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function ToolForm({ tool, onClose }: { tool: Tool | null; onClose: () => void }) {
  const act = useAction(['/tools']);
  const [f, setF] = useState({
    name: tool?.name ?? '',
    category: tool?.category ?? '',
    ownership: tool?.ownership ?? 'OWNED',
    total_qty: tool?.total_qty?.toString() ?? '1',
    purchase_price: tool?.purchase_price?.toString() ?? '',
    condition: tool?.condition ?? 'GOOD',
    description: tool?.description ?? '',
    is_active: tool?.is_active ?? true,
  });
  const owned = f.ownership === 'OWNED';
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      name: f.name,
      category: f.category || null,
      condition: f.condition,
      purchase_price: f.purchase_price === '' ? null : Number(f.purchase_price),
      description: f.description || null,
      is_active: f.is_active,
    };
    if (!tool) body.ownership = f.ownership;
    if (owned) body.total_qty = Number(f.total_qty) || 0;
    act.mutate(tool ? { method: 'put', path: `/tools/${tool.id}`, body, success: 'Tool updated' } : { method: 'post', path: '/tools', body, success: 'Tool created' }, { onSuccess: onClose });
  };
  return (
    <Modal
      title={tool ? `Edit ${tool.name}` : 'New tool'}
      subtitle={tool?.code}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="tool-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="tool-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="col-span-2" />
        <Input label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <Select
          label="Ownership"
          disabled={!!tool}
          value={f.ownership}
          onChange={(e) => setF({ ...f, ownership: e.target.value as Tool['ownership'] })}
          options={[
            { value: 'OWNED', label: 'Owned' },
            { value: 'RENTED', label: 'Rented (stock comes from rentals)' },
          ]}
        />
        {owned ? (
          <Input
            label="Total units owned"
            type="number"
            min="0"
            step="1"
            value={f.total_qty}
            onChange={(e) => setF({ ...f, total_qty: e.target.value })}
            hint={tool ? `${tool.issued_qty} currently on site` : undefined}
          />
        ) : (
          <p className="text-xs text-muted-foreground self-end pb-2">Units are added when you record a rental and removed when it is returned.</p>
        )}
        <Input label="Purchase price (₹)" type="number" min="0" step="0.01" value={f.purchase_price} onChange={(e) => setF({ ...f, purchase_price: e.target.value })} />
        <Select label="Condition" value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as Tool['condition'] })} options={CONDITION} />
        <TextArea label="Description" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="col-span-2" />
        <Checkbox label="Active" checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} />
      </form>
    </Modal>
  );
}
