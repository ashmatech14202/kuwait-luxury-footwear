// WhatsApp Cloud API webhook — verifies token and stores inbound messages + status updates.
// Meta config: callback URL = https://<project>.supabase.co/functions/v1/whatsapp-webhook
// verify token = the value set in Admin → Settings → WhatsApp Cloud API.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

async function getSettings() {
  const { data } = await admin.from('site_settings').select(
    'whatsapp_phone_number_id, whatsapp_access_token, whatsapp_verify_token, whatsapp_app_secret, whatsapp_cloud_enabled, whatsapp_auto_reply_enabled, whatsapp_auto_reply_extra_prompt, site_name, currency, free_shipping_threshold, whatsapp_number, contact_phone, about_short, site_description, badge_authentic, badge_free_delivery, badge_return_policy, badge_cod'
  ).limit(1).maybeSingle();
  return data;
}

const GRAPH = 'https://graph.facebook.com/v20.0';
const AUTO_REPLY_CACHE_MS = 60_000;
let catalogCache: { at: number; text: string } | null = null;

async function loadCatalog() {
  if (catalogCache && Date.now() - catalogCache.at < AUTO_REPLY_CACHE_MS) return catalogCache.text;
  const { data: products } = await admin.from('products')
    .select('name,brand,price,original_price,category,stock,sizes,colors,is_trending,is_new')
    .eq('is_active', true)
    .order('is_trending', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(80);
  const text = (products || []).map((p: any) => {
    const orig = p.original_price && p.original_price > p.price ? `(was ${p.original_price})` : '';
    const stock = p.stock > 0 ? `s:${p.stock}` : 'OOS';
    const tags = [p.is_trending && 'HOT', p.is_new && 'NEW'].filter(Boolean).join(',');
    const sizes = Array.isArray(p.sizes) && p.sizes.length ? ` sz:${p.sizes.join('/')}` : '';
    const colors = Array.isArray(p.colors) && p.colors.length ? ` c:${p.colors.join('/')}` : '';
    return `- ${p.name}${p.brand ? ` [${p.brand}]` : ''}|${p.category || '-'}|${p.price}|${stock}${sizes}${colors}${orig}${tags ? `|${tags}` : ''}`;
  }).join('\n');
  catalogCache = { at: Date.now(), text };
  return text;
}

async function generateAutoReply(
  settings: any,
  phone: string,
  latestMessage: string,
  imageUrl: string | null,
): Promise<string | null> {
  const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
  if (!OPENAI_API_KEY) return null;

  // Last 20 messages for context
  const { data: history } = await admin
    .from('whatsapp_messages')
    .select('direction, body, media_url, media_mime, created_at')
    .eq('phone', phone)
    .order('created_at', { ascending: false })
    .limit(20);
  const ordered = (history || []).reverse();

  const catalog = await loadCatalog().catch(() => '');
  const s = settings || {};
  const brandName = s.site_name || 'SRK Collection';
  const websiteInfo = `Website: ${brandName}
About: ${s.about_short || s.site_description || 'Premium sports gear in Kuwait'}
Currency: ${s.currency || 'KWD'} | Free shipping above: ${s.free_shipping_threshold ?? '-'}
WhatsApp: ${s.whatsapp_number || '-'} | Phone: ${s.contact_phone || '-'}
Perks: ${[s.badge_authentic && 'Authentic', s.badge_free_delivery && 'Free delivery', s.badge_return_policy && 'Easy returns', s.badge_cod && 'COD'].filter(Boolean).join(', ')}`;

  const systemPrompt = `You are the official WhatsApp sales agent for ${brandName}, a premium sports e-commerce store in Kuwait. You are talking DIRECTLY to the customer — no admin will review your message. Your goal: convert chats into sales while sounding like a real, attentive human agent.

=== WEBSITE INFO ===
${websiteInfo}

=== PRODUCT CATALOG (ONLY source of truth for product/price/stock) ===
${catalog || '(catalog unavailable)'}

=== RULES ===
1. AUTO-DETECT customer's language from their latest message and reply in the SAME language (English, Arabic, Bangla, or Hindi). Match script too.
2. Address the customer respectfully as "Sir" (English) / "স্যার" (Bangla) / "حضرتك" or "سيدي" (Arabic).
3. READ the full conversation history above. Never repeat info, never contradict earlier replies, stay consistent.
4. Answer the LATEST customer message directly, then guide them to the next step.
5. Recommend specific products by name with price (in ${s.currency || 'KWD'}), available sizes/colors, and urgency when stock is low.
6. Mention perks only when relevant: authenticity, fast Kuwait delivery, Cash on Delivery, easy returns.
7. ALWAYS end with a clear Call-To-Action (ask for size/quantity, request shipping address, confirm the order).
8. Keep replies SHORT (2-4 sentences), warm, confident, professional.
9. NEVER invent prices, stock, shipping dates, or order details that are not above or in history.
10. Brand names, product names, and order numbers stay in English even inside Bangla/Arabic replies.
11. If the customer sent a photo of a product, visually identify it and match to the closest catalog item by name. If unsure, suggest the 2 closest matches and ask Sir to confirm.
12. Reply with PLAIN TEXT only — no JSON, no markdown bold/asterisks, no code blocks. WhatsApp will render the text as-is.
${s.whatsapp_auto_reply_extra_prompt ? `\nAdditional store-specific instructions:\n${s.whatsapp_auto_reply_extra_prompt}` : ''}`;

  const messages: any[] = [{ role: 'system', content: systemPrompt }];
  for (const h of ordered) {
    if (!h.body && !h.media_url) continue;
    const role = h.direction === 'inbound' ? 'user' : 'assistant';
    messages.push({ role, content: h.body || '(sent a photo)' });
  }
  // Ensure latest user message with image is last
  const lastInHist = ordered[ordered.length - 1];
  const sameAsLast = lastInHist && lastInHist.direction === 'inbound' && lastInHist.body === latestMessage && !imageUrl;
  if (!sameAsLast) {
    if (imageUrl) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: latestMessage || '(see attached image)' },
          { type: 'image_url', image_url: { url: imageUrl } },
        ],
      });
    } else {
      messages.push({ role: 'user', content: latestMessage });
    }
  }

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini', messages, temperature: 0.7 }),
    });
    if (!res.ok) {
      console.error('openai err', res.status, await res.text());
      return null;
    }
    const data = await res.json();
    const reply = (data?.choices?.[0]?.message?.content || '').trim();
    return reply || null;
  } catch (e) {
    console.error('openai exception', e);
    return null;
  }
}

async function sendWhatsAppText(settings: any, phone: string, text: string) {
  const phoneNumberId = settings?.whatsapp_phone_number_id;
  const token = settings?.whatsapp_access_token;
  if (!phoneNumberId || !token) return null;
  try {
    const res = await fetch(`${GRAPH}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: phone,
        type: 'text', text: { body: text, preview_url: true },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      console.error('wa send err', res.status, json);
      return { ok: false, json };
    }
    return { ok: true, json, waId: json?.messages?.[0]?.id || null };
  } catch (e) {
    console.error('wa send exception', e);
    return null;
  }
}

async function handleAutoReply(
  settings: any,
  convoId: string,
  phone: string,
  latestBody: string,
  mediaUrl: string | null,
  mediaMime: string | null,
) {
  if (!settings?.whatsapp_auto_reply_enabled || !settings?.whatsapp_cloud_enabled) return;

  // Per-conversation off switch
  const { data: convo } = await admin
    .from('whatsapp_conversations')
    .select('auto_reply_disabled')
    .eq('id', convoId)
    .maybeSingle();
  if (convo?.auto_reply_disabled) return;

  // Loop guard: skip if we already auto-sent within the last 4 seconds
  const sinceIso = new Date(Date.now() - 4000).toISOString();
  const { count } = await admin
    .from('whatsapp_messages')
    .select('id', { count: 'exact', head: true })
    .eq('phone', phone)
    .eq('direction', 'outbound')
    .gte('created_at', sinceIso);
  if ((count || 0) > 0) return;

  const imageUrl = mediaMime?.startsWith?.('image/') ? mediaUrl : null;
  const messageForAI = latestBody || (imageUrl ? '(customer sent an image)' : '');
  if (!messageForAI) return;

  const reply = await generateAutoReply(settings, phone, messageForAI, imageUrl);
  if (!reply) return;

  const sendRes = await sendWhatsAppText(settings, phone, reply);
  if (!sendRes?.ok) return;

  await admin.from('whatsapp_messages').insert({
    conversation_id: convoId, phone, direction: 'outbound',
    message_type: 'text', body: reply,
    wa_message_id: sendRes.waId, status: 'sent',
    raw: { ...(sendRes.json || {}), auto_reply: true },
  });
  await admin.from('whatsapp_conversations').update({
    last_message_at: new Date().toISOString(),
    last_message_preview: reply.slice(0, 120),
    last_direction: 'outbound',
  }).eq('id', convoId);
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
    const rawBody = new Uint8Array(await req.arrayBuffer());
    const settings = await getSettings();

    // Verify Meta's HMAC signature — reject forged webhook deliveries
    const appSecret = (settings as any)?.whatsapp_app_secret;
    if (!appSecret) {
      console.error('whatsapp_app_secret not configured — rejecting webhook');
      return new Response('forbidden', { status: 403 });
    }
    const sigHeader = req.headers.get('x-hub-signature-256') || '';
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(appSecret),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, rawBody));
    const expected = 'sha256=' + Array.from(mac).map(b => b.toString(16).padStart(2, '0')).join('');
    if (sigHeader.toLowerCase() !== expected) {
      console.error('Invalid webhook signature');
      return new Response('forbidden', { status: 403 });
    }

    const payload = JSON.parse(new TextDecoder().decode(rawBody));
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

          // Fire-and-forget AI auto-reply (text + caption + image messages)
          try {
            await handleAutoReply(settings, convoId, phone, body, mediaUrl, mediaMime);
          } catch (e) {
            console.error('auto-reply failed', e);
          }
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
