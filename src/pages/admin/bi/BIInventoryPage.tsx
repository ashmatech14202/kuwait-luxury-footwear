import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductSearchInput from '@/components/ProductSearchInput';
import { Button } from '@/components/ui/button';
import { useBIInventory, useBIThresholds } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS } from '@/lib/bi/thresholds';
import { STOCK_TAG_LABEL, classifyStock, type StockTag } from '@/lib/bi/classify';
import { normalizeProductSearch } from '@/lib/product-search';
import { downloadCsv } from '@/lib/bi/csv';
import { EmptyState, ErrorState, ExportButton, LoadingState, PageHeader, Panel, fmtDate } from '@/components/admin/bi/shared';

const TAG_BADGE: Record<StockTag, string> = {
  fast: 'bg-green-100 text-green-700', slow: 'bg-amber-100 text-amber-800', no_recent_sales: 'bg-secondary text-muted-foreground',
  low_stock: 'bg-red-100 text-red-700', excess: 'bg-purple-100 text-purple-700', restock: 'bg-blue-100 text-blue-700',
};
const TABS: StockTag[] = ['fast', 'low_stock', 'restock', 'slow', 'no_recent_sales', 'excess'];
const PAGE_SIZE = 30;

const BIInventoryPage = () => {
  const [params, setParams] = useSearchParams();
  const tag = (params.get('tag') || 'all') as StockTag | 'all';
  const search = params.get('q') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (patch: Record<string, string | null>) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (!('page' in patch)) next.delete('page');
    for (const [k, v] of Object.entries(patch)) { if (!v || v === 'all') next.delete(k); else next.set(k, v); }
    return next;
  }, { replace: true });

  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const { data: rows = [], isLoading, error, refetch } = useBIInventory();
  const views = useMemo(() => rows.filter(r => r.is_active).map(r => ({
    ...r, verdict: classifyStock({ stock: r.stock, delivered30d: r.delivered_30d, delivered90d: r.delivered_90d, lastDeliveredAt: r.last_delivered_at }, thresholds),
  })), [rows, thresholds]);
  const counts = useMemo(() => Object.fromEntries(TABS.map(t => [t, views.filter(v => v.verdict.tags.includes(t)).length])), [views]);
  const filtered = useMemo(() => {
    const q = normalizeProductSearch(search);
    return views
      .filter(v => tag === 'all' || v.verdict.tags.includes(tag))
      .filter(v => !q || normalizeProductSearch(`${v.product_name} ${v.sku || ''}`).includes(q))
      .sort((a, b) => b.delivered_30d - a.delivered_30d || b.stock - a.stock || a.product_name.localeCompare(b.product_name));
  }, [views, tag, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  const exportRows = () => downloadCsv('inventory-performance', filtered.map(v => ({
    product: v.product_name, sku: v.sku ?? '', category: v.category ?? '', stock: v.stock, delivered_30d: v.delivered_30d, delivered_90d: v.delivered_90d,
    open_order_units: v.open_qty, last_delivered_sale: v.last_delivered_at ?? '', days_of_stock: v.verdict.daysCover === null ? '' : Math.round(v.verdict.daysCover),
    suggested_restock_units: v.verdict.suggestedRestock, tags: v.verdict.tags.map(t => STOCK_TAG_LABEL[t]).join(' | '), why: v.verdict.reason,
  })));

  return (
    <div>
      <PageHeader title="Demand & Inventory" subtitle="Active products, using delivered sales from the last 30 and 90 days and today’s stock."
        actions={<ExportButton onClick={exportRows} disabled={filtered.length === 0} />} />

      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            <button type="button" onClick={() => set({ tag: null })} aria-pressed={tag === 'all'}
              className={`px-3 py-1.5 text-xs font-body rounded-md ${tag === 'all' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>All active ({views.length})</button>
            {TABS.map(t => (
              <button key={t} type="button" onClick={() => set({ tag: t })} aria-pressed={tag === t}
                className={`px-3 py-1.5 text-xs font-body rounded-md ${tag === t ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>
                {STOCK_TAG_LABEL[t]} ({counts[t]})
              </button>
            ))}
          </div>
          <Panel>
            <div className="max-w-sm mb-4">
              <ProductSearchInput products={views.map(v => ({ id: v.product_id, name: v.product_name, sku: v.sku }))} value={search} onValueChange={v => set({ q: v })} placeholder="Search product or SKU" />
            </div>
            {filtered.length === 0 ? <EmptyState label="No products match." /> : (
              <div className="overflow-x-auto w-0 min-w-full">
                <table className="w-full font-body text-xs min-w-[820px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border uppercase tracking-wider text-[10px]">
                      <th className="py-2 pr-3">Product</th><th className="pr-3 text-right">Stock</th><th className="pr-3 text-right">Delivered 30d</th><th className="pr-3 text-right">Delivered 90d</th>
                      <th className="pr-3 text-right">In open orders</th><th className="pr-3">Last delivered sale</th><th className="pr-3 text-right">Stock lasts</th><th className="pr-3 text-right">Restock</th><th>Insight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(v => (
                      <tr key={v.product_id} className="border-b border-border/60" title={v.verdict.reason}>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2 min-w-[200px]">
                            {v.image ? <img src={v.image} alt="" loading="lazy" className="w-10 h-10 rounded object-cover bg-secondary shrink-0" /> : <div className="w-10 h-10 rounded bg-secondary shrink-0" />}
                            <div className="min-w-0"><p className="font-semibold text-foreground truncate max-w-[220px]">{v.product_name}</p><p className="text-muted-foreground">{v.sku ? `SKU ${v.sku}` : v.category || ''}</p></div>
                          </div>
                        </td>
                        <td className="pr-3 text-right font-semibold">{v.stock}</td><td className="pr-3 text-right">{v.delivered_30d}</td><td className="pr-3 text-right">{v.delivered_90d}</td>
                        <td className="pr-3 text-right">{v.open_qty}</td><td className="pr-3">{fmtDate(v.last_delivered_at)}</td>
                        <td className="pr-3 text-right">{v.verdict.daysCover === null ? '—' : `${Math.round(v.verdict.daysCover)} days`}</td>
                        <td className="pr-3 text-right font-semibold">{v.verdict.suggestedRestock > 0 ? `+${v.verdict.suggestedRestock}` : '—'}</td>
                        <td><div className="flex flex-wrap gap-1">{v.verdict.tags.length === 0 ? <span className="text-muted-foreground">Steady</span> : v.verdict.tags.map(t => <span key={t} className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${TAG_BADGE[t]}`}>{STOCK_TAG_LABEL[t]}</span>)}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 mt-4">
              <p className="font-body text-xs text-muted-foreground">Page {current} of {pages} · {filtered.length} products</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => set({ page: String(current - 1) })}>Previous</Button>
                <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => set({ page: String(current + 1) })}>Next</Button>
              </div>
            </div>
            <p className="font-body text-[11px] text-muted-foreground mt-3">
              “Stock lasts” = stock ÷ (units delivered in 30 days ÷ 30). Restock suggests enough units for the next 30 days at that speed. Stock is the total of all sizes where a product has sizes.
              Nothing is ordered or changed automatically.
            </p>
          </Panel>
        </>
      )}
    </div>
  );
};

export default BIInventoryPage;
