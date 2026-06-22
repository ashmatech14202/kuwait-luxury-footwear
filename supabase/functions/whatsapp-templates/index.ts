// WhatsApp Cloud API — manage message templates (list / create / delete)
// Auth: admin user JWT required. Credentials from public.site_settings.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GRAPH = 'https://graph.facebook.com/v20.0';

const jsonResponse = (payload: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const isDuplicateLanguageError = (details: any) => {
  const error = details?.error;
  const text = `${error?.error_user_title || ''} ${error?.error_user_msg || ''} ${error?.message || ''}`;
  return error?.error_subcode === 2388024 || /content in this language already exists|already .* content for this template/i.test(text);
};

const isLanguageBeingDeletedError = (details: any) => {
  const error = details?.error;
  const text = `${error?.error_user_title || ''} ${error?.error_user_msg || ''} ${error?.message || ''}`;
  return error?.error_subcode === 2388023 || /being deleted|can't be added while the existing/i.test(text);
};

async function getCreds(admin: any) {
  const { data, error } = await admin.from('site_settings')
    .select('whatsapp_cloud_enabled, whatsapp_access_token, whatsapp_business_account_id')
    .limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.whatsapp_cloud_enabled) throw new Error('WhatsApp Cloud API not enabled');
  if (!data.whatsapp_access_token) throw new Error('Access token missing');
  if (!data.whatsapp_business_account_id) throw new Error('WhatsApp Business Account ID missing in Settings');
  return data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
    const { data: perm } = await admin.from('staff_permissions').select('permissions').eq('user_id', user.id).maybeSingle();
    const ok = roleRow?.role === 'admin' || (perm?.permissions || []).includes('bulk_whatsapp');
    if (!ok) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const creds = await getCreds(admin);
    const wabaId = creds.whatsapp_business_account_id;
    const token = creds.whatsapp_access_token;

    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const action = body.action || new URL(req.url).searchParams.get('action') || 'list';

    if (action === 'list') {
      const r = await fetch(`${GRAPH}/${wabaId}/message_templates?limit=200&fields=name,language,status,category,components,id,quality_score,rejected_reason`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json();
      if (!r.ok) return new Response(JSON.stringify({ error: j.error?.message || 'Meta error', details: j }), { status: r.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ data: j.data || [] }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'create') {
      const { name, language, category, header, body: bodyText, footer, buttons, bodyExamples, headerExample } = body;
      if (!name || !language || !category || !bodyText) {
        return new Response(JSON.stringify({ error: 'name, language, category, body required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Meta requires example values for every {{n}} variable. Auto-fill if not provided.
      const sampleDefaults = ['Ahmed', 'ORD-1234', 'KD 12.500', 'https://srkcollection.shop', '96590993896', 'Kuwait', 'today'];
      const extractVarCount = (s: string) => {
        const matches = s.match(/\{\{\s*(\d+)\s*\}\}/g) || [];
        const nums = matches.map((m) => parseInt(m.replace(/[^\d]/g, ''), 10)).filter((n) => !isNaN(n));
        return nums.length ? Math.max(...nums) : 0;
      };
      const buildSamples = (count: number, provided?: string[]) => {
        const out: string[] = [];
        for (let i = 0; i < count; i++) {
          const v = provided?.[i];
          out.push(v && String(v).trim() ? String(v) : (sampleDefaults[i] || `Sample${i + 1}`));
        }
        return out;
      };

      const components: any[] = [];
      if (header) {
        const hCount = extractVarCount(header);
        const hComp: any = { type: 'HEADER', format: 'TEXT', text: header };
        if (hCount > 0) {
          const samples = buildSamples(hCount, headerExample ? [headerExample] : undefined);
          hComp.example = { header_text: samples };
        }
        components.push(hComp);
      }
      const bCount = extractVarCount(bodyText);
      const bodyComp: any = { type: 'BODY', text: bodyText };
      if (bCount > 0) {
        const samples = buildSamples(bCount, Array.isArray(bodyExamples) ? bodyExamples : undefined);
        bodyComp.example = { body_text: [samples] };
      }
      components.push(bodyComp);
      if (footer) components.push({ type: 'FOOTER', text: footer });
      if (Array.isArray(buttons) && buttons.length) {
        components.push({
          type: 'BUTTONS',
          buttons: buttons.map((b: any) => {
            if (b.type === 'URL') return { type: 'URL', text: b.text, url: b.url };
            if (b.type === 'PHONE_NUMBER') return { type: 'PHONE_NUMBER', text: b.text, phone_number: b.phone_number };
            return { type: 'QUICK_REPLY', text: b.text };
          }),
        });
      }
      const payload = {
        name: String(name).toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        language,
        category,
        components,
      };
      const r = await fetch(`${GRAPH}/${wabaId}/message_templates`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) {
        if (isDuplicateLanguageError(j)) {
          return jsonResponse({
            data: null,
            skipped: true,
            duplicate: true,
            message: j.error?.error_user_msg || 'Template content in this language already exists.',
            details: j,
          });
        }
        if (isLanguageBeingDeletedError(j)) {
          return jsonResponse({
            data: null,
            skipped: true,
            pending: true,
            retryAfterSeconds: 60,
            message: j.error?.error_user_msg || 'Previous version is still being deleted. Try again in about 1 minute.',
            details: j,
          });
        }
        return new Response(JSON.stringify({ error: j.error?.message || 'Meta error', details: j }), { status: r.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ data: j }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'delete') {
      const { name, hsm_id } = body;
      if (!name) return new Response(JSON.stringify({ error: 'name required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const qs = new URLSearchParams({ name });
      if (hsm_id) qs.set('hsm_id', hsm_id);
      const r = await fetch(`${GRAPH}/${wabaId}/message_templates?${qs.toString()}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json();
      if (!r.ok) return new Response(JSON.stringify({ error: j.error?.message || 'Meta error', details: j }), { status: r.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ data: j }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message || String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
