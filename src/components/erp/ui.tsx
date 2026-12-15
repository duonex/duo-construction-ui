import { ReactNode, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { humanize } from '@/lib/format';

/* ───────────── Layout ───────────── */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {subtitle && <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '', title, actions }: { children: ReactNode; className?: string; title?: string; actions?: ReactNode }) {
  return (
    <div className={`chart-container ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between mb-4 gap-2">
          {title && <h3 className="font-semibold text-foreground">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

const tones = {
  primary: 'stats-card-icon-primary',
  success: 'stats-card-icon-success',
  warning: 'stats-card-icon-warning',
  info: 'stats-card-icon-info',
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  hint,
  onClick,
}: {
  label: string;
  value: ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof tones;
  hint?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className={`stats-card ${onClick ? 'cursor-pointer' : ''}`} onClick={onClick}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold text-foreground mt-1 truncate">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
        </div>
        <div className={`stats-card-icon ${tones[tone]} shrink-0`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
}

/* ───────────── Buttons ───────────── */

type BtnVariant = 'primary' | 'outline' | 'danger' | 'success' | 'ghost';
const btnClass: Record<BtnVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
  outline: 'border border-border bg-card text-foreground hover:bg-secondary hover:text-primary hover:border-primary/30',
  danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  ghost: 'text-muted-foreground hover:bg-secondary hover:text-primary',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon: Icon,
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const pad = size === 'sm' ? 'px-3 py-1.5 text-xs rounded-lg' : 'px-4 py-2.5 text-sm rounded-xl';
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${pad} ${btnClass[variant]} ${className}`}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : Icon ? <Icon className="w-4 h-4" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  title,
  danger,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ComponentType<{ className?: string }>; danger?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      {...rest}
      className={`p-2 rounded-lg transition-colors text-muted-foreground disabled:opacity-40 ${
        danger ? 'hover:bg-destructive/10 hover:text-destructive' : 'hover:bg-muted hover:text-foreground'
      }`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}

/* ───────────── Modal ───────────── */

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const width = size === 'xl' ? 'max-w-5xl' : size === 'lg' ? 'max-w-3xl' : 'max-w-lg';
  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className={`modal-content ${width} flex flex-col`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between p-5 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{title}</h2>
            {subtitle && <div className="text-xs text-muted-foreground mt-0.5">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex-1">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-5 py-4 border-t border-border bg-card sticky bottom-0">{footer}</div>}
      </div>
    </div>
  );
}

/* ───────────── Form fields ───────────── */

export const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground disabled:opacity-60';

export function Field({ label, children, hint, className = '' }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium mb-1.5 text-foreground">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground mt-1">{hint}</span>}
    </label>
  );
}

export function Input({ label, hint, className, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: ReactNode }) {
  const el = <input {...rest} className={`${inputClass} ${label ? '' : className ?? ''}`} />;
  return label ? (
    <Field label={label} hint={hint} className={className}>
      {el}
    </Field>
  ) : (
    el
  );
}

export function TextArea({ label, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const el = <textarea rows={3} {...rest} className={inputClass} />;
  return label ? (
    <Field label={label} className={className}>
      {el}
    </Field>
  ) : (
    el
  );
}

export type Option = { value: string | number; label: string };

export function Select({
  label,
  options,
  placeholder,
  className,
  hint,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: Option[]; placeholder?: string; hint?: ReactNode }) {
  const el = (
    <select {...rest} className={`${inputClass} ${label ? '' : className ?? ''}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  return label ? (
    <Field label={label} hint={hint} className={className}>
      {el}
    </Field>
  ) : (
    el
  );
}

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 text-sm text-foreground select-none ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" className="w-4 h-4 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-1 mb-3">{children}</h3>;
}

export function SearchBox({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm"
      />
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-3 items-center [&>select]:w-auto [&>select]:min-w-[150px] [&>select]:bg-card">{children}</div>;
}

/* ───────────── Status & data ───────────── */

const badgeByStatus: Record<string, string> = {
  ACTIVE: 'badge-active',
  APPROVED: 'badge-active',
  COMPLETED: 'badge-completed',
  RETURNED: 'badge-completed',
  ISSUED: 'badge-completed',
  PAID: 'badge-active',
  GOOD: 'badge-active',
  IN: 'badge-active',
  PENDING: 'badge-pending',
  PLANNING: 'badge-pending',
  DRAFT: 'badge-inactive',
  SENT: 'badge-pending',
  ASSIGNED: 'badge-pending',
  IN_PROGRESS: 'badge-completed',
  SUBMITTED: 'badge-pending',
  REOPENED: 'badge-delayed',
  PARTIALLY_RETURNED: 'badge-pending',
  ON_HOLD: 'badge-pending',
  NEEDS_REPAIR: 'badge-pending',
  ADJUSTMENT: 'badge-pending',
  OUT: 'badge-completed',
  REJECTED: 'badge-delayed',
  CANCELLED: 'badge-inactive',
  DAMAGED: 'badge-delayed',
  OVERDUE: 'badge-delayed',
  INACTIVE: 'badge-inactive',
  URGENT: 'badge-delayed',
  HIGH: 'badge-pending',
  MEDIUM: 'badge-completed',
  LOW: 'badge-inactive',
  PRESENT: 'badge-active',
  ABSENT: 'badge-delayed',
  HALF_DAY: 'badge-pending',
  LEAVE: 'badge-completed',
  HOLIDAY: 'badge-inactive',
  UNPAID: 'badge-delayed',
  PARTIAL: 'badge-pending',
  RECORDED: 'badge-completed',
  NOT_STARTED: 'badge-inactive',
  DELAYED: 'badge-delayed',
  FOR_REVIEW: 'badge-pending',
  IFC: 'badge-active',
  SUPERSEDED: 'badge-inactive',
  REIMBURSED: 'badge-active',
  OPEN: 'badge-delayed',
  READY_FOR_CHECK: 'badge-pending',
  CLOSED: 'badge-completed',
  CLEARED: 'badge-active',
  CRITICAL: 'badge-delayed',
};

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badgeByStatus[status] ?? 'badge-inactive'}`}>
      {label ?? humanize(status)}
    </span>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[100px]">
      <div className="progress-bar flex-1">
        <div className="progress-bar-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span className="text-xs text-muted-foreground w-9 text-right">{value}%</span>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <div className="spinner" />
      {label && <p className="text-sm text-muted-foreground">{label}</p>}
    </div>
  );
}

export function Empty({
  title = 'Nothing here yet',
  hint,
  action,
  icon: Icon = Inbox,
}: {
  title?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="text-center py-14 px-4">
      <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-4">
        <Icon className="w-7 h-7 text-muted-foreground/70" />
      </div>
      <p className="text-foreground font-semibold">{title}</p>
      {hint && <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{hint}</p>}
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-sm p-4">
      {(error as Error).message ?? 'Something went wrong'}
    </div>
  );
}

export function SkeletonRows({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="p-4 space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-4 rounded-md bg-muted animate-pulse" style={{ flex: c === 0 ? 2 : 1, opacity: 1 - r * 0.12 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export type Column<T> = {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Value to sort by; makes the header clickable. */
  sort?: (row: T) => string | number | null | undefined;
};

type SortState = { col: number; dir: 1 | -1 } | null;

export function DataTable<T extends { id: number | string }>({
  columns,
  rows,
  loading,
  error,
  empty,
  onRowClick,
  pageSize: initialPageSize = 15,
  footer,
  rowClassName,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  loading?: boolean;
  error?: unknown;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  /** Rows per page; 0 turns paging off. */
  pageSize?: number;
  /** Extra row(s) rendered in <tfoot>, e.g. totals. */
  footer?: ReactNode;
  rowClassName?: (row: T) => string;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const sorted = useMemo(() => {
    if (!rows || !sort) return rows ?? [];
    const get = columns[sort.col]?.sort;
    if (!get) return rows;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x === y) return 0;
      if (x === null || x === undefined || x === '') return 1;
      if (y === null || y === undefined || y === '') return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
    });
  }, [rows, sort, columns]);

  const pages = pageSize > 0 ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const current = Math.min(page, pages - 1);
  useEffect(() => setPage(0), [rows?.length, pageSize]);
  const visible = pageSize > 0 ? sorted.slice(current * pageSize, (current + 1) * pageSize) : sorted;

  const toggle = (i: number) =>
    setSort((s) => (s?.col !== i ? { col: i, dir: 1 } : s.dir === 1 ? { col: i, dir: -1 } : null));

  return (
    <div className="bg-card rounded-xl overflow-hidden border border-border/80" style={{ boxShadow: 'var(--shadow-card)' }}>
      {error ? (
        <div className="p-4">
          <ErrorNote error={error} />
        </div>
      ) : loading ? (
        <SkeletonRows cols={Math.min(columns.length, 6)} />
      ) : !rows?.length ? (
        empty ?? <Empty />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  {columns.map((c, i) => (
                    <th key={i} className={c.className}>
                      {c.sort ? (
                        <button
                          type="button"
                          onClick={() => toggle(i)}
                          className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase tracking-[inherit]"
                          title="Sort"
                        >
                          {c.header}
                          {sort?.col === i ? (
                            sort.dir === 1 ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`${onRowClick ? 'cursor-pointer' : ''} ${rowClassName?.(row) ?? ''}`}
                  >
                    {columns.map((c, i) => (
                      <td key={i} className={c.className}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {footer && <tfoot className="bg-muted/40 font-semibold border-t border-border">{footer}</tfoot>}
            </table>
          </div>
          {pageSize > 0 && sorted.length > Math.min(pageSize, 10) && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
              <span>
                Showing <b className="text-foreground">{current * pageSize + 1}</b>–<b className="text-foreground">{Math.min((current + 1) * pageSize, sorted.length)}</b> of{' '}
                <b className="text-foreground">{sorted.length}</b>
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="border border-border rounded-lg bg-background px-2 py-1 text-xs"
                  aria-label="Rows per page"
                >
                  {[10, 15, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span>
                  Page {current + 1} / {pages}
                </span>
                <button
                  type="button"
                  disabled={current >= pages - 1}
                  onClick={() => setPage(current + 1)}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="text-foreground font-medium break-words">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 border-b border-border overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
            value === t.value ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={`ml-1.5 text-xs rounded-full px-1.5 py-0.5 ${value === t.value ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ───────────── Extras ───────────── */

/** Pill toggle for a handful of choices (e.g. attendance status). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: { value: T; label: string; className?: string; title?: string }[];
  value: T | null | undefined;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`${size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'} rounded-lg font-semibold transition-all ${
              on ? (o.className ?? 'bg-primary text-primary-foreground') + ' shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-background'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Coloured note strip for hints and warnings inside pages and forms. */
export function Callout({ tone = 'info', children, icon: Icon }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  const styles = {
    info: 'bg-info/10 border-info/25 text-primary dark:bg-info/15 dark:border-info/30 dark:text-info',
    warning: 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200',
    danger: 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-900 dark:text-red-200',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200',
  };
  return (
    <div className={`flex gap-2.5 items-start rounded-xl border px-4 py-3 text-sm ${styles[tone]}`}>
      {Icon && <Icon className="w-4 h-4 mt-0.5 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Label + big number used in summary strips (lighter than StatCard). */
export function Metric({ label, value, tone }: { label: string; value: ReactNode; tone?: 'success' | 'danger' | 'warning' | 'muted' }) {
  const color = { success: 'text-emerald-600', danger: 'text-destructive', warning: 'text-amber-600', muted: 'text-muted-foreground' }[tone ?? 'muted'];
  return (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">{label}</p>
      <p className={`text-lg font-bold truncate ${tone ? color : 'text-foreground'}`}>{value}</p>
    </div>
  );
}
