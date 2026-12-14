import { useApiQuery } from './use-api';
import type { MasterType, Material, Project, Role, Tool, UserMaster } from '@/lib/types';
import type { Option } from '@/components/erp/ui';

const label = (code: string | null | undefined, name: string) => (code ? `${code} · ${name}` : name);

/** Projects the user can see, as select options. */
export function useProjectOptions(opts: { openOnly?: boolean } = {}) {
  const q = useApiQuery<Project[]>('/projects');
  const rows = (q.data ?? []).filter((p) => !opts.openOnly || (p.status !== 'COMPLETED' && p.status !== 'CANCELLED'));
  return { ...q, options: rows.map<Option>((p) => ({ value: p.id, label: label(p.code, p.name) })), rows };
}

/** Active user masters of one type (needs Admin, Accountant or Store Keeper). */
export function useMasterOptions(type: MasterType, params: Record<string, unknown> = {}, enabled = true) {
  const q = useApiQuery<UserMaster[]>('/user-masters', { type, active: true, ...params }, { enabled });
  return {
    ...q,
    rows: q.data ?? [],
    options: (q.data ?? []).map<Option>((m) => ({ value: m.id, label: label(m.code, m.company_name && m.company_name !== m.name ? `${m.name} (${m.company_name})` : m.name) })),
  };
}

export function useRoles(enabled = true) {
  const q = useApiQuery<Role[]>('/roles', undefined, { enabled });
  return { ...q, rows: q.data ?? [] };
}

export function useMaterialOptions(enabled = true) {
  const q = useApiQuery<Material[]>('/materials', { active: true }, { enabled });
  return {
    ...q,
    rows: q.data ?? [],
    options: (q.data ?? []).map<Option>((m) => ({ value: m.id, label: `${m.name} (${m.current_stock} ${m.unit} in stock)` })),
  };
}

export function useToolOptions(enabled = true) {
  const q = useApiQuery<Tool[]>('/tools', { active: true }, { enabled });
  return {
    ...q,
    rows: q.data ?? [],
    options: (q.data ?? []).map<Option>((t) => ({ value: t.id, label: `${t.name} (${t.available_qty} available)` })),
  };
}
