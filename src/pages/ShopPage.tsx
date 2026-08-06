import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useActiveProducts, useActiveBanners } from '@/hooks/useDatabase';
import { useActiveCategories } from '@/hooks/useCategories';
import { useActiveProductTypes } from '@/hooks/useProductTypes';
import { useAllProductCategories } from '@/hooks/useProductCategories';
import { useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { useLanguage } from '@/context/LanguageContext';
import ProductCard from '@/components/ProductCard';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { motion } from 'framer-motion';

const BASE_COLOR_TOKENS = new Set([
  'black', 'white', 'gray', 'red', 'blue', 'green', 'yellow', 'pink', 'orange', 'purple',
  'beige', 'khaki', 'brown', 'navy', 'silver', 'gold', 'cream', 'coffee', 'olive', 'maroon',
  'turquoise', 'teal', 'violet', 'magenta', 'cyan', 'indigo', 'coral', 'peach', 'mint', 'rose',
  'burgundy', 'charcoal', 'lilac', 'mustard', 'ivory', 'tan', 'bronze', 'copper', 'plum', 'salmon',
  'aqua', 'lime', 'fuchsia', 'denim',
]);

const COLOR_TOKEN_ALIASES: Record<string, string> = {
  grey: 'gray', whitw: 'white', biege: 'beige', darkbeige: 'beige', lightbeige: 'beige',
  offwhite: 'white', fullwhite: 'white', fullblack: 'black', navyblue: 'navy', armygreen: 'green',
};

const COLOR_SWATCH: Record<string, string> = {
  black: '#000000', white: '#ffffff', gray: '#808080', grey: '#808080', red: '#ef4444',
  blue: '#3b82f6', green: '#22c55e', yellow: '#eab308', pink: '#ec4899', orange: '#f97316',
  purple: '#a855f7', beige: '#e8dcc5', khaki: '#c3b091', brown: '#8b4513', navy: '#1e3a8a',
  silver: '#c0c0c0', gold: '#ffd700', cream: '#fffdd0', coffee: '#6f4e37', olive: '#808000',
  maroon: '#800000', turquoise: '#40e0d0', teal: '#008080', violet: '#8a2be2', magenta: '#ff00ff',
  cyan: '#06b6d4', indigo: '#6366f1', coral: '#ff7f50', peach: '#ffdab9', mint: '#98ff98',
  rose: '#fb7185', burgundy: '#800020', charcoal: '#36454f', lilac: '#c8a2c8', mustard: '#ffdb58',
  ivory: '#fffff0', tan: '#d2b48c', bronze: '#cd7f32', copper: '#b87333', plum: '#dda0dd',
  salmon: '#fa8072', aqua: '#00ffff', lime: '#32cd32', fuchsia: '#ff00ff', denim: '#1560bd',
};

const tokenizeColor = (raw: string) => {
  const parts = String(raw || '').toLowerCase().split(/[\/,+\s]+/).map(s => s.trim()).filter(Boolean);
  return parts.map(p => COLOR_TOKEN_ALIASES[p] || p).filter(p => BASE_COLOR_TOKENS.has(p));
};

const SHOP_FILTERS_KEY = 'shop:filters';

const ShopPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: dbProducts = [], isLoading } = useActiveProducts();
  const { data: dbCategories = [] } = useActiveCategories();
  const { data: productTypes = [] } = useActiveProductTypes();
  const { data: allBanners = [] } = useActiveBanners();
  const shopTopBanners = allBanners.filter(b => b.position === 'shop_top');
  const { data: productCategoryLinks = [] } = useAllProductCategories();
  const { t, language } = useLanguage();

  // Restore filters from sessionStorage if URL has none (e.g. user clicked the Shop nav link)
  useEffect(() => {
    if (!searchParams.get('size') && !searchParams.get('category') && !searchParams.get('color') && !searchParams.get('type')) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(SHOP_FILTERS_KEY) || 'null');
        if (saved && (saved.size || saved.category || saved.color || saved.type)) {
          const next = new URLSearchParams(searchParams);
          if (saved.size) next.set('size', saved.size);
          if (saved.category) next.set('category', saved.category);
          if (saved.color) next.set('color', saved.color);
          if (saved.type) next.set('type', saved.type);
          setSearchParams(next, { replace: true });
        }
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categoryFilter = searchParams.get('category') || '';
  const sizeFilter = searchParams.get('size') || '';
  const colorFilter = searchParams.get('color') || '';
  const typeFilter = searchParams.get('type') || '';

  // Persist current filters so they survive navigation away and back
  useEffect(() => {
    sessionStorage.setItem(SHOP_FILTERS_KEY, JSON.stringify({ size: sizeFilter, category: categoryFilter, color: colorFilter, type: typeFilter }));
  }, [sizeFilter, categoryFilter, colorFilter, typeFilter]);

  const setSizeFilter = (sz: string) => {
    const next = new URLSearchParams(searchParams);
    if (sz) next.set('size', sz); else next.delete('size');
    setSearchParams(next);
  };
  const setColorFilter = (c: string) => {
    const next = new URLSearchParams(searchParams);
    if (c) next.set('color', c); else next.delete('color');
    setSearchParams(next);
  };
  const setTypeFilter = (type: string) => {
    const next = new URLSearchParams(searchParams);
    if (type) next.set('type', type); else next.delete('type');
    setSearchParams(next);
    setShowFilters(false);
  };
  const [search, setSearch] = useState('');
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 100]);
  const [showFilters, setShowFilters] = useState(false);

  const productIds = useMemo(() => dbProducts.map(p => p.id), [dbProducts]);
  const { data: allVariations = [] } = useAllVariationsForProducts(productIds);

  // Build a map: productId -> Set of in-stock sizes (from variations + fallback to product.sizes if product.stock>0)
  const inStockSizesByProduct = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const add = (pid: string, raw: any) => {
      const key = String(raw ?? '').trim().toUpperCase();
      if (!key) return;
      if (!map.has(pid)) map.set(pid, new Set());
      map.get(pid)!.add(key);
    };
    allVariations.forEach(v => {
      if (v.stock > 0) add(v.product_id, v.size);
    });
    dbProducts.forEach(p => {
      const hasAnyVariation = allVariations.some(v => v.product_id === p.id);
      if (!hasAnyVariation && (p.stock ?? 0) > 0) {
        (p.sizes || []).forEach(s => add(p.id, s));
      }
    });
    return map;
  }, [allVariations, dbProducts]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    inStockSizesByProduct.forEach(sizes => sizes.forEach(s => set.add(s)));
    return Array.from(set).sort((a, b) => {
      const na = Number(a), nb = Number(b);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });
  }, [inStockSizesByProduct]);

  const colorsByProduct = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const add = (pid: string, raw: any) => {
      const tokens = tokenizeColor(raw);
      if (!tokens.length) return;
      if (!map.has(pid)) map.set(pid, new Set());
      tokens.forEach(t => map.get(pid)!.add(t));
    };
    dbProducts.forEach(p => {
      (p.colors || []).forEach(c => add(p.id, c));
    });
    allVariations.forEach(v => {
      add(v.product_id, v.color);
    });
    return map;
  }, [allVariations, dbProducts]);

  const availableColors = useMemo(() => {
    const set = new Set<string>();
    colorsByProduct.forEach(colors => colors.forEach(c => set.add(c)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [colorsByProduct]);

  const products = useMemo(() => {
    return dbProducts.map(p => ({
      id: p.id, name: p.name, brand: p.brand, price: Number(p.price),
      originalPrice: p.original_price ? Number(p.original_price) : undefined,
      category: p.category as any, productTypeId: p.product_type_id,
      image: p.image, images: p.images || [p.image],
      sizes: p.sizes || [], colors: p.colors || [], description: p.description || '',
      rating: Number(p.rating) || 4.5, reviews: p.reviews || 0,
      isTrending: p.is_trending || false, isNew: p.is_new || false,
    }));
  }, [dbProducts]);

  const filtered = useMemo(() => {
    const activeCategory = dbCategories.find(c => c.slug === categoryFilter);
    const activeType = productTypes.find(t => t.slug === typeFilter);
    const linksForCategory = activeCategory
      ? productCategoryLinks.filter(l => l.category_id === activeCategory.id)
      : [];
    const productIdsInCategory = activeCategory
      ? new Set(linksForCategory.map(l => l.product_id))
      : null;
    const sortOrderByProduct = new Map<string, number | null>();
    linksForCategory.forEach(l => sortOrderByProduct.set(l.product_id, l.sort_order));

    const list = products.filter(p => {
      if (categoryFilter) {
        const inLegacy = p.category === categoryFilter;
        const inLinks = productIdsInCategory?.has(p.id) ?? false;
        if (!inLegacy && !inLinks) return false;
      }
      if (typeFilter && activeType && p.productTypeId !== activeType.id) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (p.price < priceRange[0] || p.price > priceRange[1]) return false;
      if (sizeFilter) {
        const sizes = inStockSizesByProduct.get(p.id);
        if (!sizes || !sizes.has(sizeFilter.toUpperCase())) return false;
      }
      if (colorFilter) {
        const colors = colorsByProduct.get(p.id);
        if (!colors || !colors.has(colorFilter.toLowerCase())) return false;
      }
      return true;
    });

    // When viewing a specific category, honor admin-defined sort_order (nulls keep default newest-first).
    if (activeCategory) {
      const indexByProduct = new Map(list.map((p, i) => [p.id, i]));
      list.sort((a, b) => {
        const sa = sortOrderByProduct.get(a.id);
        const sb = sortOrderByProduct.get(b.id);
        const hasA = sa !== null && sa !== undefined;
        const hasB = sb !== null && sb !== undefined;
        if (hasA && hasB) return (sa as number) - (sb as number);
        if (hasA) return -1;
        if (hasB) return 1;
        return (indexByProduct.get(a.id)! - indexByProduct.get(b.id)!);
      });
    }

    // No specific category selected: order products by the best (lowest > 0) sort_order
    // of any category they belong to. Products in unranked categories (sort_order 0/null)
    // keep their default newest-first position at the end.
    if (!activeCategory) {
      const categoryRank = new Map<string, number>();
      dbCategories.forEach(c => {
        const so = c.sort_order ?? 0;
        if (so > 0) categoryRank.set(c.id, so);
      });
      const productRank = new Map<string, number>();
      productCategoryLinks.forEach(l => {
        const r = categoryRank.get(l.category_id);
        if (r === undefined) return;
        const cur = productRank.get(l.product_id);
        if (cur === undefined || r < cur) productRank.set(l.product_id, r);
      });
      const indexByProduct = new Map(list.map((p, i) => [p.id, i]));
      list.sort((a, b) => {
        const ra = productRank.get(a.id) ?? Infinity;
        const rb = productRank.get(b.id) ?? Infinity;
        if (ra !== rb) return ra - rb;
        return (indexByProduct.get(a.id)! - indexByProduct.get(b.id)!);
      });
    }
    return list;
    }, [products, categoryFilter, search, priceRange, sizeFilter, colorFilter, inStockSizesByProduct, colorsByProduct, dbCategories, productCategoryLinks]);

  const setCategory = (cat: string) => {
    const next = new URLSearchParams(searchParams);
    if (cat) next.set('category', cat); else next.delete('category');
    setSearchParams(next);
    setShowFilters(false);
  };

  const activeType = productTypes.find(t => t.slug === typeFilter);
  const activeCategoryName = dbCategories.find(c => c.slug === categoryFilter)?.name;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-20 lg:pt-24">
        {shopTopBanners.length > 0 && (
          <div className="w-full flex flex-col">
            {shopTopBanners.map(b => {
              const content = (
                <div className="relative w-full h-48 sm:h-64 md:h-80 overflow-hidden bg-muted">
                  <img src={b.image_url} alt={b.title} className="w-full h-full object-contain" />
                  {(b.title || b.subtitle) && (
                    <div className="absolute inset-0 bg-gradient-to-r from-primary/60 via-primary/20 to-transparent flex items-center px-4 md:px-8">
                      <div>
                        {b.title && <h3 className="font-heading text-sm md:text-lg font-bold uppercase tracking-wider text-primary-foreground leading-tight">{b.title}</h3>}
                        {b.subtitle && <p className="font-body text-[10px] md:text-xs text-primary-foreground/80">{b.subtitle}</p>}
                      </div>
                    </div>
                  )}
                </div>
              );
              return b.link_url
                ? <Link key={b.id} to={b.link_url} className="block hover:opacity-95 transition-opacity">{content}</Link>
                : <div key={b.id}>{content}</div>;
            })}
          </div>
        )}
        <div className="bg-card border-b border-border py-12">
          <div className="container mx-auto px-4 lg:px-8">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <span className="text-neon font-body text-sm font-bold tracking-[0.3em] uppercase">{t('shop.collection')}</span>
              <h1 className="heading-display text-4xl md:text-6xl font-bold mt-2 text-foreground">
                {activeType
                  ? (language === 'ar' ? activeType.name_ar : activeType.name)
                  : activeCategoryName || (categoryFilter ? categoryFilter.charAt(0).toUpperCase() + categoryFilter.slice(1) : t('shop.all_products'))}
              </h1>
            </motion.div>
          </div>
        </div>

        <div className="container mx-auto px-4 lg:px-8 py-10">
          <div className="flex flex-col md:flex-row gap-4 mb-8">
            <div className="relative flex-1">
              <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input type="text" placeholder={t('shop.search')} value={search} onChange={(e) => setSearch(e.target.value)}
                className="w-full ps-11 pe-4 py-3 border border-border bg-background font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-neon transition-colors rounded-sm" />
            </div>
            <button onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-2 px-6 py-3 border border-border bg-background font-body text-sm text-foreground hover:border-neon transition-colors md:hidden rounded-sm">
              <SlidersHorizontal className="w-4 h-4" /> {t('shop.filters')}
            </button>
          </div>

          <div className="flex gap-8">
            <aside className={`${showFilters ? 'block' : 'hidden'} md:block w-full md:w-56 shrink-0`}>
              <div className="sticky top-28 space-y-8">
                <div>
                  <h3 className="font-heading font-bold uppercase tracking-wider text-sm mb-4 text-foreground">{t('shop.item_type')}</h3>
                  <div className="space-y-2">
                    <button onClick={() => setTypeFilter('')}
                      className={`block w-full text-left font-body text-sm py-1.5 transition-colors ${!typeFilter ? 'text-neon font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                      {t('shop.all_products')}
                    </button>
                    {productTypes.map(type => (
                      <button key={type.id} onClick={() => setTypeFilter(type.slug)}
                        className={`block w-full text-left font-body text-sm py-1.5 transition-colors ${typeFilter === type.slug ? 'text-neon font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                        {language === 'ar' ? type.name_ar : type.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-heading font-bold uppercase tracking-wider text-sm mb-4 text-foreground">{t('shop.categories')}</h3>
                  <div className="space-y-2">
                    <button onClick={() => setCategory('')}
                      className={`block w-full text-left font-body text-sm py-1.5 transition-colors ${!categoryFilter ? 'text-neon font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                      {t('shop.all_products')}
                    </button>
                    {dbCategories.map(cat => (
                      <button key={cat.id} onClick={() => setCategory(cat.slug)}
                        className={`block w-full text-left font-body text-sm py-1.5 transition-colors ${categoryFilter === cat.slug ? 'text-neon font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                        {cat.image_url && <img src={cat.image_url} alt="" className="w-4 h-4 inline-block mr-2 rounded object-cover" />}
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-heading font-bold uppercase tracking-wider text-sm mb-4 text-foreground">{t('shop.price')}</h3>
                  <div className="flex gap-3 items-center font-body text-sm">
                    <input type="number" value={priceRange[0]} onChange={(e) => setPriceRange([+e.target.value, priceRange[1]])}
                      className="w-20 px-3 py-2 border border-border bg-background text-sm text-foreground focus:outline-none focus:border-neon rounded-sm" placeholder="Min" />
                    <span className="text-muted-foreground">–</span>
                    <input type="number" value={priceRange[1]} onChange={(e) => setPriceRange([priceRange[0], +e.target.value])}
                      className="w-20 px-3 py-2 border border-border bg-background text-sm text-foreground focus:outline-none focus:border-neon rounded-sm" placeholder="Max" />
                  </div>
                </div>
              </div>
            </aside>

            <div className="flex-1">
              {availableSizes.length > 0 && (!activeType || activeType.has_sizes) && (
                <div className="mb-6 border border-border rounded-sm bg-card p-3 md:p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-heading font-bold uppercase tracking-wider text-xs md:text-sm text-foreground">
                      Size <span className="text-muted-foreground font-body normal-case text-[10px] md:text-xs">(in stock)</span>
                    </h3>
                    {sizeFilter && (
                      <button onClick={() => setSizeFilter('')} className="text-xs font-body text-neon underline">Clear</button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSizeFilter('')}
                      className={`px-3 py-1.5 border rounded-sm font-body text-xs transition-colors ${
                        !sizeFilter ? 'border-neon text-neon font-semibold bg-neon/5' : 'border-border text-muted-foreground hover:border-foreground hover:text-foreground'
                      }`}
                    >
                      All
                    </button>
                    {availableSizes.map(sz => (
                      <button
                        key={sz}
                        onClick={() => setSizeFilter(sz === sizeFilter ? '' : sz)}
                        className={`min-w-[44px] px-3 py-1.5 border rounded-sm font-body text-xs transition-colors ${
                          sizeFilter === sz ? 'border-neon text-neon font-semibold bg-neon/5' : 'border-border text-foreground hover:border-neon'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {availableColors.length > 0 && (!activeType || activeType.has_colors) && (
                <div className="mb-6 border border-border rounded-sm bg-card p-3 md:p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-heading font-bold uppercase tracking-wider text-xs md:text-sm text-foreground">
                      Color
                    </h3>
                    {colorFilter && (
                      <button onClick={() => setColorFilter('')} className="text-xs font-body text-neon underline">Clear</button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setColorFilter('')}
                      className={`px-3 py-1.5 border rounded-sm font-body text-xs transition-colors ${
                        !colorFilter ? 'border-neon text-neon font-semibold bg-neon/5' : 'border-border text-muted-foreground hover:border-foreground hover:text-foreground'
                      }`}
                    >
                      All
                    </button>
                    {availableColors.map(c => {
                      const active = colorFilter.toLowerCase() === c;
                      const swatch = COLOR_SWATCH[c] || c;
                      const label = c.charAt(0).toUpperCase() + c.slice(1);
                      return (
                        <button
                          key={c}
                          onClick={() => setColorFilter(active ? '' : c)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 border rounded-sm font-body text-xs transition-colors ${
                            active ? 'border-neon text-neon font-semibold bg-neon/5' : 'border-border text-foreground hover:border-neon'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-border shrink-0"
                            style={{ background: swatch }}
                          />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <p className="font-body text-sm text-muted-foreground mb-6">{filtered.length} {t('shop.products_found')}</p>
              {isLoading ? (
                <div className="text-center py-20">
                  <p className="font-body text-muted-foreground">{t('shop.loading')}</p>
                </div>
              ) : filtered.length > 0 ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
                  {filtered.map(product => <ProductCard key={product.id} product={product} />)}
                </div>
              ) : (
                <div className="text-center py-20">
                  <p className="font-heading text-2xl uppercase font-bold mb-2 text-foreground">{t('shop.no_results')}</p>
                  <p className="font-body text-sm text-muted-foreground">{t('shop.adjust_filters')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ShopPage;
