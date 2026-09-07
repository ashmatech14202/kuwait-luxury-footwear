import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { useActiveProducts } from '@/hooks/useDatabase';
import { useActiveCategories } from '@/hooks/useCategories';
import { useAllProductCategories } from '@/hooks/useProductCategories';
import { useActiveProductTypes } from '@/hooks/useProductTypes';
import { useLanguage } from '@/context/LanguageContext';
import type { Product } from '@/data/products';

interface Props {
  purchasedProductIds: string[];
  limit?: number;
}

/** After an order is placed, suggest products from OTHER categories than the ones just purchased. */
const CrossSellSuggestions = ({ purchasedProductIds, limit = 6 }: Props) => {
  const { language } = useLanguage();
  const { data: dbProducts = [] } = useActiveProducts();
  const { data: categories = [] } = useActiveCategories();
  const { data: links = [] } = useAllProductCategories();
  const { data: productTypes = [] } = useActiveProductTypes();

  const suggestions = useMemo(() => {
    if (dbProducts.length === 0) return [] as (Product & { categoryName?: string })[];

    const purchased = new Set(purchasedProductIds);

    // Categories of the purchased products (link table + legacy category slug)
    const purchasedCategoryIds = new Set(
      links.filter(l => purchased.has(l.product_id)).map(l => l.category_id)
    );
    const purchasedLegacy = new Set(
      dbProducts.filter(p => purchased.has(p.id)).map(p => p.category).filter(Boolean)
    );

    const catsByProduct = new Map<string, string[]>();
    links.forEach(l => {
      const arr = catsByProduct.get(l.product_id) || [];
      arr.push(l.category_id);
      catsByProduct.set(l.product_id, arr);
    });
    const categoryName = new Map(categories.map(c => [c.id, c.name]));

    // Product types of the purchased items
    const typeById = new Map(productTypes.map(t => [t.id, t] as const));
    const purchasedTypeIds = new Set(
      dbProducts.filter(p => purchased.has(p.id)).map(p => (p as any).product_type_id).filter(Boolean)
    );
    const isApparelType = (id?: string | null) => {
      const t = id ? typeById.get(id) : undefined;
      const key = `${t?.slug || ''} ${t?.name || ''}`.toLowerCase();
      return /t-?shirt|tshirt|shirt|apparel|cloth/.test(key);
    };

    const candidates = dbProducts.filter(p => !purchased.has(p.id));

    const score = (p: any) => {
      const typeId = p.product_type_id as string | undefined;
      const differentType = !!typeId && !purchasedTypeIds.has(typeId);
      const cats = catsByProduct.get(p.id) || [];
      const differentCat = !cats.some(c => purchasedCategoryIds.has(c)) && !purchasedLegacy.has(p.category);
      if (differentType && isApparelType(typeId)) return 0; // T-shirts / apparel first
      if (differentType) return 1;
      if (differentCat) return 2;
      return 3;
    };

    const ranked = [...candidates].sort((a, b) => score(a) - score(b));

    // One product per different category first, then fill up
    const picked: typeof candidates = [];
    const usedCats = new Set<string>();
    for (const p of ranked) {
      const key = (catsByProduct.get(p.id) || [])[0] || p.category || 'other';
      if (usedCats.has(key)) continue;
      usedCats.add(key);
      picked.push(p);
      if (picked.length >= limit) break;
    }
    for (const p of ranked) {
      if (picked.length >= limit) break;
      if (!picked.includes(p)) picked.push(p);
    }


    return picked.map(p => ({
      id: p.id, name: p.name, brand: p.brand, price: Number(p.price),
      originalPrice: p.original_price ? Number(p.original_price) : undefined,
      category: p.category as any,
      image: p.image, images: p.images || [p.image],
      sizes: (p.sizes as any) || [], colors: p.colors || [], description: p.description || '',
      rating: Number(p.rating) || 4.5, reviews: p.reviews || 0,
      isTrending: p.is_trending || false, isNew: p.is_new || false,
      categoryName: categoryName.get((catsByProduct.get(p.id) || [])[0] || '') || undefined,
    }));
  }, [dbProducts, links, categories, productTypes, purchasedProductIds, limit]);

  if (suggestions.length === 0) return null;

  return (
    <section className="mt-14 max-w-6xl mx-auto text-left">
      <div className="flex items-center gap-2 justify-center mb-6">
        <Sparkles className="w-5 h-5 text-primary" />
        <h2 className="font-heading text-xl md:text-2xl font-bold uppercase text-foreground">
          {language === 'ar' ? 'قد يعجبك أيضاً' : 'You May Also Like'}
        </h2>
      </div>
      <p className="font-body text-sm text-muted-foreground text-center mb-8">
        {language === 'ar'
          ? 'منتجات من فئات أخرى مختارة لك'
          : 'Hand-picked products from other categories'}
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
        {suggestions.map(p => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
};

export default CrossSellSuggestions;
