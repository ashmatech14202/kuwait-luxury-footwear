// WhatsApp Cloud API webhook — verifies token and stores inbound messages + status updates.
// Meta config: callback URL = https://<project>.supabase.co/functions/v1/whatsapp-webhook
// verify token = the value set in Admin → Settings → WhatsApp Cloud API.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

async function getSettings() {
  const { data } = await admin.from('site_settings').select(
    'whatsapp_phone_number_id, whatsapp_access_token, whatsapp_verify_token'
  ).limit(1).maybeSingle();
  return data;
}

async function upsertConversation(phone: string, name: string | null) {
  const { data: existing } = await admin
    .from('whatsapp_conversations').select('id, customer_name, unread_count, source, utm_source, utm_medium, utm_campaign, fbclid').eq('phone', phone).maybeSingle();
  
  // Try to find attribution from checkout leads
  let attr: any = null;
  if (!existing?.utm_source) {
    const { data: lead } = await admin
      .from('checkout_leads')
      .select('utm_source, utm_medium, utm_campaign, fbclid')
      .eq('customer_phone', phone)
      .not('utm_source', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lead?.utm_source) attr = lead;
  }

  if (existing) {
    const update: any = { last_inbound_at: new Date().toISOString(), unread_count: (existing.unread_count || 0) + 1 };
    if (name && !existing.customer_name) update.customer_name = name;
    // Only set attribution if not already present
    if (!existing.utm_source && attr) {
      update.source = attr.utm_source?.toLowerCase().includes('facebook') || attr.utm_source?.toLowerCase().includes('fb') || attr.fbclid ? 'Facebook Ads' : attr.utm_source;
      update.utm_source = attr.utm_source;
      update.utm_medium = attr.utm_medium;
      update.utm_campaign = attr.utm_campaign;
      update.fbclid = attr.fbclid;
    }
    await admin.from('whatsapp_conversations').update(update).eq('id', existing.id);
    return existing.id;
  }
  const insertPayload: any = {
    phone, customer_name: name, last_inbound_at: new Date().toISOString(), unread_count: 1,
  };
  if (attr) {
    insertPayload.source = attr.utm_source?.toLowerCase().includes('facebook') || attr.utm_source?.toLowerCase().includes('fb') || attr.fbclid ? 'Facebook Ads' : attr.utm_source;
    insertPayload.utm_source = attr.utm_source;
    insertPayload.utm_medium = attr.utm_medium;
    insertPayload.utm_campaign = attr.utm_campaign;
    insertPayload.fbclid = attr.fbclid;
  }
  const { data: inserted } = await admin.from('whatsapp_conversations').insert(insertPayload).select('id').single();
  return inserted!.id;
}

// Download media from Meta and store in our bucket; return public URL.
async function fetchAndStoreMedia(mediaId: string, token: string, phone: string) {
  try {
    const metaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!metaRes.ok) return { url: null, path: null, mime: null };
    const meta = await metaRes.json();
    const url = meta.url;
    const mime = meta.mime_type || 'application/octet-stream';

    const fileRes = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!fileRes.ok) return { url: null, path: null, mime };
    const buf = new Uint8Array(await fileRes.arrayBuffer());
    const ext = (mime.split('/')[1] || 'bin').split(';')[0];
    const path = `${phone}/in/${Date.now()}-${mediaId}.${ext}`;
    const { error } = await admin.storage.from('whatsapp-media').upload(path, buf, {
      contentType: mime, upsert: false,
    });
    if (error) return { url: null, path: null, mime };
    // Signed URL for admin UI display (7 days). Client can refresh anytime.
    const { data: signed } = await admin.storage.from('whatsapp-media').createSignedUrl(path, 60 * 60 * 24 * 7);
    return { url: signed?.signedUrl || null, path, mime };
  } catch {
    return { url: null, path: null, mime: null };
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Meta verification (GET)
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    const s = await getSettings();
    if (mode === 'subscribe' && token && s?.whatsapp_verify_token && token === s.whatsapp_verify_token) {
      return new Response(challenge || 'ok', { status: 200 });
    }
    return new Response('forbidden', { status: 403 });
  }

  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  try {
    const payload = await req.json();
    const settings = await getSettings();
    const token = settings?.whatsapp_access_token;

    const entries = payload?.entry || [];
    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const value = change?.value || {};
        const contacts = value?.contacts || [];
        const messages = value?.messages || [];
        const statuses = value?.statuses || [];

        // Incoming messages
        for (const msg of messages) {
          const phone = (msg.from || '').replace(/[^\d]/g, '');
          if (!phone) continue;
          const contact = contacts.find((c: any) => (c.wa_id || '').replace(/[^\d]/g, '') === phone);
          const name = contact?.profile?.name || null;
          const convoId = await upsertConversation(phone, name);

          let mtype = msg.type || 'text';
          let body = '';
          let mediaUrl: string | null = null;
          let mediaPath: string | null = null;
          let mediaMime: string | null = null;

          if (mtype === 'text') {
            body = msg.text?.body || '';
          } else if (['image', 'audio', 'video', 'document', 'voice', 'sticker'].includes(mtype)) {
            const mediaId = msg[mtype]?.id;
            body = msg[mtype]?.caption || `[${mtype}]`;
            if (mediaId && token) {
              const stored = await fetchAndStoreMedia(mediaId, token, phone);
              mediaUrl = stored.url; mediaPath = stored.path; mediaMime = stored.mime;
            }
          } else if (mtype === 'interactive') {
            body = JSON.stringify(msg.interactive);
          } else if (mtype === 'button') {
            body = msg.button?.text || '';
          } else {
            body = `[${mtype}]`;
          }

          await admin.from('whatsapp_messages').insert({
            conversation_id: convoId, phone, direction: 'inbound',
            message_type: mtype === 'sticker' ? 'image' : mtype,
            body, media_url: mediaUrl, media_path: mediaPath, media_mime: mediaMime,
            wa_message_id: msg.id, status: 'received', raw: msg,
          });

          await admin.from('whatsapp_conversations').update({
            last_message_at: new Date().toISOString(),
            last_message_preview: (body || `[${mtype}]`).slice(0, 120),
            last_direction: 'inbound',
          }).eq('id', convoId);
        }

        // Status updates (delivered/read/failed)
        for (const st of statuses) {
          const waId = st.id;
          const newStatus = st.status;
          const errMsg = st.errors?.[0]?.title || null;
          if (!waId) continue;
          await admin.from('whatsapp_messages')
            .update({ status: newStatus, ...(errMsg ? { error: errMsg } : {}) })
            .eq('wa_message_id', waId);
        }
      }
    }

    return new Response('ok', { status: 200 });
  } catch (e) {
    console.error('webhook err', e);
    return new Response('ok', { status: 200 }); // always 200 so Meta doesn't retry storm
  }
});
