import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Star, Heart, Minus, Plus, Truck, RefreshCw, Shield, Zap, MessageCircle, ArrowRight } from 'lucide-react';
import { useActiveProducts, useSettings } from '@/hooks/useDatabase';
import type { Product } from '@/data/products';
import { useProductVariations } from '@/hooks/useProductVariations';
import { useCart } from '@/context/CartContext';
import { useFacebookTracking } from '@/hooks/useFacebookTracking';
import { useLanguage } from '@/context/LanguageContext';
import ProductCard from '@/components/ProductCard';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ProductReviews from '@/components/ProductReviews';
import FakePurchaseNotification from '@/components/FakePurchaseNotification';
import CountdownTimer from '@/components/CountdownTimer';
import ImageZoomDialog from '@/components/ImageZoomDialog';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useSeo, SITE_URL } from '@/lib/seo';
import { isChinaProduct } from '@/lib/product-classification';
import { SneakerMotion } from '@/components/SneakerMotion';
import { Button } from '@/components/ui/button';


const ProductPage = () => {
  const { id } = useParams();
  const { data: dbProducts = [], isLoading } = useActiveProducts();
  const { data: variations = [] } = useProductVariations(id || '');
  const { addToCart, toggleWishlist, isInWishlist } = useCart();
  const { fbTrackViewContent, fbTrackAddToCart } = useFacebookTracking();
  const { t, language } = useLanguage();
  const { data: settings } = useSettings();
  const navigate = useNavigate();
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const orderBarRef = useRef<HTMLDivElement>(null);

  const allProducts = useMemo(() => dbProducts.map(p => ({
    id: p.id, name: p.name, brand: p.brand, price: Number(p.price),
    originalPrice: p.original_price ? Number(p.original_price) : undefined,
    category: p.category as Product['category'], image: p.image,
    images: p.images || [p.image], sizes: p.sizes || [], colors: p.colors || [],
    description: p.description || '', rating: Number(p.rating) || 4.5,
    reviews: p.reviews || 0, isTrending: p.is_trending || false, isNew: p.is_new || false,
    is_china: p.is_china,
  })), [dbProducts]);

  const product = allProducts.find(p => p.id === id);

  useEffect(() => {
    const bar = orderBarRef.current;
    if (!bar) return;
    const updateHeight = () => document.body.style.setProperty('--product-order-bar-height', `${bar.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    updateHeight();
    return () => {
      observer.disconnect();
      document.body.style.removeProperty('--product-order-bar-height');
    };
  }, [isLoading, product?.id]);

  useSeo({
    title: product
      ? `${product.brand} ${product.name} in Kuwait | Price ${product.price} KWD`.slice(0, 60)
      : 'Product | SRK Collection Kuwait',
    description: product
      ? `${product.brand} ${product.name} available in Kuwait for ${product.price} KWD. ${(product.description || '').replace(/\s+/g, ' ').trim()}`.slice(0, 158)
      : 'Shop authentic sneakers, sports shoes and t-shirts in Kuwait with cash on delivery.',
    path: `/product/${id ?? ''}`,
    image: product?.image,
    jsonLd: product
      ? {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          image: product.images,
          description: product.description,
          brand: { '@type': 'Brand', name: product.brand },
          offers: {
            '@type': 'Offer',
            url: `${SITE_URL}/product/${product.id}`,
            priceCurrency: 'KWD',
            price: product.price,
            availability: 'https://schema.org/InStock',
            areaServed: 'KW',
          },
        }
      : null,
  });



  // Auto-select when only one size or color option; reset image index per product
  useEffect(() => {
    if (product) {
      if (product.sizes.length === 1) setSelectedSize(product.sizes[0]);
      if (product.colors.length === 1) setSelectedColor(product.colors[0]);
      setSelectedImage(0);
    }
  }, [product?.id]);

  const selectedSizeVariations = useMemo(() => {
    if (!selectedSize) return [];
    return variations.filter(v => v.size === String(selectedSize));
  }, [variations, selectedSize]);

  const selectedSizeHasColorStock = useMemo(() => (
    selectedSizeVariations.some(v => v.color.trim() !== '')
  ), [selectedSizeVariations]);

  const selectedVariation = useMemo(() => {
    if (!selectedSize || variations.length === 0) return null;
    const exactColorMatch = selectedColor
      ? selectedSizeVariations.find(v => v.color.trim().toLowerCase() === selectedColor.trim().toLowerCase())
      : null;
    return exactColorMatch || selectedSizeVariations.find(v => v.color.trim() === '') || null;
  }, [selectedSize, selectedColor, selectedSizeVariations, variations.length]);

  const stockBySize = useMemo(() => {
    const map: Record<string, number> = {};
    variations.forEach(v => { map[v.size] = (map[v.size] || 0) + (v.stock || 0); });
    return map;
  }, [variations]);

  const stockByColorForSize = useMemo(() => {
    const map: Record<string, number> = {};
    selectedSizeVariations
      .filter(v => v.color.trim() !== '')
      .forEach(v => { map[v.color] = (map[v.color] || 0) + (v.stock || 0); });
    return map;
  }, [selectedSizeVariations]);

  const displayPrice = selectedVariation?.price ? Number(selectedVariation.price) : product?.price || 0;
  // If variations exist but no matching one for the selection, treat as out of stock
  const variationStock = variations.length > 0
    ? (selectedSize && (!selectedSizeHasColorStock || selectedColor) ? (selectedVariation?.stock ?? 0) : null)
    : null;

  useEffect(() => {
    if (product) {
      fbTrackViewContent({
        content_ids: [product.id], content_name: product.name,
        content_category: product.category, value: product.price,
      });
    }
  }, [product?.id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-32 text-center"><p className="font-body text-muted-foreground">{t('loading')}</p></div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-32 text-center">
          <h1 className="heading-display text-3xl font-bold mb-4 text-foreground">{t('product.not_found')}</h1>
          <Link to="/shop" className="text-neon font-body text-sm underline">{t('product.back_to_shop')}</Link>
        </div>
      </div>
    );
  }

  const galleryImages = Array.from(
    new Set(
      [product.image, ...(product.images || [])].filter(
        (src): src is string => !!src && src.trim() !== ''
      )
    )
  );
  if (galleryImages.length === 0) galleryImages.push('/assets/shoe-runner-1.jpg');
  const related = allProducts.filter(p => p.category === product.category && p.id !== product.id).slice(0, 4);
  const wishlisted = isInWishlist(product.id);
  const productNames = allProducts.map(p => p.name);

  // Item types like watches/perfumes have no sizes/colors — hide and skip those selections.
  // Fall back to the sizes/colors defined on the product's variations when the product
  // row itself has no sizes/colors arrays (e.g. t-shirts added via the variations table).
  const sizeOptions: any[] = (product.sizes || []).length > 0
    ? (product.sizes as any[])
    : Array.from(new Set(variations.map(v => (v.size || '').trim()).filter(Boolean)));
  const colorOptions: string[] = (product.colors || []).length > 0
    ? product.colors
    : Array.from(new Set(variations.map(v => (v.color || '').trim()).filter(Boolean)));
  const hasSizes = sizeOptions.length > 0;
  const hasColors = colorOptions.length > 0;

  const sizeSelector = hasSizes && (
    <div role="group" aria-label={t('product.select_size')}>
      <div className="mb-1.5 flex items-center justify-between gap-2 md:mb-3">
        <h3 className="font-heading font-bold uppercase tracking-wider text-xs md:text-sm text-foreground">{t('product.select_size')}</h3>
        {selectedSize && <span className="font-body text-xs font-semibold text-neon md:hidden">{selectedSize}</span>}
      </div>
      <div className="grid grid-cols-7 max-h-[20dvh] gap-1.5 overflow-y-auto md:flex md:flex-wrap md:gap-2 md:max-h-none md:overflow-visible">
        {sizeOptions.map(size => {
          const sizeOut = variations.length > 0 && (stockBySize[String(size)] ?? 0) <= 0;
          return (
            <button key={size} onClick={() => !sizeOut && setSelectedSize(size)}
              disabled={sizeOut} aria-pressed={selectedSize === size}
              title={sizeOut ? 'Out of stock' : ''}
              className={`relative min-w-0 h-9 px-1 border font-body text-xs md:text-sm font-semibold rounded-md md:w-12 md:h-12 md:rounded-sm transition-all ${selectedSize === size ? 'border-neon bg-neon text-accent-foreground glow-neon' : 'border-border text-foreground hover:border-neon/50'} ${sizeOut ? 'opacity-40 cursor-not-allowed line-through' : ''}`}>
              {size}
            </button>
          );
        })}
      </div>
    </div>
  );


  const validateSelection = () => {
    if (hasSizes && !selectedSize) { toast.error(t('product.select_size_error')); return false; }
    if (hasColors && !selectedColor) { toast.error(t('product.select_color_error')); return false; }
    if (variationStock !== null && variationStock <= 0) { toast.error(t('product.out_of_stock_error')); return false; }
    if (variationStock !== null && quantity > variationStock) {
      toast.error(`Only ${variationStock} left in stock`);
      return false;
    }
    return true;
  };

  const handleAddToCart = () => {
    if (!validateSelection()) return;
    const cartProduct = { ...product, price: displayPrice };
    addToCart(cartProduct, selectedSize, selectedColor, quantity);
    fbTrackAddToCart({
      content_ids: [product.id], content_name: product.name,
      value: displayPrice * quantity, num_items: quantity,
    });
    toast.success(`${product.name} ${t('product.added_to_cart')}`);
  };

  const handleBuyNow = () => {
    if (!validateSelection()) return;
    const cartProduct = { ...product, price: displayPrice };
    addToCart(cartProduct, selectedSize, selectedColor, quantity);
    navigate('/checkout');
  };

  const orderActions = (
    <>
      <Button onClick={handleBuyNow}
        disabled={variationStock !== null && variationStock <= 0}
        className="h-11 min-w-0 w-full gap-2 rounded-lg bg-neon px-3 font-body text-sm font-bold text-accent-foreground hover:bg-neon-glow whitespace-normal md:h-12 md:rounded-sm md:bg-primary md:text-primary-foreground md:hover:bg-primary/90">
        {t('product.buy_now')}
        <ArrowRight className="rtl:rotate-180" />
      </Button>
      <Button asChild variant="whatsapp"
        className="h-11 min-w-0 w-full gap-2 rounded-lg px-2 font-body text-xs font-bold whitespace-normal md:h-12 md:rounded-sm md:text-sm">
        <a
          href={`https://wa.me/${((settings as any)?.whatsapp_number || '96590993896').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hi! I'd like to order:\n\nProduct: ${product.name}\nBrand: ${product.brand}\nSize: ${selectedSize || 'Not selected'}\nColor: ${selectedColor || 'Not selected'}\nQuantity: ${quantity}\nPrice: ${displayPrice} KWD\n\nPlease confirm my order. Thank you!`)}`}
          target="_blank" rel="noopener noreferrer">
          <MessageCircle />
          <span className="text-center leading-tight">Order on WhatsApp</span>
        </a>
      </Button>
    </>
  );

  return (
    <div className="min-h-screen bg-background pb-[calc(var(--product-order-bar-height,5.5rem)+1rem)] md:pb-0">
      <Navbar />
      <div className="pt-16 md:pt-20 lg:pt-24">
        <div className="container mx-auto px-4 lg:px-8 py-3 md:py-8">
          <div className="flex items-center gap-2 font-body text-xs md:text-sm text-muted-foreground mb-3 md:mb-8">
            <Link to="/" className="hover:text-foreground transition-colors">{t('nav.home')}</Link><span>/</span>
            <Link to="/shop" className="hover:text-foreground transition-colors">{t('nav.shop')}</Link><span>/</span>
            <span className="hidden md:inline text-foreground">{product.name}</span>
          </div>

          <h1 className="heading-display text-xl leading-tight font-bold mb-3 text-foreground md:hidden">{product.name}</h1>
          <div className="grid lg:grid-cols-2 gap-4 md:gap-12 lg:gap-16">
            <div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                onClick={() => setZoomOpen(true)}
                data-testid="product-main-image"
                className="relative h-[min(34dvh,20rem)] md:h-auto md:aspect-square bg-card overflow-hidden rounded-lg border border-border mb-2 md:mb-4 cursor-zoom-in group">
                <img src={galleryImages[selectedImage]} alt={product.name} className="w-full h-full object-contain md:object-cover transition-transform duration-500 md:group-hover:scale-105" />
                <div className="absolute top-3 right-3 bg-background/90 backdrop-blur-sm border border-border rounded-full w-9 h-9 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <svg className="w-4 h-4 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m-3-3h6"/></svg>
                </div>
              </motion.div>
              {galleryImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {galleryImages.map((img, i) => (
                    <button key={i} onClick={() => setSelectedImage(i)}
                      className={`w-10 h-10 md:w-20 md:h-20 shrink-0 rounded-md overflow-hidden border-2 transition-all ${selectedImage === i ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/50'}`}>
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
              
              <h1 className="hidden md:block heading-display text-3xl md:text-5xl font-bold mt-1 mb-4 text-foreground">{product.name}</h1>

              <div className="flex items-center gap-3 mb-6">
                <div className="flex gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={`w-4 h-4 ${i < Math.floor(product.rating) ? 'fill-neon text-neon' : 'text-border'}`} />
                  ))}
                </div>
                <span className="font-body text-sm text-muted-foreground">({product.reviews.toLocaleString()} {t('product.reviews')})</span>
              </div>

              <CountdownTimer />

              <div className="flex items-center gap-3 mb-8">
                <span className="font-heading text-4xl font-bold text-neon">{displayPrice} KWD</span>
                {product.originalPrice && (
                  <>
                    <span className="font-body text-lg text-muted-foreground line-through">{product.originalPrice} KWD</span>
                    <span className="bg-destructive text-destructive-foreground px-2 py-1 text-xs font-body font-bold tracking-wider uppercase rounded-sm">
                      {Math.round((1 - displayPrice / product.originalPrice) * 100)}% OFF
                    </span>
                  </>
                )}
              </div>

              {variationStock !== null && (
                <p className={`font-body text-sm mb-4 ${variationStock > 0 ? 'text-green-600' : 'text-destructive'}`}>
                  {variationStock > 0 ? `${variationStock} ${t('product.in_stock')}` : t('product.out_of_stock')}
                </p>
              )}

              <p className="font-body text-muted-foreground leading-relaxed mb-8">{product.description}</p>

              {/* Sizes — only rendered for item types that use sizes */}
              <div className="hidden md:block mb-6">{sizeSelector}</div>

              {/* Colors — only rendered for item types that use colors */}
              {hasColors && (
              <div className="mb-8">
                <h3 className="font-heading font-bold uppercase tracking-wider text-sm mb-3 text-foreground">{t('product.color')}</h3>
                <div className="flex flex-wrap gap-2">
                  {colorOptions.map(color => {
                    const colorOut = variations.length > 0 && selectedSizeHasColorStock && selectedSize !== null && (stockByColorForSize[color] ?? 0) <= 0;
                    return (
                      <button key={color} onClick={() => !colorOut && setSelectedColor(color)}
                        disabled={colorOut}
                        title={colorOut ? 'Out of stock for selected size' : ''}
                        className={`px-4 py-2 border font-body text-sm font-medium rounded-sm transition-all ${selectedColor === color ? 'border-neon bg-neon text-accent-foreground' : 'border-border text-foreground hover:border-neon/50'} ${colorOut ? 'opacity-40 cursor-not-allowed line-through' : ''}`}>
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
              )}

              <div className="flex items-center gap-4 mb-8">
                <div className="flex items-center border border-border rounded-sm">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-10 h-12 flex items-center justify-center hover:bg-card transition-colors"><Minus className="w-4 h-4" /></button>
                  <span className="w-12 h-12 flex items-center justify-center font-body text-sm font-bold">{quantity}</span>
                  <button onClick={() => setQuantity(quantity + 1)} className="w-10 h-12 flex items-center justify-center hover:bg-card transition-colors"><Plus className="w-4 h-4" /></button>
                </div>
                <button onClick={handleAddToCart}
                  disabled={variationStock !== null && variationStock <= 0}
                  className="flex-1 h-12 bg-neon text-accent-foreground font-body text-sm font-bold tracking-wider uppercase hover:bg-neon-glow transition-all duration-300 glow-neon rounded-sm disabled:opacity-50 disabled:cursor-not-allowed">
                  {variationStock !== null && variationStock <= 0 ? t('product.out_of_stock') : t('product.add_to_cart')}
                </button>
                <button onClick={() => toggleWishlist(product.id)}
                  className={`w-12 h-12 border flex items-center justify-center rounded-sm transition-all ${wishlisted ? 'border-neon bg-neon/10' : 'border-border hover:border-neon/50'}`}>
                  <Heart className={`w-5 h-5 ${wishlisted ? 'fill-neon text-neon' : 'text-foreground'}`} />
                </button>
              </div>

              <div className="hidden md:grid gap-3 mb-8">{orderActions}</div>

              <div className="space-y-3 border-t border-border pt-6">
                {[
                  { icon: Shield, text: isChinaProduct(product)
                    ? (language === 'ar' ? 'الصين · سعر اقتصادي' : 'China · Affordable Price')
                    : (settings as any)?.badge_authentic || t('product.authentic') },
                  { icon: Truck, text: (settings as any)?.badge_free_delivery || t('product.free_delivery') },
                  { icon: RefreshCw, text: (settings as any)?.badge_return_policy || t('product.return_policy') },
                  { icon: Zap, text: (settings as any)?.badge_cod || t('product.cod') },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 font-body text-sm text-muted-foreground">
                    <item.icon className="w-4 h-4 text-neon shrink-0" />{item.text}
                  </div>
                ))}
              </div>
            </motion.div>
          </div>

          {/shoe|sneaker|running|basketball|lifestyle/i.test(product.category) && (
            <section className="mt-12 grid grid-cols-2 gap-4 border-y border-border py-6 md:gap-6">
              <SneakerMotion scene="laces" />
              <SneakerMotion scene="care" />
            </section>
          )}

          <ProductReviews productId={product.id} isChina={isChinaProduct(product)} />

          {related.length > 0 && (
            <section className="mt-20 pt-10 border-t border-border">
              <h2 className="heading-display text-2xl md:text-4xl font-bold mb-10 text-foreground">{t('product.related')}</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                {related.map(p => <ProductCard key={p.id} product={p} />)}
              </div>
            </section>
          )}
        </div>
      </div>
      <FakePurchaseNotification productNames={productNames} />
      <ImageZoomDialog
        images={galleryImages}
        startIndex={selectedImage}
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        alt={product.name}
      />
      <Footer />
      <div ref={orderBarRef} aria-label="Product order options" data-testid="product-order-bar" className="fixed inset-x-0 bottom-0 z-40 space-y-2 rounded-t-xl border-t border-border bg-background px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_hsl(var(--foreground)/0.08)] md:hidden">
        {sizeSelector}
        <div className="grid grid-cols-2 gap-3">{orderActions}</div>
      </div>
    </div>
  );
};

export default ProductPage;
