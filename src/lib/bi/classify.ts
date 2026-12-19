import type { BIThresholds } from './thresholds';

// ---------- rates ----------
export interface OutcomeCounts { delivered: number; returned: number; cancelled: number; pending?: number }

/**
 * Outcome rates use finished orders/units only (delivered + returned + cancelled).
 * Pending ones are left out because their outcome is not known yet.
 */
export const outcomeRates = (c: OutcomeCounts) => {
  const resolved = c.delivered + c.returned + c.cancelled;
  const pct = (n: number) => (resolved > 0 ? (n / resolved) * 100 : null);
  return { resolved, successRate: pct(c.delivered), returnRate: pct(c.returned), cancelRate: pct(c.cancelled) };
};

export const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toFixed(1)}%`);

// ---------- products ----------
export type ProductStatus = 'scale' | 'good' | 'needs_improvement' | 'high_return_risk' | 'consider_pausing' | 'insufficient';

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  scale: 'Scale Sales',
  good: 'Good Performer',
  needs_improvement: 'Needs Improvement',
  high_return_risk: 'High Return Risk',
  consider_pausing: 'Consider Pausing Sales',
  insufficient: 'Insufficient Data',
};

export interface ProductVerdict { status: ProductStatus; label: string; reason: string; resolved: number }

export const classifyProduct = (
  p: { delivered: number; returned: number; cancelled: number; topReturnReason?: string | null },
  t: BIThresholds,
): ProductVerdict => {
  const { resolved, successRate, returnRate } = outcomeRates(p);
  const numbers = `${p.delivered} delivered, ${p.returned} returned, ${p.cancelled} cancelled out of ${resolved} finished units`;
  const make = (status: ProductStatus, reason: string): ProductVerdict => ({ status, label: PRODUCT_STATUS_LABEL[status], reason, resolved });

  if (resolved < t.minProductSample) {
    return make('insufficient', `Only ${resolved} finished units (${numbers}). At least ${t.minProductSample} are needed before judging this product.`);
  }
  const success = successRate ?? 0;
  const ret = returnRate ?? 0;
  const why = p.topReturnReason ? ` Main return reason: ${p.topReturnReason}.` : '';
  if (success < t.pauseSuccessRate) {
    return make('consider_pausing', `Delivery success is ${success.toFixed(1)}% (${numbers}), below the ${t.pauseSuccessRate}% limit.${why} Investigate before selling more.`);
  }
  if (ret >= t.highReturnRate) {
    return make('high_return_risk', `Return rate is ${ret.toFixed(1)}% (${numbers}), at or above the ${t.highReturnRate}% limit.${why}`);
  }
  if (success >= t.scaleSuccessRate) {
    return make('scale', `Delivery success is ${success.toFixed(1)}% (${numbers}), at or above ${t.scaleSuccessRate}%.`);
  }
  if (success >= t.goodSuccessRate) {
    return make('good', `Delivery success is ${success.toFixed(1)}% (${numbers}), at or above ${t.goodSuccessRate}%.`);
  }
  return make('needs_improvement', `Delivery success is ${success.toFixed(1)}% (${numbers}), below the ${t.goodSuccessRate}% target.${why}`);
};

// ---------- customers ----------
export type CustomerSegment = 'new' | 'repeat' | 'loyal' | 'frequent_returns' | 'frequent_cancellations' | 'manual_review';

export const CUSTOMER_SEGMENT_LABEL: Record<CustomerSegment, string> = {
  new: 'New Customer',
  repeat: 'Repeat Customer',
  loyal: 'Loyal Customer',
  frequent_returns: 'Frequent Returns',
  frequent_cancellations: 'Frequent Cancellations',
  manual_review: 'Manual Review Required',
};

export interface CustomerVerdict { segment: CustomerSegment; label: string; reason: string; warning: boolean }

export const classifyCustomer = (c: OutcomeCounts, t: BIThresholds): CustomerVerdict => {
  const failed = c.returned + c.cancelled;
  const resolved = c.delivered + failed;
  const share = (n: number) => (resolved > 0 ? (n / resolved) * 100 : 0);
  const history = `${c.delivered} delivered, ${c.returned} returned, ${c.cancelled} cancelled`;
  const make = (segment: CustomerSegment, reason: string, warning = false): CustomerVerdict =>
    ({ segment, label: CUSTOMER_SEGMENT_LABEL[segment], reason, warning });

  if (failed >= t.manualReviewFailCount && failed >= c.delivered) {
    return make('manual_review', `${failed} returned or cancelled orders against ${c.delivered} delivered (${history}).`, true);
  }
  if (c.returned >= t.frequentReturnCount && share(c.returned) >= t.riskSharePercent) {
    return make('frequent_returns', `${c.returned} returned orders, ${share(c.returned).toFixed(0)}% of finished orders (${history}).`, true);
  }
  if (c.cancelled >= t.frequentCancelCount && share(c.cancelled) >= t.riskSharePercent) {
    return make('frequent_cancellations', `${c.cancelled} cancelled orders, ${share(c.cancelled).toFixed(0)}% of finished orders (${history}).`, true);
  }
  if (c.delivered >= t.loyalDeliveredOrders) return make('loyal', `${c.delivered} delivered orders (${history}).`);
  if (c.delivered >= t.repeatDeliveredOrders) return make('repeat', `${c.delivered} delivered orders (${history}).`);
  return make('new', resolved === 0 ? 'No finished orders yet.' : `Fewer than ${t.repeatDeliveredOrders} delivered orders (${history}).`);
};

// ---------- reasons from old free-text notes ----------
export interface LegacyReason { key: string; label: string; group: 'customer' | 'product' | 'delivery' | 'other'; matched: boolean }

const LEGACY_RULES: { key: string; label: string; group: LegacyReason['group']; test: RegExp }[] = [
  { key: 'size_variant', label: 'Size or Variant Issue', group: 'product', test: /size|colou?r/i },
  { key: 'damaged_product', label: 'Damaged Product', group: 'product', test: /damage/i },
  { key: 'product_quality', label: 'Product Quality Issue', group: 'product', test: /quality|original/i },
  { key: 'duplicate_order', label: 'Duplicate Order', group: 'other', test: /dubble|double|dibble|duplicate|onno order/i },
  { key: 'incorrect_phone', label: 'Incorrect Phone Number', group: 'customer', test: /wrong number|number bul/i },
  { key: 'customer_unreachable', label: 'Customer Unreachable', group: 'customer', test: /no\s*(have\s*)?(respon[sc]e|answer)|not\s*answer|response nai|unreachable/i },
  { key: 'customer_refused_delivery', label: 'Customer Refused Delivery', group: 'customer', test: /dekhe|see then|se then|refus|not order/i },
  { key: 'customer_changed_mind', label: 'Customer Changed Mind', group: 'customer', test: /mind|later|again|mistake|mistack|don.?t (want|like)|no need|cancel/i },
];

/** Old orders only have a free-text note. This matches it to a reason by keyword, and says so. */
export const reasonFromLegacyNote = (note: string | null | undefined): LegacyReason => {
  const text = (note || '').trim();
  if (!text) return { key: 'not_recorded', label: 'No reason recorded', group: 'other', matched: false };
  const rule = LEGACY_RULES.find(r => r.test.test(text));
  if (rule) return { key: rule.key, label: rule.label, group: rule.group, matched: true };
  return { key: 'unmatched_note', label: 'Other (old note)', group: 'other', matched: false };
};

export interface ReasonSource { reason_key?: string | null; reason_label?: string | null; reason_group?: string | null; cancellation_note?: string | null }

export const resolveReason = (o: ReasonSource): LegacyReason & { fromOldNote: boolean } => {
  if (o.reason_key) {
    return { key: o.reason_key, label: o.reason_label || o.reason_key, group: (o.reason_group as LegacyReason['group']) || 'other', matched: true, fromOldNote: false };
  }
  return { ...reasonFromLegacyNote(o.cancellation_note), fromOldNote: true };
};

// ---------- duplicate orders ----------
export interface HistoryOrderLite { id: string; order_number: string; created_at: string; status: string; outcome: string; items?: any }
export interface DuplicateHit { order: HistoryOrderLite; flags: string[] }

const itemProductIds = (items: any): string[] =>
  (Array.isArray(items) ? items : []).map(i => String(i?.productId || '')).filter(Boolean);

export const findDuplicateOrders = (
  orders: HistoryOrderLite[],
  opts: { excludeId?: string | null; productIds?: string[]; now?: Date; referenceTime?: Date },
  t: BIThresholds,
): DuplicateHit[] => {
  const ref = (opts.referenceTime || opts.now || new Date()).getTime();
  const wanted = new Set((opts.productIds || []).filter(Boolean));
  const hits: DuplicateHit[] = [];
  for (const order of orders) {
    if (order.id === opts.excludeId) continue;
    const ageHours = Math.abs(ref - new Date(order.created_at).getTime()) / 3_600_000;
    const flags: string[] = [];
    if (order.status === 'pending' || order.status === 'no_response_1day') flags.push('Unconfirmed order');
    else if (order.outcome === 'pending') flags.push('Open order');
    if (ageHours <= t.duplicateWindowHours) flags.push(`Placed within ${t.duplicateWindowHours}h`);
    const sameProducts = wanted.size > 0 && itemProductIds(order.items).some(id => wanted.has(id));
    if (sameProducts && (flags.length > 0 || ageHours <= t.sameProductWindowDays * 24) && order.outcome !== 'cancelled') flags.push('Same product');
    if (flags.length > 0 && !(order.outcome === 'cancelled' && flags.length === 1 && flags[0].startsWith('Placed'))) hits.push({ order, flags });
  }
  return hits;
};

// ---------- stock ----------
export type StockTag = 'fast' | 'slow' | 'no_recent_sales' | 'low_stock' | 'excess' | 'restock';
export const STOCK_TAG_LABEL: Record<StockTag, string> = {
  fast: 'Fast-moving',
  slow: 'Slow-moving',
  no_recent_sales: 'No recent sales',
  low_stock: 'High demand, low stock',
  excess: 'Excess stock',
  restock: 'Restock suggested',
};

export interface StockVerdict { tags: StockTag[]; dailyRate: number; daysCover: number | null; suggestedRestock: number; reason: string }

export const classifyStock = (
  p: { stock: number; delivered30d: number; delivered90d: number; lastDeliveredAt?: string | null },
  t: BIThresholds,
  now: Date = new Date(),
): StockVerdict => {
  const dailyRate = p.delivered30d / 30;
  const daysCover = dailyRate > 0 ? p.stock / dailyRate : null;
  const tags: StockTag[] = [];
  const daysSinceSale = p.lastDeliveredAt ? (now.getTime() - new Date(p.lastDeliveredAt).getTime()) / 86_400_000 : null;

  if (p.delivered30d >= t.fastMovingUnits30d) tags.push('fast');
  if (p.stock > 0 && (daysSinceSale === null || daysSinceSale >= t.noSalesDays)) tags.push('no_recent_sales');
  else if (p.stock > 0 && p.delivered30d <= t.slowMovingUnits30d) tags.push('slow');
  if (daysCover !== null && daysCover < t.lowStockDaysCover && p.delivered30d > t.slowMovingUnits30d) tags.push('low_stock');
  if (p.stock > 0 && (daysCover === null ? p.delivered90d === 0 : daysCover > t.excessStockDaysCover)) tags.push('excess');

  const target = Math.ceil(dailyRate * 30);
  const suggestedRestock = tags.includes('low_stock') ? Math.max(0, target - p.stock) : 0;
  if (suggestedRestock > 0) tags.push('restock');

  const cover = daysCover === null ? 'no sales in the last 30 days' : `stock lasts about ${Math.round(daysCover)} days`;
  const reason = `${p.delivered30d} delivered in 30 days, ${p.delivered90d} in 90 days, ${p.stock} in stock — ${cover}.`
    + (suggestedRestock > 0 ? ` About ${suggestedRestock} more units cover the next 30 days.` : '');
  return { tags, dailyRate, daysCover, suggestedRestock, reason };
};
