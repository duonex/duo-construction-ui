import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Power, Trash2, KeyRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useRoles } from '@/hooks/use-lookups';
import { can, isAdmin } from '@/lib/access';
import { date, money, nullify, toInputDate } from '@/lib/format';
import type { MasterType, RbacModuleKey, UserMaster } from '@/lib/types';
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
  SectionTitle,
  Select,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

const TYPES: Record<string, { type: MasterType; title: string; singular: string; subtitle: string }> = {
  clients: { type: 'CLIENT', title: 'Clients', singular: 'Client', subtitle: 'Customers who own projects; can be given portal access' },
  employees: { type: 'EMPLOYEE', title: 'Employees', singular: 'Employee', subtitle: 'Staff with one or more roles and optional app login' },
  subcontractors: { type: 'SUBCONTRACTOR', title: 'Sub Contractors', singular: 'Sub Contractor', subtitle: 'Specialist contractors assigned to sites' },
  suppliers: { type: 'SUPPLIER', title: 'Suppliers', singular: 'Supplier', subtitle: 'Material suppliers and tool rental vendors' },
};

export default function MastersPage() {
  const { type: slug = '' } = useParams();
  const cfg = TYPES[slug];
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [role, setRole] = useState('');
  const [editing, setEditing] = useState<UserMaster | 'new' | null>(null);

  const { data, isLoading, error } = useApiQuery<UserMaster[]>(
    cfg ? '/user-masters' : null,
    { type: cfg?.type, search: search.trim(), active, role },
  );
  const roles = useRoles(cfg?.type === 'EMPLOYEE');
  const act = useAction(['/user-masters', '/roles']);

  if (!cfg) return <Navigate to="/" replace />;
  const t = cfg.type;
  const rbacModule: RbacModuleKey = t === 'EMPLOYEE' ? 'employees' : t === 'CLIENT' ? 'projects' : 'purchases_vendors';
  const canCreate = can(user, rbacModule, 'CREATE');
  const canEdit = can(user, rbacModule, 'EDIT');
  const canDelete = can(user, rbacModule, 'DELETE');
  const hasRowActions = canEdit || canDelete;

  const columns: Column<UserMaster>[] = [
    {
      header: 'Code',
      cell: (m) => <span className="font-mono text-xs">{m.code}</span>,
    },
    {
      header: t === 'EMPLOYEE' ? 'Name' : 'Name / Company',
      cell: (m) => (
        <div>
          <p className="font-medium text-foreground">{m.name}</p>
          <p className="text-xs text-muted-foreground">
            {t === 'EMPLOYEE' ? m.designation : t === 'SUBCONTRACTOR' ? m.trade : m.company_name !== m.name ? m.company_name : m.contact_person}
          </p>
        </div>
      ),
    },
    {
      header: 'Contact',
      cell: (m) => (
        <div className="text-xs">
          <p>{m.phone ?? '—'}</p>
          <p className="text-muted-foreground">{m.email}</p>
        </div>
      ),
    },
    ...(t === 'EMPLOYEE'
      ? [
          {
            header: 'Roles',
            cell: (m: UserMaster) => (
              <div className="flex flex-wrap gap-1">
                {m.roles.map((r) => (
                  <span key={r.id} className="px-2 py-0.5 rounded-full text-[11px] bg-primary/10 text-primary border border-primary/20">
                    {r.name}
                  </span>
                ))}
                {!m.roles.length && <span className="text-muted-foreground text-xs">No role</span>}
              </div>
            ),
          },
        ]
      : []),
    ...(t === 'CLIENT' || t === 'SUBCONTRACTOR' || t === 'SUPPLIER'
      ? [{ header: 'GST', cell: (m: UserMaster) => <span className="font-mono text-xs">{m.gst_no ?? '—'}</span> }]
      : []),
    ...(t === 'CLIENT' || t === 'EMPLOYEE'
      ? [
          {
            header: 'Login',
            cell: (m: UserMaster) =>
              m.can_login ? (
                <div className="text-xs">
                  <p className="font-mono">{m.username}</p>
                  <p className="text-muted-foreground">{m.last_login ? `Last: ${date(m.last_login)}` : 'Never signed in'}</p>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">No access</span>
              ),
          },
        ]
      : []),
    {
      header: t === 'CLIENT' ? 'Projects' : 'Sites',
      cell: (m) => (t === 'CLIENT' ? m._count?.client_projects : m._count?.project_memberships) ?? 0,
    },
    { header: 'Status', cell: (m) => <StatusBadge status={m.is_active ? 'ACTIVE' : 'INACTIVE'} /> },
    ...(hasRowActions
      ? [
          {
            header: '',
            className: 'text-right whitespace-nowrap',
            cell: (m: UserMaster) => (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {canEdit && <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(m)} />}
                {canEdit && (
                  <IconButton
                    icon={Power}
                    title={m.is_active ? 'Deactivate' : 'Activate'}
                    disabled={m.id === user?.id}
                    onClick={() =>
                      act.mutate({
                        method: 'patch',
                        path: `/user-masters/${m.id}/status`,
                        body: { is_active: !m.is_active },
                        success: m.is_active ? `${m.name} deactivated` : `${m.name} activated`,
                      })
                    }
                  />
                )}
                {canDelete && (
                  <IconButton
                    icon={Trash2}
                    title="Delete"
                    danger
                    disabled={m.id === user?.id}
                    onClick={() =>
                      confirmThen(`Delete ${m.name}? Their history is kept but they will disappear from lists.`, () => act.mutate({ method: 'del', path: `/user-masters/${m.id}`, success: 'Deleted' }))
                    }
                  />
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={cfg.title}
        subtitle={cfg.subtitle}
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Add {cfg.singular}
            </Button>
          )
        }
      />
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, code, phone, email…" />
        {t === 'EMPLOYEE' && (
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="All roles"
            options={roles.rows.map((r) => ({ value: r.code, label: r.name }))}
          />
        )}
        <Select
          value={active}
          onChange={(e) => setActive(e.target.value)}
          placeholder="Active & inactive"
          options={[
            { value: 'true', label: 'Active only' },
            { value: 'false', label: 'Inactive only' },
          ]}
        />
      </FilterBar>
      <DataTable
        columns={columns}
        rows={data}
        loading={isLoading}
        error={error}
        onRowClick={canEdit ? (m) => setEditing(m) : undefined}
      />
      {editing && (
        <MasterForm
          type={t}
          singular={cfg.singular}
          master={editing === 'new' ? null : editing}
          canAssignRoles={admin}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function MasterForm({ type, singular, master, canAssignRoles, onClose }: { type: MasterType; singular: string; master: UserMaster | null; canAssignRoles: boolean; onClose: () => void }) {
  const canLoginType = type === 'CLIENT' || type === 'EMPLOYEE';
  const roles = useRoles(type === 'EMPLOYEE');
  const act = useAction(['/user-masters', '/roles', '/projects']);
  const [f, setF] = useState(() => ({
    name: master?.name ?? '',
    company_name: master?.company_name ?? '',
    contact_person: master?.contact_person ?? '',
    email: master?.email ?? '',
    phone: master?.phone ?? '',
    alt_phone: master?.alt_phone ?? '',
    address: master?.address ?? '',
    city: master?.city ?? '',
    state: master?.state ?? '',
    pincode: master?.pincode ?? '',
    gst_no: master?.gst_no ?? '',
    pan_no: master?.pan_no ?? '',
    designation: master?.designation ?? '',
    joining_date: toInputDate(master?.joining_date),
    salary_type: master?.salary_type ?? '',
    salary_amount: master?.salary_amount?.toString() ?? '',
    trade: master?.trade ?? '',
    bank_name: master?.bank_name ?? '',
    bank_account: master?.bank_account ?? '',
    bank_ifsc: master?.bank_ifsc ?? '',
    notes: master?.notes ?? '',
    is_active: master?.is_active ?? true,
    can_login: master?.can_login ?? false,
    username: master?.username ?? '',
    password: '',
    roles: master?.role_codes?.[0] ? [master.role_codes[0]] : ([] as string[]),
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { password, roles: roleCodes, salary_amount, can_login, username, ...rest } = f;
    const body: Record<string, unknown> = {
      ...nullify(rest),
      master_type: type,
      salary_amount: salary_amount === '' ? null : Number(salary_amount),
    };
    if (type === 'EMPLOYEE' && canAssignRoles) body.roles = roleCodes;
    if (canLoginType) {
      body.can_login = can_login;
      if (can_login) {
        body.username = username || null;
        if (password) body.password = password;
      }
    }
    act.mutate(
      master
        ? { method: 'put', path: `/user-masters/${master.id}`, body, success: `${singular} updated` }
        : { method: 'post', path: '/user-masters', body, success: `${singular} created` },
      { onSuccess: onClose },
    );
  };

  const company = type !== 'EMPLOYEE';
  const pickRoles = useMemo(() => roles.rows, [roles.rows]);
  const selectedRole = f.roles[0] ?? '';
  const selectedRoleInfo = useMemo(
    () => pickRoles.find((r) => r.code === selectedRole),
    [pickRoles, selectedRole],
  );

  return (
    <Modal
      title={master ? `Edit ${singular}` : `New ${singular}`}
      subtitle={master?.code}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="master-form" loading={act.isPending}>
            {master ? 'Save changes' : `Create ${singular}`}
          </Button>
        </>
      }
    >
      <form id="master-form" onSubmit={submit} className="space-y-6">
        <div>
          <SectionTitle>Profile</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label={type === 'EMPLOYEE' ? 'Full name' : 'Name'} required value={f.name} onChange={set('name')} />
            {company && <Input label="Company name" value={f.company_name} onChange={set('company_name')} />}
            {(type === 'SUPPLIER' || type === 'SUBCONTRACTOR') && <Input label="Contact person" value={f.contact_person} onChange={set('contact_person')} />}
            {type === 'SUBCONTRACTOR' && <Input label="Trade" placeholder="Electrical, Plumbing…" value={f.trade} onChange={set('trade')} />}
            {type === 'EMPLOYEE' && (
              <>
                <Input label="Designation" value={f.designation} onChange={set('designation')} />
                <Input label="Joining date" type="date" value={f.joining_date} onChange={set('joining_date')} />
                <Select
                  label="Salary basis"
                  value={f.salary_type}
                  onChange={set('salary_type')}
                  placeholder="—"
                  options={[
                    { value: 'DAY', label: 'Per day' },
                    { value: 'WEEK', label: 'Per week' },
                    { value: 'MONTH', label: 'Per month' },
                  ]}
                />
                <Input label="Salary amount (₹)" type="number" min="0" step="0.01" value={f.salary_amount} onChange={set('salary_amount')} />
              </>
            )}
          </div>
        </div>

        <div>
          <SectionTitle>Contact</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Phone" value={f.phone} onChange={set('phone')} />
            <Input label="Alternate phone" value={f.alt_phone} onChange={set('alt_phone')} />
            <Input label="Email" type="email" value={f.email} onChange={set('email')} className="sm:col-span-2" />
            <TextArea label="Address" rows={2} value={f.address} onChange={set('address')} className="sm:col-span-2" />
            <Input label="City" value={f.city} onChange={set('city')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="State" value={f.state} onChange={set('state')} />
              <Input label="Pincode" value={f.pincode} onChange={set('pincode')} />
            </div>
          </div>
        </div>

        <div>
          <SectionTitle>Tax & bank</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {type !== 'EMPLOYEE' && <Input label="GST No." value={f.gst_no} onChange={set('gst_no')} />}
            <Input label="PAN No." value={f.pan_no} onChange={set('pan_no')} />
            {type !== 'CLIENT' && (
              <>
                <Input label="Bank name" value={f.bank_name} onChange={set('bank_name')} />
                <Input label="Account no." value={f.bank_account} onChange={set('bank_account')} />
                <Input label="IFSC" value={f.bank_ifsc} onChange={set('bank_ifsc')} />
              </>
            )}
          </div>
        </div>

        {type === 'EMPLOYEE' && canAssignRoles && (
          <div>
            <SectionTitle>Role</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Employee role"
                placeholder="Select a role"
                value={selectedRole}
                onChange={(e) =>
                  setF((p) => ({
                    ...p,
                    roles: e.target.value ? [e.target.value] : [],
                  }))
                }
                options={pickRoles.map((r) => ({ value: r.code, label: r.name }))}
                hint={selectedRoleInfo?.description}
              />
            </div>
          </div>
        )}

        {canLoginType && (
          <div>
            <SectionTitle>
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> App access
              </span>
            </SectionTitle>
            <Checkbox
              label={type === 'CLIENT' ? 'Allow this client to sign in to the client portal' : 'Allow this employee to sign in'}
              checked={f.can_login}
              onChange={(v) => setF((p) => ({ ...p, can_login: v }))}
            />
            {f.can_login && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
                <Input label="Username" value={f.username} onChange={set('username')} hint="Users may also sign in with their email" />
                <Input
                  label={master?.can_login ? 'New password' : 'Password'}
                  type="password"
                  autoComplete="new-password"
                  required={!master?.can_login}
                  minLength={6}
                  placeholder={master?.can_login ? 'Leave blank to keep' : 'At least 6 characters'}
                  value={f.password}
                  onChange={set('password')}
                />
              </div>
            )}
          </div>
        )}

        <div className="space-y-3">
          <TextArea label="Notes" rows={2} value={f.notes} onChange={set('notes')} />
          <Checkbox label="Active" checked={f.is_active} onChange={(v) => setF((p) => ({ ...p, is_active: v }))} />
          {master && type === 'EMPLOYEE' && master.salary_amount != null && (
            <p className="text-xs text-muted-foreground">Current salary: {money(master.salary_amount)}</p>
          )}
        </div>
      </form>
    </Modal>
  );
}
