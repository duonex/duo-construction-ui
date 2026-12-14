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
  Wallet,
  HandCoins,
  ShoppingCart,
  ReceiptText,
} from 'lucide-react';
import type { AuthUser } from './types';
import { hasRole, isAdmin, isClient, ROLE, SITE_ROLES, STAFF_ROLES } from './access';

export type NavItem = {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  can: (u: AuthUser) => boolean;
  /** Extra words the command palette matches on. */
  keywords?: string;
};
export type NavGroup = { title?: string; items: NavItem[] };

const anyone = () => true;
const notClient = (u: AuthUser) => !isClient(u);
const canSeeMasters = (u: AuthUser) => hasRole(u, ROLE.ACCOUNTANT, ROLE.STORE_KEEPER);
const staff = (u: AuthUser) => hasRole(u, ...STAFF_ROLES);
const accounts = (u: AuthUser) => hasRole(u, ROLE.ACCOUNTANT);

export const NAV: NavGroup[] = [
  { items: [{ path: '/', label: 'Dashboard', icon: LayoutDashboard, can: anyone, keywords: 'home overview' }] },
  {
    title: 'User Masters',
    items: [
      { path: '/masters/clients', label: 'Clients', icon: UserCheck, can: canSeeMasters, keywords: 'customer' },
      { path: '/masters/employees', label: 'Employees', icon: Users, can: canSeeMasters, keywords: 'staff worker labour salary' },
      { path: '/masters/subcontractors', label: 'Sub Contractors', icon: HardHat, can: canSeeMasters, keywords: 'vendor' },
      { path: '/masters/suppliers', label: 'Suppliers', icon: Truck, can: canSeeMasters, keywords: 'vendor dealer' },
      { path: '/masters/roles', label: 'Roles', icon: ShieldCheck, can: isAdmin, keywords: 'permission access' },
    ],
  },
  {
    title: 'Projects',
    items: [
      { path: '/projects', label: 'Projects', icon: FolderKanban, can: anyone, keywords: 'site' },
      { path: '/quotations', label: 'Quotations', icon: FileText, can: (u) => hasRole(u, ROLE.ACCOUNTANT) || isClient(u), keywords: 'estimate boq' },
      { path: '/extra-works', label: 'Extra Works', icon: PlusSquare, can: anyone, keywords: 'variation addon add-on' },
      { path: '/tasks', label: 'Site Tasks', icon: ListChecks, can: notClient, keywords: 'todo work eta' },
    ],
  },
  {
    title: 'Materials & Tools',
    items: [
      { path: '/materials', label: 'Materials', icon: Package, can: staff, keywords: 'stock inventory cement steel' },
      { path: '/material-requests', label: 'Material Requests', icon: ClipboardList, can: notClient, keywords: 'indent' },
      { path: '/tools', label: 'Tools', icon: Wrench, can: staff, keywords: 'equipment machinery' },
      { path: '/tool-requests', label: 'Tool Requests', icon: ArrowLeftRight, can: notClient, keywords: 'issue release return' },
      { path: '/tool-rentals', label: 'Rental Tools', icon: CalendarClock, can: (u) => hasRole(u, ROLE.STORE_KEEPER, ROLE.ACCOUNTANT), keywords: 'hire' },
    ],
  },
  {
    title: 'HR & Payroll',
    items: [
      { path: '/attendance', label: 'Attendance', icon: CalendarCheck, can: notClient, keywords: 'present absent muster roll' },
      { path: '/payroll', label: 'Payroll', icon: Wallet, can: notClient, keywords: 'salary wages payslip' },
      { path: '/advances', label: 'Salary Advances', icon: HandCoins, can: notClient, keywords: 'loan advance' },
    ],
  },
  {
    title: 'Accounts',
    items: [
      { path: '/purchases', label: 'Purchase Entry', icon: ShoppingCart, can: (u) => hasRole(u, ROLE.ACCOUNTANT, ROLE.STORE_KEEPER), keywords: 'bill supplier payable buy' },
      { path: '/invoices', label: 'Sales Invoices', icon: ReceiptText, can: (u) => accounts(u) || isClient(u), keywords: 'sale bill receivable ra bill' },
    ],
  },
];

/** Shortcuts shown in the command palette; `?new=1` opens the page's create form. */
export const QUICK_ACTIONS: NavItem[] = [
  { path: '/attendance', label: 'Mark today’s attendance', icon: CalendarCheck, can: (u) => hasRole(u, ROLE.ACCOUNTANT, ...SITE_ROLES) },
  { path: '/purchases?new=1', label: 'New purchase entry', icon: ShoppingCart, can: (u) => hasRole(u, ROLE.ACCOUNTANT, ROLE.STORE_KEEPER) },
  { path: '/invoices?new=1', label: 'New sales invoice', icon: ReceiptText, can: accounts },
  { path: '/payroll', label: 'Run payroll for this month', icon: Wallet, can: accounts },
  { path: '/advances?new=1', label: 'Give a salary advance', icon: HandCoins, can: accounts },
  { path: '/tasks', label: 'Assign a site task', icon: ListChecks, can: isAdmin },
  { path: '/material-requests', label: 'Request materials', icon: ClipboardList, can: (u) => hasRole(u, ...SITE_ROLES) },
];

export function navFor(user: AuthUser | null): NavGroup[] {
  if (!user) return [];
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.can(user)) })).filter((g) => g.items.length);
}

export function canAccess(user: AuthUser | null, path: string): boolean {
  if (!user) return false;
  const item = NAV.flatMap((g) => g.items)
    .filter((i) => i.path !== '/' && path.startsWith(i.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return item ? item.can(user) : true;
}
