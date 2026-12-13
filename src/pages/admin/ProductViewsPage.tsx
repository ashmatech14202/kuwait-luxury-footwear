import ProductSearchInput from '@/components/ProductSearchInput';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { Eye, Users, TrendingUp, Search, Package } from 'lucide-react';

type RangeKey = 'today' | '7d' | '30d' | 'all';

const sinceFor = (range: RangeKey) => {
  const now = new Date();
  if (range === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === '7d') return new Date(Date.now() - 7 * 86400000);
  if (range === '30d') return new Date(Date.now() - 30 * 86400000);
  return null;
};

const useProductViews = (range: RangeKey) =>
  useQuery({
    queryKey: ['product_page_views', range],
    queryFn: async () => {
      const since = sinceFor(range);
      return await fetchAllRows<{ page_url: string; visitor_id: string; created_at: string }>((from, to) => {
        let q = (supabase.from('page_views') as any)
          .select('page_url, visitor_id, created_at')
          .like('page_url', '/product/%')
          .order('created_at', { ascending: false })
          .range(from, to);
        if (since) q = q.gte('created_at', since.toISOString());
        return q;
      }, { maxRows: 100000 });
    },
    refetchInterval: 60_000,
  });

const useProducts = () =>
  useQuery({
    queryKey: ['products_for_views'],
    queryFn: async () => {
      return await fetchAllRows((from, to) =>
        supabase
          .from('products')
          .select('id, name, price, images, image, stock, is_active')
          .range(from, to)
      );
    },
  });

const ProductViewsPage = () => {
  const [range, setRange] = useState<RangeKey>('7d');
  const [search, setSearch] = useState('');
  const { data: views = [], isLoading } = useProductViews(range);
  const { data: products = [] } = useProducts();

  const productMap = useMemo(() => {
    const m = new Map<string, any>();
    products.forEach((p: any) => m.set(p.id, p));
    return m;
  }, [products]);

  const rows = useMemo(() => {
    const agg = new Map<string, { views: number; uniques: Set<string>; last: string }>();
    for (const v of views) {
      const id = v.page_url.replace('/product/', '').split('?')[0].split('/')[0];
      if (!id) continue;
      const entry = agg.get(id) || { views: 0, uniques: new Set<string>(), last: v.created_at };
      entry.views += 1;
      if (v.visitor_id) entry.uniques.add(v.visitor_id);
      if (new Date(v.created_at) > new Date(entry.last)) entry.last = v.created_at;
      agg.set(id, entry);
    }
    return Array.from(agg.entries())
      .map(([id, d]) => {
        const p = productMap.get(id);
        return {
          id,
          name: p?.name || 'Unknown / Deleted product',
          image: (Array.isArray(p?.images) && p.images[0]) || p?.image || null,
          price: p?.price ?? null,
          stock: p?.stock ?? null,
          is_active: p?.is_active,
          views: d.views,
          uniques: d.uniques.size,
          last: d.last,
          exists: !!p,
        };
      })
      .sort((a, b) => b.views - a.views);
  }, [views, productMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r => r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q));
  }, [rows, search]);

  const totals = useMemo(() => {
    const totalViews = rows.reduce((s, r) => s + r.views, 0);
    const totalUniques = new Set<string>();
    views.forEach(v => v.visitor_id && totalUniques.add(v.visitor_id));
    return { totalViews, products: rows.length, uniques: totalUniques.size };
  }, [rows, views]);

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Product Views</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          See which products visitors are looking at the most
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Total Product Views', value: totals.totalViews, icon: Eye },
          { label: 'Unique Visitors', value: totals.uniques, icon: Users },
          { label: 'Products Viewed', value: totals.products, icon: Package },
        ].map(k => (
          <div key={k.label} className="bg-card border border-border rounded-lg p-5">
            <div className="flex items-center gap-2 mb-1">
              <k.icon className="w-4 h-4 text-muted-foreground" />
              <p className="font-body text-xs uppercase tracking-wider text-muted-foreground">{k.label}</p>
            </div>
            <p className="font-heading text-2xl font-bold text-foreground">{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-lg">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h3 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground">
              Most Viewed Products
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1">
              {([
                { k: 'today', l: 'Today' },
                { k: '7d', l: '7D' },
                { k: '30d', l: '30D' },
                { k: 'all', l: 'All' },
              ] as { k: RangeKey; l: string }[]).map(f => (
                <button
                  key={f.k}
                  onClick={() => setRange(f.k)}
                  className={`px-3 py-1.5 text-xs font-body rounded-md transition-colors ${
                    range === f.k
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <ProductSearchInput
                products={products}
                type="text"
                placeholder="Search products..."
                value={search}
                onValueChange={setSearch}
                className="w-full pl-10 pr-4 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">#</th>
                <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Views</th>
                <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden sm:table-cell">Unique</th>
                <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Price</th>
                <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Stock</th>
                <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Last View</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground font-body text-sm">Loading...</td></tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground font-body text-sm">No product views yet</td></tr>
              )}
              {filtered.map((r, i) => (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                  <td className="p-3 font-heading text-xs font-bold text-primary">#{i + 1}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {r.image ? (
                        <img src={r.image} alt={r.name} className="w-10 h-10 object-cover rounded border border-border shrink-0" />
                      ) : (
                        <div className="w-10 h-10 bg-secondary rounded flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0">
                        {r.exists ? (
                          <Link to={`/product/${r.id}`} target="_blank" className="font-body text-sm text-foreground hover:text-primary truncate block">
                            {r.name}
                          </Link>
                        ) : (
                          <span className="font-body text-sm text-muted-foreground truncate block">{r.name}</span>
                        )}
                        {r.exists && !r.is_active && (
                          <span className="font-body text-[10px] uppercase tracking-wider text-muted-foreground">Inactive</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-right font-heading text-sm font-bold text-foreground">{r.views}</td>
                  <td className="p-3 text-right font-body text-sm text-muted-foreground hidden sm:table-cell">{r.uniques}</td>
                  <td className="p-3 text-right font-body text-sm text-foreground hidden md:table-cell">
                    {r.price != null ? `${r.price} KD` : '—'}
                  </td>
                  <td className="p-3 text-right font-body text-sm hidden md:table-cell">
                    <span className={r.stock != null && r.stock <= 0 ? 'text-destructive' : 'text-foreground'}>
                      {r.stock ?? '—'}
                    </span>
                  </td>
                  <td className="p-3 font-body text-xs text-muted-foreground hidden lg:table-cell whitespace-nowrap">
                    {new Date(r.last).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ProductViewsPage;
