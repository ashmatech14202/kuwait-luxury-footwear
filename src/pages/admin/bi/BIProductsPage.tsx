import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import ProductSearchInput from '@/components/ProductSearchInput';
import { useBIProductItems, useBIProducts, useBIThresholds, type BIProductRow } from '@/hooks/useBI';
import { classifyProduct, fmtPct, outcomeRates, resolveReason, type ProductStatus, PRODUCT_STATUS_LABEL } from '@/lib/bi/classify';
import { DEFAULT_THRESHOLDS } from '@/lib/bi/thresholds';
import { normalizeProductSearch } from '@/lib/product-search';
import { downloadCsv } from '@/lib/bi/csv';
import OrdersDrilldownDialog from '@/components/admin/bi/OrdersDrilldownDialog';
import { BIDateFilter, EmptyState, ErrorState, ExportButton, LoadingState, OUTCOME_COLOR, PageHeader, Panel, kwd, useBIRange } from '@/components/admin/bi/shared';
import type { DateRange } from '@/lib/bi/date-range';

export const STATUS_BADGE: Record<ProductStatus, string> = {
  scale: 'bg-green-100 text-green-700',
  good: 'bg-blue-100 text-blue-700',
  needs_improvement: 'bg-amber-100 text-amber-800',
  high_return_risk: 'bg-rose-100 text-rose-700',
  consider_pausing: 'bg-red-100 text-red-700',
  insufficient: 'bg-secondary text-muted-foreground',
};

export interface ProductView extends BIProductRow {
  resolved: number; successRate: number | null; returnRate: number | null; cancelRate: number | null;
  netRevenue: number; profit: number | null; status: ProductStatus; statusLabel: string; statusReason: string;
}

export const toProductView = (p: BIProductRow, thresholds = DEFAULT_THRESHOLDS): ProductView => {
  const rates = outcomeRates({ delivered: p.delivered_qty, returned: p.returned_qty, cancelled: p.cancelled_qty });
  const verdict = classifyProduct({ delivered: p.delivered_qty, returned: p.returned_qty, cancelled: p.cancelled_qty, topReturnReason: p.top_return_reason }, thresholds);
  const netRevenue = p.delivered_revenue - p.returned_after_delivery_value;
  // Profit only where a supplier price is saved: net revenue minus cost of the units that stayed delivered.
  const profit = p.unit_cost === null ? null : netRevenue - p.delivered_qty * p.unit_cost;
  return { ...p, ...rates, netRevenue, profit, status: verdict.status, statusLabel: verdict.label, statusReason: verdict.reason };
};

const SORTS: { key: string; label: string; value: (p: ProductView) => number }[] = [
  { key: 'ordered', label: 'Most ordered', value: p => p.ordered_qty },
  { key: 'delivered', label: 'Most delivered', value: p => p.delivered_qty },
  { key: 'returned', label: 'Most returned', value: p => p.returned_qty },
  { key: 'cancelled', label: 'Most cancelled', value: p => p.cancelled_qty },
  { key: 'revenue', label: 'Highest revenue', value: p => p.netRevenue },
  { key: 'profit', label: 'Most profitable', value: p => p.profit ?? -Infinity },
  { key: 'success_low', label: 'Lowest success rate', value: p => (p.successRate === null ? -Infinity : -p.successRate) },
];

const PAGE_SIZE = 25;

const ProductDetail = ({ product, range, rangeLabel, onClose }: { product: ProductView; range: DateRange; rangeLabel: string; onClose: () => void }) => {
  const { data: items = [], isLoading, error } = useBIProductItems(product.product_key, range);
  const [ordersOpen, setOrdersOpen] = useState<string | null>(null);

  const trend = useMemo(() => {
    const map = new Map<string, { month: string; delivered: number; returned: number; cancelled: number }>();
    for (const i of items) {
      const month = new Date(new Date(i.created_at).getTime() + 3 * 3_600_000).toISOString().slice(0, 7);
      const b = map.get(month) || { month, delivered: 0, returned: 0, cancelled: 0 };
      b.delivered += Number(i.delivered_qty); b.returned += Number(i.returned_qty); b.cancelled += Number(i.cancelled_qty);
      map.set(month, b);
    }
    return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [items]);

  const reasons = useMemo(() => {
    const tally = (outcome: string) => {
      const map = new Map<string, number>();
      for (const i of items.filter(x => x.outcome === outcome)) {
        const r = resolveReason(i);
        const label = r.fromOldNote && r.matched ? `${r.label} (old note)` : r.label;
        map.set(label, (map.get(label) || 0) + Number(i.quantity));
      }
      return [...map.entries()].sort((a, b) => b[1] - a[1]);
    };
    return { returned: tally('returned'), cancelled: tally('cancelled') };
  }, [items]);

  const variants = useMemo(() => {
    const map = new Map<string, { label: string; delivered: number; returned: number; cancelled: number; pending: number }>();
    for (const i of items) {
      const label = [i.size, i.color].filter(Boolean).join(' · ') || 'No variant';
      const b = map.get(label) || { label, delivered: 0, returned: 0, cancelled: 0, pending: 0 };
      b.delivered += Number(i.delivered_qty); b.returned += Number(i.returned_qty); b.cancelled += Number(i.cancelled_qty); b.pending += Number(i.pending_qty);
      map.set(label, b);
    }
    return [...map.values()].sort((a, b) => (b.delivered + b.returned + b.cancelled) - (a.delivered + a.returned + a.cancelled));
  }, [items]);

  const ordersFor = (outcome: string) => items.filter(i => outcome === 'all' || i.outcome === outcome).map(i => ({
    id: i.order_id, order_number: i.order_number, created_at: i.created_at, outcome: i.outcome, status: i.status, customer_name: i.customer_name,
    reason_key: i.reason_key, reason_label: i.reason_label, reason_group: i.reason_group, cancellation_note: i.cancellation_note,
    detail: `${[i.size, i.color].filter(Boolean).join(' · ') || 'No variant'} × ${i.quantity} @ ${kwd(Number(i.price))}`,
  }));

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading uppercase tracking-wider">{product.product_name}</DialogTitle>
          <DialogDescription>{rangeLabel} · {product.sku ? `SKU ${product.sku} · ` : ''}{product.category || 'No category'}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${STATUS_BADGE[product.status]}`}>{product.statusLabel}</span>
          <p className="font-body text-xs text-muted-foreground">{product.statusReason}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([['all', 'Ordered', product.ordered_qty], ['delivered', 'Delivered', product.delivered_qty], ['returned', 'Returned', product.returned_qty], ['cancelled', 'Cancelled', product.cancelled_qty]] as const).map(([key, label, value]) => (
            <button key={key} type="button" onClick={() => setOrdersOpen(key)} className="border border-border rounded-md p-3 text-left hover:border-primary/50">
              <p className="font-heading text-xl font-bold text-foreground">{value}</p>
              <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground">{label} units · view orders</p>
            </button>
          ))}
        </div>
        {isLoading ? <LoadingState /> : error ? <ErrorState error={error} /> : (
          <>
            <div>
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">Sales trend (units per month)</h3>
              {trend.length === 0 ? <EmptyState label="No orders in this period." /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--popover-foreground))' }} />
                    <Legend />
                    <Bar isAnimationActive={false} dataKey="delivered" name="Delivered" stackId="a" fill={OUTCOME_COLOR.delivered} />
                    <Bar isAnimationActive={false} dataKey="returned" name="Returned" stackId="a" fill={OUTCOME_COLOR.returned} />
                    <Bar isAnimationActive={false} dataKey="cancelled" name="Cancelled" stackId="a" fill={OUTCOME_COLOR.cancelled} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {([['Return reasons', reasons.returned], ['Cancellation reasons', reasons.cancelled]] as const).map(([title, list]) => (
                <div key={title}>
                  <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">{title}</h3>
                  {list.length === 0 ? <p className="font-body text-xs text-muted-foreground">None in this period.</p> : (
                    <ul className="font-body text-xs text-foreground space-y-1">
                      {list.map(([label, n]) => <li key={label} className="flex justify-between gap-3"><span>{label}</span><span className="font-semibold">{n} units</span></li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <div>
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">By size / colour</h3>
              <div className="overflow-x-auto w-0 min-w-full">
                <table className="w-full font-body text-xs">
                  <thead><tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-1.5 pr-3">Variant</th><th className="pr-3">Delivered</th><th className="pr-3">Returned</th><th className="pr-3">Cancelled</th><th className="pr-3">Pending</th><th>Success</th>
                  </tr></thead>
                  <tbody>
                    {variants.map(v => (
                      <tr key={v.label} className="border-b border-border/60">
                        <td className="py-1.5 pr-3 text-foreground">{v.label}</td><td className="pr-3">{v.delivered}</td><td className="pr-3">{v.returned}</td>
                        <td className="pr-3">{v.cancelled}</td><td className="pr-3">{v.pending}</td><td>{fmtPct(outcomeRates(v).successRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        <OrdersDrilldownDialog open={!!ordersOpen} onOpenChange={o => !o && setOrdersOpen(null)}
          title={`${product.product_name} — ${ordersOpen === 'all' ? 'all' : ordersOpen} orders`} orders={ordersOpen ? ordersFor(ordersOpen) : []} />
      </DialogContent>
    </Dialog>
  );
};

const BIProductsPage = () => {
  const state = useBIRange('all');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const category = params.get('cat') || 'all';
  const size = params.get('size') || '';
  const statusFilter = params.get('status') || 'all';
  const sortKey = params.get('sort') || 'ordered';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (patch: Record<string, string | null>) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (!('page' in patch)) next.delete('page');
    for (const [k, v] of Object.entries(patch)) { if (!v || v === 'all') next.delete(k); else next.set(k, v); }
    return next;
  }, { replace: true });

  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const { data: rows = [], isLoading, error, refetch } = useBIProducts(state.range, size);
  const [selected, setSelected] = useState<ProductView | null>(null);

  const views = useMemo(() => rows.map(r => toProductView(r, thresholds)), [rows, thresholds]);
  const categories = useMemo(() => [...new Set(views.map(v => v.category).filter(Boolean) as string[])].sort(), [views]);
  const sort = SORTS.find(s => s.key === sortKey) || SORTS[0];
  const filtered = useMemo(() => {
    const q = normalizeProductSearch(search);
    return views
      .filter(v => !q || normalizeProductSearch(`${v.product_name} ${v.sku || ''}`).includes(q))
      .filter(v => category === 'all' || v.category === category)
      .filter(v => statusFilter === 'all' || v.status === statusFilter)
      .sort((a, b) => sort.value(b) - sort.value(a) || a.product_key.localeCompare(b.product_key));
  }, [views, search, category, statusFilter, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const paged = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const rankings = useMemo(() => {
    const judged = views.filter(v => v.status !== 'insufficient');
    const top = (list: ProductView[], value: (p: ProductView) => number, n = 5) =>
      [...list].filter(p => value(p) > 0).sort((a, b) => value(b) - value(a)).slice(0, n);
    return [
      { title: 'Most Ordered', unit: 'units', list: top(views, p => p.ordered_qty), value: (p: ProductView) => p.ordered_qty },
      { title: 'Most Delivered', unit: 'units', list: top(views, p => p.delivered_qty), value: (p: ProductView) => p.delivered_qty },
      { title: 'Most Returned', unit: 'units', list: top(views, p => p.returned_qty), value: (p: ProductView) => p.returned_qty },
      { title: 'Most Cancelled', unit: 'units', list: top(views, p => p.cancelled_qty), value: (p: ProductView) => p.cancelled_qty },
      { title: 'Highest Revenue', unit: 'KWD', list: top(views, p => p.netRevenue), value: (p: ProductView) => +p.netRevenue.toFixed(3) },
      { title: 'Most Profitable', unit: 'KWD', list: top(views.filter(p => p.profit !== null), p => p.profit as number), value: (p: ProductView) => +(p.profit as number).toFixed(3) },
      { title: 'Lowest Performing', unit: '% success', list: [...judged].sort((a, b) => (a.successRate ?? 0) - (b.successRate ?? 0)).slice(0, 5), value: (p: ProductView) => +(p.successRate ?? 0).toFixed(1) },
    ];
  }, [views]);

  const exportRows = () => downloadCsv(`product-performance-${state.preset}`, filtered.map(v => ({
    product: v.product_name, sku: v.sku ?? '', category: v.category ?? '', ordered_units: v.ordered_qty, delivered_units: v.delivered_qty,
    returned_units: v.returned_qty, cancelled_units: v.cancelled_qty, pending_units: v.pending_qty, finished_units: v.resolved,
    success_rate_pct: v.successRate?.toFixed(1) ?? '', return_rate_pct: v.returnRate?.toFixed(1) ?? '', cancel_rate_pct: v.cancelRate?.toFixed(1) ?? '',
    delivered_revenue_kwd: v.delivered_revenue.toFixed(3), net_revenue_kwd: v.netRevenue.toFixed(3),
    profit_kwd: v.profit === null ? '' : v.profit.toFixed(3), status: v.statusLabel, why: v.statusReason,
  })));

  return (
    <div>
      <PageHeader title="Product Performance" subtitle="Units ordered, delivered, returned and cancelled for every product."
        actions={<ExportButton onClick={exportRows} disabled={filtered.length === 0} />} />
      <BIDateFilter state={state} />

      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-6">
            {rankings.map(r => (
              <Panel key={r.title} title={r.title} className="!p-4">
                {r.list.length === 0 ? <p className="font-body text-xs text-muted-foreground">{r.title === 'Lowest Performing' ? `No product has ${thresholds.minProductSample}+ finished units yet.` : r.title === 'Most Profitable' ? 'No delivered product has a supplier price saved.' : 'Nothing in this period.'}</p> : (
                  <ol className="space-y-1.5">
                    {r.list.map((p, i) => (
                      <li key={p.product_key}>
                        <button type="button" onClick={() => setSelected(p)} className="w-full flex items-center justify-between gap-2 text-left font-body text-xs hover:text-primary">
                          <span className="truncate text-foreground">{i + 1}. {p.product_name}</span>
                          <span className="font-semibold shrink-0">{r.value(p)} {r.unit}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            ))}
          </div>

          <Panel title="All products" hint={`${filtered.length} products · rates use finished units (delivered + returned + cancelled); pending units are left out`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-4">
              <ProductSearchInput products={views.map(v => ({ id: v.product_key, name: v.product_name, sku: v.sku }))} value={search}
                onValueChange={v => set({ q: v })} placeholder="Search product or SKU" />
              <Select value={category} onValueChange={v => set({ cat: v })}>
                <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
              <Input value={size} onChange={e => set({ size: e.target.value })} placeholder="Size / variant (e.g. 42)" aria-label="Size or variant" />
              <Select value={statusFilter} onValueChange={v => set({ status: v })}>
                <SelectTrigger aria-label="Performance status"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All statuses</SelectItem>{(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).map(s => <SelectItem key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={sort.key} onValueChange={v => set({ sort: v })}>
                <SelectTrigger aria-label="Sort"><SelectValue /></SelectTrigger>
                <SelectContent>{SORTS.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {paged.length === 0 ? <EmptyState label="No products match these filters." /> : (
              <div className="overflow-x-auto w-0 min-w-full">
                <table className="w-full font-body text-xs min-w-[1100px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border uppercase tracking-wider text-[10px]">
                      <th className="py-2 pr-3">Product</th><th className="pr-3">Category</th><th className="pr-3 text-right">Ordered</th><th className="pr-3 text-right">Delivered</th>
                      <th className="pr-3 text-right">Returned</th><th className="pr-3 text-right">Cancelled</th><th className="pr-3 text-right">Pending</th>
                      <th className="pr-3 text-right">Success</th><th className="pr-3 text-right">Return</th><th className="pr-3 text-right">Cancel</th>
                      <th className="pr-3 text-right">Delivered rev.</th><th className="pr-3 text-right">Net rev.</th><th className="pr-3 text-right">Profit</th><th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map(p => (
                      <tr key={p.product_key} className="border-b border-border/60 hover:bg-secondary/40 cursor-pointer" onClick={() => setSelected(p)}>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2 min-w-[200px]">
                            {p.image ? <img src={p.image} alt="" loading="lazy" className="w-10 h-10 rounded object-cover bg-secondary shrink-0" /> : <div className="w-10 h-10 rounded bg-secondary shrink-0" />}
                            <div className="min-w-0">
                              <button type="button" className="font-semibold text-foreground hover:text-primary text-left truncate block max-w-[220px]" onClick={e => { e.stopPropagation(); setSelected(p); }}>{p.product_name || 'Unnamed product'}</button>
                              <p className="text-muted-foreground">{p.sku ? `SKU ${p.sku}` : p.in_catalog ? 'No SKU' : 'No longer in catalog'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="pr-3 text-muted-foreground">{p.category || '—'}</td>
                        <td className="pr-3 text-right">{p.ordered_qty}</td><td className="pr-3 text-right text-green-700 font-semibold">{p.delivered_qty}</td>
                        <td className="pr-3 text-right text-rose-700">{p.returned_qty}</td><td className="pr-3 text-right text-red-700">{p.cancelled_qty}</td><td className="pr-3 text-right">{p.pending_qty}</td>
                        <td className="pr-3 text-right" title={`${p.delivered_qty} of ${p.resolved} finished units`}>{fmtPct(p.successRate)}<span className="text-muted-foreground"> /{p.resolved}</span></td>
                        <td className="pr-3 text-right">{fmtPct(p.returnRate)}</td><td className="pr-3 text-right">{fmtPct(p.cancelRate)}</td>
                        <td className="pr-3 text-right">{p.delivered_revenue.toFixed(3)}</td><td className="pr-3 text-right">{p.netRevenue.toFixed(3)}</td>
                        <td className="pr-3 text-right" title={p.profit === null ? 'No supplier price saved for this product' : `Net revenue − ${p.delivered_qty} × ${p.unit_cost} KWD supplier price`}>{p.profit === null ? '—' : p.profit.toFixed(3)}</td>
                        <td title={p.statusReason}><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${STATUS_BADGE[p.status]}`}>{p.statusLabel}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 mt-4">
              <p className="font-body text-xs text-muted-foreground">Page {current} of {pages}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => set({ page: String(current - 1) })}>Previous</Button>
                <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => set({ page: String(current + 1) })}>Next</Button>
              </div>
            </div>
            <p className="font-body text-[11px] text-muted-foreground mt-3">
              Revenue here is item price × units (delivery charges are not included). Net revenue subtracts units returned after delivery.
              Profit uses the supplier price saved on the product today and is blank where none is saved. “/N” after the success rate is the number of finished units it is based on.
            </p>
          </Panel>
        </>
      )}

      {selected && <ProductDetail product={selected} range={state.range} rangeLabel={state.label} onClose={() => setSelected(null)} />}
    </div>
  );
};

export default BIProductsPage;
