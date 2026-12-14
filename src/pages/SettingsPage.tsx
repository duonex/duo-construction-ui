import { useEffect, useState } from 'react';
import { KeyRound, Save, SlidersHorizontal, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { roleLabel } from '@/lib/access';
import { applyTheme } from '@/lib/theme';
import type { UserMaster, UserSettings } from '@/lib/types';
import { Button, Card, Checkbox, Input, PageHeader, Select, Spinner, TextArea } from '@/components/erp/ui';

export default function SettingsPage() {
  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader title="Settings" subtitle="Your profile, password and preferences" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Profile />
        <div className="space-y-6">
          <Password />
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

function Preferences() {
  const { data, isLoading } = useApiQuery<UserSettings>('/settings');
  const act = useAction(['/settings']);
  const save = (patch: Partial<UserSettings>) => {
    act.mutate({ method: 'put', path: '/settings', body: patch, success: 'Preferences saved' });
    if (patch.theme) applyTheme(patch.theme);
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
            label="Theme"
            value={data.theme}
            onChange={(e) => save({ theme: e.target.value })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Follow system' },
            ]}
          />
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
