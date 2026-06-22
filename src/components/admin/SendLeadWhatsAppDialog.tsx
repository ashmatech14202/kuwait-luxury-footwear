import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MessageCircle, Send, Cloud } from 'lucide-react';
import { useSettings } from '@/hooks/useDatabase';
import type { CheckoutLead } from '@/hooks/useCheckoutLeads';
import { sendViaCloudAPI, openWaMe, sanitizeWaPhone } from '@/lib/whatsapp-send';
import { toast } from 'sonner';
import { buildLeadTemplatePayload } from '@/lib/whatsapp-template-payload';

interface Props {
  lead: CheckoutLead;
  trigger?: ReactNode;
}

const sanitizePhone = (phone: string) => phone.replace(/[^\d]/g, '');

const buildTemplates = (lead: CheckoutLead, siteName: string) => {
  const name = lead.customer_name?.trim() || 'Customer';
  const total = `${Number(lead.cart_total).toFixed(3)} KWD`;
  const items = (lead.cart_items as any[]) || [];
  const itemsLines = items.length
    ? items
        .map((i: any) => {
          const n = i.productName || i.name || 'Item';
          const size = i.size ? ` (Size ${i.size})` : '';
          const color = i.color ? ` · ${i.color}` : '';
          const qty = i.quantity || 1;
          const sub = ((Number(i.price) || 0) * qty).toFixed(3);
          return `• ${n}${size}${color} ×${qty} = ${sub} KWD`;
        })
        .join('\n')
    : '—';
  const firstItem = items[0]?.productName || items[0]?.name || 'your item';

  return {
    reminder: `Hi ${name}! 👋\n\nThis is ${siteName}. We noticed you were checking out but didn't complete your order. Your cart is still saved:\n\n${itemsLines}\n\n*Total: ${total}*\n\nWould you like us to confirm & deliver it for you today? Just reply *YES* and we'll take care of the rest. 🚚💨\n\n— ${siteName} Team`,
    discount: `Hello ${name}! 🎁\n\nWe saw you almost ordered *${firstItem}* from ${siteName} but didn't finish checkout.\n\nGood news — we'd like to offer you a *special 10% discount* if you confirm today!\n\nYour cart:\n${itemsLines}\n\n*Total: ${total}* (before discount)\n\nReply *CONFIRM* and we'll place the order with your discount applied + Cash on Delivery + FREE shipping across Kuwait. 🇰🇼\n\n— ${siteName} Team`,
    stock_warning: `Hi ${name}, ⏰\n\nQuick heads-up from ${siteName} — the items in your cart are *almost out of stock*:\n\n${itemsLines}\n\n*Total: ${total}*\n\nDon't lose your size! Reply *YES* now and we'll secure it for you and deliver with Cash on Delivery. 🚚\n\n— ${siteName} Team`,
    help: `Hello ${name}! 👋\n\nThis is ${siteName}. We noticed you started checking out but didn't complete the order. Did you face any issue? 🤔\n\n• Problem with payment? 💳\n• Need help choosing size/color? 👟\n• Question about delivery? 🚚\n\nJust reply here — we'll personally help you finish your order. ❤️\n\nYour cart total: *${total}*\n\n— ${siteName} Team`,
    cod_offer: `Dear ${name}, 💵\n\nNoticed you didn't complete your order at ${siteName}. No worries — you can pay *Cash on Delivery* (no advance payment needed!).\n\n${itemsLines}\n\n*Total: ${total}*\n🚚 FREE delivery across Kuwait\n💵 Pay only when you receive\n\nReply *YES* to confirm and we'll deliver within 1-2 days.\n\n— ${siteName} Team 🇰🇼`,
    last_chance: `Hi ${name}, ⚠️\n\n*Last reminder* from ${siteName} — your cart will expire soon and items will be released to other customers.\n\n${itemsLines}\n\n*Total: ${total}*\n\nIf you still want it, reply *CONFIRM* now and we'll deliver today/tomorrow with Cash on Delivery. Otherwise we'll release the stock. 🙏\n\n— ${siteName} Team`,
    custom: `Hi ${name},\n\n`,
  } as const;
};

const buildArabicTemplates = (lead: CheckoutLead, siteName: string) => {
  const name = lead.customer_name?.trim() || 'عميلنا العزيز';
  const total = `${Number(lead.cart_total).toFixed(3)} د.ك`;
  const items = (lead.cart_items as any[]) || [];
  const itemsLines = items.length
    ? items
        .map((i: any) => {
          const n = i.productName || i.name || 'منتج';
          const size = i.size ? ` (المقاس ${i.size})` : '';
          const color = i.color ? ` · اللون ${i.color}` : '';
          const qty = i.quantity || 1;
          const sub = ((Number(i.price) || 0) * qty).toFixed(3);
          return `• ${n}${size}${color} ×${qty} = ${sub} د.ك`;
        })
        .join('\n')
    : '—';
  const firstItem = items[0]?.productName || items[0]?.name || 'المنتج';

  return {
    reminder: `مرحبا ${name}! 👋\n\nنحن ${siteName}. لاحظنا أنك كنت تنهي طلبك لكن لم تكمل الشراء. سلتك ما زالت محفوظة:\n\n${itemsLines}\n\n*الإجمالي: ${total}*\n\nهل تريد أن نؤكد الطلب ونوصله لك اليوم؟ فقط رد بـ *YES* وسنقوم بالباقي. 🚚💨\n\n— فريق ${siteName}`,
    discount: `مرحبا ${name}! 🎁\n\nلاحظنا أنك كنت على وشك طلب *${firstItem}* من ${siteName} لكن لم تكمل.\n\nأخبار سارة — نقدم لك *خصم 10%* إذا أكدت الطلب اليوم!\n\nمحتويات سلتك:\n${itemsLines}\n\n*الإجمالي: ${total}* (قبل الخصم)\n\nرد بـ *CONFIRM* وسنطبق الخصم + توصيل مجاني + دفع عند الاستلام في جميع مناطق الكويت. 🇰🇼\n\n— فريق ${siteName}`,
    stock_warning: `مرحبا ${name}، ⏰\n\nتنبيه سريع من ${siteName} — المنتجات في سلتك *على وشك النفاد*:\n\n${itemsLines}\n\n*الإجمالي: ${total}*\n\nلا تفوت مقاسك! رد بـ *YES* الآن وسنحجزه لك مع توصيل ودفع عند الاستلام. 🚚\n\n— فريق ${siteName}`,
    help: `مرحبا ${name}! 👋\n\nنحن ${siteName}. لاحظنا أنك بدأت الطلب لكن لم تكمل. هل واجهت أي مشكلة؟ 🤔\n\n• مشكلة في الدفع؟ 💳\n• تحتاج مساعدة في اختيار المقاس/اللون؟ 👟\n• سؤال عن التوصيل؟ 🚚\n\nفقط رد هنا — وسنساعدك شخصياً لإنهاء طلبك. ❤️\n\nإجمالي سلتك: *${total}*\n\n— فريق ${siteName}`,
    cod_offer: `عزيزي ${name}، 💵\n\nلاحظنا أنك لم تكمل طلبك في ${siteName}. لا تقلق — يمكنك الدفع *عند الاستلام* (لا حاجة لدفع مقدم!).\n\n${itemsLines}\n\n*الإجمالي: ${total}*\n🚚 توصيل مجاني في جميع مناطق الكويت\n💵 ادفع فقط عند استلام طلبك\n\nرد بـ *YES* للتأكيد وسنوصل لك خلال 1-2 يوم.\n\n— فريق ${siteName} 🇰🇼`,
    last_chance: `مرحبا ${name}، ⚠️\n\n*تذكير أخير* من ${siteName} — سلتك ستنتهي قريباً وسنحرر المنتجات للعملاء الآخرين.\n\n${itemsLines}\n\n*الإجمالي: ${total}*\n\nإذا كنت ما زلت تريدها، رد بـ *CONFIRM* الآن وسنوصل لك اليوم/غداً مع دفع عند الاستلام. وإلا سنحرر المخزون. 🙏\n\n— فريق ${siteName}`,
    custom: `مرحبا ${name}،\n\n`,
  } as const;
};


type TemplateKey = keyof ReturnType<typeof buildTemplates>;

const templateLabels: Record<TemplateKey, { en: string; ar: string }> = {
  reminder: { en: '🛒 Cart Reminder', ar: '🛒 تذكير بالسلة' },
  discount: { en: '🎁 10% Discount', ar: '🎁 خصم 10%' },
  stock_warning: { en: '⏰ Low Stock', ar: '⏰ مخزون منخفض' },
  help: { en: '❓ Need Help?', ar: '❓ هل تحتاج مساعدة؟' },
  cod_offer: { en: '💵 COD Offer', ar: '💵 عرض الدفع عند الاستلام' },
  last_chance: { en: '⚠️ Last Chance', ar: '⚠️ فرصة أخيرة' },
  custom: { en: '✍️ Custom', ar: '✍️ رسالة مخصصة' },
};

const SendLeadWhatsAppDialog = ({ lead, trigger }: Props) => {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';

  const enTemplates = useMemo(() => buildTemplates(lead, siteName), [lead, siteName]);
  const arTemplates = useMemo(() => buildArabicTemplates(lead, siteName), [lead, siteName]);
  const templates = lang === 'ar' ? arTemplates : enTemplates;

  const [templateKey, setTemplateKey] = useState<TemplateKey>('reminder');
  const [message, setMessage] = useState<string>(enTemplates.reminder);

  useEffect(() => {
    if (open) {
      setTemplateKey('reminder');
      setMessage(lang === 'ar' ? arTemplates.reminder : enTemplates.reminder);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead.id]);

  useEffect(() => {
    setMessage(templates[templateKey]);
  }, [lang, templateKey, templates]);

  const handleTemplateChange = (key: TemplateKey) => {
    setTemplateKey(key);
    setMessage(templates[key]);
  };

  const cloudEnabled = !!(settings as any)?.whatsapp_cloud_enabled
    && !!(settings as any)?.whatsapp_phone_number_id
    && !!(settings as any)?.whatsapp_access_token;
  const [sending, setSending] = useState(false);

  const handleOpenWa = () => {
    const phone = sanitizeWaPhone(lead.customer_phone || '');
    if (!phone) return;
    openWaMe(phone, message);
    setOpen(false);
  };

  const handleSendCloud = async () => {
    const phone = sanitizeWaPhone(lead.customer_phone || '');
    if (!phone) return;
    setSending(true);
    const templatePayload = buildLeadTemplatePayload(templateKey, lang, lead);
    if (!templatePayload) {
      setSending(false);
      toast.error('This is not an approved WhatsApp template. Select an approved template or use WhatsApp Web.');
      return;
    }
    const res = await sendViaCloudAPI({
      phone,
      text: message,
      customerName: lead.customer_name || undefined,
      ...(templatePayload || {}),
    });
    setSending(false);
    if (res.ok) { toast.success('Approved template sent via WhatsApp Cloud API'); setOpen(false); }
    else toast.error(res.error || 'Send failed');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="gap-1.5">
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold uppercase tracking-wider flex items-center justify-between">
            <span>WhatsApp {lead.customer_name || 'Customer'}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="flex items-center justify-between">
            <div>
              <Label className="font-body text-xs">Recipient</Label>
              <p className="font-body text-sm text-foreground">{lead.customer_phone || '— no phone —'}</p>
            </div>
            <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 rounded font-body text-xs font-medium transition-colors ${
                  lang === 'en' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-2.5 py-1 rounded font-body text-xs font-medium transition-colors ${
                  lang === 'ar' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                AR
              </button>
            </div>
          </div>

          <div>
            <Label className="font-body text-xs">Template</Label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {(Object.keys(templates) as TemplateKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTemplateChange(key)}
                  className={`px-3 py-1.5 rounded-md font-body text-xs font-medium transition-colors border ${
                    templateKey === key
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                  }`}
                >
                  {templateLabels[key][lang]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label className="font-body text-xs">Message</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={10}
              className={`font-body text-sm ${lang === 'ar' ? 'text-right' : 'text-left'}`}
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
            />
            <p className="font-body text-xs text-muted-foreground mt-1">
              Opens WhatsApp with this message pre-filled. Tap "Send" inside WhatsApp to deliver.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="outline" size="sm" onClick={handleOpenWa}
              disabled={!lead.customer_phone || !message.trim()} className="gap-1.5">
              <MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp Web
            </Button>
            {cloudEnabled && (
              <Button size="sm" onClick={handleSendCloud}
                disabled={!lead.customer_phone || !message.trim() || sending}
                className="gap-1.5 bg-green-600 hover:bg-green-700 text-white">
                <Cloud className="h-3.5 w-3.5" /> {sending ? 'Sending…' : 'Send via Cloud API'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendLeadWhatsAppDialog;
