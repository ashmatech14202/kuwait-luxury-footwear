import { Fragment, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ADS_RANGES, AdsRangeKey, AdMetrics, adsDateRange, costPer, fetchAdsReport } from '@/lib/ads-report';
import { kuwaitToday } from '@/lib/advertising-cost';

const int = (value: number) => Math.round(value).toLocaleString('en-US');

const statusStyle = (status: string) =>
  status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
    : status === 'PAUSED' || status === 'CAMPAIGN_PAUSED' || status === 'ADSET_PAUSED' ? 'bg-gray-100 text-gray-700 border-gray-300'
    : 'bg-amber-100 text-amber-800 border-amber-300';
const statusLabel = (status: string) => (status || 'UNKNOWN').replace(/_/g, ' ').toLowerCase();

const StatusPill = ({ status }: { status: string }) => (
  <span className={`inline-block px-2 py-0.5 text-[10px] font-body font-bold rounded-full uppercase border whitespace-nowrap ${statusStyle(status)}`}>
    {statusLabel(status)}
  </span>
);

export default function AdsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rangeKey = (ADS_RANGES.find(r => r.key === searchParams.get('range'))?.key || '7d') as AdsRangeKey;
  const show = searchParams.get('show') === 'all' ? 'all' : 'active';
  const { since, until } = adsDateRange(rangeKey, kuwaitToday());
  const [open, setOpen] = useState<Set<string>>(new Set());

  const { data, isLoading, error } = useQuery({
    queryKey: ['ads-report', since, until],
    queryFn: () => fetchAdsReport(since, until),
    staleTime: 15 * 60_000,
    retry: false,
  });

  const setParam = (key: string, value: string) =>
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.set(key, value); return next; });

  const currency = data?.account.currency || 'USD';
  const money = (value: number | null) =>
    value === null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);

  const campaigns = useMemo(() => {
    const all = [...(data?.campaigns || [])].sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));
    return show === 'all' ? all : all.filter(c => c.status === 'ACTIVE' || c.spend > 0 || c.website.orders > 0);
  }, [data, show]);

  const totals = useMemo(() => (data?.campaigns || []).reduce(
    (sum, c) => ({
      spend: sum.spend + c.spend,
      link_clicks: sum.link_clicks + c.link_clicks,
      purchases: sum.purchases + c.purchases,
      conversations: sum.conversations + c.conversations,
      orders: sum.orders + c.website.orders,
      delivered: sum.delivered + c.website.delivered,
      revenue: sum.revenue + c.website.delivered_revenue,
    }),
    { spend: 0, link_clicks: 0, purchases: 0, conversations: 0, orders: 0, delivered: 0, revenue: 0 },
  ), [data]);

  const toggle = (id: string) => setOpen(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const metricCells = (m: AdMetrics) => (
    <>
      <TableCell className="text-right whitespace-nowrap">{money(m.spend)}</TableCell>
      <TableCell className="text-right">{int(m.impressions)}</TableCell>
      <TableCell className="text-right">{int(m.link_clicks)}</TableCell>
      <TableCell className="text-right">{int(m.purchases)}</TableCell>
      <TableCell className="text-right whitespace-nowrap">{money(costPer(m.spend, m.purchases))}</TableCell>
      <TableCell className="text-right">{int(m.conversations)}</TableCell>
    </>
  );

  const cards = [
    { label: `Amount spent`, value: money(totals.spend), hint: 'All campaigns in this period' },
    { label: 'Website orders from ads', value: int(totals.orders), hint: `${int(totals.delivered)} delivered · ${totals.revenue.toFixed(3)} KD delivered` },
    { label: 'Spend per website order', value: money(costPer(totals.spend, totals.orders)), hint: 'Amount spent ÷ matched website orders' },
    { label: 'Purchases counted by Meta', value: int(totals.purchases), hint: `${money(costPer(totals.spend, totals.purchases))} each, by Meta's count` },
    { label: 'Link clicks', value: int(totals.link_clicks), hint: 'Clicks that opened your website or chat' },
    { label: 'Chats started', value: int(totals.conversations), hint: 'Messaging conversations started from ads' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-primary" /> Ads
          </h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {data?.account.name ? `${data.account.name} · ` : ''}{since === until ? since : `${since} to ${until}`} (Kuwait time)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ADS_RANGES.map(r => (
            <Button key={r.key} size="sm" variant={r.key === rangeKey ? 'default' : 'outline'} onClick={() => setParam('range', r.key)}>
              {r.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && <p className="font-body text-sm text-muted-foreground">Loading your ads…</p>}
      {error && (
        <div className="border border-destructive/40 bg-destructive/5 rounded-lg p-4">
          <p className="font-body text-sm font-semibold text-destructive">Could not load your ads.</p>
          <p className="font-body text-xs text-muted-foreground mt-1 break-words">{(error as Error).message}</p>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {cards.map(card => (
              <div key={card.label} className="bg-card border border-border rounded-lg p-4">
                <p className="font-body text-xs uppercase tracking-wide text-muted-foreground">{card.label}</p>
                <p className="font-heading text-2xl font-bold text-foreground mt-1">{card.value}</p>
                <p className="font-body text-xs text-muted-foreground mt-1">{card.hint}</p>
              </div>
            ))}
          </div>

          {data.unmatched_facebook_orders > 0 && (
            <p className="font-body text-xs text-muted-foreground border border-border rounded-lg p-3 bg-muted/40">
              {int(data.unmatched_facebook_orders)} more Facebook/Instagram orders in this period arrived without a campaign in the link, so they are not counted under any campaign below.
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground">
              Campaigns ({campaigns.length})
            </h2>
            <div className="flex gap-2">
              <Button size="sm" variant={show === 'active' ? 'default' : 'outline'} onClick={() => setParam('show', 'active')}>Running or with results</Button>
              <Button size="sm" variant={show === 'all' ? 'default' : 'outline'} onClick={() => setParam('show', 'all')}>All ({data.campaigns.length})</Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg overflow-x-auto w-0 min-w-full">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[240px]">Campaign / ad</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Spent</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead className="text-right">Link clicks</TableHead>
                  <TableHead className="text-right">Purchases (Meta)</TableHead>
                  <TableHead className="text-right">Cost / purchase</TableHead>
                  <TableHead className="text-right">Chats</TableHead>
                  <TableHead className="text-right">Website orders</TableHead>
                  <TableHead className="text-right">Delivered</TableHead>
                  <TableHead className="text-right">Delivered KD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.length === 0 && (
                  <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">No campaigns ran in this period.</TableCell></TableRow>
                )}
                {campaigns.map(c => {
                  const expanded = open.has(c.id);
                  return (
                    <Fragment key={c.id}>
                      <TableRow className="font-body">
                        <TableCell>
                          <button type="button" onClick={() => toggle(c.id)} aria-expanded={expanded}
                            className="flex items-start gap-1.5 text-left font-semibold text-foreground hover:text-primary">
                            {expanded ? <ChevronDown className="h-4 w-4 mt-0.5 shrink-0" /> : <ChevronRight className="h-4 w-4 mt-0.5 shrink-0" />}
                            <span>{c.name}<span className="block text-xs font-normal text-muted-foreground">{c.ads.length} ad{c.ads.length === 1 ? '' : 's'}</span></span>
                          </button>
                        </TableCell>
                        <TableCell><StatusPill status={c.status} /></TableCell>
                        {metricCells(c)}
                        <TableCell className="text-right font-bold text-primary">{int(c.website.orders)}</TableCell>
                        <TableCell className="text-right">{int(c.website.delivered)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">{c.website.delivered_revenue.toFixed(3)}</TableCell>
                      </TableRow>
                      {expanded && (c.ads.length === 0 ? (
                        <TableRow className="bg-muted/30"><TableCell colSpan={11} className="pl-10 text-xs text-muted-foreground">No ads in this campaign.</TableCell></TableRow>
                      ) : [...c.ads].sort((a, b) => b.spend - a.spend).map(ad => (
                        <TableRow key={ad.id} className="bg-muted/30 font-body text-sm">
                          <TableCell className="pl-10">
                            {ad.name}
                            {ad.adset_name && <span className="block text-xs text-muted-foreground">Ad set: {ad.adset_name}</span>}
                          </TableCell>
                          <TableCell><StatusPill status={ad.status} /></TableCell>
                          {metricCells(ad)}
                          <TableCell colSpan={3} className="text-right text-xs text-muted-foreground">Orders are matched per campaign</TableCell>
                        </TableRow>
                      )))}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <p className="font-body text-xs text-muted-foreground">
            Spend, views, clicks, purchases and chats come from Meta and refresh every 15 minutes (last update {new Date(data.fetched_at).toLocaleTimeString()}).
            “Website orders” are real orders saved in your store whose ad link carried that campaign — Meta's own purchase count can differ.
            Status is the campaign's setting in Meta, not proof that it is delivering right now.
          </p>
        </>
      )}
    </div>
  );
}
