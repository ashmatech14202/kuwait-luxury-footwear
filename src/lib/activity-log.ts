import { supabase } from '@/integrations/supabase/client';

export interface LogActivityInput {
  action: string;
  entity_type?: string;
  entity_id?: string | null;
  description?: string;
  details?: Record<string, any>;
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Best-effort role lookup
    let role: string | null = null;
    try {
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);
      const list = (roles || []).map((r: any) => r.role);
      role = list.includes('admin') ? 'admin' : list.includes('driver') ? 'driver' : list[0] || null;
    } catch { /* ignore */ }

    await supabase.from('activity_logs').insert({
      user_id: user.id,
      user_email: user.email || null,
      user_role: role,
      action: input.action,
      entity_type: input.entity_type || null,
      entity_id: input.entity_id ? String(input.entity_id) : null,
      description: input.description || null,
      details: input.details || {},
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
    } as any);
  } catch (e) {
    // Never break UX on logging failure
    console.warn('[activity-log] failed', e);
  }
}
