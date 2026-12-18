import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

// Reads campaign and ad performance from the linked Meta ad account (read-only)
// and matches website orders to campaigns by the campaign id saved on each order.

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/meta_ads';
const API_VERSION = Deno.env.get('META_ADS_API_VERSION') || 'v26.0';
const AD_ACCOUNT_ID = Deno.env.get('META_AD_ACCOUNT_ID') || '2606488233157215';
const CACHE_MINUTES = 15;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('names') }),
  z.object({ action: z.literal('report'), since: dateString, until: dateString }),
]);

class ProviderError extends Error {
  constructor(public status: number, public details: string) {
    super(`Meta request failed [${status}]: ${details}`);
  }
}

async function metaGet(path: string, params: Record<string, string>) {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const connectionKey = Deno.env.get('META_ADS_API_KEY');
  if (!lovableKey || !connectionKey) throw new ProviderError(503, 'The Meta ads connection is not available to the backend.');
  const rows: any[] = [];
  let after: string | undefined;
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ ...params, limit: '200', ...(after ? { after } : {}) });
    const response = await fetch(`${GATEWAY_URL}/${API_VERSION}/${path}?${query}`, {
      headers: { Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': connectionKey },
    });
    if (!response.ok) {
      const details = await response.text();
      console.error(`Meta request failed [${response.status}] ${path}: ${details}`);
      throw new ProviderError(response.status, details);
    }
    const data = await response.json();
    if (!Array.isArray(data.data)) return [data]; // a single object, such as the account
    rows.push(...data.data);
    after = data.paging?.next ? data.paging?.cursors?.after : undefined;
    if (!after) break;
  }
  return rows;
}

const actionValue = (list: any[] | undefined, type: string) =>
  Number((list || []).find((a) => a.action_type === type)?.value || 0);

const metrics = (row: any) => ({
  spend: Number(row?.spend || 0),
  impressions: Number(row?.impressions || 0),
  reach: Number(row?.reach || 0),
  link_clicks: Number(row?.inline_link_clicks || 0),
  purchases: actionValue(row?.actions, 'purchase'),
  purchase_value: actionValue(row?.action_values, 'purchase'),
  conversations: actionValue(row?.actions, 'onsite_conversion.messaging_conversation_started_7d'),
});

const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing auth' }, 401);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claims } = await userClient.auth.getClaims(token).catch(() => ({ data: null }));
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: 'Unauthorized' }, 401);

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    if (body.action === 'report' && body.since > body.until) return json({ error: 'Invalid date range' }, 400);

    // Admins see everything. Staff need the Ads section; campaign names alone are also
    // available to staff who handle orders, so each order can show its campaign.
    const [{ data: roles }, { data: perm }] = await Promise.all([
      admin.from('user_roles').select('role').eq('user_id', userId),
      admin.from('staff_permissions').select('permissions').eq('user_id', userId).maybeSingle(),
    ]);
    const roleNames = (roles || []).map((r: any) => r.role);
    const permissions = roleNames.includes('staff') ? ((perm?.permissions as string[]) || []) : [];
    const allowed = roleNames.includes('admin') || permissions.includes('ads') ||
      (body.action === 'names' && permissions.includes('orders'));
    if (!allowed) return json({ error: 'Forbidden' }, 403);

    const cacheKey = body.action === 'names' ? 'names:v1' : `report:v1:${body.since}:${body.until}`;
    const freshAfter = new Date(Date.now() - CACHE_MINUTES * 60_000).toISOString();
    const { data: cached } = await admin.from('ads_report_cache')
      .select('payload, fetched_at').eq('cache_key', cacheKey).gt('fetched_at', freshAfter).maybeSingle();
    if (cached) return json({ ...(cached.payload as object), fetched_at: cached.fetched_at });

    const account = `act_${AD_ACCOUNT_ID}`;
    let payload: Record<string, unknown>;

    if (body.action === 'names') {
      const campaigns = await metaGet(`${account}/campaigns`, { fields: 'id,name' });
      payload = { names: Object.fromEntries(campaigns.map((c) => [c.id, c.name])) };
    } else {
      const timeRange = JSON.stringify({ since: body.since, until: body.until });
      const insightFields = 'spend,impressions,reach,inline_link_clicks,actions,action_values';
      const [accountInfo, campaigns, ads, campaignInsights, adInsights] = await Promise.all([
        metaGet(account, { fields: "name,currency,timezone_name" }),
        metaGet(`${account}/campaigns`, { fields: 'id,name,objective,status,effective_status,created_time' }),
        metaGet(`${account}/ads`, { fields: 'id,name,campaign_id,effective_status,adset{name}' }),
        metaGet(`${account}/insights`, { level: 'campaign', fields: `campaign_id,${insightFields}`, time_range: timeRange }),
        metaGet(`${account}/insights`, { level: 'ad', fields: `ad_id,${insightFields}`, time_range: timeRange }),
      ]);

      // Website orders in the same Kuwait-time window, grouped by the campaign id saved on the order.
      const from = `${body.since}T00:00:00+03:00`;
      const to = `${nextDay(body.until)}T00:00:00+03:00`;
      const orderStats: Record<string, { orders: number; delivered: number; cancelled: number; delivered_revenue: number }> = {};
      for (let offset = 0; ; ) {
        const { data: rows, error } = await admin.from('orders')
          .select('id, status, total, source_details')
          .gte('created_at', from).lt('created_at', to)
          .not('source_details->>utm_campaign', 'is', null)
          .order('created_at').order('id')
          .range(offset, offset + 999);
        if (error) throw new Error(error.message);
        for (const order of rows || []) {
          const id = String((order.source_details as any)?.utm_campaign || '').trim();
          if (!id) continue;
          const stat = (orderStats[id] ||= { orders: 0, delivered: 0, cancelled: 0, delivered_revenue: 0 });
          stat.orders += 1;
          if (order.status === 'delivered') { stat.delivered += 1; stat.delivered_revenue += Number(order.total || 0); }
          if (order.status === 'cancelled') stat.cancelled += 1;
        }
        if (!rows || rows.length === 0) break;
        offset += rows.length;
      }
      const { count: unmatched } = await admin.from('orders')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', from).lt('created_at', to)
        .ilike('source', '%facebook%')
        .is('source_details->>utm_campaign', null);

      const campaignMetrics = new Map(campaignInsights.map((r) => [r.campaign_id, metrics(r)]));
      const adMetrics = new Map(adInsights.map((r) => [r.ad_id, metrics(r)]));
      const info = (accountInfo as any[])[0] || {};
      payload = {
        account: { name: info.name || null, currency: info.currency || 'USD', timezone: info.timezone_name || null },
        since: body.since,
        until: body.until,
        campaigns: campaigns.map((c) => ({
          id: c.id, name: c.name, objective: c.objective, status: c.effective_status || c.status,
          created_time: c.created_time,
          ...(campaignMetrics.get(c.id) || metrics(null)),
          website: orderStats[c.id] || { orders: 0, delivered: 0, cancelled: 0, delivered_revenue: 0 },
          ads: ads.filter((a) => a.campaign_id === c.id).map((a) => ({
            id: a.id, name: a.name, adset_name: a.adset?.name || null, status: a.effective_status,
            ...(adMetrics.get(a.id) || metrics(null)),
          })),
        })),
        unmatched_facebook_orders: unmatched || 0,
      };
    }

    const fetchedAt = new Date().toISOString();
    await admin.from('ads_report_cache').upsert({ cache_key: cacheKey, payload, fetched_at: fetchedAt });
    return json({ ...payload, fetched_at: fetchedAt });
  } catch (error) {
    if (error instanceof ProviderError) {
      return json({ error: 'Meta request failed', status: error.status, details: error.details }, error.status);
    }
    console.error('meta-ads-report failed:', error);
    return json({ error: error instanceof Error ? error.message : 'Unexpected error' }, 500);
  }
});
