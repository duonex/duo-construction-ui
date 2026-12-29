import {
  LayoutDashboard,
  UserCheck,
  Users,
  HardHat,
  Truck,
  ShieldCheck,
  FolderKanban,
  FileText,
  PlusSquare,
  ListChecks,
  Package,
  ClipboardList,
  Wrench,
  ArrowLeftRight,
  CalendarClock,
  CalendarCheck,
  Building2,
  SlidersHorizontal,
  Wallet,
  HandCoins,
  ShoppingCart,
  ReceiptText,
} from 'lucide-react';
import type { AuthUser } from './types';
import { can, canAny, isAdmin, isClient } from './access';

export type NavItem = {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  can: (u: AuthUser) => boolean;
  /** Extra words the command palette matches on. */
  keywords?: string;
  /** Optional submenu items rendered as a dropdown under this menu. */
  children?: NavItem[];
};
export type NavGroup = { title?: string; items: NavItem[] };

const canProjects = (u: AuthUser) => isClient(u) || can(u, 'projects', 'VIEW');
const canQuotations = (u: AuthUser) => isClient(u) || can(u, 'boq_estimation', 'VIEW');
const canExtraWorks = (u: AuthUser) => isClient(u) || can(u, 'boq_estimation', 'VIEW');
const canInvoices = (u: AuthUser) => isClient(u) || can(u, 'accounts_finance', 'VIEW');
const canPurchases = (u: AuthUser) => !isClient(u) && can(u, 'purchases_vendors', 'VIEW');
const canEmployees = (u: AuthUser) => !isClient(u) && can(u, 'employees', 'VIEW');
const canVendors = (u: AuthUser) =>
  !isClient(u) &&
  canAny(u, [
    ['purchases_vendors', 'VIEW'],
    ['materials_inventory', 'VIEW'],
    ['employees', 'VIEW'],
  ]);
const canClients = (u: AuthUser) =>
  !isClient(u) &&
  canAny(u, [
    ['projects', 'VIEW'],
    ['accounts_finance', 'VIEW'],
    ['boq_estimation', 'VIEW'],
    ['employees', 'VIEW'],
  ]);
const canInventory = (u: AuthUser) => !isClient(u) && can(u, 'materials_inventory', 'VIEW');
const canTasks = (u: AuthUser) => !isClient(u) && can(u, 'tasks_site_reports', 'VIEW');
const canAttendance = (u: AuthUser) => !isClient(u) && can(u, 'attendance', 'VIEW');
const canCompanyAttendance = (u: AuthUser) =>
  !isClient(u) &&
  canAny(u, [
    ['attendance', 'MARK_MANUAL_ATTENDANCE'],
    ['attendance', 'EDIT'],
    ['leaves', 'APPROVE_LEAVE'],
  ]);
const canPayroll = (u: AuthUser) => !isClient(u) && can(u, 'payroll', 'VIEW');
const canAdvances = (u: AuthUser) => !isClient(u) && can(u, 'salary_advances', 'VIEW');
const canCompanySettings = (u: AuthUser) => isAdmin(u) || can(u, 'company_settings', 'VIEW');

export const NAV: NavGroup[] = [
  {
    items: [
      {
        path: '/',
        label: 'Dashboard',
        icon: LayoutDashboard,
        can: (u) => isClient(u) || can(u, 'dashboard', 'VIEW'),
        keywords: 'home overview',
      },
    ],
  },
  {
    title: 'User Masters',
    items: [
      { path: '/masters/clients', label: 'Clients', icon: UserCheck, can: canClients, keywords: 'customer' },
      { path: '/masters/employees', label: 'Employees', icon: Users, can: canEmployees, keywords: 'staff worker labour salary' },
      { path: '/masters/subcontractors', label: 'Sub Contractors', icon: HardHat, can: canVendors, keywords: 'vendor' },
      { path: '/masters/suppliers', label: 'Suppliers', icon: Truck, can: canVendors, keywords: 'vendor dealer' },
      { path: '/masters/roles', label: 'Roles', icon: ShieldCheck, can: isAdmin, keywords: 'permission access' },
    ],
  },
  {
    title: 'Projects',
    items: [
      { path: '/projects', label: 'Projects', icon: FolderKanban, can: canProjects, keywords: 'site' },
      { path: '/quotations', label: 'Quotations', icon: FileText, can: canQuotations, keywords: 'estimate boq' },
      { path: '/extra-works', label: 'Extra Works', icon: PlusSquare, can: canExtraWorks, keywords: 'variation addon add-on' },
      { path: '/tasks', label: 'Site Tasks', icon: ListChecks, can: canTasks, keywords: 'todo work eta' },
    ],
  },
  {
    title: 'Materials & Tools',
    items: [
      { path: '/materials', label: 'Materials', icon: Package, can: canInventory, keywords: 'stock inventory cement steel' },
      { path: '/material-requests', label: 'Material Requests', icon: ClipboardList, can: canInventory, keywords: 'indent' },
      { path: '/tools', label: 'Tools', icon: Wrench, can: canInventory, keywords: 'equipment machinery' },
      { path: '/tool-requests', label: 'Tool Requests', icon: ArrowLeftRight, can: canInventory, keywords: 'issue release return' },
      { path: '/tool-rentals', label: 'Rental Tools', icon: CalendarClock, can: canInventory, keywords: 'hire' },
    ],
  },
  {
    title: 'HR & Payroll',
    items: [
      {
        path: '/attendance',
        label: 'Attendance',
        icon: CalendarCheck,
        can: canAttendance,
        keywords: 'present absent muster roll',
        children: [
          { path: '/attendance/my', label: 'My Attendance', icon: UserCheck, can: canAttendance, keywords: 'personal check-in punch self' },
          { path: '/attendance/company', label: 'Company Attendance', icon: Building2, can: canCompanyAttendance, keywords: 'daily register monthly sheet muster roll staff' },
          { path: '/attendance/rules', label: 'Attendance Rules', icon: SlidersHorizontal, can: canAttendance, keywords: 'shift grace overtime policy rules' },
        ],
      },
      { path: '/payroll', label: 'Payroll', icon: Wallet, can: canPayroll, keywords: 'salary wages payslip' },
      { path: '/advances', label: 'Salary Advances', icon: HandCoins, can: canAdvances, keywords: 'loan advance' },
    ],
  },
  {
    title: 'Accounts',
    items: [
      { path: '/purchases', label: 'Purchase Entry', icon: ShoppingCart, can: canPurchases, keywords: 'bill supplier payable buy' },
      { path: '/invoices', label: 'Sales Invoices', icon: ReceiptText, can: canInvoices, keywords: 'sale bill receivable ra bill' },
    ],
  },
];

/** Shortcuts shown in the command palette; `?new=1` opens the page's create form. */
export const QUICK_ACTIONS: NavItem[] = [
  { path: '/attendance/company', label: 'Mark today’s attendance', icon: CalendarCheck, can: canCompanyAttendance },
  { path: '/attendance/my', label: 'View my attendance', icon: UserCheck, can: canAttendance },
  { path: '/purchases?new=1', label: 'New purchase entry', icon: ShoppingCart, can: (u) => !isClient(u) && can(u, 'purchases_vendors', 'CREATE') },
  { path: '/invoices?new=1', label: 'New sales invoice', icon: ReceiptText, can: (u) => !isClient(u) && can(u, 'accounts_finance', 'CREATE') },
  { path: '/payroll', label: 'Run payroll for this month', icon: Wallet, can: (u) => !isClient(u) && can(u, 'payroll', 'MANAGE_SALARY') },
  { path: '/advances?new=1', label: 'Give a salary advance', icon: HandCoins, can: (u) => !isClient(u) && can(u, 'salary_advances', 'CREATE') },
  { path: '/tasks', label: 'Assign a site task', icon: ListChecks, can: (u) => !isClient(u) && can(u, 'tasks_site_reports', 'CREATE') },
  { path: '/material-requests', label: 'Request materials', icon: ClipboardList, can: (u) => !isClient(u) && can(u, 'materials_inventory', 'CREATE') },
  { path: '/settings/roles-permissions', label: 'Manage Roles & Permissions', icon: ShieldCheck, can: canCompanySettings },
];

export function navFor(user: AuthUser | null): NavGroup[] {
  if (!user) return [];
  return NAV.map((g) => ({
    ...g,
    items: g.items
      .filter((i) => i.can(user))
      .map((i) => (i.children ? { ...i, children: i.children.filter((c) => c.can(user)) } : i))
      .filter((i) => !i.children || i.children.length > 0),
  })).filter((g) => g.items.length);
}

export function canAccess(user: AuthUser | null, path: string): boolean {
  if (!user) return false;
  if (path.startsWith('/settings/roles-permissions')) {
    return canCompanySettings(user);
  }
  const allItems = NAV.flatMap((g) => g.items.flatMap((i) => (i.children ? [i, ...i.children] : [i])));
  const item = allItems
    .filter((i) => i.path !== '/' && path.startsWith(i.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return item ? item.can(user) : true;
}
