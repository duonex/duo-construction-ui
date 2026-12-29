import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, KeyRound, Monitor, Moon, Palette, Save, ShieldCheck, SlidersHorizontal, Sun, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { isAdmin, roleLabel } from '@/lib/access';
import {
  applyColorTheme,
  applyTheme,
  COLOR_THEMES,
  getAppearanceMode,
  getColorTheme,
  type AppearanceMode,
  type ColorThemeId,
} from '@/lib/theme';
import type { UserMaster, UserSettings } from '@/lib/types';
import { Button, Card, Checkbox, Input, PageHeader, Select, Spinner, TextArea } from '@/components/erp/ui';

export default function SettingsPage() {
  const { user } = useAuth();
  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader title="Settings" subtitle="Your profile, password, appearance and preferences" />
      {isAdmin(user) && (
        <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-primary/25 bg-primary/[0.03]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Roles &amp; Permissions</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure module access across Admin, HR, Site Engineer, Employee, and Finance roles and inspect audit logs.
              </p>
            </div>
          </div>
          <Link
            to="/settings/roles-permissions"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-95 shrink-0"
          >
            Open Matrix <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Profile />
        <div className="space-y-6">
          <Password />
          <Appearance />
          <Preferences />
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const { user, reload } = useAuth();
  const { data, isLoading } = useApiQuery<UserMaster>('/auth/profile');
  const [f, setF] = useState({ name: '', email: '', phone: '', address: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data) setF({ name: data.name ?? '', email: data.email ?? '', phone: data.phone ?? '', address: data.address ?? '' });
  }, [data]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/auth/profile', { name: f.name, email: f.email || null, phone: f.phone || null, address: f.address || null });
      await reload();
      toast.success('Profile updated');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Profile" actions={<UserRound className="w-5 h-5 text-muted-foreground" />}>
      {isLoading ? (
        <Spinner />
      ) : (
        <form onSubmit={save} className="space-y-4">
          <div className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <span className="font-mono">{user?.code}</span> · {roleLabel(user)} · signs in as <span className="font-mono">{user?.username ?? user?.email}</span>
          </div>
          <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Input label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <TextArea label="Address" rows={2} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          <Button type="submit" icon={Save} loading={saving}>
            Save profile
          </Button>
        </form>
      )}
    </Card>
  );
}

function Password() {
  const { logout } = useAuth();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.new_password !== f.confirm) {
      toast.error('New passwords do not match');
      return;
    }
    setSaving(true);
    try {
      await api.post('/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      toast.success('Password changed — please sign in again');
      await logout();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card title="Change password" actions={<KeyRound className="w-5 h-5 text-muted-foreground" />}>
      <form onSubmit={save} className="space-y-4">
        <Input label="Current password" type="password" autoComplete="current-password" required value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} />
        <Input label="New password" type="password" autoComplete="new-password" required minLength={6} value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
        <Button type="submit" loading={saving}>
          Change password
        </Button>
      </form>
    </Card>
  );
}

const APPEARANCE_MODES: { value: AppearanceMode; label: string; icon: typeof Monitor }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

function Appearance() {
  const { data } = useApiQuery<UserSettings>('/settings');
  const act = useAction(['/settings']);
  const [mode, setMode] = useState<AppearanceMode>(() => getAppearanceMode());
  const [colorTheme, setColorTheme] = useState<ColorThemeId>(() => getColorTheme());

  useEffect(() => {
    if (data?.theme === 'system' || data?.theme === 'light' || data?.theme === 'dark') {
      setMode(data.theme);
      applyTheme(data.theme);
    }
  }, [data?.theme]);

  const selectMode = (next: AppearanceMode) => {
    setMode(next);
    applyTheme(next);
    act.mutate({ method: 'put', path: '/settings', body: { theme: next }, success: 'Appearance mode saved' });
  };

  const selectColor = (next: ColorThemeId, label: string) => {
    setColorTheme(next);
    applyColorTheme(next);
    toast.success(`${label} colour theme applied`);
  };

  return (
    <Card title="Appearance" actions={<Palette className="w-5 h-5 text-muted-foreground" />}>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-foreground mb-2">Appearance Mode</p>
          <div className="grid grid-cols-3 gap-2">
            {APPEARANCE_MODES.map(({ value, label, icon: Icon }) => {
              const active = mode === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectMode(value)}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                    active
                      ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/15'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-foreground">Colour Theme</p>
            <span className="text-[11px] text-muted-foreground">Applied across all pages</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {COLOR_THEMES.map((t) => {
              const active = colorTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectColor(t.id, t.label)}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'border-border bg-background hover:border-primary/40 hover:bg-muted/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 mb-1.5">
                      {t.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-black/10 dark:border-white/15 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground truncate">{t.label}</span>
                      {t.isDefault && (
                        <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Preferences() {
  const { data, isLoading } = useApiQuery<UserSettings>('/settings');
  const act = useAction(['/settings']);
  const save = (patch: Partial<UserSettings>) => {
    act.mutate({ method: 'put', path: '/settings', body: patch, success: 'Preferences saved' });
  };

  return (
    <Card title="Preferences" actions={<SlidersHorizontal className="w-5 h-5 text-muted-foreground" />}>
      {isLoading || !data ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <Checkbox label="Email notifications" checked={data.email_notifications} onChange={(v) => save({ email_notifications: v })} />
          <Checkbox label="SMS notifications" checked={data.sms_notifications} onChange={(v) => save({ sms_notifications: v })} />
          <Select
            label="Language"
            value={data.language}
            onChange={(e) => save({ language: e.target.value })}
            hint="Stored for future translations; the app is in English today"
            options={[
              { value: 'en', label: 'English' },
              { value: 'ta', label: 'தமிழ் (Tamil)' },
              { value: 'hi', label: 'हिन्दी (Hindi)' },
            ]}
          />
        </div>
      )}
    </Card>
  );
}
