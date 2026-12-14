import { useState } from 'react';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAction } from '@/hooks/use-api';
import { useRoles } from '@/hooks/use-lookups';
import type { Role } from '@/lib/types';
import { Button, Column, DataTable, IconButton, Input, Modal, PageHeader, TextArea } from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

export default function RolesPage() {
  const { rows, isLoading, error } = useRoles();
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const act = useAction(['/roles']);

  const columns: Column<Role>[] = [
    { header: 'Code', cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      header: 'Role',
      cell: (r) => (
        <span className="font-medium text-foreground inline-flex items-center gap-1.5">
          {r.name}
          {r.is_system && <Lock className="w-3 h-3 text-muted-foreground" aria-label="System role" />}
        </span>
      ),
    },
    { header: 'Description', cell: (r) => <span className="text-muted-foreground">{r.description ?? '—'}</span> },
    { header: 'Employees', cell: (r) => r._count?.users ?? 0 },
    {
      header: '',
      className: 'text-right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={Pencil} title="Edit" onClick={() => setEditing(r)} />
          <IconButton
            icon={Trash2}
            danger
            title={r.is_system ? 'System roles cannot be deleted' : (r._count?.users ?? 0) > 0 ? 'Role is in use' : 'Delete'}
            disabled={r.is_system || (r._count?.users ?? 0) > 0}
            onClick={() => confirmThen(`Delete role ${r.name}?`, () => act.mutate({ method: 'del', path: `/roles/${r.id}`, success: 'Role deleted' }))}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        subtitle="Employees can hold several roles. System roles drive permissions; custom roles are labels you can assign and filter by."
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            New role
          </Button>
        }
      />
      <DataTable columns={columns} rows={rows} loading={isLoading} error={error} />
      {editing && <RoleForm role={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RoleForm({ role, onClose }: { role: Role | null; onClose: () => void }) {
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const act = useAction(['/roles', '/user-masters']);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = { name, description: description || null };
    act.mutate(
      role ? { method: 'put', path: `/roles/${role.id}`, body, success: 'Role updated' } : { method: 'post', path: '/roles', body, success: 'Role created' },
      { onSuccess: onClose },
    );
  };
  return (
    <Modal
      title={role ? 'Edit role' : 'New role'}
      subtitle={role ? `Code ${role.code} (never changes)` : 'The code is generated from the name'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="role-form" loading={act.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="role-form" onSubmit={submit} className="space-y-4">
        <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Safety Officer" />
        <TextArea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </form>
    </Modal>
  );
}
