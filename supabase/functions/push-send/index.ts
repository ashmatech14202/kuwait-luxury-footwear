// Sends a Web Push notification to all active subscribers using VAPID.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VAPID_PUBLIC_KEY =
  'BOZWG2zWLgBx0Zzo8ES7QBo4MDDTy9XPlKnPdTKP2ERX_mjP7DtqbcMlepVwGLGhkn7SdYaipMz1JOJIFFXX9bk';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:support@example.com';

// ---------- base64url helpers ----------
function b64urlToBytes(s: string): Uint8Array {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64url(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...arrs: Uint8Array[]): Uint8Array {
  const len = arrs.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const a of arrs) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

// ---------- VAPID JWT (ES256) ----------
async function importVapidPrivateKey(): Promise<CryptoKey> {
  // VAPID_PRIVATE_KEY is the JWK 'd' (raw 32-byte scalar, base64url).
  const dBytes = b64urlToBytes(VAPID_PRIVATE_KEY);
  if (dBytes.length !== 32) throw new Error('VAPID_PRIVATE_KEY must be 32 bytes (base64url)');
  // Public key raw: 0x04 || X(32) || Y(32)
  const pubRaw = b64urlToBytes(VAPID_PUBLIC_KEY);
  const x = pubRaw.slice(1, 33);
  const y = pubRaw.slice(33, 65);
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    d: bytesToB64url(dBytes),
    x: bytesToB64url(x),
    y: bytesToB64url(y),
    ext: true,
  };
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
  ]);
}

async function makeVapidJwt(audience: string): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' };
  const payload = {
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 11,
    sub: VAPID_SUBJECT,
  };
  const enc = new TextEncoder();
  const h = bytesToB64url(enc.encode(JSON.stringify(header)));
  const p = bytesToB64url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${h}.${p}`;
  const key = await importVapidPrivateKey();
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(signingInput))
  );
  return `${signingInput}.${bytesToB64url(sig)}`;
}

// ---------- Payload encryption (aes128gcm, RFC 8291) ----------
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const baseKey = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    baseKey,
    len * 8
  );
  return new Uint8Array(bits);
}

async function encryptPayload(
  payload: Uint8Array,
  p256dhB64: string,
  authB64: string
): Promise<Uint8Array> {
  const recipientPubRaw = b64urlToBytes(p256dhB64); // 65 bytes 0x04||X||Y
  const auth = b64urlToBytes(authB64);

  // Generate ephemeral ECDH key
  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const ephemeralPubRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', ephemeral.publicKey)
  );

  const recipientPubKey = await crypto.subtle.importKey(
    'raw',
    recipientPubRaw,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: recipientPubKey },
    ephemeral.privateKey,
    256
  );
  const ecdhSecret = new Uint8Array(sharedBits);

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // PRK_key = HKDF(auth, ECDH, "WebPush: info\0" || ua_public || as_public, 32)
  const enc = new TextEncoder();
  const keyInfo = concat(
    enc.encode('WebPush: info\0'),
    recipientPubRaw,
    ephemeralPubRaw
  );
  const ikm = await hkdf(auth, ecdhSecret, keyInfo, 32);

  // CEK = HKDF(salt, IKM, "Content-Encoding: aes128gcm\0", 16)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  // NONCE = HKDF(salt, IKM, "Content-Encoding: nonce\0", 12)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, [
    'encrypt',
  ]);

  // Plaintext padded: payload || 0x02 (last record delimiter)
  const padded = concat(payload, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded)
  );

  // Build aes128gcm header: salt(16) || rs(4 big-endian = 4096) || idlen(1) || keyid(idlen=65)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const header = concat(salt, rs, new Uint8Array([ephemeralPubRaw.length]), ephemeralPubRaw);

  return concat(header, ciphertext);
}

// ---------- Send ----------
async function sendOne(sub: any, payload: any): Promise<{ ok: boolean; status?: number; gone?: boolean }> {
  try {
    const url = new URL(sub.endpoint);
    const audience = `${url.protocol}//${url.host}`;
    const jwt = await makeVapidJwt(audience);
    const body = await encryptPayload(
      new TextEncoder().encode(JSON.stringify(payload)),
      sub.p256dh,
      sub.auth
    );
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        TTL: '86400',
        Authorization: `vapid t=${jwt}, k=${VAPID_PUBLIC_KEY}`,
      },
      body,
    });
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (e) {
    console.error('push send error', e);
    return { ok: false };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '');
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const { data: userRes } = await supabase.auth.getUser(token);
    const userId = userRes?.user?.id;
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { data: isAdmin } = await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' });
    const { data: hasPerm } = await supabase.rpc('has_staff_permission', {
      _user_id: userId,
      _key: 'bulk_whatsapp',
    });
    if (!isAdmin && !hasPerm) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { title, body, image, url, icon, campaignId } = await req.json();
    if (!title || !body) {
      return new Response(JSON.stringify({ error: 'title and body required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: subs, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('is_active', true);
    if (error) throw error;

    const payload = {
      title,
      body,
      image: image || undefined,
      icon: icon || undefined,
      url: url || '/',
      tag: `c-${campaignId || Date.now()}`,
    };

    let sent = 0;
    let failed = 0;
    const goneIds: string[] = [];
    const batchSize = 50;
    for (let i = 0; i < (subs || []).length; i += batchSize) {
      const batch = (subs || []).slice(i, i + batchSize);
      const results = await Promise.all(batch.map((s) => sendOne(s, payload)));
      results.forEach((r, idx) => {
        if (r.ok) sent++;
        else {
          failed++;
          if (r.gone) goneIds.push(batch[idx].id);
        }
      });
    }
    if (goneIds.length) {
      await supabase.from('push_subscriptions').update({ is_active: false }).in('id', goneIds);
    }

    let campaign = null;
    if (campaignId) {
      const { data } = await supabase
        .from('push_campaigns')
        .update({
          sent_count: sent,
          failed_count: failed,
          total_targets: (subs || []).length,
          status: 'sent',
          completed_at: new Date().toISOString(),
        })
        .eq('id', campaignId)
        .select()
        .single();
      campaign = data;
    } else {
      const { data } = await supabase
        .from('push_campaigns')
        .insert({
          title,
          body,
          image_url: image || null,
          click_url: url || null,
          icon_url: icon || null,
          total_targets: (subs || []).length,
          sent_count: sent,
          failed_count: failed,
          status: 'sent',
          created_by: userId,
          completed_at: new Date().toISOString(),
        })
        .select()
        .single();
      campaign = data;
    }

    return new Response(
      JSON.stringify({ ok: true, sent, failed, total: (subs || []).length, campaign }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e: any) {
    console.error(e);
    return new Response(JSON.stringify({ error: e.message || 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
