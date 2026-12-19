import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchBICustomers, useBICustomers, useBIThresholds, useCustomerHistory, useSaveCustomerNote, type BICustomerQuery, type BICustomerRow } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS, type BIThresholds } from '@/lib/bi/thresholds';
import { classifyCustomer, resolveReason, type CustomerSegment } from '@/lib/bi/classify';
import { downloadCsv } from '@/lib/bi/csv';
import { EmptyState, ErrorState, ExportButton, LoadingState, OutcomeBadge, PageHeader, Panel, fmtDate, kwd } from '@/components/admin/bi/shared';

const SEGMENT_BADGE: Record<CustomerSegment, string> = {
  new: 'bg-secondary text-foreground',
  repeat: 'bg-blue-100 text-blue-700',
  loyal: 'bg-green-100 text-green-700',
  frequent_returns: 'bg-rose-100 text-rose-700',
  frequent_cancellations: 'bg-red-100 text-red-700',
  manual_review: 'bg-amber-100 text-amber-800',
};

const SEGMENTS = (t: BIThresholds): { key: string; label: string; minDelivered?: number; minReturned?: number; minCancelled?: number }[] => [
  { key: 'all', label: 'All customers' },
  { key: 'repeat', label: `${t.repeatDeliveredOrders}+ delivered orders`, minDelivered: t.repeatDeliveredOrders },
  { key: 'loyal', label: `${t.loyalDeliveredOrders}+ delivered orders (loyal)`, minDelivered: t.loyalDeliveredOrders },
  { key: 'frequent_returns', label: `${t.frequentReturnCount}+ returned orders`, minReturned: t.frequentReturnCount },
  { key: 'frequent_cancellations', label: `${t.frequentCancelCount}+ cancelled orders`, minCancelled: t.frequentCancelCount },
];

const SORTS = [
  { key: 'recent', label: 'Latest order' }, { key: 'orders', label: 'Most orders' }, { key: 'value', label: 'Highest delivered value' },
  { key: 'returned', label: 'Most returns' }, { key: 'cancelled', label: 'Most cancellations' },
];

const PAGE_SIZE = 30;

const verdictOf = (c: { delivered_orders: number; returned_orders: number; cancelled_orders: number }, t: BIThresholds) =>
  classifyCustomer({ delivered: c.delivered_orders, returned: c.returned_orders, cancelled: c.cancelled_orders }, t);

const CustomerDetail = ({ phone, onBack }: { phone: string; onBack: () => void }) => {
  const { data: history, isLoading, error, refetch } = useCustomerHistory(phone);
  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const saveNote = useSaveCustomerNote();
  const [note, setNote] = useState('');
  useEffect(() => { setNote(history?.profile?.notes || ''); }, [history?.profile?.notes, history?.phone_norm]);

  const back = <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 font-body text-sm text-primary hover:underline mb-4"><ArrowLeft className="w-4 h-4" /> All customers</button>;
  if (isLoading) return <div>{back}<LoadingState /></div>;
  if (error) return <div>{back}<ErrorState error={error} onRetry={() => refetch()} /></div>;
  if (!history) return <div>{back}<Panel><EmptyState label="No orders found for this phone number." /></Panel></div>;

  const s = history.summary;
  const verdict = verdictOf(s, thresholds);
  const failed = history.orders.filter(o => o.outcome === 'returned' || o.outcome === 'cancelled');
  const reasonList = (outcome: string) => {
    const map = new Map<string, number>();
    for (const o of failed.filter(x => x.outcome === outcome)) {
      const r = resolveReason(o);
      const label = r.key === 'unmatched_note' ? (o.cancellation_note || r.label) : r.fromOldNote && r.matched ? `${r.label} (from old note)` : r.label;
      map.set(label, (map.get(label) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };

  const submitNote = async () => {
    try {
      await saveNote.mutateAsync({ profileId: history.profile?.id, name: s.customer_name || 'Customer', phone: s.customer_phone || history.phone_norm, notes: note.trim() });
      toast.success('Admin note saved');
    } catch (e: any) { toast.error(e?.message || 'Could not save the note'); }
  };

  const exportRows = () => downloadCsv(`customer-${history.phone_norm}`, history.orders.map(o => {
    const r = o.outcome === 'returned' || o.outcome === 'cancelled' ? resolveReason(o) : null;
    return {
      order_number: o.order_number, date: o.created_at, result: o.outcome, status: o.status, total_kwd: o.total, refund_kwd: o.refund_amount,
      products: (o.items || []).map((i: any) => `${i.productName} ${i.size || ''} x${i.quantity}`).join(' | '),
      reason: r?.label ?? '', note: o.reason_notes || o.cancellation_note || '', address: o.shipping_address ?? '',
    };
  }));

  return (
    <div>
      {back}
      <PageHeader title={s.customer_name || 'Customer'} subtitle={`${s.customer_phone || history.phone_norm} · matched as ${history.phone_norm}`}
        actions={<ExportButton onClick={exportRows} label="Export history" />} />

      <div className={`rounded-lg border p-4 mb-4 ${verdict.warning ? 'border-amber-400 bg-amber-50' : 'border-border bg-card'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${SEGMENT_BADGE[verdict.segment]}`}>{verdict.label}</span>
          <p className="font-body text-sm text-foreground">{verdict.reason}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-4">
        {[
          ['Total orders', s.total_orders], ['Delivered', s.delivered_orders], ['Returned', s.returned_orders], ['Cancelled', s.cancelled_orders],
          ['Pending', s.pending_orders], ['Delivered value', kwd(s.delivered_value)], ['Refunds', kwd(s.refund_total)],
        ].map(([label, value]) => (
          <div key={label as string} className="bg-card border border-border rounded-lg p-3">
            <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="font-heading text-lg font-bold text-foreground">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <Panel title="Dates & addresses">
          <p className="font-body text-xs text-muted-foreground">First order: <span className="text-foreground font-semibold">{fmtDate(s.first_order_at)}</span></p>
          <p className="font-body text-xs text-muted-foreground mb-3">Last order: <span className="text-foreground font-semibold">{fmtDate(s.last_order_at)}</span></p>
          <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">Saved addresses</p>
          {history.addresses.length === 0 ? <p className="font-body text-xs text-muted-foreground">None.</p> : (
            <ul className="font-body text-xs text-foreground space-y-1">{history.addresses.map(a => <li key={a}>• {a}</li>)}</ul>
          )}
        </Panel>
        <Panel title="Reasons">
          {([['Return reasons', reasonList('returned')], ['Cancellation reasons', reasonList('cancelled')]] as const).map(([title, list]) => (
            <div key={title} className="mb-3 last:mb-0">
              <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">{title}</p>
              {list.length === 0 ? <p className="font-body text-xs text-muted-foreground">None.</p> : (
                <ul className="font-body text-xs text-foreground space-y-0.5">{list.map(([label, n]) => <li key={label}>• {label}{n > 1 ? ` (${n}×)` : ''}</li>)}</ul>
              )}
            </div>
          ))}
        </Panel>
        <Panel title="Admin notes" hint="Private — never shown on the website.">
          <Textarea value={note} onChange={e => setNote(e.target.value)} rows={4} placeholder="Notes about this customer…" aria-label="Admin notes" />
          <Button size="sm" className="mt-2" onClick={submitNote} disabled={saveNote.isPending || note.trim() === (history.profile?.notes || '')}>
            {saveNote.isPending ? 'Saving…' : 'Save note'}
          </Button>
        </Panel>
      </div>

      <Panel title="Order history" hint={history.orders.length < s.total_orders ? `Showing the latest ${history.orders.length} of ${s.total_orders} orders` : `${s.total_orders} orders`}>
        <ul className="divide-y divide-border">
          {history.orders.map(o => {
            const r = o.outcome === 'returned' || o.outcome === 'cancelled' ? resolveReason(o) : null;
            return (
              <li key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4">
                <div className="sm:w-44 shrink-0 flex items-center gap-2">
                  <Link to={`/admin/orders/${o.id}`} className="font-body text-sm font-semibold text-primary hover:underline">{o.order_number}</Link>
                  <OutcomeBadge outcome={o.outcome} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-body text-xs text-foreground">{(o.items || []).map((i: any) => `${i.productName}${i.size ? ` (${i.size})` : ''} × ${i.quantity}`).join(', ')}</p>
                  {r && <p className="font-body text-xs text-muted-foreground mt-0.5">{r.label}{r.fromOldNote && r.matched ? ' (from old note)' : ''}{(o.reason_notes || o.cancellation_note) ? ` — ${o.reason_notes || o.cancellation_note}` : ''}</p>}
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-body text-xs text-muted-foreground">{fmtDate(o.created_at)} · {o.status}</p>
                  <p className="font-body text-xs font-semibold text-foreground">{kwd(o.total)}{o.refund_amount > 0 ? ` · refund ${kwd(o.refund_amount)}` : ''}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
};

const BICustomersPage = () => {
  const [params, setParams] = useSearchParams();
  const phone = params.get('phone') || '';
  const search = params.get('q') || '';
  const seg = params.get('seg') || 'all';
  const sort = SORTS.some(s => s.key === params.get('sort')) ? params.get('sort')! : 'recent';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [draft, setDraft] = useState(search);
  useEffect(() => setDraft(search), [search]);
  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const [exporting, setExporting] = useState(false);

  const set = (patch: Record<string, string | null>) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (!('page' in patch)) next.delete('page');
    for (const [k, v] of Object.entries(patch)) { if (!v || v === 'all') next.delete(k); else next.set(k, v); }
    return next;
  });

  const segments = useMemo(() => {
    const list = SEGMENTS(thresholds);
    return seg === 'multi_returns' ? [...list, { key: 'multi_returns', label: '2+ returned orders', minReturned: 2 }] : list;
  }, [thresholds, seg]);
  const active = segments.find(s => s.key === seg) || segments[0];
  const query: BICustomerQuery = {
    search, sort, minDelivered: active.minDelivered || 0, minReturned: active.minReturned || 0, minCancelled: active.minCancelled || 0,
    limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  };
  const { data: rows = [], isLoading, error, refetch, isFetching } = useBICustomers(query);

  if (phone) return <CustomerDetail phone={phone} onBack={() => set({ phone: null })} />;

  const total = rows[0]?.total_count || 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const exportAll = async () => {
    setExporting(true);
    try {
      const all: BICustomerRow[] = [];
      for (let offset = 0; ; offset += 500) {
        const batch = await fetchBICustomers({ ...query, limit: 500, offset });
        all.push(...batch);
        if (batch.length < 500) break;
      }
      downloadCsv('customer-history', all.map(c => {
        const v = verdictOf(c, thresholds);
        return {
          name: c.customer_name ?? '', phone: c.customer_phone ?? '', matched_phone: c.phone_norm, first_order: c.first_order_at, last_order: c.last_order_at,
          total_orders: c.total_orders, delivered: c.delivered_orders, returned: c.returned_orders, cancelled: c.cancelled_orders, pending: c.pending_orders,
          delivered_value_kwd: c.delivered_value.toFixed(3), refunds_kwd: c.refund_total.toFixed(3), classification: v.label, why: v.reason,
        };
      }));
    } catch (e: any) {
      toast.error(e?.message || 'Export failed — nothing was downloaded');
    } finally { setExporting(false); }
  };

  return (
    <div>
      <PageHeader title="Customer Intelligence" subtitle="Every customer is matched by phone number, however it was typed."
        actions={<ExportButton onClick={exportAll} busy={exporting} disabled={total === 0} />} />

      <Panel className="mb-4">
        <form className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto_auto] gap-2" onSubmit={e => { e.preventDefault(); set({ q: draft.trim() }); }}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Search name or phone number" aria-label="Search customers" className="pl-9" />
          </div>
          <Select value={active.key} onValueChange={v => set({ seg: v })}>
            <SelectTrigger aria-label="Customer group" className="sm:w-60"><SelectValue /></SelectTrigger>
            <SelectContent>{segments.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={sort} onValueChange={v => set({ sort: v })}>
            <SelectTrigger aria-label="Sort customers" className="sm:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>{SORTS.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button type="submit">Search</Button>
        </form>
      </Panel>

      <Panel title="Customers" hint={`${total} customers${isFetching && !isLoading ? ' · updating…' : ''}`}>
        {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : rows.length === 0 ? <EmptyState label="No customers match." /> : (
          <div className="overflow-x-auto w-0 min-w-full">
            <table className="w-full font-body text-xs min-w-[900px]">
              <thead>
                <tr className="text-left text-muted-foreground border-b border-border uppercase tracking-wider text-[10px]">
                  <th className="py-2 pr-3">Customer</th><th className="pr-3">First order</th><th className="pr-3">Last order</th><th className="pr-3 text-right">Orders</th>
                  <th className="pr-3 text-right">Delivered</th><th className="pr-3 text-right">Returned</th><th className="pr-3 text-right">Cancelled</th><th className="pr-3 text-right">Pending</th>
                  <th className="pr-3 text-right">Delivered value</th><th className="pr-3 text-right">Refunds</th><th>Classification</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(c => {
                  const v = verdictOf(c, thresholds);
                  return (
                    <tr key={c.phone_norm} className="border-b border-border/60 hover:bg-secondary/40">
                      <td className="py-2 pr-3">
                        <button type="button" onClick={() => set({ phone: c.phone_norm })} className="text-left">
                          <span className="font-semibold text-primary hover:underline block">{c.customer_name || 'No name'}</span>
                          <span className="text-muted-foreground">{c.customer_phone}</span>
                        </button>
                      </td>
                      <td className="pr-3">{fmtDate(c.first_order_at)}</td><td className="pr-3">{fmtDate(c.last_order_at)}</td>
                      <td className="pr-3 text-right">{c.total_orders}</td><td className="pr-3 text-right text-green-700 font-semibold">{c.delivered_orders}</td>
                      <td className="pr-3 text-right text-rose-700">{c.returned_orders}</td><td className="pr-3 text-right text-red-700">{c.cancelled_orders}</td><td className="pr-3 text-right">{c.pending_orders}</td>
                      <td className="pr-3 text-right">{c.delivered_value.toFixed(3)}</td><td className="pr-3 text-right">{c.refund_total.toFixed(3)}</td>
                      <td title={v.reason}><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${SEGMENT_BADGE[v.segment]}`}>{v.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 mt-4">
          <p className="font-body text-xs text-muted-foreground">Page {Math.min(page, pages)} of {pages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>Previous</Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>Next</Button>
          </div>
        </div>
        <p className="font-body text-[11px] text-muted-foreground mt-3">Hover a classification to see the order history behind it. The group filter counts orders; the label is the final classification.</p>
      </Panel>
    </div>
  );
};

export default BICustomersPage;
