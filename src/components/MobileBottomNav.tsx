import { Link, useLocation } from 'react-router-dom';
import { Home, ShoppingBag, Heart, ShoppingCart, Menu } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useActiveCategories } from '@/hooks/useCategories';
import LanguageSwitcher from '@/components/LanguageSwitcher';

const MobileBottomNavInner = () => {
  const { cartCount } = useCart();
  const { t } = useLanguage();
  const { data: categories = [] } = useActiveCategories();
  const [menuOpen, setMenuOpen] = useState(false);

  const topCategories = categories.filter(c => !c.parent_id);
  const { pathname } = useLocation();

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    return pathname.startsWith(path);
  };

  const items = [
    { to: '/', label: t('nav.home') || 'Home', icon: Home, key: 'home' },
    { to: '/shop', label: t('nav.shop') || 'Shop', icon: ShoppingBag, key: 'shop' },
    { to: '/wishlist', label: 'Wishlist', icon: Heart, key: 'wish' },
    { to: '/cart', label: 'Cart', icon: ShoppingCart, key: 'cart', badge: cartCount },
  ];

  return (
    <>
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-xl border-t border-border pt-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] shadow-[0_-4px_20px_rgba(0,0,0,0.04)]"
        aria-label="Mobile navigation"
      >
        <ul className="flex items-stretch justify-around">
          {items.map(item => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <li key={item.key} className="flex-1">
                <Link
                  to={item.to}
                  className="flex flex-col items-center gap-1 py-1.5 active:scale-95 transition-transform"
                >
                  <div className="relative">
                    <Icon
                      className={`w-[22px] h-[22px] transition-colors ${
                        active ? 'text-neon' : 'text-muted-foreground'
                      }`}
                      strokeWidth={active ? 2.4 : 1.8}
                    />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 bg-neon text-accent-foreground rounded-full text-[10px] flex items-center justify-center font-bold leading-none">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={`text-[10px] font-body uppercase tracking-wider ${
                      active ? 'text-neon font-bold' : 'text-muted-foreground font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`h-0.5 w-6 rounded-full transition-all ${
                      active ? 'bg-neon' : 'bg-transparent'
                    }`}
                  />
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <button className="w-full flex flex-col items-center gap-1 py-1.5 active:scale-95 transition-transform">
                  <Menu className="w-[22px] h-[22px] text-muted-foreground" strokeWidth={1.8} />
                  <span className="text-[10px] font-body uppercase tracking-wider text-muted-foreground font-medium">
                    Menu
                  </span>
                  <span className="h-0.5 w-6 rounded-full bg-transparent" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[85vw] sm:w-96 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="font-heading uppercase tracking-wider text-left">
                    Browse
                  </SheetTitle>
                </SheetHeader>
                <div className="mt-6 flex flex-col gap-1 font-body text-sm tracking-widest uppercase font-medium">
                  <Link onClick={() => setMenuOpen(false)} to="/" className="py-3 border-b border-border hover-neon">
                    {t('nav.home')}
                  </Link>
                  <Link onClick={() => setMenuOpen(false)} to="/shop" className="py-3 border-b border-border hover-neon">
                    {t('nav.shop')}
                  </Link>
                  {topCategories.map(cat => (
                    <Link
                      key={cat.id}
                      onClick={() => setMenuOpen(false)}
                      to={`/shop?category=${cat.slug}`}
                      className="py-3 border-b border-border hover-neon"
                    >
                      {cat.name}
                    </Link>
                  ))}
                  <Link onClick={() => setMenuOpen(false)} to="/about" className="py-3 border-b border-border hover-neon">
                    About
                  </Link>
                  <Link onClick={() => setMenuOpen(false)} to="/contact" className="py-3 border-b border-border hover-neon">
                    Contact
                  </Link>
                  <div className="pt-6">
                    <LanguageSwitcher />
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </li>
        </ul>
      </nav>
      {/* Spacer so page content isn't covered by the fixed nav */}
      <div className="md:hidden h-20" aria-hidden />
    </>
  );
};

const MobileBottomNav = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/admin') || pathname.startsWith('/product/')) return null;
  return <MobileBottomNavInner />;
};

export default MobileBottomNav;
