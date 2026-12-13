import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role } from '@shared/roles';
import { api } from '@/services/api';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roles: Role[];
  createdAt: string;
}

interface AuthValue {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  register: (input: { name: string; email: string; phone: string; password: string }) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ user: SessionUser | null }>('/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ user: SessionUser }>('/auth/login', { body: { email, password } });
    setUser(r.user);
    return r.user;
  }, []);

  const register = useCallback(async (input: { name: string; email: string; phone: string; password: string }) => {
    const r = await api<{ user: SessionUser }>('/auth/register', { body: input });
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout }), [user, loading, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function homeFor(user: SessionUser): string {
  if (user.roles.some((r) => r === 'pickup_rider' || r === 'delivery_rider')) return '/staff/assignments';
  if (user.roles.includes('laundry_operator')) return '/staff';
  if (user.roles.some((r) => r !== 'customer' && r !== 'corporate_customer')) return '/admin/dashboard';
  return '/customer/dashboard';
}
