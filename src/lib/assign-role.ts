import { supabase } from '@/integrations/supabase/client';

type AssignRoleBody = {
  action: 'list' | 'list_drivers' | 'assign' | 'remove' | 'set_permissions';
  email?: string;
  password?: string;
  role?: 'admin' | 'driver' | 'moderator' | 'user' | 'staff' | string;
  user_id?: string;
  permissions?: string[];
};

export const callAssignRole = async (body: AssignRoleBody) => {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    return { data: null, error: new Error('Please sign in again') };
  }

  try {
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/assign-role`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || data?.error) {
      return { data, error: new Error(data?.error || `Request failed (${response.status})`) };
    }

    return { data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Request failed') };
  }
};