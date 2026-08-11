// WhatsApp Cloud API — send text / template / media (image, audio/voice, document)
// Auth: admin user JWT required. Credentials come from public.site_settings.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const GRAPH = 'https://graph.facebook.com/v20.0';

async function getSettings(admin: any) {
  const { data, error } = await admin.from('site_settings').select(
    'whatsapp_cloud_enabled, whatsapp_phone_number_id, whatsapp_access_token, whatsapp_default_template, whatsapp_business_account_id'
  ).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('site_settings row missing');
  if (!data.whatsapp_cloud_enabled) throw new Error('WhatsApp Cloud API not enabled');
  if (!data.whatsapp_phone_number_id || !data.whatsapp_access_token) {
    throw new Error('WhatsApp Cloud API credentials missing');
  }
  return data;
}

function normalizeLanguage(code: string | null | undefined) {
  return String(code || '').trim().replace('-', '_');
}

function uniqueLanguages(values: Array<string | null | undefined>) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const lang = normalizeLanguage(value);
    if (!lang || seen.has(lang)) continue;
    seen.add(lang);
    out.push(lang);
  }
  return out;
}

async function listApprovedTemplateLanguages(wabaId: string, token: string, templateName: string) {
  const r = await fetch(`${GRAPH}/${wabaId}/message_templates?limit=250&fields=name,language,status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    return { ok: false, error: j?.error?.message || `Template list HTTP ${r.status}`, details: j, languages: [] as string[], names: [] as string[] };
  }
  const rows = Array.isArray(j?.data) ? j.data : [];
  const approved = rows.filter((t: any) => String(t?.status || '').toUpperCase() === 'APPROVED');
  const requested = String(templateName || '').trim().toLowerCase();
  const matches = approved.filter((t: any) => String(t?.name || '').trim().toLowerCase() === requested);
  return {
    ok: true,
    languages: uniqueLanguages(matches.map((t: any) => t.language)),
    names: approved.map((t: any) => `${t.name} (${t.language})`).filter(Boolean).slice(0, 25),
    details: null,
    error: null,
  };
}

function chooseTemplateLanguage(available: string[], requested: string) {
  const wanted = normalizeLanguage(requested);
  const wantedBase = wanted.split('_')[0];
  return available.find((l) => l === wanted)
    || available.find((l) => l.split('_')[0] === wantedBase)
    || available.find((l) => ['en_US', 'en', 'en_GB'].includes(l))
    || available[0]
    || null;
}

function sanitize(phone: string) {
  let p = (phone || '').replace(/[^\d]/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  // Kuwait default: local 8-digit → prepend 965 so it matches Meta's wa_id
  if (p.length === 8 && /^[2569]/.test(p)) p = '965' + p;
  return p;
}

async function upsertConversation(admin: any, phone: string, name: string | null) {
  const { data: existing } = await admin
    .from('whatsapp_conversations')
    .select('id, customer_name')
    .eq('phone', phone)
    .maybeSingle();
  if (existing) {
    if (name && !existing.customer_name) {
      await admin.from('whatsapp_conversations').update({ customer_name: name }).eq('id', existing.id);
    }
    return existing.id;
  }
  const { data: inserted, error } = await admin
    .from('whatsapp_conversations')
    .insert({ phone, customer_name: name })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return inserted.id;
}

async function uploadMediaToStorage(admin: any, dataUrl: string, phone: string) {
  // dataUrl: "data:image/png;base64,...." or "data:audio/webm;codecs=opus;base64,...."
  const m = dataUrl.match(/^data:([^;,]+)(?:;[^,]*?)?;base64,(.+)$/);
  if (!m) throw new Error('Invalid data URL');
  const mime = m[1];
  const b64 = m[2];
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const ext = mime.split('/')[1]?.split('+')[0] || 'bin';
  const path = `${phone}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const { error } = await admin.storage.from('whatsapp-media').upload(path, bin, {
    contentType: mime,
    upsert: false,
  });
  if (error) throw new Error('Storage upload failed: ' + error.message);
  // 7-day signed URL so Meta can fetch (link). Admin UI will create short-lived URLs separately.
  const { data: signed, error: signErr } = await admin.storage.from('whatsapp-media')
    .createSignedUrl(path, 60 * 60 * 24 * 7);
  if (signErr || !signed?.signedUrl) throw new Error('Signed URL failed');
  return { path, url: signed.signedUrl, mime };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST only' }), { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claims, error: authErr } = await userClient.auth.getClaims(authHeader.replace('Bearer ', ''));
    if (authErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const userId = claims.claims.sub as string;

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // permission check
    const { data: isAdmin } = await admin.rpc('has_role', { _user_id: userId, _role: 'admin' });
    const { data: hasPerm } = await admin.rpc('has_staff_permission', { _user_id: userId, _key: 'bulk_whatsapp' });
    if (!isAdmin && !hasPerm) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const type = body.type || 'text';

    // Connection test — verifies Phone Number ID + Access Token via Meta Graph API
    if (type === 'test') {
      const { data: s, error: sErr } = await admin.from('site_settings').select(
        'whatsapp_phone_number_id, whatsapp_access_token, whatsapp_cloud_enabled, whatsapp_business_account_id'
      ).limit(1).maybeSingle();
      if (sErr) throw new Error(sErr.message);
      if (!s?.whatsapp_phone_number_id || !s?.whatsapp_access_token) {
        return new Response(JSON.stringify({ ok: false, error: 'Phone Number ID & Access Token required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const r = await fetch(`${GRAPH}/${s.whatsapp_phone_number_id}?fields=display_phone_number,verified_name,quality_rating`, {
        headers: { Authorization: `Bearer ${s.whatsapp_access_token}` },
      });
      const j = await r.json();
      if (!r.ok) {
        return new Response(JSON.stringify({ ok: false, error: j?.error?.message || `HTTP ${r.status}`, details: j }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      let webhookSubscription: any = null;
      if (s.whatsapp_business_account_id) {
        const subRes = await fetch(`${GRAPH}/${s.whatsapp_business_account_id}/subscribed_apps`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${s.whatsapp_access_token}` },
        });
        const subJson = await subRes.json().catch(() => ({}));
        webhookSubscription = subRes.ok
          ? { ok: true, details: subJson }
          : { ok: false, error: subJson?.error?.message || `HTTP ${subRes.status}`, details: subJson };
      }
      return new Response(JSON.stringify({ ok: true, enabled: !!s.whatsapp_cloud_enabled, info: j, webhookSubscription }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200,
      });
    }

    const phone = sanitize(body.phone || '');
    if (!phone) throw new Error('phone required');
    const customerName = body.customer_name || null;

    const settings = await getSettings(admin);
    const phoneNumberId = settings.whatsapp_phone_number_id;
    const token = settings.whatsapp_access_token;

    // Build WhatsApp Cloud API payload
    let waPayload: any = { messaging_product: 'whatsapp', to: phone };
    let logBody = '';
    let logType = 'text';
    let logMediaUrl: string | null = null;
    let logMediaPath: string | null = null;
    let logMediaMime: string | null = null;
    let logTemplate: string | null = null;


    if (type === 'text') {
      const text = String(body.text || '').trim();
      if (!text) throw new Error('text required');
      waPayload.type = 'text';
      waPayload.text = { body: text, preview_url: true };
      logBody = text;
      logType = 'text';
    } else if (type === 'template') {
      const templateName = body.template_name || settings.whatsapp_default_template || 'hello_world';
      const requestedLanguage = normalizeLanguage(body.language || 'en_US');
      let language = requestedLanguage;
      if (settings.whatsapp_business_account_id) {
        const templateInfo = await listApprovedTemplateLanguages(settings.whatsapp_business_account_id, token, templateName);
        if (templateInfo.ok) {
          const approvedLanguage = chooseTemplateLanguage(templateInfo.languages, requestedLanguage);
          if (!approvedLanguage) {
            const available = templateInfo.names.length ? ` Approved templates found: ${templateInfo.names.join(', ')}` : '';
            return new Response(JSON.stringify({
              error: `WhatsApp template "${templateName}" is not approved/found in Meta. Please select an approved template name from WhatsApp Templates page.${available}`,
              template_name: templateName,
              requested_language: requestedLanguage,
              approved_languages: [],
            }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
          }
          language = approvedLanguage;
        }
      }
      // Meta rejects newline/tab/4+ spaces inside template parameter text (#132018)
      const sanitizeParamText = (v: unknown) =>
        String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim();
      const sanitizeComponents = (comps: any) => {
        if (!Array.isArray(comps)) return comps;
        return comps.map((c: any) => ({
          ...c,
          parameters: Array.isArray(c?.parameters)
            ? c.parameters.map((p: any) =>
                p && p.type === 'text' ? { ...p, text: sanitizeParamText(p.text) } : p,
              )
            : c?.parameters,
        }));
      };

      waPayload.type = 'template';
      waPayload.template = {
        name: templateName,
        language: { code: language },
        ...(body.components ? { components: sanitizeComponents(body.components) } : {}),
      };

      logBody = body.text || `[template: ${templateName}]`;
      logType = 'template';
      logTemplate = templateName;
    } else if (['image', 'audio', 'voice', 'video', 'document'].includes(type)) {
      // Accept either media_url (public) or media_data_url (base64) — upload latter
      let url = body.media_url as string | undefined;
      let path: string | null = null;
      let mime: string | null = body.media_mime || null;
      if (!url && body.media_data_url) {
        const up = await uploadMediaToStorage(admin, body.media_data_url, phone);
        url = up.url; path = up.path; mime = up.mime;
      }
      if (!url) throw new Error('media_url or media_data_url required');

      const waType = type === 'voice' ? 'audio' : type;
      waPayload.type = waType;
      const mediaObj: any = { link: url };
      if (body.caption && (waType === 'image' || waType === 'video' || waType === 'document')) {
        mediaObj.caption = body.caption;
      }
      if (waType === 'document' && body.filename) {
        mediaObj.filename = body.filename;
      }
      if (waType === 'audio' && type === 'voice') {
        // voice notes use audio type — Meta interprets ogg/opus as voice
      }
      waPayload[waType] = mediaObj;
      logBody = body.caption || `[${type}]`;
      logType = type;
      logMediaUrl = url;
      logMediaPath = path;
      logMediaMime = mime;
    } else {
      throw new Error('Unsupported type: ' + type);
    }

    // Call Meta — with language fallback for templates (132001)
    const callMeta = async (payload: any) => {
      const r = await fetch(`${GRAPH}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return { r, j: await r.json() };
    };
    let { r: waRes, j: waJson } = await callMeta(waPayload);
    if (!waRes.ok && type === 'template' && waJson?.error?.code === 132001) {
      const tried = new Set<string>([waPayload.template.language.code]);
      const liveLanguages = settings.whatsapp_business_account_id
        ? (await listApprovedTemplateLanguages(settings.whatsapp_business_account_id, token, waPayload.template.name)).languages
        : [];
      const fallbacks = uniqueLanguages([...liveLanguages, 'en_US', 'en', 'en_GB', 'ar', 'ar_AR']);
      for (const lang of fallbacks) {
        if (tried.has(lang)) continue;
        tried.add(lang);
        waPayload.template.language.code = lang;
        ({ r: waRes, j: waJson } = await callMeta(waPayload));
        if (waRes.ok || waJson?.error?.code !== 132001) break;
      }
      if (!waRes.ok && waJson?.error?.code === 132001) {
        waJson.error.message = `Template "${waPayload.template.name}" was not found in any approved language for this WhatsApp account. Check the exact approved template name/language in WhatsApp Templates page.`;
      }
    }


    const convoId = await upsertConversation(admin, phone, customerName);

    if (!waRes.ok) {
      const metaMsg = waJson?.error?.message || `HTTP ${waRes.status}`;
      const errMsg = /re-?engagement|outside.*24|24-hour|24 hour/i.test(metaMsg)
        ? `${metaMsg} — Use an approved WhatsApp template for customers outside the 24-hour reply window.`
        : metaMsg;
      // log failed attempt
      await admin.from('whatsapp_messages').insert({
        conversation_id: convoId, phone, direction: 'outbound',
        message_type: logType, body: logBody, media_url: logMediaUrl, media_path: logMediaPath, media_mime: logMediaMime,
        status: 'failed', error: errMsg, template_name: logTemplate,
        raw: waJson, sent_by: userId,
      });
      return new Response(JSON.stringify({ error: errMsg, details: waJson }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const waMessageId = waJson?.messages?.[0]?.id || null;

    const { data: msgRow } = await admin.from('whatsapp_messages').insert({
      conversation_id: convoId, phone, direction: 'outbound',
      message_type: logType, body: logBody, media_url: logMediaUrl, media_path: logMediaPath, media_mime: logMediaMime,
      wa_message_id: waMessageId, status: 'sent', template_name: logTemplate,
      raw: waJson, sent_by: userId,
    }).select('id').single();

    await admin.from('whatsapp_conversations').update({
      last_message_at: new Date().toISOString(),
      last_message_preview: logBody.slice(0, 120),
      last_direction: 'outbound',
    }).eq('id', convoId);

    return new Response(JSON.stringify({ ok: true, message_id: msgRow?.id, wa_message_id: waMessageId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200,
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
