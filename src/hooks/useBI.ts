import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { mergeThresholds, type BIThresholds } from '@/lib/bi/thresholds';
import type { DateRange } from '@/lib/bi/date-range';
import { sendOrderStatusWhatsApp } from '@/lib/auto-whatsapp';

const db = supabase as any;
const STALE = 60_000;

// ---------- settings ----------
export const useBIThresholds = () => useQuery({
  queryKey: ['bi', 'thresholds'],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<BIThresholds> => {
    const { data, error } = await db.from('bi_settings').select('thresholds').maybeSingle();
    if (error) throw error;
    return mergeThresholds(data?.thresholds);
  },
});

export const useSaveBIThresholds = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (thresholds: BIThresholds) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await db.from('bi_settings')
        .upsert({ id: true, thresholds, updated_at: new Date().toISOString(), updated_by_email: user?.email ?? null });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bi', 'thresholds'] }),
  });
};

export interface ReasonCategory { key: string; label: string; reason_group: 'customer' | 'product' | 'delivery' | 'other'; is_active: boolean; sort_order: number }

export const useReasonCategories = () => useQuery({
  queryKey: ['bi', 'reasons'],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<ReasonCategory[]> => {
    const { data, error } = await db.from('bi_reason_categories').select('*').order('sort_order').order('key');
    if (error) throw error;
    return data || [];
  },
});

export const useSaveReasonCategory = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (reason: ReasonCategory & { isNew?: boolean }) => {
      const { isNew, ...row } = reason;
      const q = isNew ? db.from('bi_reason_categories').insert(row) : db.from('bi_reason_categories').update(row).eq('key', row.key);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bi', 'reasons'] }),
  });
};

// ---------- overview ----------
export interface BIDaily { day: string; orders: number; delivered: number; returned: number; cancelled: number; pending: number; revenue: number }
export interface BIOverview {
  total_orders: number; delivered: number; returned: number; cancelled: number; pending: number;
  delivered_revenue: number; refund_total: number; refund_orders: number;
  customers: number; repeat_customers: number; multi_return_customers: number; daily: BIDaily[];
}

export const useBIOverview = (range: DateRange | null, enabled = true) => useQuery({
  queryKey: ['bi', 'overview', range?.from ?? null, range?.to ?? null],
  enabled: enabled && !!range,
  staleTime: STALE,
  queryFn: async (): Promise<BIOverview> => {
    const { data, error } = await db.rpc('bi_overview', { _from: range!.from, _to: range!.to });
    if (error) throw error;
    return data as BIOverview;
  },
});

// ---------- products ----------
export interface BIProductRow {
  product_key: string; product_id: string | null; product_name: string; sku: string | null; image: string | null; category: string | null;
  is_active: boolean | null; in_catalog: boolean; stock: number | null; unit_cost: number | null;
  order_count: number; ordered_qty: number; delivered_qty: number; returned_qty: number; cancelled_qty: number; pending_qty: number;
  delivered_revenue: number; returned_after_delivery_value: number;
  top_return_reason: string | null; top_cancel_reason: string | null; last_delivered_at: string | null;
}

const num = (v: unknown) => Number(v) || 0;

export const useBIProducts = (range: DateRange, size = '') => useQuery({
  queryKey: ['bi', 'products', range.from, range.to, size],
  staleTime: STALE,
  queryFn: async (): Promise<BIProductRow[]> => {
    const rows = await fetchAllRows<any>((from, to) =>
      db.rpc('bi_product_performance', { _from: range.from, _to: range.to, _size: size || null }).range(from, to));
    return rows.map(r => ({
      ...r,
      stock: r.stock === null ? null : num(r.stock), unit_cost: r.unit_cost === null ? null : num(r.unit_cost),
      order_count: num(r.order_count), ordered_qty: num(r.ordered_qty), delivered_qty: num(r.delivered_qty),
      returned_qty: num(r.returned_qty), cancelled_qty: num(r.cancelled_qty), pending_qty: num(r.pending_qty),
      delivered_revenue: num(r.delivered_revenue), returned_after_delivery_value: num(r.returned_after_delivery_value),
    }));
  },
});

export interface BIItemRow {
  order_id: string; order_number: string; created_at: string; status: string; outcome: string; customer_name: string | null;
  reason_key: string | null; reason_label: string | null; reason_group: string | null; cancellation_note: string | null;
  product_key: string; product_name: string; size: string; color: string; quantity: number; price: number;
  delivered_qty: number; returned_qty: number; cancelled_qty: number; pending_qty: number;
}

export const useBIProductItems = (productKey: string | null, range: DateRange) => useQuery({
  queryKey: ['bi', 'product-items', productKey, range.from, range.to],
  enabled: !!productKey,
  staleTime: STALE,
  queryFn: async (): Promise<BIItemRow[]> => fetchAllRows<BIItemRow>((from, to) => {
    let q = db.from('bi_order_item_facts')
      .select('order_id,order_number,created_at,status,outcome,customer_name,reason_key,reason_label,reason_group,cancellation_note,product_key,product_name,size,color,quantity,price,delivered_qty,returned_qty,cancelled_qty,pending_qty')
      .eq('product_key', productKey);
    if (range.from) q = q.gte('created_at', range.from);
    if (range.to) q = q.lt('created_at', range.to);
    return q.order('created_at', { ascending: false }).order('order_id').range(from, to);
  }),
});

export interface BIInventoryRow {
  product_id: string; product_name: string; sku: string | null; image: string | null; category: string | null; is_active: boolean;
  stock: number; delivered_30d: number; delivered_90d: number; open_qty: number; last_delivered_at: string | null;
}

export const useBIInventory = () => useQuery({
  queryKey: ['bi', 'inventory'],
  staleTime: STALE,
  queryFn: async (): Promise<BIInventoryRow[]> => {
    const rows = await fetchAllRows<any>((from, to) => db.rpc('bi_inventory').range(from, to));
    return rows.map(r => ({ ...r, stock: num(r.stock), delivered_30d: num(r.delivered_30d), delivered_90d: num(r.delivered_90d), open_qty: num(r.open_qty) }));
  },
});

// ---------- customers ----------
export interface BICustomerRow {
  phone_norm: string; customer_name: string | null; customer_phone: string | null; first_order_at: string; last_order_at: string;
  total_orders: number; delivered_orders: number; returned_orders: number; cancelled_orders: number; pending_orders: number;
  delivered_value: number; refund_total: number; total_count: number;
}
export interface BICustomerQuery { search: string; sort: string; minDelivered: number; minReturned: number; minCancelled: number; limit: number; offset: number }

export const fetchBICustomers = async (q: BICustomerQuery): Promise<BICustomerRow[]> => {
  const { data, error } = await db.rpc('bi_customers', {
    _search: q.search || null, _sort: q.sort, _min_delivered: q.minDelivered, _min_returned: q.minReturned,
    _min_cancelled: q.minCancelled, _limit: q.limit, _offset: q.offset,
  });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    ...r, total_orders: num(r.total_orders), delivered_orders: num(r.delivered_orders), returned_orders: num(r.returned_orders),
    cancelled_orders: num(r.cancelled_orders), pending_orders: num(r.pending_orders), delivered_value: num(r.delivered_value),
    refund_total: num(r.refund_total), total_count: num(r.total_count),
  }));
};

export const useBICustomers = (q: BICustomerQuery) => useQuery({
  queryKey: ['bi', 'customers', q],
  staleTime: STALE,
  placeholderData: prev => prev,
  queryFn: () => fetchBICustomers(q),
});

export interface HistoryOrder {
  id: string; order_number: string; created_at: string; status: string; outcome: string; total: number; items: any[];
  shipping_address: string | null; reason_key: string | null; reason_label: string | null; reason_group: string | null;
  reason_notes: string | null; cancellation_note: string | null; refund_amount: number; verification_status: string | null;
}
export interface CustomerHistory {
  phone_norm: string;
  summary: {
    customer_name: string | null; customer_phone: string | null; first_order_at: string; last_order_at: string;
    total_orders: number; delivered_orders: number; returned_orders: number; cancelled_orders: number; pending_orders: number;
    delivered_value: number; refund_total: number;
  };
  addresses: string[];
  orders: HistoryOrder[];
  profile: { id: string; notes: string | null; tag: string | null } | null;
}

/** Looks up a customer's past orders by phone on the server; null when the number has no orders. */
export const useCustomerHistory = (phone: string | null | undefined, enabled = true) => useQuery({
  queryKey: ['bi', 'customer-history', phone || ''],
  enabled: enabled && !!phone,
  staleTime: 30_000,
  queryFn: async (): Promise<CustomerHistory | null> => {
    const { data, error } = await db.rpc('bi_customer_history', { _phone: phone });
    if (error) throw error;
    return (data as CustomerHistory) || null;
  },
});

export const useSaveCustomerNote = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { profileId?: string | null; name: string; phone: string; notes: string }) => {
      const q = input.profileId
        ? db.from('customer_profiles').update({ notes: input.notes }).eq('id', input.profileId)
        : db.from('customer_profiles').insert({ name: input.name || 'Customer', phone: input.phone, notes: input.notes });
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bi', 'customer-history'] }),
  });
};

// ---------- order facts (drill-downs, return analysis, exports) ----------
export interface OrderFact {
  id: string; order_number: string; created_at: string; status: string; outcome: string; total: number;
  customer_name: string | null; customer_phone: string | null; phone_norm: string; shipping_address: string | null;
  driver: string | null; cancellation_note: string | null; reason_key: string | null; reason_label: string | null;
  reason_group: string | null; reason_notes: string | null; refund_amount: number; items?: any[];
}

const FACT_COLUMNS = 'id,order_number,created_at,status,outcome,total,customer_name,customer_phone,phone_norm,shipping_address,driver,cancellation_note,reason_key,reason_label,reason_group,reason_notes,refund_amount';

export interface OrderFactFilter { range: DateRange; outcomes?: string[]; withItems?: boolean; refundedOnly?: boolean }

export const fetchOrderFacts = (f: OrderFactFilter): Promise<OrderFact[]> => fetchAllRows<OrderFact>((from, to) => {
  let q = db.from('bi_order_facts').select(f.withItems ? `${FACT_COLUMNS},items` : FACT_COLUMNS);
  if (f.range.from) q = q.gte('created_at', f.range.from);
  if (f.range.to) q = q.lt('created_at', f.range.to);
  if (f.outcomes?.length) q = q.in('outcome', f.outcomes);
  if (f.refundedOnly) q = q.gt('refund_amount', 0);
  return q.order('created_at', { ascending: false }).order('id').range(from, to);
});

export const useOrderFacts = (f: OrderFactFilter, enabled = true) => useQuery({
  queryKey: ['bi', 'order-facts', f.range.from, f.range.to, (f.outcomes || []).join(','), !!f.withItems, !!f.refundedOnly],
  enabled,
  staleTime: STALE,
  queryFn: () => fetchOrderFacts(f),
});

// ---------- per-order records ----------
export interface OutcomeEvent {
  id: string; order_id: string; event_type: string; is_partial: boolean; reason_key: string; reason_label: string; reason_group: string;
  notes: string | null; refund_amount: number; items: any[]; created_by_email: string | null; created_at: string;
}
export interface StatusHistoryRow { id: string; from_status: string | null; to_status: string; changed_by_email: string | null; created_at: string }

export const useOrderRecords = (orderId: string | undefined) => useQuery({
  queryKey: ['bi', 'order-records', orderId],
  enabled: !!orderId,
  queryFn: async (): Promise<{ events: OutcomeEvent[]; history: StatusHistoryRow[] }> => {
    const [events, history] = await Promise.all([
      db.from('order_outcome_events').select('*').eq('order_id', orderId).order('created_at', { ascending: false }),
      db.from('order_status_history').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
    ]);
    if (events.error) throw events.error;
    if (history.error) throw history.error;
    return { events: events.data || [], history: history.data || [] };
  },
});

export interface RecordOutcomeInput {
  orderId: string; status: 'cancelled' | 'undelivered' | null; eventType: 'cancelled' | 'returned'; reasonKey: string;
  notes: string; refundAmount: number; items: any[]; isPartial: boolean;
}

/** Saves the reason and the status change together; the customer WhatsApp update is sent once, as before. */
export const useRecordOrderOutcome = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: RecordOutcomeInput) => {
      const { data, error } = await db.rpc('record_order_outcome', {
        _order_id: input.orderId, _status: input.status ?? '', _event_type: input.eventType, _reason_key: input.reasonKey,
        _notes: input.notes || null, _refund_amount: input.refundAmount || 0, _items: input.items, _is_partial: input.isPartial,
      });
      if (error) throw error;
      if (!input.isPartial && input.status) sendOrderStatusWhatsApp(data as any, input.status);
      return data;
    },
    onSuccess: () => {
      for (const key of [['orders'], ['products'], ['product-variations'], ['bi']]) qc.invalidateQueries({ queryKey: key });
    },
  });
};

export const VERIFICATION_STATUSES: { key: string; label: string }[] = [
  { key: 'not_verified', label: 'Not Verified' },
  { key: 'call_required', label: 'Call Required' },
  { key: 'confirmed_phone', label: 'Confirmed by Phone' },
  { key: 'confirmed_whatsapp', label: 'Confirmed by WhatsApp' },
  { key: 'unreachable', label: 'Unreachable' },
  { key: 'manually_reviewed', label: 'Manually Reviewed' },
];

export const useSaveVerification = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { orderId: string; status: string; note: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await db.from('orders').update({
        verification_status: input.status, verification_note: input.note || null,
        verification_updated_at: new Date().toISOString(), verification_updated_by_email: user?.email ?? null,
      }).eq('id', input.orderId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  });
};
