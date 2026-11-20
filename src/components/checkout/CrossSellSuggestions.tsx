import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { useActiveProducts } from '@/hooks/useDatabase';
import { useActiveCategories } from '@/hooks/useCategories';
import { useAllProductCategories } from '@/hooks/useProductCategories';
import { useActiveProductTypes } from '@/hooks/useProductTypes';
import { useLanguage } from '@/context/LanguageContext';
import type { Product } from '@/data/products';
import { isSockProduct, selectCrossSellProducts } from '@/lib/cross-sell';
import { SneakerMotion } from '@/components/SneakerMotion';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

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

    const catsByProduct = new Map<string, string[]>();
    links.forEach(l => {
      const arr = catsByProduct.get(l.product_id) || [];
      arr.push(l.category_id);
      catsByProduct.set(l.product_id, arr);
    });
    const categoryName = new Map(categories.map(c => [c.id, c.name]));

    const picked = selectCrossSellProducts(dbProducts, purchasedProductIds, productTypes, categories, links, limit);
    return picked.map(p => ({
      id: p.id, name: p.name, brand: p.brand, price: Number(p.price),
      originalPrice: p.original_price ? Number(p.original_price) : undefined,
      category: p.category as any,
      image: p.image, images: p.images || [p.image],
      sizes: (p.sizes as any) || [], colors: p.colors || [], description: p.description || '',
      rating: Number(p.rating) || 4.5, reviews: p.reviews || 0,
      isTrending: p.is_trending || false, isNew: p.is_new || false,
      isSock: isSockProduct(p, productTypes, categories, links),
      categoryName: categoryName.get((catsByProduct.get(p.id) || [])[0] || '') || undefined,
    }));
  }, [dbProducts, links, categories, productTypes, purchasedProductIds, limit]);

  if (suggestions.length === 0) return null;
  const sockSuggestions = suggestions.filter(p => 'isSock' in p && p.isSock);
  const otherSuggestions = suggestions.filter(p => !('isSock' in p && p.isSock));

  return (
    <section className="mt-14 max-w-6xl mx-auto text-left">
      {sockSuggestions.length > 0 && (
        <div className="mb-10 border-y border-border py-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-2xl font-bold uppercase text-foreground">
                {language === 'ar' ? 'أكمل راحتك بالجوارب' : 'Complete your fit with socks'}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {language === 'ar' ? 'راحة لكل خطوة' : 'A little extra comfort for every step.'}
              </p>
            </div>
            <Button asChild variant="outline"><Link to="/shop?type=socks">{language === 'ar' ? 'تسوق الجوارب' : 'Shop socks'}</Link></Button>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:gap-6">
            <div className="col-span-2 self-center md:col-span-1"><SneakerMotion scene="socks" caption={false} /></div>
            {sockSuggestions.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </div>
      )}
      {otherSuggestions.length > 0 && <>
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
        {otherSuggestions.map(p => <ProductCard key={p.id} product={p} />)}
      </div>
      </>}
    </section>
  );
};

export default CrossSellSuggestions;
