import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useBIThresholds, useOrderFacts, type OrderFact } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS } from '@/lib/bi/thresholds';
import { fmtPct, outcomeRates, resolveReason } from '@/lib/bi/classify';
import { detectArea } from '@/lib/kuwait-areas';
import { downloadCsv } from '@/lib/bi/csv';
import OrdersDrilldownDialog, { type DrilldownOrder } from '@/components/admin/bi/OrdersDrilldownDialog';
import { BIDateFilter, EmptyState, ErrorState, ExportButton, LoadingState, OUTCOME_COLOR, PageHeader, Panel, StatCard, useBIRange } from '@/components/admin/bi/shared';

const GROUP_LABEL: Record<string, string> = { customer: 'Customer-related', product: 'Product-related', delivery: 'Delivery-related', other: 'Other / not recorded' };
const tooltipStyle = { background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--popover-foreground))' };
const MIN_AREA_SAMPLE = 5;

interface Bucket { label: string; orders: OrderFact[] }
const groupBy = (orders: OrderFact[], key: (o: OrderFact) => string | null): Bucket[] => {
  const map = new Map<string, OrderFact[]>();
  for (const o of orders) { const k = key(o); if (!k) continue; map.set(k, [...(map.get(k) || []), o]); }
  return [...map.entries()].map(([label, list]) => ({ label, orders: list })).sort((a, b) => b.orders.length - a.orders.length);
};

const reasonLabel = (o: OrderFact) => {
  const r = resolveReason(o);
  return r.fromOldNote && r.matched ? `${r.label} *` : r.label;
};

const RateTable = ({ title, hint, rows, onOpen }: {
  title: string; hint: string; rows: { label: string; orders: OrderFact[] }[]; onOpen: (title: string, orders: OrderFact[]) => void;
}) => (
  <Panel title={title} hint={hint}>
    {rows.length === 0 ? <EmptyState label={`Nothing with at least ${MIN_AREA_SAMPLE} finished orders in this period.`} /> : (
      <div className="overflow-x-auto w-0 min-w-full max-h-96 overflow-y-auto">
        <table className="w-full font-body text-xs min-w-[460px]">
          <thead className="sticky top-0 bg-card">
            <tr className="text-left text-muted-foreground border-b border-border uppercase tracking-wider text-[10px]">
              <th className="py-2 pr-3">{title.split(' ')[0]}</th><th className="pr-3 text-right">Finished</th><th className="pr-3 text-right">Delivered</th>
              <th className="pr-3 text-right">Returned</th><th className="pr-3 text-right">Cancelled</th><th className="pr-3 text-right">Success</th><th className="text-right">Return rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const c = { delivered: r.orders.filter(o => o.outcome === 'delivered').length, returned: r.orders.filter(o => o.outcome === 'returned').length, cancelled: r.orders.filter(o => o.outcome === 'cancelled').length };
              const rates = outcomeRates(c);
              return (
                <tr key={r.label} className="border-b border-border/60 hover:bg-secondary/40 cursor-pointer" onClick={() => onOpen(`${r.label} — returned & cancelled`, r.orders.filter(o => o.outcome !== 'delivered'))}>
                  <td className="py-2 pr-3 font-semibold text-foreground">{r.label}</td><td className="pr-3 text-right">{rates.resolved}</td>
                  <td className="pr-3 text-right text-green-700">{c.delivered}</td><td className="pr-3 text-right text-rose-700">{c.returned}</td><td className="pr-3 text-right text-red-700">{c.cancelled}</td>
                  <td className="pr-3 text-right">{fmtPct(rates.successRate)}</td><td className="text-right font-semibold">{fmtPct(rates.returnRate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
  </Panel>
);

const BIReturnsPage = () => {
  const state = useBIRange('90d');
  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();
  const { data: orders = [], isLoading, error, refetch } = useOrderFacts({ range: state.range, outcomes: ['delivered', 'returned', 'cancelled'], withItems: true });
  const [drill, setDrill] = useState<{ title: string; orders: DrilldownOrder[] } | null>(null);
  const open = (title: string, list: DrilldownOrder[]) => setDrill({ title, orders: list });

  const model = useMemo(() => {
    const returned = orders.filter(o => o.outcome === 'returned');
    const cancelled = orders.filter(o => o.outcome === 'cancelled');
    const failed = [...returned, ...cancelled];
    const withArea = orders.map(o => ({ o, ...detectArea(o.shipping_address || '') }));
    const areaRows = (key: (x: typeof withArea[number]) => string) => {
      const map = new Map<string, OrderFact[]>();
      for (const x of withArea) { const k = key(x); map.set(k, [...(map.get(k) || []), x.o]); }
      return [...map.entries()].map(([label, list]) => ({ label, orders: list }))
        .filter(r => r.orders.length >= MIN_AREA_SAMPLE)
        .sort((a, b) => (outcomeRates({ delivered: b.orders.filter(o => o.outcome === 'delivered').length, returned: b.orders.filter(o => o.outcome === 'returned').length, cancelled: b.orders.filter(o => o.outcome === 'cancelled').length }).returnRate ?? 0)
          - (outcomeRates({ delivered: a.orders.filter(o => o.outcome === 'delivered').length, returned: a.orders.filter(o => o.outcome === 'returned').length, cancelled: a.orders.filter(o => o.outcome === 'cancelled').length }).returnRate ?? 0));
    };

    // Products with repeated quality complaints: product-related reasons, counted per product.
    const quality = new Map<string, { label: string; orders: DrilldownOrder[] }>();
    for (const o of failed) {
      const r = resolveReason(o);
      if (r.group !== 'product') continue;
      for (const i of (Array.isArray(o.items) ? o.items : [])) {
        const key = i.productId || i.productName;
        if (!key) continue;
        const b = quality.get(key) || { label: i.productName || 'Unnamed product', orders: [] };
        b.orders.push({ ...o, detail: `${r.label}${i.size ? ` · size ${i.size}` : ''}` });
        quality.set(key, b);
      }
    }
    const refusals = groupBy(failed.filter(o => resolveReason(o).key === 'customer_refused_delivery' && o.phone_norm), o => o.phone_norm)
      .filter(b => b.orders.length >= 2)
      .map(b => ({ label: `${b.orders[0].customer_name || 'No name'} · ${b.orders[0].customer_phone}`, orders: b.orders }));

    const trendMap = new Map<string, { period: string; delivered: number; returned: number; cancelled: number }>();
    const weekly = orders.length > 0 && (new Date(orders[0].created_at).getTime() - new Date(orders[orders.length - 1].created_at).getTime()) / 86_400_000 <= 120;
    for (const o of orders) {
      const local = new Date(new Date(o.created_at).getTime() + 3 * 3_600_000);
      let period = local.toISOString().slice(0, 7);
      if (weekly) { local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7)); period = local.toISOString().slice(0, 10); }
      const b = trendMap.get(period) || { period, delivered: 0, returned: 0, cancelled: 0 };
      b[o.outcome as 'delivered' | 'returned' | 'cancelled'] += 1;
      trendMap.set(period, b);
    }
    const trend = [...trendMap.values()].sort((a, b) => a.period.localeCompare(b.period)).map(b => {
      const r = outcomeRates(b);
      return { ...b, returnRate: r.returnRate === null ? null : +r.returnRate.toFixed(1), cancelRate: r.cancelRate === null ? null : +r.cancelRate.toFixed(1) };
    });

    return {
      returned, cancelled, failed,
      returnReasons: groupBy(returned, reasonLabel), cancelReasons: groupBy(cancelled, reasonLabel),
      groups: groupBy(failed, o => GROUP_LABEL[resolveReason(o).group]),
      quality: [...quality.values()].filter(q => q.orders.length >= 2).sort((a, b) => b.orders.length - a.orders.length),
      refusals, areas: areaRows(x => x.area), governorates: areaRows(x => x.governorate),
      drivers: groupBy(orders.filter(o => o.driver), o => o.driver).filter(b => b.orders.length >= MIN_AREA_SAMPLE),
      trend, weekly, fromOldNotes: failed.filter(o => !o.reason_key).length,
    };
  }, [orders]);

  const exportReasons = () => downloadCsv(`return-cancel-reasons-${state.preset}`, model.failed.map(o => {
    const r = resolveReason(o);
    return {
      order_number: o.order_number, date: o.created_at, result: o.outcome, reason: r.label, reason_group: r.group, reason_source: r.fromOldNote ? 'old note' : 'recorded',
      note: o.reason_notes || o.cancellation_note || '', refund_kwd: o.refund_amount, customer: o.customer_name ?? '', phone: o.customer_phone ?? '',
      area: detectArea(o.shipping_address || '').area, driver: o.driver ?? '', total_kwd: o.total,
    };
  }));
  const exportOrders = (outcome: string) => downloadCsv(`${outcome}-orders-${state.preset}`, orders.filter(o => o.outcome === outcome).map(o => ({
    order_number: o.order_number, date: o.created_at, status: o.status, total_kwd: o.total, customer: o.customer_name ?? '', phone: o.customer_phone ?? '',
    address: o.shipping_address ?? '', area: detectArea(o.shipping_address || '').area, driver: o.driver ?? '',
    products: (Array.isArray(o.items) ? o.items : []).map((i: any) => `${i.productName} ${i.size || ''} x${i.quantity}`).join(' | '),
    reason: outcome === 'delivered' ? '' : resolveReason(o).label, note: o.reason_notes || o.cancellation_note || '',
  })));

  const ReasonChart = ({ title, buckets, color }: { title: string; buckets: Bucket[]; color: string }) => (
    <Panel title={title} hint="Click a row to see the orders">
      {buckets.length === 0 ? <EmptyState label="None in this period." /> : (
        <ul className="space-y-1.5">
          {buckets.map(b => (
            <li key={b.label}>
              <button type="button" onClick={() => open(`${title}: ${b.label}`, b.orders)} className="w-full text-left group">
                <div className="flex justify-between gap-3 font-body text-xs"><span className="text-foreground group-hover:text-primary">{b.label}</span><span className="font-semibold">{b.orders.length}</span></div>
                <div className="h-1.5 bg-secondary rounded-full mt-1"><div className="h-1.5 rounded-full" style={{ width: `${(b.orders.length / buckets[0].orders.length) * 100}%`, background: color }} /></div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );

  return (
    <div>
      <PageHeader title="Return & Cancellation Analysis" subtitle="Why orders fail, where, and for which products and customers."
        actions={<>
          <ExportButton onClick={exportReasons} label="Reasons" disabled={model.failed.length === 0} />
          <ExportButton onClick={() => exportOrders('returned')} label="Returned" disabled={model.returned.length === 0} />
          <ExportButton onClick={() => exportOrders('cancelled')} label="Cancelled" disabled={model.cancelled.length === 0} />
          <ExportButton onClick={() => exportOrders('delivered')} label="Delivered" disabled={orders.length === 0} />
        </>} />
      <BIDateFilter state={state} />

      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <StatCard label="Returned orders" value={model.returned.length} tone="bad" onClick={() => open('Returned orders', model.returned)} />
            <StatCard label="Cancelled orders" value={model.cancelled.length} tone="bad" onClick={() => open('Cancelled orders', model.cancelled)} />
            {model.groups.slice(0, 2).map(g => <StatCard key={g.label} label={g.label} value={g.orders.length} sub="returned + cancelled" onClick={() => open(g.label, g.orders)} />)}
          </div>
          {model.fromOldNotes > 0 && (
            <p className="font-body text-xs text-muted-foreground mb-4">
              * {model.fromOldNotes} of {model.failed.length} orders were closed before reasons were required, so their reason is matched from the old note by keyword (marked *), or shown as “Other (old note)” / “No reason recorded” when no match is safe.
            </p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
            <ReasonChart title="Return reasons" buckets={model.returnReasons} color={OUTCOME_COLOR.returned} />
            <ReasonChart title="Cancellation reasons" buckets={model.cancelReasons} color={OUTCOME_COLOR.cancelled} />
            <ReasonChart title="Type of problem" buckets={model.groups} color="hsl(var(--primary))" />
          </div>

          <Panel title="Trend over time" hint={`Orders per ${model.weekly ? 'week' : 'month'} and the share that failed`} className="mb-4">
            {model.trend.length === 0 ? <EmptyState label="No finished orders in this period." /> : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={model.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="period" stroke="hsl(var(--muted-foreground))" fontSize={11} /><YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} /><Legend />
                    <Bar isAnimationActive={false} dataKey="returned" name="Returned" stackId="a" fill={OUTCOME_COLOR.returned} />
                    <Bar isAnimationActive={false} dataKey="cancelled" name="Cancelled" stackId="a" fill={OUTCOME_COLOR.cancelled} />
                  </BarChart>
                </ResponsiveContainer>
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={model.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="period" stroke="hsl(var(--muted-foreground))" fontSize={11} /><YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} /><Legend />
                    <Line isAnimationActive={false} type="monotone" dataKey="returnRate" name="Return %" stroke={OUTCOME_COLOR.returned} strokeWidth={2} dot={false} connectNulls />
                    <Line isAnimationActive={false} type="monotone" dataKey="cancelRate" name="Cancel %" stroke={OUTCOME_COLOR.cancelled} strokeWidth={2} dot={false} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <Panel title="Products with repeated product complaints" hint="2+ returns or cancellations for quality, damage, wrong item or size">
              {model.quality.length === 0 ? <EmptyState label="No product has repeated complaints in this period." /> : (
                <ul className="divide-y divide-border max-h-80 overflow-y-auto">
                  {model.quality.map((q, qi) => (
                    <li key={`${q.label}-${qi}`}>
                      <button type="button" onClick={() => open(`${q.label} — product complaints`, q.orders)} className="w-full flex justify-between gap-3 py-2 font-body text-xs text-left hover:text-primary">
                        <span className="text-foreground truncate">{q.label}</span><span className="font-semibold shrink-0">{q.orders.length} orders</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Customers with repeated delivery refusals" hint="2+ orders refused at delivery in this period">
              {model.refusals.length === 0 ? <EmptyState label="No customer refused delivery twice in this period." /> : (
                <ul className="divide-y divide-border max-h-80 overflow-y-auto">
                  {model.refusals.map(r => (
                    <li key={r.label}>
                      <button type="button" onClick={() => open(`${r.label} — refused deliveries`, r.orders)} className="w-full flex justify-between gap-3 py-2 font-body text-xs text-left hover:text-primary">
                        <span className="text-foreground truncate">{r.label}</span><span className="font-semibold shrink-0">{r.orders.length} refusals</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
            <RateTable title="Area performance" hint={`Areas read from the delivery address · ${MIN_AREA_SAMPLE}+ finished orders · highest return rate first`} rows={model.areas} onOpen={open} />
            <RateTable title="Governorate performance" hint="“Unknown” = the address did not name a known area" rows={model.governorates} onOpen={open} />
          </div>
          <RateTable title="Driver performance" hint={`Orders with a driver assigned · ${MIN_AREA_SAMPLE}+ finished orders`} rows={model.drivers} onOpen={open} />
          <p className="font-body text-[11px] text-muted-foreground mt-3">
            Rates use finished orders only (delivered + returned + cancelled). Customer segments use the limits in BI Settings (frequent returns: {thresholds.frequentReturnCount}+ orders).
          </p>
        </>
      )}

      <OrdersDrilldownDialog open={!!drill} onOpenChange={o => !o && setDrill(null)} title={drill?.title || ''} description={state.label} orders={drill?.orders} />
    </div>
  );
};

export default BIReturnsPage;
