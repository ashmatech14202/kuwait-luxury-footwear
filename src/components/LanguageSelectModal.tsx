import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Globe } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

const LanguageSelectModal = () => {
  const { setLanguage } = useLanguage();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;
    const chosen = localStorage.getItem('visitor_language_selected');
    const stored = localStorage.getItem('visitor_language');
    if (!chosen && !stored) {
      setOpen(true);
    }
  }, [location.pathname]);

  const choose = (lang: 'en' | 'ar') => {
    setLanguage(lang);
    localStorage.setItem('visitor_language_selected', '1');
    setOpen(false);
  };

  if (location.pathname.startsWith('/admin')) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { localStorage.setItem('visitor_language_selected', '1'); setOpen(false); } }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
              <Globe className="w-6 h-6 text-accent" />
            </div>
          </div>
          <DialogTitle className="text-center font-display tracking-wider uppercase">
            Choose Language / اختر اللغة
          </DialogTitle>
          <DialogDescription className="text-center">
            Select your preferred language to continue
            <br />
            <span dir="rtl">اختر لغتك المفضلة للمتابعة</span>
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <Button
            variant="outline"
            className="h-16 flex flex-col gap-1 font-body"
            onClick={() => choose('en')}
          >
            <span className="text-lg font-bold">English</span>
            <span className="text-xs text-muted-foreground">EN</span>
          </Button>
          <Button
            variant="outline"
            className="h-16 flex flex-col gap-1 font-body"
            onClick={() => choose('ar')}
          >
            <span className="text-lg font-bold" dir="rtl">العربية</span>
            <span className="text-xs text-muted-foreground">AR</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default LanguageSelectModal;
