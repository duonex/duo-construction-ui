import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setSessionExpiredHandler, tokens } from '@/lib/api';
import type { AuthUser, RbacMeResponse } from '@/lib/types';

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (login: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  /** Re-reads the profile and effective permissions (after editing profile, roles, or permissions). */
  reload: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const toAuthUser = (p: AuthUser, rbac?: RbacMeResponse | null): AuthUser => ({
  id: p.id,
  code: p.code,
  master_type: p.master_type,
  name: p.name,
  email: p.email,
  username: p.username,
  roles: p.master_type === 'CLIENT' && !p.roles?.includes('CLIENT') ? [...(p.roles ?? []), 'CLIENT'] : p.roles ?? [],
  permissions: rbac?.permissions ?? p.permissions,
  attendance_permission: rbac?.attendance_permission ?? p.attendance_permission,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const qc = useQueryClient();

  const reload = useCallback(async () => {
    const profile = await api.get<AuthUser>('/auth/profile');
    let rbac: RbacMeResponse | null = null;
    try {
      rbac = await api.get<RbacMeResponse>('/rbac/me');
    } catch {
      rbac = null;
    }
    setUser(toAuthUser(profile, rbac));
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      qc.clear();
    });
    if (!tokens.access) {
      setIsLoading(false);
      return;
    }
    reload()
      .catch(() => tokens.clear())
      .finally(() => setIsLoading(false));
  }, [reload, qc]);

  const login = async (loginName: string, password: string) => {
    try {
      const data = await api.post<{ access_token: string; refresh_token: string; user: AuthUser }>('/auth/login', {
        login: loginName,
        password,
      });
      tokens.set(data.access_token, data.refresh_token);
      qc.clear();
      let rbac: RbacMeResponse | null = null;
      try {
        rbac = await api.get<RbacMeResponse>('/rbac/me');
      } catch {
        rbac = null;
      }
      setUser(toAuthUser(data.user, rbac));
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof ApiError ? err.message : 'Login failed' };
    }
  };

  const logout = async () => {
    const refresh = tokens.refresh;
    try {
      if (refresh) await api.post('/auth/logout', { refresh_token: refresh });
    } catch {
      /* signing out locally is enough */
    }
    tokens.clear();
    qc.clear();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, isLoading, login, logout, reload }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
