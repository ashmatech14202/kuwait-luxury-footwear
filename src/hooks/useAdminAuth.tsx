import { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';

interface AdminAuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  isDriver: boolean;
  isStaff: boolean;
  permissions: string[];
  hasPermission: (key: string) => boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDriver, setIsDriver] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAccess = useCallback(async (userId: string) => {
    const [{ data: roleRows }, { data: permRow }] = await Promise.all([
      supabase.from('user_roles').select('role').eq('user_id', userId),
      supabase.from('staff_permissions' as any).select('permissions').eq('user_id', userId).maybeSingle(),
    ]);
    const roles = (roleRows || []).map((r: any) => r.role);
    return {
      admin: roles.includes('admin'),
      driver: roles.includes('driver'),
      staff: roles.includes('staff'),
      permissions: ((permRow as any)?.permissions as string[]) || [],
    };
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => setLoading(false), 5000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(async () => {
          const a = await loadAccess(session.user.id);
          setIsAdmin(a.admin);
          setIsDriver(a.driver);
          setIsStaff(a.staff);
          setPermissions(a.permissions);
          setLoading(false);
        }, 0);
      } else {
        setIsAdmin(false); setIsDriver(false); setIsStaff(false); setPermissions([]);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        const a = await loadAccess(session.user.id);
        setIsAdmin(a.admin);
        setIsDriver(a.driver);
        setIsStaff(a.staff);
        setPermissions(a.permissions);
      }
      setLoading(false);
    }).catch(() => setLoading(false));

    return () => { clearTimeout(timeout); subscription.unsubscribe(); };
  }, [loadAccess]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback(async (_email: string, _password: string) => {
    // Self-service admin registration is disabled — accounts are created by an
    // existing admin from Team & Drivers.
    return { error: 'Self-registration is disabled. Ask an administrator to create your account.' };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null); setSession(null);
    setIsAdmin(false); setIsDriver(false); setIsStaff(false); setPermissions([]);
  }, []);

  const hasPermission = useCallback(
    (key: string) => isAdmin || permissions.includes(key),
    [isAdmin, permissions]
  );

  return (
    <AdminAuthContext.Provider value={{ user, session, isAdmin, isDriver, isStaff, permissions, hasPermission, loading, signIn, signUp, signOut }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
};
