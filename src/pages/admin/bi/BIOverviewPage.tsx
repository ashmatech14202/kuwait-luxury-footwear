import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchOrderFacts, useBIOverview, type BIDaily, type BIOverview } from '@/hooks/useBI';
import { fmtPct, outcomeRates } from '@/lib/bi/classify';
import { percentChange } from '@/lib/bi/date-range';
import OrdersDrilldownDialog from '@/components/admin/bi/OrdersDrilldownDialog';
import { BIDateFilter, ErrorState, LoadingState, OUTCOME_COLOR, PageHeader, Panel, StatCard, kwd, useBIRange } from '@/components/admin/bi/shared';

type Drill = { title: string; outcomes?: string[]; refundedOnly?: boolean } | null;

/** Groups days into weeks or months so a long period still reads as a chart. */
const bucketDaily = (daily: BIDaily[]) => {
  const size = daily.length > 180 ? 'month' : daily.length > 45 ? 'week' : 'day';
  const map = new Map<string, BIDaily>();
  for (const d of daily) {
    let key = d.day;
    if (size === 'month') key = d.day.slice(0, 7);
    else if (size === 'week') {
      const date = new Date(`${d.day}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      key = date.toISOString().slice(0, 10);
    }
    const b = map.get(key) || { day: key, orders: 0, delivered: 0, returned: 0, cancelled: 0, pending: 0, revenue: 0 };
    b.orders += Number(d.orders); b.delivered += Number(d.delivered); b.returned += Number(d.returned);
    b.cancelled += Number(d.cancelled); b.pending += Number(d.pending); b.revenue += Number(d.revenue);
    map.set(key, b);
  }
  const rows = [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).map(b => {
    const r = outcomeRates(b);
    return { ...b, revenue: +b.revenue.toFixed(3), successRate: r.successRate === null ? null : +r.successRate.toFixed(1), returnRate: r.returnRate === null ? null : +r.returnRate.toFixed(1), cancelRate: r.cancelRate === null ? null : +r.cancelRate.toFixed(1) };
  });
  return { rows, size };
};

const BIOverviewPage = () => {
  const state = useBIRange('30d');
  const { data, isLoading, error, refetch } = useBIOverview(state.range);
  const comparing = state.compare && !!state.previous;
  const { data: prev } = useBIOverview(state.previous, comparing);
  const [drill, setDrill] = useState<Drill>(null);

  const drillQuery = useQuery({
    queryKey: ['bi', 'overview-drill', state.range.from, state.range.to, drill?.outcomes?.join(',') ?? '', !!drill?.refundedOnly],
    enabled: !!drill,
    queryFn: () => fetchOrderFacts({ range: state.range, outcomes: drill?.outcomes, refundedOnly: drill?.refundedOnly }),
  });

  const rates = data ? outcomeRates(data) : null;
  const prevRates = prev ? outcomeRates(prev) : null;
  const delta = (pick: (o: BIOverview) => number) => (comparing && data && prev ? percentChange(pick(data), pick(prev)) : undefined);
  const rateDelta = (cur: number | null | undefined, old: number | null | undefined) =>
    (comparing && prevRates ? (cur === null || cur === undefined || old === null || old === undefined ? null : percentChange(cur, old)) : undefined);
  const chart = useMemo(() => bucketDaily(data?.daily || []), [data]);

  return (
    <div>
      <PageHeader title="Analytics Overview" subtitle="Live numbers from your orders — nothing here is estimated." />
      <BIDateFilter state={state} showCompare />

      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={() => refetch()} /> : data && rates && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
            <StatCard label="Total Orders" value={data.total_orders} delta={delta(o => o.total_orders)} onClick={() => setDrill({ title: 'All orders' })} />
            <StatCard label="Delivered" value={data.delivered} tone="good" delta={delta(o => o.delivered)} onClick={() => setDrill({ title: 'Delivered orders', outcomes: ['delivered'] })} />
            <StatCard label="Returned" value={data.returned} tone="bad" delta={delta(o => o.returned)} invertDelta onClick={() => setDrill({ title: 'Returned orders', outcomes: ['returned'] })} />
            <StatCard label="Cancelled" value={data.cancelled} tone="bad" delta={delta(o => o.cancelled)} invertDelta onClick={() => setDrill({ title: 'Cancelled orders', outcomes: ['cancelled'] })} />
            <StatCard label="Pending" value={data.pending} tone="warn" sub="Outcome not known yet" onClick={() => setDrill({ title: 'Pending orders', outcomes: ['pending'] })} />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
            <StatCard label="Delivery Success Rate" value={fmtPct(rates.successRate)} tone="good" sub={`${data.delivered} of ${rates.resolved} finished orders`} delta={rateDelta(rates.successRate, prevRates?.successRate)} />
            <StatCard label="Return Rate" value={fmtPct(rates.returnRate)} tone="bad" sub={`${data.returned} of ${rates.resolved} finished orders`} delta={rateDelta(rates.returnRate, prevRates?.returnRate)} invertDelta />
            <StatCard label="Cancellation Rate" value={fmtPct(rates.cancelRate)} tone="bad" sub={`${data.cancelled} of ${rates.resolved} finished orders`} delta={rateDelta(rates.cancelRate, prevRates?.cancelRate)} invertDelta />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
            <StatCard label="Revenue (Delivered)" value={kwd(data.delivered_revenue)} sub={`${data.delivered} delivered orders`} delta={delta(o => Number(o.delivered_revenue))} />
            <StatCard label="Total Refunds" value={kwd(data.refund_total)} sub={data.refund_orders > 0 ? `${data.refund_orders} orders with a recorded refund` : 'No refunds recorded in this period'}
              onClick={data.refund_orders > 0 ? () => setDrill({ title: 'Orders with a refund', refundedOnly: true }) : undefined} />
            <StatCard label="Return & Cancel Costs" value="Not recorded" sub="Delivery cost of failed orders is not stored, so no figure is shown." />
            <Link to="/admin/bi/customers?sort=orders&seg=repeat" className="block">
              <StatCard label="Repeat Customers" value={data.repeat_customers} sub={`of ${data.customers} customers who ordered — 2+ delivered orders so far`} delta={delta(o => o.repeat_customers)} />
            </Link>
            <Link to="/admin/bi/customers?sort=returned&seg=multi_returns" className="block">
              <StatCard label="Customers with Multiple Returns" value={data.multi_return_customers} tone="bad" sub="2+ returned orders in this period" />
            </Link>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
            <Panel title="Orders by result" hint={`Per ${chart.size}, by the date the order was placed`}>
              {chart.rows.length === 0 ? <p className="py-10 text-center font-body text-sm text-muted-foreground">No orders in this period.</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chart.rows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--popover-foreground))' }} />
                    <Legend />
                    <Bar isAnimationActive={false} dataKey="delivered" name="Delivered" stackId="a" fill={OUTCOME_COLOR.delivered} />
                    <Bar isAnimationActive={false} dataKey="returned" name="Returned" stackId="a" fill={OUTCOME_COLOR.returned} />
                    <Bar isAnimationActive={false} dataKey="cancelled" name="Cancelled" stackId="a" fill={OUTCOME_COLOR.cancelled} />
                    <Bar isAnimationActive={false} dataKey="pending" name="Pending" stackId="a" fill={OUTCOME_COLOR.pending} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>
            <Panel title="Delivered revenue" hint="KWD, delivered orders only">
              {chart.rows.length === 0 ? <p className="py-10 text-center font-body text-sm text-muted-foreground">No orders in this period.</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chart.rows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--popover-foreground))' }} />
                    <Bar isAnimationActive={false} dataKey="revenue" name="Revenue (KWD)" fill="hsl(var(--primary))" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>
          </div>
          <Panel title="Success, return and cancellation rates" hint="Share of finished orders in each bar of the chart above" className="mb-4">
            {chart.rows.length === 0 ? <p className="py-10 text-center font-body text-sm text-muted-foreground">No orders in this period.</p> : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={chart.rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} unit="%" domain={[0, 100]} />
                  <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--popover-foreground))' }} />
                  <Legend />
                  <Line isAnimationActive={false} type="monotone" dataKey="successRate" name="Success %" stroke={OUTCOME_COLOR.delivered} connectNulls dot={false} strokeWidth={2} />
                  <Line isAnimationActive={false} type="monotone" dataKey="returnRate" name="Return %" stroke={OUTCOME_COLOR.returned} connectNulls dot={false} strokeWidth={2} />
                  <Line isAnimationActive={false} type="monotone" dataKey="cancelRate" name="Cancel %" stroke={OUTCOME_COLOR.cancelled} connectNulls dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Panel>

          <Panel title="How these numbers are calculated">
            <ul className="font-body text-xs text-muted-foreground space-y-1 list-disc pl-4">
              <li><span className="text-foreground font-semibold">Delivered</span>: status is Delivered. <span className="text-foreground font-semibold">Returned</span>: Undelivered, or Cancelled after the products went out (marked “products returned” or recorded as returned/refused). <span className="text-foreground font-semibold">Cancelled</span>: cancelled before the products left. <span className="text-foreground font-semibold">Pending</span>: pending, confirmed, shipped or no response.</li>
              <li>Rates divide by <span className="text-foreground font-semibold">finished orders only</span> (delivered + returned + cancelled = {rates.resolved}); the {data.pending} pending orders are left out because their result is unknown.</li>
              <li>Revenue is the order total of delivered orders. Refunds are only the amounts typed in when a return or cancellation is recorded.</li>
              <li>These are order counts. Product pages count units instead.</li>
            </ul>
          </Panel>
        </>
      )}

      <OrdersDrilldownDialog open={!!drill} onOpenChange={o => !o && setDrill(null)} title={drill?.title || ''}
        description={`${state.label} · orders behind this number`} orders={drillQuery.data} loading={drillQuery.isLoading} error={drillQuery.error} />
    </div>
  );
};

export default BIOverviewPage;
