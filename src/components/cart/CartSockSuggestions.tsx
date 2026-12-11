import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import { useActiveProducts } from '@/hooks/useDatabase';
import { useActiveCategories } from '@/hooks/useCategories';
import { useAllProductCategories } from '@/hooks/useProductCategories';
import { useActiveProductTypes } from '@/hooks/useProductTypes';
import { useAllVariationsForProducts, type ProductVariation } from '@/hooks/useProductVariations';
import { useFacebookTracking } from '@/hooks/useFacebookTracking';
import { selectCartSockProducts } from '@/lib/cross-sell';
import type { DbProduct } from '@/hooks/useDatabase';
import type { Product } from '@/data/products';
import { Button } from '@/components/ui/button';

const toCartProduct = (product: DbProduct, price = Number(product.price)): Product => ({
  id: product.id,
  name: product.name,
  brand: product.brand,
  price,
  originalPrice: product.original_price ? Number(product.original_price) : undefined,
  category: product.category as Product['category'],
  image: product.image,
  images: product.images || [product.image],
  sizes: (product.sizes as Product['sizes']) || [],
  colors: product.colors || [],
  description: product.description || '',
  rating: Number(product.rating) || 4.5,
  reviews: product.reviews || 0,
  isTrending: product.is_trending || false,
  isNew: product.is_new || false,
});

function SockSuggestionCard({ product, variations }: { product: DbProduct; variations: ProductVariation[] }) {
  const { addToCart } = useCart();
  const { language, t } = useLanguage();
  const { fbTrackAddToCart } = useFacebookTracking();
  const availableVariations = useMemo(() => variations.filter(v => v.stock > 0), [variations]);
  const [selectedVariationId, setSelectedVariationId] = useState('');
  const [selectedSize, setSelectedSize] = useState<number>(product.sizes?.[0] || 0);
  const [selectedColor, setSelectedColor] = useState(product.colors?.[0] || '');

  useEffect(() => {
    if (!availableVariations.some(v => v.id === selectedVariationId)) {
      setSelectedVariationId(availableVariations[0]?.id || '');
    }
  }, [availableVariations, selectedVariationId]);

  const selectedVariation = availableVariations.find(v => v.id === selectedVariationId);
  const price = selectedVariation?.price != null ? Number(selectedVariation.price) : Number(product.price);
  const hasVariations = variations.length > 0;

  const handleAdd = () => {
    if (hasVariations && !selectedVariation) return;
    const size = selectedVariation?.size || selectedSize || 0;
    const color = selectedVariation?.color || selectedColor || '';
    addToCart(toCartProduct(product, price), size as number, color, 1);
    fbTrackAddToCart({
      content_ids: [product.id],
      content_name: product.name,
      value: price,
      num_items: 1,
    });
    toast.success(language === 'ar' ? 'تمت إضافة الجوارب إلى السلة' : `${product.name} ${t('product.added_to_cart')}`);
  };

  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-4 rounded-lg border border-border bg-background p-3 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-5 sm:p-4">
      <Link to={`/product/${product.id}`} className="aspect-square self-start overflow-hidden rounded-md bg-card">
        <img src={product.image} alt={product.name} className="h-full w-full object-cover transition-transform duration-300 hover:scale-105" loading="lazy" />
      </Link>
      <div className="min-w-0">
        <Link to={`/product/${product.id}`} className="line-clamp-2 font-heading text-sm font-bold uppercase tracking-wide text-foreground hover:text-primary sm:text-base">
          {product.name}
        </Link>
        <div className="mt-1 flex items-center gap-2 font-body text-sm">
          <span className="font-bold text-neon">{price.toFixed(2)} KWD</span>
          {product.original_price && <span className="text-xs text-muted-foreground line-through">{Number(product.original_price).toFixed(2)} KWD</span>}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          {hasVariations ? (
            <select
              aria-label={language === 'ar' ? `اختر مقاس ${product.name}` : `Choose ${product.name} size`}
              value={selectedVariationId}
              onChange={e => setSelectedVariationId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-body text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
            >
              {availableVariations.map(variation => (
                <option key={variation.id} value={variation.id}>
                  {[variation.size && `${language === 'ar' ? 'مقاس' : 'Size'} ${variation.size}`, variation.color].filter(Boolean).join(' · ') || (language === 'ar' ? 'قياسي' : 'Standard')}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex min-w-0 flex-1 gap-2">
              {(product.sizes?.length || 0) > 1 && (
                <select aria-label={language === 'ar' ? 'اختر المقاس' : 'Choose size'} value={selectedSize} onChange={e => setSelectedSize(Number(e.target.value))} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 font-body text-xs text-foreground">
                  {product.sizes.map(size => <option key={size} value={size}>{language === 'ar' ? 'مقاس' : 'Size'} {size}</option>)}
                </select>
              )}
              {(product.colors?.length || 0) > 1 && (
                <select aria-label={language === 'ar' ? 'اختر اللون' : 'Choose color'} value={selectedColor} onChange={e => setSelectedColor(e.target.value)} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 font-body text-xs text-foreground">
                  {product.colors.map(color => <option key={color} value={color}>{color}</option>)}
                </select>
              )}
            </div>
          )}
          <Button onClick={handleAdd} disabled={hasVariations && !selectedVariation} className="h-10 shrink-0 gap-2 px-4 font-body text-xs font-bold uppercase tracking-wide">
            <Plus className="h-4 w-4" /> {language === 'ar' ? 'أضف للسلة' : 'Add to cart'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function CartSockSuggestions() {
  const { items } = useCart();
  const { language } = useLanguage();
  const { data: products = [], isLoading } = useActiveProducts();
  const { data: categories = [] } = useActiveCategories();
  const { data: links = [] } = useAllProductCategories();
  const { data: productTypes = [] } = useActiveProductTypes();
  const cartIds = useMemo(() => items.map(item => item.product.id), [items]);
  const candidates = useMemo(
    () => selectCartSockProducts(products, cartIds, productTypes, categories, links),
    [products, cartIds, productTypes, categories, links],
  );
  const productIds = useMemo(() => candidates.map(product => product.id), [candidates]);
  const { data: variations = [], isLoading: variationsLoading } = useAllVariationsForProducts(productIds);
  const suggestions = useMemo(() => candidates.filter(product => {
    const productVariations = variations.filter(v => v.product_id === product.id);
    return productVariations.length === 0 || productVariations.some(v => v.stock > 0);
  }).slice(0, 2), [candidates, variations]);

  if (isLoading || variationsLoading || suggestions.length === 0) return null;

  return (
    <section aria-labelledby="cart-socks-heading" className="overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 via-background to-background p-4 sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-primary">
            <Sparkles className="h-4 w-4" />
            <span className="font-body text-[11px] font-bold uppercase tracking-[0.18em]">{language === 'ar' ? 'إضافة مثالية' : 'A perfect add-on'}</span>
          </div>
          <h2 id="cart-socks-heading" className="font-heading text-xl font-bold uppercase text-foreground sm:text-2xl">
            {language === 'ar' ? 'لا تنسَ الجوارب!' : 'Don’t forget the socks'}
          </h2>
          <p className="mt-1 font-body text-xs text-muted-foreground sm:text-sm">
            {language === 'ar' ? 'راحة إضافية مع طلبك — أضفها قبل إتمام الشراء.' : 'Extra comfort for your order — add a pair before checkout.'}
          </p>
        </div>
        <Link to="/shop?type=socks" className="hidden shrink-0 items-center gap-1 font-body text-xs font-bold text-primary hover:underline sm:flex">
          {language === 'ar' ? 'كل الجوارب' : 'View all'} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </Link>
      </div>
      <div className="space-y-3">
        {suggestions.map(product => (
          <SockSuggestionCard key={product.id} product={product} variations={variations.filter(v => v.product_id === product.id)} />
        ))}
      </div>
    </section>
  );
}
