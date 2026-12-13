import ProductSearchInput from '@/components/ProductSearchInput';
import { useMemo, useState } from 'react';
import { Sparkles, Search, Loader2, Package, TrendingUp, AlertCircle, Check, FolderTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useProducts } from '@/hooks/useDatabase';
import { useCategories } from '@/hooks/useCategories';
import { useAllProductCategories } from '@/hooks/useProductCategories';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface RecSize {
  size: string;
  quantity: number;
  currentStock?: number;
  soldLastNDays?: number;
}
interface Rec {
  productId: string;
  productName: string;
  totalToOrder: number;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  perSize: RecSize[];
}
interface AIResult {
  summary: string;
  totalPieces: number;
  recommendations: Rec[];
  meta?: { days: number; leadDays: number; analyzed: number };
}

const priorityStyle: Record<string, string> = {
  high: 'bg-red-100 text-red-800 border-red-300',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  low: 'bg-green-100 text-green-800 border-green-300',
};

const SupplierOrderAIPage = () => {
  const { data: products = [], isLoading } = useProducts();
  const { data: categories = [] } = useCategories();
  const { data: productCategories = [] } = useAllProductCategories();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [days, setDays] = useState(60);
  const [leadDays, setLeadDays] = useState(30);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIResult | null>(null);

  // Map: categoryId -> Set(productId)
  const categoryProductMap = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const link of productCategories) {
      if (!m.has(link.category_id)) m.set(link.category_id, new Set());
      m.get(link.category_id)!.add(link.product_id);
    }
    return m;
  }, [productCategories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products;
    if (categoryId !== 'all') {
      const ids = categoryProductMap.get(categoryId) || new Set();
      list = list.filter(p => ids.has(p.id));
    }
    if (!q) return list;
    return list.filter(p => (p.name || '').toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q));
  }, [products, search, categoryId, categoryProductMap]);

  const planFullCategory = () => {
    if (categoryId === 'all') {
      toast({ title: 'Select a category first', variant: 'destructive' });
      return;
    }
    const ids = categoryProductMap.get(categoryId) || new Set();
    if (ids.size === 0) {
      toast({ title: 'No products in this category', variant: 'destructive' });
      return;
    }
    setSelected(new Set(ids));
    toast({ title: `Selected ${ids.size} products from category` });
  };




  const toggle = (id: string) => {
    setSelected(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const selectAll = () => setSelected(new Set(filtered.map(p => p.id)));
  const clearAll = () => setSelected(new Set());

  const generate = async () => {
    if (selected.size === 0) {
      toast({ title: 'Select at least one product', variant: 'destructive' });
      return;
    }
    setLoading(true); setResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('supplier-order-ai', {
        body: { productIds: Array.from(selected), days, leadDays },
      });
      if (error) throw error;
      if ((data as any).error) throw new Error((data as any).error);
      setResult(data as AIResult);
      toast({ title: 'Recommendation ready' });
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center">
          <Sparkles className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-heading font-bold">AI Supplier Order Advisor</h1>
          <p className="text-sm text-muted-foreground">Select products — AI recommends how many pcs & sizes to reorder based on sales, stock & views.</p>
        </div>
      </div>

      <Card className="p-4 space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Analyze last (days)</label>
            <Input type="number" min={7} max={365} value={days} onChange={e => setDays(Math.max(7, Number(e.target.value) || 60))} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Cover next (days)</label>
            <Input type="number" min={7} max={180} value={leadDays} onChange={e => setLeadDays(Math.max(7, Number(e.target.value) || 30))} />
          </div>
          <div className="flex items-end">
            <Button className="w-full" disabled={loading || selected.size === 0} onClick={generate}>
              {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Analyzing…</> : <><Sparkles className="w-4 h-4 mr-2" /> Generate Recommendation</>}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 min-w-[220px]">
            <FolderTree className="w-4 h-4 text-muted-foreground" />
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="w-[220px]"><SelectValue placeholder="All categories" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories.map(c => {
                  const count = categoryProductMap.get(c.id)?.size || 0;
                  return <SelectItem key={c.id} value={c.id}>{c.name} ({count})</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <ProductSearchInput products={products} className="pl-8" placeholder="Search products…" value={search} onValueChange={setSearch} />
          </div>
          {categoryId !== 'all' && (
            <Button variant="default" size="sm" onClick={planFullCategory}>
              <Sparkles className="w-4 h-4 mr-1" /> Plan full category
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={selectAll}>Select all ({filtered.length})</Button>
          <Button variant="outline" size="sm" onClick={clearAll}>Clear</Button>
          <Badge variant="secondary">{selected.size} selected</Badge>
        </div>


        <div className="max-h-[340px] overflow-y-auto border rounded-md divide-y">
          {isLoading && <div className="p-4 text-sm text-muted-foreground">Loading products…</div>}
          {!isLoading && filtered.length === 0 && <div className="p-4 text-sm text-muted-foreground">No products.</div>}
          {filtered.map(p => (
            <label key={p.id} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 cursor-pointer">
              <Checkbox checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} />
              <img src={(p as any).images?.[0] || '/placeholder.svg'} alt="" className="w-10 h-10 rounded object-cover bg-muted" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{p.name}</div>
                <div className="text-xs text-muted-foreground">{p.brand} · Stock: {p.stock ?? 0} · {p.price} KWD</div>
              </div>
            </label>
          ))}
        </div>
      </Card>

      {result && (
        <Card className="p-5 space-y-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="font-heading text-xl font-semibold flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-primary" /> Recommendation
              </h2>
              <p className="text-sm text-muted-foreground mt-1">{result.summary}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-primary">{result.totalPieces}</div>
              <div className="text-xs text-muted-foreground">total pieces to order</div>
              {result.meta && <div className="text-[11px] text-muted-foreground mt-1">Analyzed {result.meta.analyzed} products · last {result.meta.days}d</div>}
            </div>
          </div>

          <div className="space-y-3">
            {result.recommendations.map(r => (
              <div key={r.productId} className="border rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">{r.productName}</span>
                    <Badge className={priorityStyle[r.priority] || ''}>{r.priority}</Badge>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-primary">{r.totalToOrder}</div>
                    <div className="text-[11px] text-muted-foreground">pcs to order</div>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground flex items-start gap-2">
                  {r.totalToOrder > 0 ? <Check className="w-4 h-4 text-green-600 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 shrink-0" />}
                  {r.reason}
                </p>
                {r.perSize.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {r.perSize.map((s, i) => (
                      <div key={i} className={`rounded border p-2 text-center ${s.quantity > 0 ? 'bg-primary/5 border-primary/30' : 'bg-muted/30'}`}>
                        <div className="text-xs text-muted-foreground">Size {s.size}</div>
                        <div className="text-lg font-bold">{s.quantity}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {s.currentStock !== undefined && `stock ${s.currentStock}`}
                          {s.soldLastNDays !== undefined && ` · sold ${s.soldLastNDays}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export default SupplierOrderAIPage;
