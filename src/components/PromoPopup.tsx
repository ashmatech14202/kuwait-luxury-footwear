import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import promoImage from '@/assets/tshirt-combo-popup.png.asset.json';

const STORAGE_KEY = 'promo_popup_tshirt_combo_seen_at';
export const PROMO_FORCE_KEY = 'promo_popup_tshirt_force';
const COOLDOWN_MS = 24 * 60 * 60 * 1000; // show at most once a day
const DELAY_MS = 5000; // let the visitor look around first
const FORCE_DELAY_MS = 2500; // after an order, show it a bit sooner

const PromoPopup = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;

    // Forced right after a purchase that didn't include a T-shirt — bypasses the daily cooldown
    const forced = localStorage.getItem(PROMO_FORCE_KEY) === '1';
    if (location.pathname.startsWith('/checkout') && !forced) return;

    if (!forced) {
      const last = Number(localStorage.getItem(STORAGE_KEY) || 0);
      if (Date.now() - last < COOLDOWN_MS) return;
    }

    const langChosen = () =>
      !!localStorage.getItem('visitor_language_selected') || !!localStorage.getItem('visitor_language');

    let interval: ReturnType<typeof setInterval> | undefined;
    const timer = setTimeout(() => {
      const show = () => {
        localStorage.removeItem(PROMO_FORCE_KEY);
        setOpen(true);
      };
      // Don't open while the language chooser is up — it blocks clicks on this popup
      if (langChosen()) show();
      else interval = setInterval(() => { if (langChosen()) { clearInterval(interval); show(); } }, 500);
    }, forced ? FORCE_DELAY_MS : DELAY_MS);
    return () => { clearTimeout(timer); if (interval) clearInterval(interval); };

  }, [location.pathname]);

  const close = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setOpen(false);
  };

  const go = () => {
    close();
    navigate('/shop?type=tshirt');
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] pointer-events-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Men's T-Shirt Combo offer"
    >
      <div
        className="relative w-full max-w-lg animate-in zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={close}
          aria-label="Close"
          className="absolute -top-3 -right-3 z-10 flex items-center justify-center w-10 h-10 rounded-full bg-background text-foreground shadow-lg hover:bg-muted transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
        <button onClick={go} className="block w-full rounded-2xl overflow-hidden shadow-2xl">
          <img
            src={promoImage.url}
            alt="Men's T-Shirt Combo — 4 T-shirts for 11.99 KWD"
            className="w-full h-auto object-contain"
          />
        </button>
      </div>
    </div>,
    document.body
  );
};

export default PromoPopup;
