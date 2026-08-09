import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

export interface AuthResult {
  ok: boolean;
  status: number;
  error?: string;
  userId?: string;
}

/**
 * Requires a valid Supabase user session (Authorization: Bearer <jwt>).
 * Optionally requires the admin role or a specific staff permission.
 */
export async function requireStaff(req: Request, permission?: string): Promise<AuthResult> {
  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });

  const { data, error } = await userClient.auth.getUser();
  const user = data?.user;
  if (error || !user) return { ok: false, status: 401, error: 'Unauthorized' };

  if (!permission) return { ok: true, status: 200, userId: user.id };

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const [{ data: roles }, { data: perms }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', user.id),
    admin.from('staff_permissions').select('permissions').eq('user_id', user.id).maybeSingle(),
  ]);

  const isAdmin = (roles || []).some((r: { role: string }) => r.role === 'admin');
  const hasPerm = ((perms?.permissions as string[] | undefined) || []).includes(permission);
  if (!isAdmin && !hasPerm) return { ok: false, status: 403, error: 'Forbidden' };

  return { ok: true, status: 200, userId: user.id };
}
