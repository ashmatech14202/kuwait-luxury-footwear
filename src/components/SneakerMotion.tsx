import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';
import sneaker from '@/assets/store-motion/sneaker-on.mp4.asset.json';
import sneakerPoster from '@/assets/store-motion/sneaker-on.webp.asset.json';
import socks from '@/assets/store-motion/socks-on.mp4.asset.json';
import socksPoster from '@/assets/store-motion/socks-on.webp.asset.json';
import laces from '@/assets/store-motion/laces-tied.mp4.asset.json';
import lacesPoster from '@/assets/store-motion/laces-tied.webp.asset.json';
import care from '@/assets/store-motion/shoe-care.mp4.asset.json';
import carePoster from '@/assets/store-motion/shoe-care.webp.asset.json';

const scenes = {
  sneaker: { video: sneaker.url, poster: sneakerPoster.url, en: 'Step into your day', ar: 'ابدأ يومك بخطوة' },
  socks: { video: socks.url, poster: socksPoster.url, en: 'Comfort starts here', ar: 'الراحة تبدأ هنا' },
  laces: { video: laces.url, poster: lacesPoster.url, en: 'Lace up. Go.', ar: 'اربط حذاءك وانطلق' },
  care: { video: care.url, poster: carePoster.url, en: 'Keep them fresh', ar: 'حافظ على أناقتها' },
};
export type SneakerScene = keyof typeof scenes;

export function SneakerMotion({ scene, caption = true }: { scene: SneakerScene; caption?: boolean }) {
  const { language } = useLanguage();
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const inView = useInView(container, { amount: 0.2 });
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const item = scenes[scene];
  const label = language === 'ar' ? item.ar : item.en;

  useEffect(() => {
    if (inView && !reduced) setLoaded(true);
  }, [inView, reduced]);
  useEffect(() => {
    const update = () => {
      const element = video.current;
      if (!element) return;
      if (inView && !reduced && !paused && !document.hidden) element.play().catch(() => {});
      else element.pause();
    };
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [inView, reduced, paused, loaded]);

  return (
    <div ref={container} className="min-w-0">
      <div className="relative aspect-video overflow-hidden rounded-md bg-muted">
        <video ref={video} src={loaded ? item.video : undefined} poster={item.poster}
          muted loop playsInline preload="none" aria-label={label} className="h-full w-full object-contain" />
        {!reduced && (
          <Button size="icon" variant="secondary" onClick={() => setPaused(v => !v)}
            aria-label={paused ? (language === 'ar' ? 'تشغيل' : 'Play animation') : (language === 'ar' ? 'إيقاف مؤقت' : 'Pause animation')}
            title={paused ? 'Play' : 'Pause'} className="absolute bottom-2 end-2 h-8 w-8 bg-background/90 text-foreground">
            {paused ? <Play /> : <Pause />}
          </Button>
        )}
      </div>
      {caption && <p className="mt-3 font-heading text-base font-bold uppercase text-foreground">{label}</p>}
    </div>
  );
}

export default function SneakerRituals() {
  const { language } = useLanguage();
  return (
    <section className="border-y border-border bg-secondary/40 py-10 md:py-14">
      <div className="container mx-auto px-4 lg:px-8">
        <h2 className="mb-6 font-heading text-2xl font-bold uppercase text-foreground md:text-3xl">
          {language === 'ar' ? 'كل خطوة مهمة' : 'Every step counts'}
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
          {(Object.keys(scenes) as SneakerScene[]).map(scene => <SneakerMotion key={scene} scene={scene} />)}
        </div>
      </div>
    </section>
  );
}