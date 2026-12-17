import { useEffect, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Clock,
  Info,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { isAdmin } from '@/lib/access';
import {
  evaluateAttendancePunch,
  newRuleProfileId,
  useAttendanceRules,
  WEEKDAYS,
  type AttendanceRulePolicy,
  type AttendanceRuleProfile,
} from '@/lib/attendance-rules';
import { dateTime } from '@/lib/format';
import {
  Button,
  Callout,
  Card,
  Checkbox,
  Column,
  DataTable,
  Empty,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SectionTitle,
  StatCard,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

export default function AttendanceRulesPage() {
  const { user } = useAuth();
  const canManage = isAdmin(user);
  const { policy, profiles, updatedAt, updatePolicy, addProfile, updateProfile, deleteProfile, resetDefaults } = useAttendanceRules();

  const [draft, setDraft] = useState<AttendanceRulePolicy>(policy);
  const [editingProfile, setEditingProfile] = useState<AttendanceRuleProfile | 'new' | null>(null);

  // Simulator inputs
  const [simIn, setSimIn] = useState('09:20');
  const [simOut, setSimOut] = useState('19:00');

  useEffect(() => {
    setDraft(policy);
  }, [policy]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);
  const simResult = evaluateAttendancePunch(simIn, simOut, draft);

  const setNum = (key: keyof AttendanceRulePolicy, val: string) => {
    const n = Number(val);
    setDraft((d) => ({ ...d, [key]: Number.isFinite(n) && n >= 0 ? n : 0 }));
  };

  const toggleWeekOff = (day: number) => {
    if (!canManage) return;
    setDraft((d) => {
      const exists = d.weeklyOffDays.includes(day);
      const next = exists ? d.weeklyOffDays.filter((x) => x !== day) : [...d.weeklyOffDays, day].sort((a, b) => a - b);
      return { ...d, weeklyOffDays: next };
    });
  };

  const savePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.halfDayHours > draft.fullDayHours) {
      toast.error('Half-day minimum hours cannot exceed full-day minimum hours.');
      return;
    }
    updatePolicy(draft);
    toast.success('Attendance rules updated');
  };

  const offDayLabels =
    policy.weeklyOffDays.length > 0
      ? WEEKDAYS.filter((w) => policy.weeklyOffDays.includes(w.value))
          .map((w) => w.short)
          .join(', ')
      : 'None';

  const profileColumns: Column<AttendanceRuleProfile>[] = [
    {
      header: 'Shift / Rule Profile',
      sort: (r) => r.name,
      cell: (r) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground">{r.name}</span>
            {r.isDefault && (
              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                Default
              </span>
            )}
          </div>
          {r.notes && <p className="text-xs text-muted-foreground mt-0.5">{r.notes}</p>}
        </div>
      ),
    },
    { header: 'Applies to', sort: (r) => r.appliesTo, cell: (r) => r.appliesTo },
    { header: 'Shift Window', cell: (r) => <span className="font-mono text-xs">{r.shiftStart} – {r.shiftEnd}</span> },
    { header: 'Grace', cell: (r) => `${r.gracePeriodMinutes} min` },
    { header: 'Full / Half', cell: (r) => `${r.fullDayHours}h / ${r.halfDayHours}h` },
    { header: 'OT Rate', cell: (r) => `${r.overtimeMultiplier}x` },
    {
      header: 'Status',
      sort: (r) => (r.active ? 'ACTIVE' : 'INACTIVE'),
      cell: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} />,
    },
    ...(canManage
      ? [
          {
            header: '',
            className: 'text-right',
            cell: (r: AttendanceRuleProfile) => (
              <div className="flex justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    updatePolicy({
                      shiftStart: r.shiftStart,
                      shiftEnd: r.shiftEnd,
                      gracePeriodMinutes: r.gracePeriodMinutes,
                      fullDayHours: r.fullDayHours,
                      halfDayHours: r.halfDayHours,
                      overtimeMultiplier: r.overtimeMultiplier,
                    });
                    updateProfile(r.id, { isDefault: true, active: true });
                    toast.success(`Applied "${r.name}" to company policy`);
                  }}
                >
                  Apply
                </Button>
                <IconButton icon={Pencil} title="Edit rule" onClick={() => setEditingProfile(r)} />
                <IconButton
                  icon={Trash2}
                  danger
                  title={r.isDefault ? 'Cannot delete the default rule' : 'Delete rule'}
                  disabled={!!r.isDefault}
                  onClick={() =>
                    confirmThen(`Delete shift rule "${r.name}"?`, () => {
                      deleteProfile(r.id);
                      toast.success('Shift rule deleted');
                    })
                  }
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
        title="Attendance Rules"
        subtitle="Company shift timings, grace periods, late-mark deductions, overtime thresholds and weekly offs."
        actions={
          canManage && (
            <>
              <Button
                variant="outline"
                icon={RotateCcw}
                onClick={() =>
                  confirmThen('Reset all attendance rules and shift profiles back to defaults?', () => {
                    resetDefaults();
                    toast.success('Attendance rules reset to defaults');
                  })
                }
              >
                Reset defaults
              </Button>
              <Button icon={Plus} onClick={() => setEditingProfile('new')}>
                New shift rule
              </Button>
            </>
          )
        }
      />

      {!canManage && (
        <Callout icon={Info}>
          Attendance rules are read-only for employees. You can view the active policy and shift schedules, but only Administrators can make changes.
        </Callout>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Standard Shift" value={`${policy.shiftStart} – ${policy.shiftEnd}`} icon={Clock} tone="primary" hint={`Weekly off: ${offDayLabels}`} />
        <StatCard label="Grace Period" value={`${policy.gracePeriodMinutes} min`} icon={Timer} tone="info" hint={policy.lateMarksPerHalfDay ? `${policy.lateMarksPerHalfDay} lates = ½ day` : 'No late penalty'} />
        <StatCard label="Day Thresholds" value={`${policy.fullDayHours}h / ${policy.halfDayHours}h`} icon={CheckCircle2} tone="success" hint={`${policy.breakMinutes} min break deducted`} />
        <StatCard
          label="Overtime Policy"
          value={policy.overtimeEnabled ? `> ${policy.overtimeThresholdHours}h` : 'Disabled'}
          icon={ShieldCheck}
          tone="warning"
          hint={policy.overtimeEnabled ? `${policy.overtimeMultiplier}x rate · max ${policy.maxOvertimeHours}h/day` : 'Enable in policy below'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card
          className="xl:col-span-2"
          title="Company Attendance Policy"
          actions={<span className="text-xs text-muted-foreground">Last updated {dateTime(updatedAt)}</span>}
        >
          <form onSubmit={savePolicy} className="space-y-6">
            <div>
              <SectionTitle>Shift & Working Hours</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Shift start time"
                  type="time"
                  disabled={!canManage}
                  value={draft.shiftStart}
                  onChange={(e) => setDraft({ ...draft, shiftStart: e.target.value })}
                />
                <Input
                  label="Shift end time"
                  type="time"
                  disabled={!canManage}
                  value={draft.shiftEnd}
                  onChange={(e) => setDraft({ ...draft, shiftEnd: e.target.value })}
                />
                <Input
                  label="Break duration (min)"
                  type="number"
                  min={0}
                  max={180}
                  disabled={!canManage}
                  value={draft.breakMinutes}
                  onChange={(e) => setNum('breakMinutes', e.target.value)}
                />
                <Input
                  label="Full day min hours"
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  disabled={!canManage}
                  value={draft.fullDayHours}
                  onChange={(e) => setNum('fullDayHours', e.target.value)}
                />
                <Input
                  label="Half day min hours"
                  type="number"
                  min={1}
                  max={12}
                  step={0.5}
                  disabled={!canManage}
                  value={draft.halfDayHours}
                  onChange={(e) => setNum('halfDayHours', e.target.value)}
                />
                <Input
                  label="Early leave tolerance (min)"
                  type="number"
                  min={0}
                  max={120}
                  disabled={!canManage}
                  value={draft.earlyDepartureToleranceMinutes}
                  onChange={(e) => setNum('earlyDepartureToleranceMinutes', e.target.value)}
                />
              </div>
            </div>

            <div>
              <SectionTitle>Grace Period & Late Rules</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Grace period (minutes)"
                  type="number"
                  min={0}
                  max={120}
                  disabled={!canManage}
                  value={draft.gracePeriodMinutes}
                  onChange={(e) => setNum('gracePeriodMinutes', e.target.value)}
                  hint="Arrival within grace is marked On Time"
                />
                <Input
                  label="Auto half-day if late (min)"
                  type="number"
                  min={0}
                  max={360}
                  disabled={!canManage}
                  value={draft.lateHalfDayAfterMinutes}
                  onChange={(e) => setNum('lateHalfDayAfterMinutes', e.target.value)}
                  hint="0 disables auto half-day conversion"
                />
                <Input
                  label="Late marks = 1 half-day"
                  type="number"
                  min={0}
                  max={15}
                  disabled={!canManage}
                  value={draft.lateMarksPerHalfDay}
                  onChange={(e) => setNum('lateMarksPerHalfDay', e.target.value)}
                  hint="0 disables cumulative late deduction"
                />
              </div>
            </div>

            <div>
              <SectionTitle>Overtime & Weekly Offs</SectionTitle>
              <div className="space-y-4">
                <Checkbox
                  label="Enable overtime calculation on check-in / check-out"
                  checked={draft.overtimeEnabled}
                  disabled={!canManage}
                  onChange={(v) => setDraft({ ...draft, overtimeEnabled: v })}
                />
                {draft.overtimeEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Input
                      label="OT starts after (hours)"
                      type="number"
                      min={1}
                      max={16}
                      step={0.5}
                      disabled={!canManage}
                      value={draft.overtimeThresholdHours}
                      onChange={(e) => setNum('overtimeThresholdHours', e.target.value)}
                    />
                    <Input
                      label="Overtime multiplier"
                      type="number"
                      min={1}
                      max={3}
                      step={0.25}
                      disabled={!canManage}
                      value={draft.overtimeMultiplier}
                      onChange={(e) => setNum('overtimeMultiplier', e.target.value)}
                    />
                    <Input
                      label="Max OT per day (hours)"
                      type="number"
                      min={0}
                      max={12}
                      step={0.5}
                      disabled={!canManage}
                      value={draft.maxOvertimeHours}
                      onChange={(e) => setNum('maxOvertimeHours', e.target.value)}
                    />
                  </div>
                )}

                <div>
                  <span className="block text-sm font-medium mb-2 text-foreground">Weekly Off Days</span>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((w) => {
                      const on = draft.weeklyOffDays.includes(w.value);
                      return (
                        <button
                          key={w.value}
                          type="button"
                          disabled={!canManage}
                          onClick={() => toggleWeekOff(w.value)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            on
                              ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                              : 'bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-foreground'
                          } disabled:opacity-60`}
                        >
                          {w.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <SectionTitle>Muster & Self Check-In Controls</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-3 pt-1">
                  <Checkbox
                    label="Allow self check-in / check-out on My Attendance"
                    checked={draft.allowSelfCheckIn}
                    disabled={!canManage}
                    onChange={(v) => setDraft({ ...draft, allowSelfCheckIn: v })}
                  />
                  <Checkbox
                    label="Require site/project selection when marking muster"
                    checked={draft.requireSiteOnMuster}
                    disabled={!canManage}
                    onChange={(v) => setDraft({ ...draft, requireSiteOnMuster: v })}
                  />
                </div>
                <Input
                  label="Lock attendance edits after (days)"
                  type="number"
                  min={0}
                  max={90}
                  disabled={!canManage}
                  value={draft.lockAfterDays}
                  onChange={(e) => setNum('lockAfterDays', e.target.value)}
                  hint="Prevents backdated muster edits older than N days (0 = never lock)"
                />
              </div>
            </div>

            {canManage && (
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                {dirty && (
                  <Button variant="outline" onClick={() => setDraft(policy)}>
                    Discard changes
                  </Button>
                )}
                <Button type="submit" icon={Save} disabled={!dirty}>
                  Save policy
                </Button>
              </div>
            )}
          </form>
        </Card>

        {/* Live Rule Simulator */}
        <Card title="Rule Simulator" actions={<Calculator className="w-5 h-5 text-muted-foreground" />}>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Test how any punch time is evaluated against the policy values on the left.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Check In" type="time" value={simIn} onChange={(e) => setSimIn(e.target.value)} />
              <Input label="Check Out" type="time" value={simOut} onChange={(e) => setSimOut(e.target.value)} />
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Suggested status</span>
                <StatusBadge status={simResult.suggestedStatus} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Arrival</span>
                {simResult.isLate ? (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    Late by {simResult.rawLateMinutes} min
                  </span>
                ) : (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    On Time {simResult.rawLateMinutes > 0 ? `(${simResult.rawLateMinutes}m within grace)` : ''}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Net worked hours</span>
                <span className="font-semibold text-foreground">{simResult.workedHours} h</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Overtime hours</span>
                <span className="font-semibold text-primary">{simResult.overtimeHours} h</span>
              </div>
            </div>

            <Callout icon={SlidersHorizontal}>
              Changing rules here immediately updates arrival badges and overtime suggestions in <b>My Attendance</b> and <b>Company Attendance</b>.
            </Callout>
          </div>
        </Card>
      </div>

      {/* Shift & Role Rule Profiles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">Shift & Role Rule Profiles</h2>
            <p className="text-xs text-muted-foreground">Preconfigured shift templates for office staff, site teams, and special schedules.</p>
          </div>
        </div>
        <DataTable
          rows={profiles}
          columns={profileColumns}
          empty={<Empty title="No shift profiles" hint="Create a shift rule profile to standardize site and office timings." />}
        />
      </div>

      {editingProfile && (
        <RuleProfileModal
          profile={editingProfile === 'new' ? null : editingProfile}
          onClose={() => setEditingProfile(null)}
          onSave={(data) => {
            if (editingProfile === 'new') {
              addProfile({ ...data, id: newRuleProfileId() });
              toast.success('Shift rule created');
            } else {
              updateProfile(editingProfile.id, data);
              toast.success('Shift rule updated');
            }
            setEditingProfile(null);
          }}
        />
      )}
    </div>
  );
}

function RuleProfileModal({
  profile,
  onClose,
  onSave,
}: {
  profile: AttendanceRuleProfile | null;
  onClose: () => void;
  onSave: (data: Omit<AttendanceRuleProfile, 'id'>) => void;
}) {
  const [name, setName] = useState(profile?.name ?? '');
  const [appliesTo, setAppliesTo] = useState(profile?.appliesTo ?? 'All Employees');
  const [shiftStart, setShiftStart] = useState(profile?.shiftStart ?? '09:00');
  const [shiftEnd, setShiftEnd] = useState(profile?.shiftEnd ?? '18:00');
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(String(profile?.gracePeriodMinutes ?? 15));
  const [fullDayHours, setFullDayHours] = useState(String(profile?.fullDayHours ?? 8));
  const [halfDayHours, setHalfDayHours] = useState(String(profile?.halfDayHours ?? 4));
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(String(profile?.overtimeMultiplier ?? 1.5));
  const [active, setActive] = useState(profile?.active ?? true);
  const [isDefault, setIsDefault] = useState(profile?.isDefault ?? false);
  const [notes, setNotes] = useState(profile?.notes ?? '');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const full = Number(fullDayHours) || 8;
    const half = Number(halfDayHours) || 4;
    if (half > full) {
      toast.error('Half-day hours cannot exceed full-day hours.');
      return;
    }
    onSave({
      name: name.trim(),
      appliesTo: appliesTo.trim(),
      shiftStart,
      shiftEnd,
      gracePeriodMinutes: Math.max(0, Number(gracePeriodMinutes) || 0),
      fullDayHours: full,
      halfDayHours: half,
      overtimeMultiplier: Math.max(1, Number(overtimeMultiplier) || 1.5),
      active,
      isDefault,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Modal
      title={profile ? 'Edit shift rule' : 'New shift rule'}
      subtitle="Define shift window, grace period and overtime multiplier"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rule-profile-form">
            Save rule
          </Button>
        </>
      }
    >
      <form id="rule-profile-form" onSubmit={submit} className="space-y-4">
        <Input label="Rule name" required placeholder="e.g. Site Morning Shift" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Applies to" required placeholder="e.g. Site Engineers & Labour" value={appliesTo} onChange={(e) => setAppliesTo(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Shift start" type="time" required value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} />
          <Input label="Shift end" type="time" required value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} />
          <Input label="Grace period (min)" type="number" min={0} max={120} value={gracePeriodMinutes} onChange={(e) => setGracePeriodMinutes(e.target.value)} />
          <Input label="Overtime multiplier" type="number" min={1} max={3} step={0.25} value={overtimeMultiplier} onChange={(e) => setOvertimeMultiplier(e.target.value)} />
          <Input label="Full day hours" type="number" min={1} max={16} step={0.5} value={fullDayHours} onChange={(e) => setFullDayHours(e.target.value)} />
          <Input label="Half day hours" type="number" min={1} max={12} step={0.5} value={halfDayHours} onChange={(e) => setHalfDayHours(e.target.value)} />
        </div>
        <TextArea label="Notes" rows={2} placeholder="Optional rule notes or exceptions" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex flex-wrap gap-6">
          <Checkbox label="Active" checked={active} onChange={setActive} />
          <Checkbox label="Set as default profile" checked={isDefault} onChange={setIsDefault} />
        </div>
      </form>
    </Modal>
  );
}
