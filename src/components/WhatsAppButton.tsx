import { MessageCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { useSettings } from '@/hooks/useDatabase';
import { getAttribution } from '@/lib/attribution';

const WhatsAppButton = () => {
  const { data: settings } = useSettings();
  const location = useLocation();
  const storefrontRoutes = ['/', '/shop', '/product', '/cart', '/checkout', '/wishlist', '/about', '/contact'];
  const isStorefront = storefrontRoutes.some((route) =>
    route === '/' ? location.pathname === '/' : location.pathname === route || location.pathname.startsWith(`${route}/`)
  );
  const raw = (settings as any)?.whatsapp_number || '96590993896';
  const phoneNumber = raw.replace(/[^0-9]/g, '');

  // Include attribution hint if coming from Facebook Ads
  const attr = getAttribution();
  const isFromFacebook = attr?.utm_source?.toLowerCase().includes('facebook') || attr?.utm_source?.toLowerCase().includes('fb') || !!attr?.fbclid;
  const baseMessage = 'Hi! I am interested in your shoes. Can you help me?';
  const message = encodeURIComponent(isFromFacebook ? `${baseMessage} (Came from Facebook)` : baseMessage);

  if (!phoneNumber) return null;
  if (!isStorefront) return null;

  return (
    <motion.a
      href={`https://wa.me/${phoneNumber}?text=${message}`}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-24 right-4 md:bottom-6 md:right-6 z-50 w-14 h-14 bg-[#25D366] rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ delay: 1, type: 'spring' }}
      aria-label="Chat on WhatsApp"
    >
      <MessageCircle className="w-7 h-7 text-white" />
    </motion.a>
  );
};

export default WhatsAppButton;
