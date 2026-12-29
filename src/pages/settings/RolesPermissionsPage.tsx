import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  History,
  Info,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { APPLICATION_ROLES, isAdmin } from '@/lib/access';
import { dateTime } from '@/lib/format';
import type {
  ApplicationRoleCode,
  PermissionMatrix,
  RbacAuditLogEntry,
  RbacModuleDefinition,
  RbacModuleKey,
  Role,
  UserMaster,
} from '@/lib/types';
import {
  Button,
  Callout,
  Card,
  Checkbox,
  Column,
  DataTable,
  ErrorNote,
  FilterBar,
  Modal,
  PageHeader,
  SearchBox,
  SectionTitle,
  Select,
  Spinner,
  Tabs,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

type ViewMode = 'matrix' | 'users' | 'audit';

interface RolePermissionsResponse {
  role: { id: number; code: ApplicationRoleCode; name: string; description: string | null };
  locked: boolean;
  modules: RbacModuleDefinition[];
  permissions: PermissionMatrix;
}

const ROLE_TABS: { value: ApplicationRoleCode; label: string }[] = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'HR', label: 'HR' },
  { value: 'SITE_ENGINEER', label: 'Site Engineer' },
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'FINANCE', label: 'Finance' },
];

const PERMISSION_LABELS: Record<string, string> = {
  VIEW: 'View',
  CREATE: 'Create',
  EDIT: 'Edit',
  DELETE: 'Delete',
  APPROVE: 'Approve',
  EXPORT: 'Export',
};

function cloneMatrix(m: PermissionMatrix): PermissionMatrix {
  return JSON.parse(JSON.stringify(m)) as PermissionMatrix;
}

export default function RolesPermissionsPage() {
  const { user, reload } = useAuth();
  const [view, setView] = useState<ViewMode>('matrix');
  const [activeRole, setActiveRole] = useState<ApplicationRoleCode>('ADMIN');

  if (!isAdmin(user)) {
    return (
      <div className="space-y-4">
        <PageHeader title="Roles & Permissions" subtitle="Centralized Role-Based Access Control" />
        <Callout icon={Lock}>Only Administrators can view or modify global Roles &amp; Permissions.</Callout>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions"
        subtitle="Manage module-level access, special permissions, user role assignments, and permission audit history."
      />

      <Tabs<ViewMode>
        tabs={[
          { value: 'matrix', label: 'Role Permissions' },
          { value: 'users', label: 'User Role Assignment' },
          { value: 'audit', label: 'Audit Logs' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'matrix' && (
        <RolePermissionsMatrix
          activeRole={activeRole}
          onRoleChange={setActiveRole}
          onPermissionsSaved={reload}
        />
      )}
      {view === 'users' && <UserRoleAssignment onRolesSaved={reload} />}
      {view === 'audit' && <AuditLogViewer />}
    </div>
  );
}

function RolePermissionsMatrix({
  activeRole,
  onRoleChange,
  onPermissionsSaved,
}: {
  activeRole: ApplicationRoleCode;
  onRoleChange: (r: ApplicationRoleCode) => void;
  onPermissionsSaved: () => Promise<void>;
}) {
  const rolesQ = useApiQuery<(Role & { locked?: boolean })[]>('/rbac/roles');
  const permQ = useApiQuery<RolePermissionsResponse>(`/rbac/roles/${activeRole}/permissions`);
  const act = useAction(['/rbac', '/roles']);

  const [draft, setDraft] = useState<PermissionMatrix | null>(null);
  const syncedKeyRef = useRef('');

  const savedJson = permQ.data?.permissions
    ? `${activeRole}:${JSON.stringify(permQ.data.permissions)}`
    : '';

  useEffect(() => {
    if (permQ.data?.permissions && syncedKeyRef.current !== savedJson) {
      syncedKeyRef.current = savedJson;
      setDraft(cloneMatrix(permQ.data.permissions));
    }
  }, [permQ.data?.permissions, savedJson]);

  const saved = permQ.data?.permissions ?? null;
  const modules = useMemo(() => permQ.data?.modules ?? [], [permQ.data?.modules]);
  const isLocked = activeRole === 'ADMIN' || Boolean(permQ.data?.locked);

  const changeCount = useMemo(() => {
    if (!draft || !saved) return 0;
    let count = 0;
    for (const mod of modules) {
      const allPerms = [...mod.standardPermissions, ...mod.specialPermissions.map((s) => s.key)];
      for (const perm of allPerms) {
        if (Boolean(draft[mod.key]?.[perm]) !== Boolean(saved[mod.key]?.[perm])) {
          count++;
        }
      }
    }
    return count;
  }, [draft, saved, modules]);

  const toggle = (moduleKey: RbacModuleKey, permissionKey: string, next: boolean) => {
    if (isLocked) return;
    if (moduleKey === 'attendance' && permissionKey === 'MANAGE_ATTENDANCE_SETTINGS') {
      toast.error('Attendance GPS settings access is restricted to Admin only.');
      return;
    }
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [moduleKey]: {
          ...prev[moduleKey],
          [permissionKey]: next,
        },
      };
    });
  };

  const handleSave = () => {
    if (!draft || isLocked || changeCount === 0) return;
    const roleLabel = ROLE_TABS.find((t) => t.value === activeRole)?.label ?? activeRole;
    confirmThen(
      {
        title: `Save ${changeCount} permission change(s) for ${roleLabel}?`,
        message: `Updating ${roleLabel} permissions takes effect immediately for all users assigned to this role and will be recorded in the audit log.`,
        confirmLabel: 'Save Changes',
      },
      () => {
        act.mutate(
          {
            method: 'put',
            path: `/rbac/roles/${activeRole}/permissions`,
            body: { permissions: draft },
            success: `${roleLabel} permissions updated`,
          },
          {
            onSuccess: async () => {
              try {
                await onPermissionsSaved();
              } catch {
                /* query invalidation handles refresh */
              }
            },
          },
        );
      },
    );
  };

  const roleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rolesQ.data ?? []) {
      map.set(r.code, r._count?.users ?? 0);
    }
    return map;
  }, [rolesQ.data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs<ApplicationRoleCode>
          tabs={ROLE_TABS.map((t) => ({
            value: t.value,
            label: t.label,
            count: roleCounts.get(t.value),
          }))}
          value={activeRole}
          onChange={onRoleChange}
        />

        <div className="flex items-center gap-2">
          {changeCount > 0 && !isLocked && (
            <Button
              variant="outline"
              icon={RotateCcw}
              disabled={act.isPending}
              onClick={() => saved && setDraft(cloneMatrix(saved))}
            >
              Discard ({changeCount})
            </Button>
          )}
          <Button
            icon={Save}
            loading={act.isPending}
            disabled={isLocked || changeCount === 0 || permQ.isLoading}
            onClick={handleSave}
          >
            Save Changes{changeCount > 0 ? ` (${changeCount})` : ''}
          </Button>
        </div>
      </div>

      {isLocked && (
        <Callout icon={Lock}>
          <strong>Admin role permissions are permanently locked.</strong> Administrators always retain full access to every module, settings, and audit logs and cannot be disabled.
        </Callout>
      )}

      {!isLocked && permQ.data?.role.description && (
        <Callout icon={Info}>
          <strong>{permQ.data.role.name}:</strong> {permQ.data.role.description}
        </Callout>
      )}

      {permQ.error ? (
        <ErrorNote error={permQ.error} />
      ) : permQ.isLoading || !draft ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {modules.map((mod) => {
            const modState = draft[mod.key] ?? {};
            return (
              <Card key={mod.key} className="p-4 sm:p-5">
                <div className="flex flex-col lg:flex-row lg:items-start gap-4 justify-between">
                  <div className="lg:w-72 shrink-0">
                    <div className="flex items-center gap-2">
                      <CheckSquare className="w-4 h-4 text-primary shrink-0" />
                      <h3 className="text-sm font-semibold text-foreground">{mod.name}</h3>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{mod.description}</p>
                  </div>

                  <div className="flex-1 space-y-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Standard Permissions
                      </p>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {mod.standardPermissions.map((perm) => (
                          <Checkbox
                            key={perm}
                            label={PERMISSION_LABELS[perm] ?? perm}
                            checked={Boolean(modState[perm])}
                            disabled={isLocked}
                            onChange={(val) => toggle(mod.key, perm, val)}
                          />
                        ))}
                      </div>
                    </div>

                    {mod.specialPermissions.length > 0 && (
                      <div className="pt-2.5 border-t border-border/70">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Special Permissions
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {mod.specialPermissions.map((spec) => {
                            const adminOnlySetting =
                              mod.key === 'attendance' &&
                              spec.key === 'MANAGE_ATTENDANCE_SETTINGS' &&
                              !isLocked;
                            return (
                              <Checkbox
                                key={spec.key}
                                label={
                                  <span>
                                    <span className="font-medium">{spec.label}</span>
                                    <span className="block text-[11px] text-muted-foreground">
                                      {adminOnlySetting ? `${spec.description} (locked)` : spec.description}
                                    </span>
                                  </span>
                                }
                                checked={Boolean(modState[spec.key])}
                                disabled={isLocked || adminOnlySetting}
                                onChange={(val) => toggle(mod.key, spec.key, val)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function UserRoleAssignment({ onRolesSaved }: { onRolesSaved: () => Promise<void> }) {
  const { user: currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState<UserMaster | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<ApplicationRoleCode[]>([]);

  const usersQ = useApiQuery<UserMaster[]>('/user-masters', {
    type: 'EMPLOYEE',
    active: true,
    search: search.trim() || undefined,
  });
  const rolesQ = useApiQuery<Role[]>('/rbac/roles');
  const act = useAction(['/user-masters', '/rbac', '/roles']);

  const openEditor = (emp: UserMaster) => {
    const appSet = new Set<ApplicationRoleCode>();
    for (const c of emp.role_codes) {
      const upper = c.toUpperCase();
      if ((APPLICATION_ROLES as readonly string[]).includes(upper)) {
        appSet.add(upper as ApplicationRoleCode);
      } else if (upper === 'ACCOUNTANT') appSet.add('FINANCE');
      else if (upper === 'SUPERVISOR') appSet.add('SITE_ENGINEER');
      else if (upper === 'LABOUR' || upper === 'STORE_KEEPER') appSet.add('EMPLOYEE');
    }
    setSelectedRoles([...appSet]);
    setEditingUser(emp);
  };

  const saveRoles = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (selectedRoles.length === 0) {
      toast.error('Select at least one role.');
      return;
    }
    act.mutate(
      {
        method: 'put',
        path: `/rbac/users/${editingUser.id}/roles`,
        body: { roles: selectedRoles },
        success: `Updated roles for ${editingUser.name}`,
      },
      {
        onSuccess: async () => {
          setEditingUser(null);
          try {
            await onRolesSaved();
          } catch {
            /* ignore */
          }
        },
      },
    );
  };

  const columns: Column<UserMaster>[] = [
    { header: 'Code', cell: (u) => <span className="font-mono text-xs">{u.code}</span> },
    {
      header: 'Employee',
      cell: (u) => (
        <div>
          <p className="font-medium text-foreground">{u.name}</p>
          <p className="text-xs text-muted-foreground">{u.designation ?? u.username ?? '—'}</p>
        </div>
      ),
    },
    {
      header: 'Assigned Roles',
      cell: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <span key={r.id} className="px-2 py-0.5 rounded-full text-[11px] bg-primary/10 text-primary border border-primary/20">
              {r.name}
            </span>
          ))}
          {!u.roles.length && <span className="text-xs text-muted-foreground">No role</span>}
        </div>
      ),
    },
    {
      header: '',
      className: 'text-right',
      cell: (u) => (
        <Button size="sm" variant="outline" icon={Users} onClick={() => openEditor(u)}>
          Assign Role
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search employee name, code, email…" />
      </FilterBar>
      <DataTable columns={columns} rows={usersQ.data ?? []} loading={usersQ.isLoading} error={usersQ.error} />

      {editingUser && (
        <Modal
          title={`Assign Roles — ${editingUser.name}`}
          subtitle={`${editingUser.code ?? ''} · Select one or more application roles`}
          onClose={() => setEditingUser(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" form="assign-role-form" loading={act.isPending}>
                Save Roles
              </Button>
            </>
          }
        >
          <form id="assign-role-form" onSubmit={saveRoles} className="space-y-3">
            <SectionTitle>Application Roles</SectionTitle>
            {(rolesQ.data ?? []).map((r) => {
              const code = r.code as ApplicationRoleCode;
              const checked = selectedRoles.includes(code);
              const lockSelfAdmin = editingUser.id === currentUser?.id && code === 'ADMIN';
              return (
                <Checkbox
                  key={r.id}
                  label={
                    <span>
                      <span className="font-medium">{r.name}</span>
                      {r.description && <span className="block text-[11px] text-muted-foreground">{r.description}</span>}
                    </span>
                  }
                  checked={checked}
                  disabled={lockSelfAdmin}
                  onChange={(on) =>
                    setSelectedRoles((prev) =>
                      on ? [...new Set([...prev, code])] : prev.filter((x) => x !== code),
                    )
                  }
                />
              );
            })}
          </form>
        </Modal>
      )}
    </div>
  );
}

function AuditLogViewer() {
  const [roleFilter, setRoleFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const modulesQ = useApiQuery<RbacModuleDefinition[]>('/rbac/modules');
  const logsQ = useApiQuery<RbacAuditLogEntry[]>('/rbac/audit-logs', {
    role_code: roleFilter || undefined,
    module_key: moduleFilter || undefined,
    limit: 200,
  });

  const columns: Column<RbacAuditLogEntry>[] = [
    { header: 'Changed At', cell: (l) => <span className="text-xs whitespace-nowrap">{dateTime(l.changed_at)}</span> },
    {
      header: 'Admin',
      cell: (l) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{l.actor.name}</p>
          <p className="text-muted-foreground font-mono">{l.actor.code}</p>
        </div>
      ),
    },
    {
      header: 'Target Role / User',
      cell: (l) => (
        <div className="text-xs">
          {l.target_user ? (
            <>
              <p className="font-medium text-foreground">{l.target_user.name}</p>
              <p className="text-muted-foreground font-mono">{l.target_user.code}</p>
            </>
          ) : l.role ? (
            <>
              <p className="font-medium text-foreground">{l.role.name}</p>
              <p className="text-muted-foreground font-mono">{l.role.code}</p>
            </>
          ) : (
            '—'
          )}
        </div>
      ),
    },
    { header: 'Module', cell: (l) => <span className="text-xs font-medium">{l.module_name}</span> },
    { header: 'Permission', cell: (l) => <span className="font-mono text-xs">{l.permission_key}</span> },
    {
      header: 'Change',
      cell: (l) => (
        <span className="text-xs font-mono">
          <span className="text-muted-foreground">{l.previous_value}</span> →{' '}
          <span className="font-semibold text-primary">{l.new_value}</span>
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Callout icon={History}>
        Permission audit history is immutable and records every role permission change, user role change, and attendance permission update.
      </Callout>
      <FilterBar>
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          placeholder="All roles"
          options={ROLE_TABS.map((r) => ({ value: r.value, label: r.label }))}
        />
        <Select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          placeholder="All modules"
          options={(modulesQ.data ?? []).map((m) => ({ value: m.key, label: m.name }))}
        />
      </FilterBar>
      <DataTable columns={columns} rows={logsQ.data ?? []} loading={logsQ.isLoading} error={logsQ.error} />
    </div>
  );
}
