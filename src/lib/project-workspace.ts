import { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckSquare,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Flag,
  HardHat,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  Package,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { hasRole, isClient, ROLE, STAFF_ROLES } from './access';
import type {
  AuthUser,
  GalleryPhoto,
  ProjectDocument,
  ProjectMilestone,
  ProjectModuleKey,
  SafetyLog,
  SiteExpense,
  SiteUpdate,
  SnagItem,
  SubcontractPackage,
} from './types';

export interface ProjectNavItem {
  key: ProjectModuleKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  can: (u: AuthUser | null | undefined) => boolean;
}

export interface ProjectNavGroup {
  title: string;
  items: ProjectNavItem[];
}

const anyone = () => true;
const notClient = (u: AuthUser | null | undefined) => !isClient(u);
const staff = (u: AuthUser | null | undefined) => hasRole(u, ...STAFF_ROLES);
const fieldAndAdmin = (u: AuthUser | null | undefined) =>
  hasRole(u, ROLE.SITE_ENGINEER, ROLE.SUPERVISOR, ROLE.ACCOUNTANT);

export const PROJECT_NAV_GROUPS: ProjectNavGroup[] = [
  {
    title: 'Executive & Planning',
    items: [
      { key: 'overview', label: 'Overview', description: 'Site summary, progress & alerts', icon: LayoutDashboard, can: anyone },
      { key: 'boq', label: 'BOQ & Scope', description: 'Approved quotation BOQ & extra works', icon: FileSpreadsheet, can: anyone },
      { key: 'milestones', label: 'Milestones', description: 'Construction phases & billing gates', icon: Flag, can: anyone },
      { key: 'tasks', label: 'Tasks & Schedule', description: 'Site tasks, ETAs & assignees', icon: ListChecks, can: notClient },
    ],
  },
  {
    title: 'Field & Media',
    items: [
      { key: 'site-updates', label: 'Site Updates', description: 'Daily progress reports (DPR)', icon: CheckSquare, can: anyone },
      { key: 'gallery', label: 'Gallery', description: 'Visual progress & tagged site photos', icon: Camera, can: anyone },
      { key: 'documents', label: 'Documents', description: 'Drawings, contracts, RFIs & permits', icon: FileText, can: anyone },
    ],
  },
  {
    title: 'Resources & Site Ops',
    items: [
      { key: 'workers', label: 'Workers', description: 'Site team, muster & subcontractors', icon: HardHat, can: notClient },
      { key: 'materials', label: 'Materials', description: 'Indents, receipts & site consumption', icon: Package, can: staff },
      { key: 'equipment', label: 'Equipment & Tools', description: 'Issued tools & hired machinery', icon: Wrench, can: staff },
    ],
  },
  {
    title: 'Quality & Safety',
    items: [
      { key: 'qa-qc', label: 'QA/QC & Snags', description: 'Inspections, NCRs & handover snags', icon: ClipboardCheck, can: anyone },
      { key: 'safety', label: 'Safety (HSE)', description: 'Toolbox talks, permits & incidents', icon: ShieldAlert, can: notClient },
    ],
  },
  {
    title: 'Financials',
    items: [
      { key: 'expenses', label: 'Expenses', description: 'Site petty cash, cost ledger & billing', icon: IndianRupee, can: (u) => fieldAndAdmin(u) || isClient(u) },
    ],
  },
];

export function projectNavFor(user: AuthUser | null | undefined): ProjectNavGroup[] {
  return PROJECT_NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.can(user)),
  })).filter((g) => g.items.length > 0);
}

export function findProjectNavItem(user: AuthUser | null | undefined, key: string | null): ProjectNavItem {
  const all = projectNavFor(user).flatMap((g) => g.items);
  return all.find((i) => i.key === key) ?? all[0];
}

export interface WorkspaceCollections {
  milestones: ProjectMilestone;
  siteUpdates: SiteUpdate;
  gallery: GalleryPhoto;
  documents: ProjectDocument;
  expenses: SiteExpense;
  snags: SnagItem;
  safety: SafetyLog;
  subcontracts: SubcontractPackage;
}

type CollectionKey = keyof WorkspaceCollections;

const storageKey = (projectId: number, key: CollectionKey) => `cpr.project.${projectId}.${key}`;
const eventName = (projectId: number, key: CollectionKey) => `cpr:workspace:${projectId}:${key}`;

export function newWorkspaceId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function readWorkspaceList<K extends CollectionKey>(projectId: number, key: K): WorkspaceCollections[K][] {
  try {
    const raw = localStorage.getItem(storageKey(projectId, key));
    return raw ? (JSON.parse(raw) as WorkspaceCollections[K][]) : [];
  } catch {
    return [];
  }
}

export function writeWorkspaceList<K extends CollectionKey>(projectId: number, key: K, rows: WorkspaceCollections[K][]): void {
  localStorage.setItem(storageKey(projectId, key), JSON.stringify(rows));
  window.dispatchEvent(new CustomEvent(eventName(projectId, key)));
}

/**
 * Per-project persistent store for workspace-only modules not yet backed by
 * dedicated REST endpoints. Syncs across sibling components on the same page.
 */
export function useWorkspaceList<K extends CollectionKey>(projectId: number, key: K) {
  const [rows, setRows] = useState<WorkspaceCollections[K][]>(() => readWorkspaceList(projectId, key));

  useEffect(() => {
    setRows(readWorkspaceList(projectId, key));
    const onSync = () => setRows(readWorkspaceList(projectId, key));
    const ev = eventName(projectId, key);
    window.addEventListener(ev, onSync);
    return () => window.removeEventListener(ev, onSync);
  }, [projectId, key]);

  const save = useCallback(
    (next: WorkspaceCollections[K][]) => {
      writeWorkspaceList(projectId, key, next);
      setRows(next);
    },
    [projectId, key],
  );

  const add = useCallback(
    (item: WorkspaceCollections[K]) => {
      save([item, ...readWorkspaceList(projectId, key)]);
    },
    [projectId, key, save],
  );

  const update = useCallback(
    (id: string, patch: Partial<WorkspaceCollections[K]>) => {
      const current = readWorkspaceList(projectId, key);
      save(current.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    },
    [projectId, key, save],
  );

  const remove = useCallback(
    (id: string) => {
      const current = readWorkspaceList(projectId, key);
      save(current.filter((r) => r.id !== id));
    },
    [projectId, key, save],
  );

  return { rows, add, update, remove, save };
}
