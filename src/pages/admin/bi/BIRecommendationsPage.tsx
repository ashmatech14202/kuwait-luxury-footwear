import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useBIProducts, useBIThresholds } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS } from '@/lib/bi/thresholds';
import { PRODUCT_STATUS_LABEL, fmtPct, type ProductStatus } from '@/lib/bi/classify';
import { downloadCsv } from '@/lib/bi/csv';
import { BIDateFilter, EmptyState, ErrorState, ExportButton, LoadingState, PageHeader, Panel, useBIRange } from '@/components/admin/bi/shared';
import { STATUS_BADGE, toProductView } from './BIProductsPage';

const ORDER: ProductStatus[] = ['scale', 'good', 'needs_improvement', 'high_return_risk', 'consider_pausing', 'insufficient'];
const ADVICE: Record<ProductStatus, string> = {
  scale: 'Selling and delivering well — a good candidate for more stock and more ad budget.',
  good: 'Performing well. Keep selling as now.',
  needs_improvement: 'Too many units fail. Check photos, sizing notes and how orders are confirmed.',
  high_return_risk: 'Many units come back. Find out why before promoting it further.',
  consider_pausing: 'Most units fail. Investigate before selling more.',
  insufficient: 'Not enough finished units to judge fairly yet.',
};

const BIRecommendationsPage = () => {
  const state = useBIRange('all');
  const [params, setParams] = useSearchParams();
  const only = (params.get('status') || 'all') as ProductStatus | 'all';
  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const { data: rows = [], isLoading, error, refetch } = useBIProducts(state.range);
  const views = useMemo(() => rows.map(r => toProductView(r, thresholds)), [rows, thresholds]);
  const groups = useMemo(() => ORDER.map(status => ({
    status, list: views.filter(v => v.status === status).sort((a, b) => b.resolved - a.resolved),
  })), [views]);
  const setOnly = (status: string) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (status === 'all') next.delete('status'); else next.set('status', status);
    return next;
  }, { replace: true });

  const exportRows = () => downloadCsv(`product-recommendations-${state.preset}`, views.map(v => ({
    product: v.product_name, sku: v.sku ?? '', recommendation: v.statusLabel, why: v.statusReason, finished_units: v.resolved,
    delivered: v.delivered_qty, returned: v.returned_qty, cancelled: v.cancelled_qty, main_return_reason: v.top_return_reason ?? '',
  })));

  return (
    <div>
      <PageHeader title="Product Recommendations" subtitle="Suggestions based on what actually happened to each product’s orders."
        actions={<ExportButton onClick={exportRows} disabled={views.length === 0} />} />
      <BIDateFilter state={state} />

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card p-4 mb-6">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="font-body text-xs text-muted-foreground">
          These are suggestions only — <span className="text-foreground font-semibold">no product is switched off, repriced or blocked automatically</span>.
          A product needs at least <span className="text-foreground font-semibold">{thresholds.minProductSample} finished units</span> before it is judged.
          Limits: Scale ≥ {thresholds.scaleSuccessRate}% success · Good ≥ {thresholds.goodSuccessRate}% · High return risk ≥ {thresholds.highReturnRate}% returns · Consider pausing &lt; {thresholds.pauseSuccessRate}% success.{' '}
          <Link to="/admin/bi/settings" className="text-primary hover:underline">Change limits</Link>
        </p>
      </div>

      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : (
        <>
          <div className="flex flex-wrap gap-2 mb-6">
            <button type="button" onClick={() => setOnly('all')} aria-pressed={only === 'all'}
              className={`px-3 py-1.5 text-xs font-body rounded-md ${only === 'all' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>All ({views.length})</button>
            {groups.map(g => (
              <button key={g.status} type="button" onClick={() => setOnly(g.status)} aria-pressed={only === g.status}
                className={`px-3 py-1.5 text-xs font-body rounded-md ${only === g.status ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>
                {PRODUCT_STATUS_LABEL[g.status]} ({g.list.length})
              </button>
            ))}
          </div>
          {views.length === 0 ? <EmptyState label="No orders in this period." /> : (
            <div className="space-y-4">
              {groups.filter(g => (only === 'all' || only === g.status) && g.list.length > 0).map(g => (
                <Panel key={g.status} title={`${PRODUCT_STATUS_LABEL[g.status]} (${g.list.length})`} hint={ADVICE[g.status]}>
                  <ul className="divide-y divide-border">
                    {g.list.slice(0, only === g.status ? 500 : 8).map(p => (
                      <li key={p.product_key} className="py-3 flex items-start gap-3">
                        {p.image ? <img src={p.image} alt="" loading="lazy" className="w-12 h-12 rounded object-cover bg-secondary shrink-0" /> : <div className="w-12 h-12 rounded bg-secondary shrink-0" />}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={`/admin/bi/products?q=${encodeURIComponent(p.product_name)}`} className="font-body text-sm font-semibold text-foreground hover:text-primary">{p.product_name || 'Unnamed product'}</Link>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_BADGE[p.status]}`}>{p.statusLabel}</span>
                          </div>
                          <p className="font-body text-xs text-muted-foreground mt-0.5">
                            Delivered: {p.delivered_qty} units · Returned: {p.returned_qty} · Cancelled: {p.cancelled_qty} · Pending: {p.pending_qty} · Success {fmtPct(p.successRate)}
                          </p>
                          <p className="font-body text-xs text-foreground mt-0.5">{p.statusReason}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {only !== g.status && g.list.length > 8 && (
                    <button type="button" onClick={() => setOnly(g.status)} className="font-body text-xs font-semibold text-primary hover:underline mt-2">Show all {g.list.length}</button>
                  )}
                </Panel>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default BIRecommendationsPage;
