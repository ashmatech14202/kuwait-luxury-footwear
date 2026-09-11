import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Lock, Target, AlertTriangle, MapPin, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { detectArea, type Governorate } from '@/lib/kuwait-areas';

interface OrderRow {
  shipping_address: string | null;
  total: number | null;
  status: string;
  created_at: string;
  items: any;
}

type Stat = {
  key: string;
  governorate: Governorate | 'Unknown';
  orders: number;
  revenue: number;
  units: number;
  delivered: number;
  cancelled: number;
  undelivered: number;
};

const RANGES = [
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
  { label: 'Last 6 months', days: 180 },
  { label: 'All time', days: 0 },
];

const kwd = (n: number) => `${n.toFixed(2)} KWD`;

export default function SiteLockPage() {
  const [rangeDays, setRangeDays] = useState(90);
  const [search, setSearch] = useState('');

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['site-lock-orders'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('shipping_address, total, status, created_at, items')
        .order('created_at', { ascending: false })
        .limit(5000);
      if (error) throw error;
      return (data || []) as OrderRow[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { areaStats, govStats, totals } = useMemo(() => {
    const cutoff = rangeDays ? Date.now() - rangeDays * 86400000 : 0;
    const areas = new Map<string, Stat>();
    const govs = new Map<string, Stat>();
    let totalOrders = 0;
    let totalRevenue = 0;
    let unknown = 0;

    const bump = (map: Map<string, Stat>, key: string, gov: Governorate | 'Unknown', o: OrderRow, units: number) => {
      const cur =
        map.get(key) ||
        { key, governorate: gov, orders: 0, revenue: 0, units: 0, delivered: 0, cancelled: 0, undelivered: 0 };
      cur.orders += 1;
      cur.units += units;
      if (o.status !== 'cancelled') cur.revenue += Number(o.total) || 0;
      if (o.status === 'delivered') cur.delivered += 1;
      if (o.status === 'cancelled') cur.cancelled += 1;
      if (o.status === 'undelivered' || o.status === 'no_answer') cur.undelivered += 1;
      map.set(key, cur);
    };

    for (const o of orders) {
      if (cutoff && new Date(o.created_at).getTime() < cutoff) continue;
      const items = Array.isArray(o.items) ? o.items : [];
      const units = items.reduce((s: number, it: any) => s + (Number(it?.quantity) || 0), 0);
      const { area, governorate } = detectArea(o.shipping_address || '');
      if (area === 'Unknown') unknown += 1;
      totalOrders += 1;
      if (o.status !== 'cancelled') totalRevenue += Number(o.total) || 0;
      bump(areas, area, governorate, o, units);
      bump(govs, governorate, governorate, o, units);
    }

    const sortFn = (a: Stat, b: Stat) => b.orders - a.orders || b.revenue - a.revenue;
    return {
      areaStats: [...areas.values()].sort(sortFn),
      govStats: [...govs.values()].sort(sortFn),
      totals: { totalOrders, totalRevenue, unknown },
    };
  }, [orders, rangeDays]);

  const namedAreas = areaStats.filter(a => a.key !== 'Unknown');
  const filtered = namedAreas.filter(a => a.key.toLowerCase().includes(search.toLowerCase()));

  // Targeting picks: enough orders + healthy delivery / low cancel
  const targetPicks = useMemo(() => {
    return namedAreas
      .filter(a => a.orders >= 3)
      .map(a => {
        const cancelRate = a.orders ? a.cancelled / a.orders : 0;
        const aov = a.orders ? a.revenue / a.orders : 0;
        const score = a.orders * (1 - cancelRate) * (1 + Math.min(aov / 30, 1));
        return { ...a, cancelRate, aov, score };
      })
      .sort((x, y) => y.score - x.score)
      .slice(0, 10);
  }, [namedAreas]);

  const riskyAreas = useMemo(
    () =>
      namedAreas
        .filter(a => a.orders >= 3 && (a.cancelled + a.undelivered) / a.orders >= 0.3)
        .sort((x, y) => (y.cancelled + y.undelivered) / y.orders - (x.cancelled + x.undelivered) / x.orders)
        .slice(0, 8),
    [namedAreas]
  );

  const copyTargets = () => {
    const text = targetPicks.map(t => t.key).join(', ');
    navigator.clipboard.writeText(text);
    toast.success('Top areas copied — paste into Facebook Ads location targeting');
  };

  return (
    <div>
      <div className="mb-6 flex items-start gap-3">
        <div className="p-2 rounded-md bg-destructive/10 text-destructive shrink-0">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Site Lock</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            Restricted — Facebook Ads area helper. Shows which areas of Kuwait buy the most, so you know where to target.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {RANGES.map(r => (
          <button
            key={r.label}
            onClick={() => setRangeDays(r.days)}
            className={`px-4 py-2 rounded-md font-body text-xs font-bold uppercase tracking-wider border transition-colors ${
              rangeDays === r.days
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-center py-10 text-muted-foreground">Loading...</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Orders in range</p>
                <p className="text-2xl font-bold text-foreground">{totals.totalOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Revenue</p>
                <p className="text-2xl font-bold text-foreground">{kwd(totals.totalRevenue)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Areas detected</p>
                <p className="text-2xl font-bold text-foreground">{namedAreas.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Address unclear</p>
                <p className="text-2xl font-bold text-foreground">{totals.unknown}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2 text-base uppercase tracking-wider">
                <Target className="w-4 h-4" /> Best areas to target on Facebook
              </CardTitle>
              <button
                onClick={copyTargets}
                className="flex items-center gap-2 border border-border px-3 py-2 rounded-md text-xs font-bold uppercase tracking-wider hover:bg-muted"
              >
                <Copy className="w-3.5 h-3.5" /> Copy list
              </button>
            </CardHeader>
            <CardContent>
              {targetPicks.length === 0 ? (
                <p className="text-sm text-muted-foreground">Not enough orders yet in this range.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {targetPicks.map((t, i) => (
                    <div key={t.key} className="flex items-start gap-3 border border-border rounded-md p-3">
                      <span className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-foreground truncate">{t.key}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.governorate} governorate · {t.orders} orders · avg {kwd(t.aov)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Cancel rate {(t.cancelRate * 100).toFixed(0)}%
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {riskyAreas.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base uppercase tracking-wider">
                  <AlertTriangle className="w-4 h-4 text-destructive" /> Areas to be careful with
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {riskyAreas.map(a => (
                  <div key={a.key} className="flex items-center justify-between text-sm">
                    <span className="text-foreground">{a.key}</span>
                    <span className="text-muted-foreground text-xs">
                      {a.orders} orders · {(((a.cancelled + a.undelivered) / a.orders) * 100).toFixed(0)}% cancelled/undelivered
                    </span>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground pt-2">
                  Lower the budget for these areas, or ask for payment before delivery.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base uppercase tracking-wider">
                <MapPin className="w-4 h-4" /> Governorate summary
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Governorate</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Share</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {govStats.map(g => (
                    <TableRow key={g.key}>
                      <TableCell className="font-medium">{g.key}</TableCell>
                      <TableCell className="text-right">{g.orders}</TableCell>
                      <TableCell className="text-right">
                        {totals.totalOrders ? ((g.orders / totals.totalOrders) * 100).toFixed(1) : '0'}%
                      </TableCell>
                      <TableCell className="text-right">{g.units}</TableCell>
                      <TableCell className="text-right">{kwd(g.revenue)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 gap-4">
              <CardTitle className="text-base uppercase tracking-wider">All areas</CardTitle>
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search area..."
                className="max-w-[220px]"
              />
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Governorate</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Avg order</TableHead>
                    <TableHead className="text-right">Delivered</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((a, i) => (
                    <TableRow key={a.key}>
                      <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-medium">{a.key}</TableCell>
                      <TableCell className="text-muted-foreground">{a.governorate}</TableCell>
                      <TableCell className="text-right">{a.orders}</TableCell>
                      <TableCell className="text-right">{a.units}</TableCell>
                      <TableCell className="text-right">{kwd(a.revenue)}</TableCell>
                      <TableCell className="text-right">{kwd(a.orders ? a.revenue / a.orders : 0)}</TableCell>
                      <TableCell className="text-right">{a.delivered}</TableCell>
                      <TableCell className="text-right">{a.cancelled}</TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground py-6">
                        No areas found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
