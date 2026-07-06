import { motion } from 'framer-motion';
import bagAsset from '@/assets/srk-bag.png.asset.json';
import { useLanguage } from '@/context/LanguageContext';

const OrderBagAnimation = () => {
  const { language } = useLanguage();
  const isAr = language === 'ar';

  const title = isAr ? 'ستصلك طلبيتك في هذه الحقيبة' : 'Your Order Will Arrive In This Bag';
  const subtitle = isAr
    ? 'تغليف فاخر من SRK Collection • توصيل خلال 12 ساعة في الكويت'
    : 'Premium SRK Collection packaging • Delivered in 12 hours across Kuwait';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2, duration: 0.5 }}
      className="mt-8 max-w-md mx-auto"
    >
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-white via-red-50/40 to-white shadow-lg">
        {/* Sparkles */}
        {[...Array(6)].map((_, i) => (
          <motion.span
            key={i}
            className="absolute w-1.5 h-1.5 rounded-full bg-red-500/70"
            style={{ left: `${15 + i * 12}%`, top: `${10 + (i % 3) * 25}%` }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1, 0], opacity: [0, 1, 0] }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              delay: 0.6 + i * 0.25,
              ease: 'easeInOut',
            }}
          />
        ))}

        {/* Bag with entrance + gentle float */}
        <div className="pt-6 pb-4 px-6 flex items-center justify-center">
          <motion.div
            initial={{ y: -180, opacity: 0, rotate: -8 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{
              type: 'spring',
              stiffness: 90,
              damping: 12,
              delay: 0.35,
            }}
            className="w-full"
          >
            <motion.img
              src={bagAsset.url}
              alt="SRK Collection premium delivery bag"
              className="w-full h-auto object-contain drop-shadow-xl"
              animate={{ y: [0, -6, 0] }}
              transition={{
                duration: 3.5,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: 1.2,
              }}
            />
          </motion.div>
        </div>

        {/* Text */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.4 }}
          className="px-6 pb-6 text-center"
        >
          <h3 className="font-heading text-lg md:text-xl font-bold text-foreground uppercase tracking-wide">
            {title}
          </h3>
          <p className="font-body text-xs md:text-sm text-muted-foreground mt-1.5">
            {subtitle}
          </p>
        </motion.div>

        {/* Shimmer sweep */}
        <motion.div
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent skew-x-12"
          initial={{ x: '-50%' }}
          animate={{ x: '450%' }}
          transition={{ duration: 2.2, delay: 0.6, ease: 'easeOut' }}
        />
      </div>
    </motion.div>
  );
};

export default OrderBagAnimation;
