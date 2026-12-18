import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export interface AdMetrics {
  spend: number;
  impressions: number;
  reach: number;
  link_clicks: number;
  purchases: number;
  purchase_value: number;
  conversations: number;
}
export interface AdRow extends AdMetrics { id: string; name: string; adset_name: string | null; status: string }
export interface WebsiteOrderStats { orders: number; delivered: number; cancelled: number; delivered_revenue: number }
export interface CampaignRow extends AdMetrics {
  id: string;
  name: string;
  objective: string | null;
  status: string;
  created_time: string | null;
  website: WebsiteOrderStats;
  ads: AdRow[];
}
export interface AdsReport {
  account: { name: string | null; currency: string; timezone: string | null };
  since: string;
  until: string;
  campaigns: CampaignRow[];
  unmatched_facebook_orders: number;
  fetched_at: string;
}

async function callAdsReport<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('meta-ads-report', { body });
  if (error) {
    let message = error.message;
    if (error instanceof FunctionsHttpError) {
      const text = await error.context.text();
      try {
        const parsed = JSON.parse(text);
        message = parsed.details ? `${parsed.error}: ${parsed.details}` : parsed.error || text;
      } catch { message = text || message; }
    }
    throw new Error(message);
  }
  return data as T;
}

export const fetchAdsReport = (since: string, until: string) => callAdsReport<AdsReport>({ action: 'report', since, until });
export const fetchCampaignNames = async () => (await callAdsReport<{ names: Record<string, string> }>({ action: 'names' })).names;

export type AdsRangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'month';
export const ADS_RANGES: { key: AdsRangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
];

const shiftDay = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Dates (inclusive) for a preset, counted in Kuwait days from `today` (YYYY-MM-DD). */
export function adsDateRange(key: AdsRangeKey, today: string): { since: string; until: string } {
  switch (key) {
    case 'today': return { since: today, until: today };
    case 'yesterday': return { since: shiftDay(today, -1), until: shiftDay(today, -1) };
    case '30d': return { since: shiftDay(today, -29), until: today };
    case 'month': return { since: `${today.slice(0, 8)}01`, until: today };
    default: return { since: shiftDay(today, -6), until: today };
  }
}

export interface OrderCampaignLabel { label: string; known: boolean }

/**
 * Which ad campaign an order came from, using the campaign id the ad link saved on the order.
 * Returns null for orders that did not come from an ad link.
 */
export function orderCampaignLabel(
  sourceDetails: { utm_campaign?: string | null; fbclid?: string | null } | null | undefined,
  names: Record<string, string> | undefined,
): OrderCampaignLabel | null {
  const id = String(sourceDetails?.utm_campaign || '').trim();
  if (id) {
    const name = names?.[id];
    if (name) return { label: name, known: true };
    // A typed campaign name (not a Meta id) is already readable.
    return /^\d+$/.test(id) ? { label: `Campaign ${id}`, known: false } : { label: id, known: true };
  }
  if (sourceDetails?.fbclid) return { label: 'Campaign not recorded', known: false };
  return null;
}

export const costPer = (spend: number, results: number) => (results > 0 ? spend / results : null);
