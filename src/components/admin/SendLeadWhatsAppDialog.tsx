import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MessageCircle, Send } from 'lucide-react';
import { useSettings } from '@/hooks/useDatabase';
import type { CheckoutLead } from '@/hooks/useCheckoutLeads';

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

type TemplateKey = keyof ReturnType<typeof buildTemplates>;

const templateLabels: Record<TemplateKey, string> = {
  reminder: '🛒 Cart Reminder',
  discount: '🎁 10% Discount Offer',
  stock_warning: '⏰ Low Stock Alert',
  help: '❓ Need Help?',
  cod_offer: '💵 COD Available',
  last_chance: '⚠️ Last Chance',
  custom: '✍️ Custom Message',
};

const SendLeadWhatsAppDialog = ({ lead, trigger }: Props) => {
  const [open, setOpen] = useState(false);
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';

  const templates = useMemo(() => buildTemplates(lead, siteName), [lead, siteName]);
  const [templateKey, setTemplateKey] = useState<TemplateKey>('reminder');
  const [message, setMessage] = useState<string>(templates.reminder);

  useEffect(() => {
    if (open) {
      setTemplateKey('reminder');
      setMessage(templates.reminder);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead.id]);

  const handleTemplateChange = (key: TemplateKey) => {
    setTemplateKey(key);
    setMessage(templates[key]);
  };

  const handleSend = () => {
    const phone = sanitizePhone(lead.customer_phone || '');
    if (!phone) return;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setOpen(false);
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
          <DialogTitle className="font-heading text-lg font-bold uppercase tracking-wider">
            WhatsApp {lead.customer_name || 'Customer'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div>
            <Label className="font-body text-xs">Recipient</Label>
            <p className="font-body text-sm text-foreground">{lead.customer_phone || '— no phone —'}</p>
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
                  {templateLabels[key]}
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
              className="font-body text-sm"
            />
            <p className="font-body text-xs text-muted-foreground mt-1">
              Opens WhatsApp with this message pre-filled. Tap "Send" inside WhatsApp to deliver.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSend}
              disabled={!lead.customer_phone || !message.trim()}
              className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
            >
              <Send className="h-3.5 w-3.5" /> Open WhatsApp
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendLeadWhatsAppDialog;
