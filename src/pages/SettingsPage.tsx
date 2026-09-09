import { useAuth } from '@/contexts/AuthContext';
import { User, Bell, Lock, Palette } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground">Manage your account and preferences</p>
      </div>

      {/* Profile Section */}
      <div className="stats-card">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 rounded-xl bg-primary/10 flex items-center justify-center">
            <span className="text-2xl font-bold text-primary">
              {user?.name?.charAt(0) || 'U'}
            </span>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">{user?.name}</h2>
            <p className="text-muted-foreground">{user?.email}</p>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary mt-2">
              {user?.role}
            </span>
          </div>
        </div>
      </div>

      {/* Settings Sections */}
      <div className="space-y-4">
        <SettingsSection
          icon={User}
          title="Profile Settings"
          description="Update your personal information"
        />
        <SettingsSection
          icon={Bell}
          title="Notifications"
          description="Configure alert preferences"
        />
        <SettingsSection
          icon={Lock}
          title="Security"
          description="Password and authentication settings"
        />
        <SettingsSection
          icon={Palette}
          title="Appearance"
          description="Theme and display preferences"
        />
      </div>

      {/* Demo Notice */}
      <div className="stats-card bg-muted/50">
        <p className="text-sm text-muted-foreground text-center">
          This is a demo system. Settings are for display purposes only.
        </p>
      </div>
    </div>
  );
}

interface SettingsSectionProps {
  icon: React.ElementType;
  title: string;
  description: string;
}

function SettingsSection({ icon: Icon, title, description }: SettingsSectionProps) {
  return (
    <div className="stats-card flex items-center gap-4 cursor-pointer hover:border-primary/30 border border-transparent transition-colors">
      <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
        <Icon className="w-5 h-5 text-muted-foreground" />
      </div>
      <div className="flex-1">
        <h3 className="font-medium text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <svg
        className="w-5 h-5 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </div>
  );
}
