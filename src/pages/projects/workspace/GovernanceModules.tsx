import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { hasRole, isAdmin, isClient, SITE_ROLES } from '@/lib/access';
import { date, humanize, toInputDate } from '@/lib/format';
import { newWorkspaceId, useWorkspaceList } from '@/lib/project-workspace';
import type { Project, SafetyLog, SafetyLogType, SnagItem, SnagSeverity, SnagStatus } from '@/lib/types';
import {
  Button,
  Card,
  Column,
  DataTable,
  Empty,
  FilterBar,
  IconButton,
  Input,
  Metric,
  Modal,
  Select,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

/* ───────────── 10. QA/QC & Snags ───────────── */

const SNAG_CAT_OPTS = [
  { value: 'QA_CHECKLIST', label: 'QA Inspection Checklist' },
  { value: 'NCR', label: 'Non-Conformance Report (NCR)' },
  { value: 'SNAG', label: 'Snag / Punch List' },
];

const SNAG_SEV_OPTS: { value: SnagSeverity; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const SNAG_STATUS_OPTS: { value: SnagStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'READY_FOR_CHECK', label: 'Ready for check' },
  { value: 'CLOSED', label: 'Closed' },
];

export function QaQcModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const canEdit = isAdmin(user) || hasRole(user, ...SITE_ROLES);
  const client = isClient(user);
  const { rows, add, update, remove } = useWorkspaceList(project.id, 'snags');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SnagItem | null>(null);

  const filtered = rows.filter((r) => !statusFilter || r.status === statusFilter);
  const openCount = rows.filter((r) => r.status !== 'CLOSED').length;
  const criticalCount = rows.filter((r) => r.status !== 'CLOSED' && r.severity === 'CRITICAL').length;
  const closedCount = rows.filter((r) => r.status === 'CLOSED').length;

  const cols: Column<SnagItem>[] = [
    {
      header: 'Item / Checklist',
      cell: (s) => (
        <div>
          <p className="font-medium text-foreground">{s.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {s.code} · {humanize(s.category)} · {s.location}
          </p>
        </div>
      ),
    },
    { header: 'Severity', cell: (s) => <StatusBadge status={s.severity} /> },
    { header: 'Assigned to', cell: (s) => s.assigned_to },
    { header: 'Due date', cell: (s) => date(s.due_date) },
    { header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
    ...(canEdit
      ? [
          {
            header: '',
            className: 'text-right w-24',
            cell: (s: SnagItem) => (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {s.status !== 'CLOSED' && (
                  <IconButton icon={CheckCircle2} title="Close item" onClick={() => update(s.id, { status: 'CLOSED' })} />
                )}
                <IconButton
                  icon={Trash2}
                  title="Delete item"
                  danger
                  onClick={() => confirmThen(`Delete ${s.code}?`, () => remove(s.id))}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Card
        title="QA/QC inspections, NCRs & snag list"
        actions={
          canEdit && (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              Log inspection / snag
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total logged" value={rows.length} />
          <Metric label="Open items" value={openCount} tone={openCount ? 'warning' : 'success'} />
          <Metric label="Critical open" value={criticalCount} tone={criticalCount ? 'danger' : 'success'} />
          <Metric label="Closed / verified" value={closedCount} tone="success" />
        </div>
      </Card>

      <FilterBar>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="All statuses" options={SNAG_STATUS_OPTS} />
      </FilterBar>

      <DataTable
        columns={cols}
        rows={filtered}
        onRowClick={
          !client && canEdit
            ? (s) => {
                setEditing(s);
                setModalOpen(true);
              }
            : undefined
        }
        empty={
          <Empty
            icon={ClipboardCheck}
            title="No QA/QC inspections or snags logged"
            hint="Track pre-pour checklists, cube test NCRs, and handover punch-list items."
          />
        }
      />

      {modalOpen && (
        <SnagModal
          projectId={project.id}
          initial={editing}
          nextIndex={rows.length + 1}
          defaultAssignee={user?.name ?? 'Site Engineer'}
          onClose={() => setModalOpen(false)}
          onSave={(item) => {
            if (editing) update(editing.id, item);
            else add(item);
            setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SnagModal({
  projectId,
  initial,
  nextIndex,
  defaultAssignee,
  onClose,
  onSave,
}: {
  projectId: number;
  initial: SnagItem | null;
  nextIndex: number;
  defaultAssignee: string;
  onClose: () => void;
  onSave: (item: SnagItem) => void;
}) {
  const [code, setCode] = useState(initial?.code ?? `QA-${String(nextIndex).padStart(3, '0')}`);
  const [category, setCategory] = useState<SnagItem['category']>(initial?.category ?? 'SNAG');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [severity, setSeverity] = useState<SnagSeverity>(initial?.severity ?? 'MEDIUM');
  const [status, setStatus] = useState<SnagStatus>(initial?.status ?? 'OPEN');
  const [assignedTo, setAssignedTo] = useState(initial?.assigned_to ?? defaultAssignee);
  const [dueDate, setDueDate] = useState(initial?.due_date ?? toInputDate(new Date()));
  const [photoUrl, setPhotoUrl] = useState(initial?.photo_url ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  return (
    <Modal
      title={initial ? 'Update QA/QC item' : 'New QA/QC inspection or snag'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim() || !location.trim()}
            onClick={() =>
              onSave({
                id: initial?.id ?? newWorkspaceId('qa'),
                project_id: projectId,
                code: code.trim() || `QA-${nextIndex}`,
                category,
                title: title.trim(),
                location: location.trim(),
                severity,
                status,
                assigned_to: assignedTo.trim() || defaultAssignee,
                due_date: dueDate,
                photo_url: photoUrl.trim() || undefined,
                notes: notes.trim() || undefined,
              })
            }
          >
            Save item
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" value={category} onChange={(e) => setCategory(e.target.value as SnagItem['category'])} options={SNAG_CAT_OPTS} />
          <Input label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <Input label="Issue / inspection title" placeholder="e.g. Bathroom waterproofing ponding test" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Location / zone" placeholder="e.g. 2nd Floor, Flat 202" value={location} onChange={(e) => setLocation(e.target.value)} />
          <Input label="Responsible person / contractor" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Select label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value as SnagSeverity)} options={SNAG_SEV_OPTS} />
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as SnagStatus)} options={SNAG_STATUS_OPTS} />
          <Input label="Target date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <Input label="Evidence photo URL (optional — syncs to Gallery)" placeholder="https://..." value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} />
        <TextArea label="Inspection remarks" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}

/* ───────────── 11. Safety (HSE) ───────────── */

const SAFETY_TYPE_OPTS: { value: SafetyLogType; label: string }[] = [
  { value: 'TOOLBOX_TALK', label: 'Toolbox Talk (TBT)' },
  { value: 'WORK_PERMIT', label: 'Work Permit (Height / Hot / Excavation)' },
  { value: 'PPE_AUDIT', label: 'PPE Compliance Audit' },
  { value: 'INCIDENT', label: 'Incident / Near-Miss' },
];

export function SafetyModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const canEdit = isAdmin(user) || hasRole(user, ...SITE_ROLES);
  const { rows, add, update, remove } = useWorkspaceList(project.id, 'safety');
  const [modalOpen, setModalOpen] = useState(false);

  const incidents = rows.filter((r) => r.log_type === 'INCIDENT').length;
  const openItems = rows.filter((r) => r.status === 'OPEN').length;
  const tbtCount = rows.filter((r) => r.log_type === 'TOOLBOX_TALK').length;

  const cols: Column<SafetyLog>[] = [
    { header: 'Date', cell: (r) => date(r.date) },
    {
      header: 'Safety record',
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.title}</p>
          <p className="text-[11px] text-muted-foreground">{humanize(r.log_type)}</p>
        </div>
      ),
    },
    { header: 'Attendees', className: 'text-right', cell: (r) => r.attendees_count || '—' },
    { header: 'Supervisor', cell: (r) => r.supervisor_name },
    { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
    ...(canEdit
      ? [
          {
            header: '',
            className: 'text-right w-24',
            cell: (r: SafetyLog) => (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {r.status === 'OPEN' && (
                  <IconButton icon={CheckCircle2} title="Mark cleared" onClick={() => update(r.id, { status: 'CLEARED' })} />
                )}
                <IconButton
                  icon={Trash2}
                  title="Delete log"
                  danger
                  onClick={() => confirmThen(`Delete safety log "${r.title}"?`, () => remove(r.id))}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Health, Safety & Environment (HSE)"
        actions={
          canEdit && (
            <Button size="sm" icon={Plus} onClick={() => setModalOpen(true)}>
              Log safety record
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total safety logs" value={rows.length} />
          <Metric label="Toolbox talks" value={tbtCount} tone="success" />
          <Metric label="Incidents / near-misses" value={incidents} tone={incidents ? 'danger' : 'success'} />
          <Metric label="Open permits / actions" value={openItems} tone={openItems ? 'warning' : 'success'} />
        </div>
      </Card>

      <DataTable
        columns={cols}
        rows={rows}
        empty={<Empty icon={ShieldAlert} title="No HSE records yet" hint="Log daily toolbox talks, height/hot-work permits, PPE audits, and incident reports." />}
      />

      {modalOpen && (
        <SafetyModal
          projectId={project.id}
          supervisor={user?.name ?? 'Site Supervisor'}
          onClose={() => setModalOpen(false)}
          onSave={(item) => {
            add(item);
            setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SafetyModal({
  projectId,
  supervisor,
  onClose,
  onSave,
}: {
  projectId: number;
  supervisor: string;
  onClose: () => void;
  onSave: (item: SafetyLog) => void;
}) {
  const [logDate, setLogDate] = useState(toInputDate(new Date()));
  const [logType, setLogType] = useState<SafetyLogType>('TOOLBOX_TALK');
  const [title, setTitle] = useState('');
  const [attendees, setAttendees] = useState('10');
  const [status, setStatus] = useState<SafetyLog['status']>('CLEARED');
  const [notes, setNotes] = useState('');

  return (
    <Modal
      title="Add Safety (HSE) record"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim()}
            onClick={() =>
              onSave({
                id: newWorkspaceId('hse'),
                project_id: projectId,
                date: logDate,
                log_type: logType,
                title: title.trim(),
                attendees_count: Math.max(0, Number(attendees) || 0),
                status,
                supervisor_name: supervisor,
                notes: notes.trim() || undefined,
              })
            }
          >
            Save record
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Record type" value={logType} onChange={(e) => setLogType(e.target.value as SafetyLogType)} options={SAFETY_TYPE_OPTS} />
          <Input label="Date" type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} />
        </div>
        <Input label="Title / topic" placeholder="e.g. Scaffolding & harness check for 3rd floor" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Workers / attendees" type="number" min={0} value={attendees} onChange={(e) => setAttendees(e.target.value)} />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as SafetyLog['status'])}
            options={[
              { value: 'OPEN', label: 'Open / Action needed' },
              { value: 'CLEARED', label: 'Cleared' },
              { value: 'CLOSED', label: 'Closed' },
            ]}
          />
        </div>
        <TextArea label="Observations / corrective actions" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
