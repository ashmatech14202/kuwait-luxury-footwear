import ProductSearchInput from '@/components/ProductSearchInput';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { useProducts } from '@/hooks/useDatabase';
import { useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { TrendingUp, Package, Calendar, Search, ShoppingBag, AlertTriangle } from 'lucide-react';

type OrderRow = {
  id: string;
  created_at: string;
  status: string;
  items: any;
};

type Agg = {
  key: string;
  productName: string;
  productId?: string;
  brand?: string;
  category?: string;
  image?: string;
  totalQty: number;
  totalRevenue: number;
  orderCount: number;
  sizes: Record<string, number>;
  colors: Record<string, number>;
};

const RANGE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 1 year' },
  { value: 'all', label: 'All time' },
];

const BestSellersPage = () => {
  const [rangeDays, setRangeDays] = useState('30');
  const [search, setSearch] = useState('');
  const [coverDays, setCoverDays] = useState('30');
  const { data: products = [] } = useProducts();
  const productIds = useMemo(() => products.map(p => p.id), [products]);
  const { data: variations = [] } = useAllVariationsForProducts(productIds);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['best-sellers-orders', rangeDays],
    queryFn: async () => {
      const since = rangeDays !== 'all' ? new Date() : null;
      if (since) since.setDate(since.getDate() - Number(rangeDays));
      return await fetchAllRows<OrderRow>((from, to) => {
        let q = supabase.from('orders').select('id,created_at,status,items').neq('status', 'cancelled');
        if (since) q = q.gte('created_at', since.toISOString());
        return q.order('created_at', { ascending: false }).range(from, to);
      });
    },
  });

  const productByName = useMemo(() => {
    const m = new Map<string, typeof products[0]>();
    products.forEach(p => m.set(p.name.trim().toLowerCase(), p));
    return m;
  }, [products]);
  const productById = useMemo(() => {
    const m = new Map<string, typeof products[0]>();
    products.forEach(p => m.set(p.id, p));
    return m;
  }, [products]);

  const aggregated = useMemo(() => {
    const map = new Map<string, Agg>();
    for (const o of orders) {
      const items = Array.isArray(o.items) ? o.items : [];
      for (const it of items) {
        const name: string = (it.productName || it.product_name || it.name || 'Unknown').trim();
        const pid: string | undefined = it.productId || it.product_id;
        const matched = (pid && productById.get(pid)) || productByName.get(name.toLowerCase());
        const key = matched?.id || name.toLowerCase();
        const qty = Number(it.quantity) || 0;
        const price = Number(it.price) || 0;
        const size = String(it.size || '').trim() || '—';
        const color = String(it.color || '').trim() || '—';

        const existing = map.get(key) || {
          key,
          productName: matched?.name || name,
          productId: matched?.id,
          brand: matched?.brand,
          category: matched?.category,
          image: matched?.image,
          totalQty: 0,
          totalRevenue: 0,
          orderCount: 0,
          sizes: {},
          colors: {},
        };
        existing.totalQty += qty;
        existing.totalRevenue += qty * price;
        existing.orderCount += 1;
        existing.sizes[size] = (existing.sizes[size] || 0) + qty;
        existing.colors[color] = (existing.colors[color] || 0) + qty;
        map.set(key, existing);
      }
    }
    let arr = Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
    if (search.trim()) {
      const q = search.toLowerCase();
      arr = arr.filter(a =>
        a.productName.toLowerCase().includes(q) ||
        (a.brand || '').toLowerCase().includes(q)
      );
    }
    return arr;
  }, [orders, productById, productByName, search]);

  const totals = useMemo(() => {
    const qty = aggregated.reduce((s, a) => s + a.totalQty, 0);
    const rev = aggregated.reduce((s, a) => s + a.totalRevenue, 0);
    return { qty, rev, products: aggregated.length };
  }, [aggregated]);

  // Global size demand across all products
  const globalSizes = useMemo(() => {
    const m: Record<string, number> = {};
    aggregated.forEach(a => {
      Object.entries(a.sizes).forEach(([s, q]) => {
        m[s] = (m[s] || 0) + q;
      });
    });
    return Object.entries(m)
      .filter(([s]) => s !== '—')
      .sort((a, b) => b[1] - a[1]);
  }, [aggregated]);
  const maxSizeQty = globalSizes[0]?.[1] || 1;

  // Restock suggestions: per product+size, compute sales velocity vs current stock
  const suggestions = useMemo(() => {
    const days = rangeDays === 'all' ? 365 : Number(rangeDays);
    const target = Number(coverDays) || 30;

    // Build size-stock map: productId -> size -> stock
    const stockMap = new Map<string, Map<string, number>>();
    variations.forEach(v => {
      const sz = String(v.size).trim();
      if (!stockMap.has(v.product_id)) stockMap.set(v.product_id, new Map());
      const m = stockMap.get(v.product_id)!;
      m.set(sz, (m.get(sz) || 0) + (v.stock || 0));
    });

    type Sug = {
      productId: string;
      productName: string;
      brand?: string;
      image?: string;
      size: string;
      sold: number;
      dailyRate: number;
      currentStock: number;
      daysOfCover: number;
      suggestedQty: number;
      priority: 'critical' | 'high' | 'medium';
      revenue: number;
    };
    const out: Sug[] = [];

    aggregated.forEach(a => {
      if (!a.productId) return; // only products we can match
      const sizes = stockMap.get(a.productId);
      Object.entries(a.sizes).forEach(([size, sold]) => {
        if (size === '—' || sold <= 0) return;
        const currentStock = sizes?.get(size) ?? 0;
        const dailyRate = sold / days;
        const projectedDemand = dailyRate * target;
        const suggestedQty = Math.max(0, Math.ceil(projectedDemand - currentStock));
        if (suggestedQty <= 0) return;
        const daysOfCover = dailyRate > 0 ? currentStock / dailyRate : 9999;
        const priority: Sug['priority'] =
          currentStock === 0 ? 'critical' : daysOfCover < 7 ? 'high' : 'medium';
        const avgPrice = a.totalRevenue / a.totalQty || 0;
        out.push({
          productId: a.productId,
          productName: a.productName,
          brand: a.brand,
          image: a.image,
          size,
          sold,
          dailyRate,
          currentStock,
          daysOfCover,
          suggestedQty,
          priority,
          revenue: sold * avgPrice,
        });
      });
    });

    // Sort: critical first, then by suggested qty
    const order = { critical: 0, high: 1, medium: 2 };
    return out.sort((x, y) => {
      if (order[x.priority] !== order[y.priority]) return order[x.priority] - order[y.priority];
      return y.suggestedQty - x.suggestedQty;
    });
  }, [aggregated, variations, rangeDays, coverDays]);

  const totalSuggestedUnits = suggestions.reduce((s, x) => s + x.suggestedQty, 0);


  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-3">
            <TrendingUp className="w-7 h-7 text-primary" /> Best Sellers
          </h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            Purchase decision insights — see which products & sizes sell the most
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <select
            value={rangeDays}
            onChange={e => setRangeDays(e.target.value)}
            className="px-3 py-2 border border-border bg-card rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
          >
            {RANGE_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Units Sold</p>
          <p className="font-heading text-3xl font-bold text-foreground mt-2">{totals.qty}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Revenue</p>
          <p className="font-heading text-3xl font-bold text-primary mt-2">{totals.rev.toFixed(3)} KWD</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">Unique Products Sold</p>
          <p className="font-heading text-3xl font-bold text-foreground mt-2">{totals.products}</p>
        </div>
      </div>

      {/* Global size demand */}
      <div className="bg-card border border-border rounded-lg p-5 mb-6">
        <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground mb-4 flex items-center gap-2">
          <Package className="w-4 h-4 text-primary" /> Top Sizes Across All Products
        </h2>
        {globalSizes.length === 0 ? (
          <p className="font-body text-sm text-muted-foreground">No sales data in this range.</p>
        ) : (
          <div className="space-y-2">
            {globalSizes.slice(0, 12).map(([size, qty]) => (
              <div key={size} className="flex items-center gap-3">
                <span className="font-body text-sm font-bold text-foreground w-12">Sz {size}</span>
                <div className="flex-1 h-6 bg-secondary rounded overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${(qty / maxSizeQty) * 100}%` }}
                  />
                </div>
                <span className="font-body text-sm font-semibold text-foreground w-16 text-right">{qty} pcs</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restock Suggestions */}
      <div className="bg-card border-2 border-primary/30 rounded-lg p-5 mb-6">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-primary" /> Smart Restock Suggestions
            </h2>
            <p className="font-body text-xs text-muted-foreground mt-1">
              Based on sales velocity vs current stock — what to buy next
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="font-body text-xs uppercase tracking-wider text-muted-foreground">Cover for</label>
            <select
              value={coverDays}
              onChange={e => setCoverDays(e.target.value)}
              className="px-3 py-2 border border-border bg-card rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
            >
              <option value="14">14 days</option>
              <option value="30">30 days</option>
              <option value="60">60 days</option>
              <option value="90">90 days</option>
            </select>
          </div>
        </div>

        {suggestions.length === 0 ? (
          <p className="font-body text-sm text-muted-foreground py-4 text-center">
            ✓ Stock looks good — no urgent restock needed for the selected period.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div className="bg-destructive/10 border border-destructive/30 rounded-md p-3">
                <p className="font-body text-xs uppercase tracking-wider text-destructive">Critical (Out of stock)</p>
                <p className="font-heading text-2xl font-bold text-destructive mt-1">
                  {suggestions.filter(s => s.priority === 'critical').length}
                </p>
              </div>
              <div className="bg-orange-500/10 border border-orange-500/30 rounded-md p-3">
                <p className="font-body text-xs uppercase tracking-wider text-orange-600">High priority (&lt;7d cover)</p>
                <p className="font-heading text-2xl font-bold text-orange-600 mt-1">
                  {suggestions.filter(s => s.priority === 'high').length}
                </p>
              </div>
              <div className="bg-primary/10 border border-primary/30 rounded-md p-3">
                <p className="font-body text-xs uppercase tracking-wider text-primary">Total units to order</p>
                <p className="font-heading text-2xl font-bold text-primary mt-1">{totalSuggestedUnits}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Priority</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Size</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Sold</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Stock</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Days Left</th>
                    <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-primary">Buy Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.slice(0, 50).map((s, i) => (
                    <tr key={`${s.productId}-${s.size}-${i}`} className="border-b border-border last:border-0 hover:bg-secondary/40 transition-colors">
                      <td className="p-3">
                        {s.priority === 'critical' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-body font-bold uppercase bg-destructive/15 text-destructive border border-destructive/40">
                            <AlertTriangle className="w-3 h-3" /> Critical
                          </span>
                        ) : s.priority === 'high' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-body font-bold uppercase bg-orange-500/15 text-orange-600 border border-orange-500/40">
                            High
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-body font-bold uppercase bg-primary/10 text-primary border border-primary/30">
                            Medium
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {s.image && <img src={s.image} alt={s.productName} className="w-8 h-8 object-cover rounded bg-secondary" />}
                          <div>
                            <p className="font-body text-sm font-semibold text-foreground">{s.productName}</p>
                            {s.brand && <p className="font-body text-[10px] text-muted-foreground">{s.brand}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-1 rounded text-xs font-body font-bold border border-primary/30 bg-primary/10 text-primary">
                          {s.size}
                        </span>
                      </td>
                      <td className="p-3 font-body text-sm text-foreground">
                        {s.sold} <span className="text-muted-foreground text-xs">({s.dailyRate.toFixed(2)}/day)</span>
                      </td>
                      <td className="p-3 hidden md:table-cell">
                        <span className={`font-body text-sm font-bold ${s.currentStock === 0 ? 'text-destructive' : 'text-foreground'}`}>
                          {s.currentStock}
                        </span>
                      </td>
                      <td className="p-3 hidden md:table-cell">
                        {s.daysOfCover === 0 || !isFinite(s.daysOfCover) ? (
                          <span className="font-body text-sm text-destructive">0</span>
                        ) : (
                          <span className="font-body text-sm text-muted-foreground">
                            {s.daysOfCover > 999 ? '∞' : Math.round(s.daysOfCover)}d
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <span className="font-heading text-lg font-bold text-primary">{s.suggestedQty}</span>
                        <span className="font-body text-xs text-muted-foreground ml-1">pcs</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {suggestions.length > 50 && (
              <p className="text-center text-xs text-muted-foreground mt-3">
                Showing top 50 of {suggestions.length} suggestions
              </p>
            )}
          </>
        )}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <ProductSearchInput
          products={products}
          type="text"
          placeholder="Search product or brand..."
          value={search}
          onValueChange={setSearch}
          className="w-full pl-11 pr-4 py-3 border border-border bg-card rounded-md font-body text-sm focus:outline-none focus:border-primary"
        />
      </div>

      {/* Best sellers table */}
      {isLoading ? (
        <p className="text-center py-10 text-muted-foreground">Loading sales data...</p>
      ) : aggregated.length === 0 ? (
        <p className="text-center py-10 text-muted-foreground">No sales found in this period.</p>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">#</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Sold</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Revenue</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Top Sizes</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Top Colors</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Current Stock</th>
              </tr>
            </thead>
            <tbody>
              {aggregated.map((a, idx) => {
                const variationStock = a.productId
                  ? variations.filter(v => v.product_id === a.productId).reduce((s, v) => s + (v.stock || 0), 0)
                  : 0;
                const hasVariations = a.productId
                  ? variations.some(v => v.product_id === a.productId)
                  : false;
                const stockTotal = a.productId
                  ? (hasVariations ? variationStock : (productById.get(a.productId)?.stock ?? 0))
                  : null;
                const sortedSizes = Object.entries(a.sizes).sort((x, y) => y[1] - x[1]);
                const sortedColors = Object.entries(a.colors).sort((x, y) => y[1] - x[1]);
                return (
                  <tr key={a.key} className="border-b border-border last:border-0 hover:bg-secondary/40 transition-colors">
                    <td className="p-4 font-body text-sm font-bold text-muted-foreground">#{idx + 1}</td>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        {a.image ? (
                          <img src={a.image} alt={a.productName} className="w-10 h-10 object-cover rounded bg-secondary" />
                        ) : (
                          <div className="w-10 h-10 rounded bg-secondary flex items-center justify-center">
                            <Package className="w-4 h-4 text-muted-foreground" />
                          </div>
                        )}
                        <div>
                          <p className="font-body text-sm font-semibold text-foreground">{a.productName}</p>
                          <p className="font-body text-xs text-muted-foreground">
                            {a.brand || 'Unknown brand'}{a.category ? ` · ${a.category}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="font-heading text-lg font-bold text-foreground">{a.totalQty}</span>
                      <span className="font-body text-xs text-muted-foreground ml-1">pcs</span>
                    </td>
                    <td className="p-4 font-body text-sm font-bold text-primary">{a.totalRevenue.toFixed(3)} KWD</td>
                    <td className="p-4 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {sortedSizes.slice(0, 5).map(([s, q]) => (
                          <span key={s} className="px-2 py-0.5 rounded text-[11px] font-body font-semibold border border-primary/30 bg-primary/10 text-primary">
                            {s}: {q}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-4 hidden lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {sortedColors.slice(0, 4).map(([c, q]) => (
                          <span key={c} className="px-2 py-0.5 rounded text-[11px] font-body font-semibold border border-border bg-secondary text-foreground">
                            {c}: {q}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-4 hidden md:table-cell">
                      {stockTotal !== null ? (
                        <span className={`font-body text-sm font-bold ${stockTotal === 0 ? 'text-destructive' : 'text-foreground'}`}>
                          {stockTotal}
                        </span>
                      ) : (
                        <span className="font-body text-xs text-muted-foreground italic">N/A</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default BestSellersPage;
