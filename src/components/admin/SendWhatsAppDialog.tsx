import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MessageCircle, Send } from 'lucide-react';
import type { DbOrder } from '@/hooks/useDatabase';
import { useSettings } from '@/hooks/useDatabase';
import { getOrderCharges } from '@/lib/order-charges';

interface Props {
  order: DbOrder;
  trigger?: ReactNode;
}

const sanitizePhone = (phone: string) => phone.replace(/[^\d]/g, '');

const buildTemplates = (order: DbOrder, siteName: string) => {
  const name = order.customer_name || 'Customer';
  const num = order.order_number;
  const total = `${Number(order.total).toFixed(3)} KWD`;
  const driverName = (order as any).driver_name || '';
  const driverPhone = (order as any).driver_phone || '';
  const hasDriver = driverName || driverPhone;
  const c = getOrderCharges(order);
  const items = (order.items as any[]) || [];
  const itemsLines = items.map((i: any) => `• ${i.productName} — ${i.size}/${i.color} ×${i.quantity} = ${(Number(i.price) * Number(i.quantity)).toFixed(3)} KWD`).join('\n');
  const invoice = `🧾 *INVOICE — ${num}*\n${siteName}\nDate: ${new Date(order.created_at).toLocaleDateString('en-GB')}\n\n*Bill To:*\n${name}\n${order.customer_phone}\n${order.shipping_address}\n\n*Items:*\n${itemsLines}\n\n*Subtotal:* ${c.itemsSubtotal.toFixed(3)} KWD\n*${c.deliveryLabel}:* ${c.deliveryCharge === 0 ? 'Free' : c.deliveryCharge.toFixed(3) + ' KWD'}${c.extraCharge > 0 ? `\n*Other Charges:* ${c.extraCharge.toFixed(3)} KWD` : ''}\n*TOTAL:* ${c.total.toFixed(3)} KWD\n\nPayment: ${order.payment_method.toUpperCase()}\n\nThank you for shopping with ${siteName}! ❤️`;
  return {
    invoice,
    pending: `Hi ${name},\n\nThank you for your order ${num} at ${siteName}!\nTotal: ${total}\n\nWe have received your order and will confirm it shortly.\n\n— ${siteName}`,
    confirmed: `Hi ${name},\n\nGreat news! Your order ${num} has been confirmed.\nTotal: ${total}\n\nWe will prepare it for shipping soon.\n\n— ${siteName}`,
    shipped: `Hi ${name},\n\nYour order ${num} has been shipped and is on the way! 🚚\nTotal: ${total}${hasDriver ? `\n\nYour delivery partner:\n👤 ${driverName || 'Driver'}${driverPhone ? `\n📞 ${driverPhone}` : ''}\n\nHe will contact you before delivery.` : '\n\nOur courier will contact you before delivery.'}\n\n— ${siteName}`,
    delivered: `Hi ${name},\n\nYour order ${num} has been delivered. ✅\nWe hope you love it!\n\nPlease share your feedback with us.\n\n— ${siteName}`,
    cancelled: `Hi ${name},\n\nYour order ${num} has been cancelled.\nIf this was a mistake or you need help, please reply to this message.\n\n— ${siteName}`,
    no_answer: `Hello ${name}, 👋\n\nThis is ${siteName}. We tried calling you multiple times regarding your order ${num} (Total: ${total}), but couldn't reach you. 📞\n\nCould you please confirm the following so we can deliver your order:\n\n1️⃣ Is your order still confirmed?\n2️⃣ Best time to call you back?\n3️⃣ Delivery address & area?\n\nKindly reply to this message or call us back. If we don't hear from you within 24 hours, your order may be cancelled automatically. 🙏\n\nThank you,\n${siteName}`,
    cod_emotional: `Dear ${name}, 💔\n\nWe noticed you placed a Cash on Delivery order ${num} (Total: ${total}) with us at ${siteName}, but we are unable to reach you on call. 📞\n\nWe are a small business 🏪 — every single order matters to us. When a COD order is cancelled without picking our call, it causes us a *huge loss*:\n\n• We pay the courier both ways 🚚\n• Products are reserved & blocked from other customers 📦\n• Our team spends hours preparing & packing your order 👨‍💼\n• Delivery fuel & time is wasted ⛽\n\nIf you no longer want the order, please just reply with *"Cancel"* — we will understand. 🙏\nBut if you still want it, kindly answer our call or reply *"Confirm"* and we will deliver it to you with a smile. 😊\n\nYour one small reply means the world to us. ❤️\n\nWith love,\n${siteName} Team`,
    elite_promo: `Hello ${name}! 👑✨\n\nYou are one of our *Elite Customers* at ${siteName} — and we are truly grateful you trusted us with your order ${num}. ❤️\n\nAs a thank-you, we have something special waiting for you:\n\n🎁 *EXCLUSIVE NEW ARRIVALS* — fresh sports shoes from Nike, Adidas, Puma & more\n🔥 *LIMITED-TIME DEALS* — only for our loyal customers\n🚚 *FREE Delivery* across Kuwait\n💵 *Cash on Delivery* available\n\n👉 Visit now: https://srkcollection.shop/shop\n\nUse this message as your VIP pass — just reply with your favourite product and we'll reserve it for you instantly. 🙌\n\nThank you for being part of the ${siteName} family. 🇰🇼\n\n— ${siteName} Team`,
    video_review: `Hello ${name}! 🎉\n\nGreat news — your order ${num} has been delivered successfully! ✅ We hope you love your new shoes.\n\nWe have an *exclusive offer* just for you:\n\n🎥 *Give us a quick video review* wearing/using your product\n🎁 *Get 40% OFF* on *any ONE pair* of your choice!\n\nHow it works:\n1️⃣ Record a short video (10-30 sec) of your product\n2️⃣ Send it to us on WhatsApp\n3️⃣ We will send you a personal *40% discount code* instantly\n\nIt's our way of saying THANK YOU for trusting ${siteName}. ❤️\n\nReady? Just reply with *"I want to review!"* and we will guide you.\n\n— ${siteName} Team 🇰🇼`,
    tiktok_old: `Hello ${name}! 👋\n\nYou already bought shoes from us on TikTok — thank you for that trust! 🙏\n\nWe have exciting news: ${siteName} is now LIVE on our own website! 🎉\n\n🛒 All top brands in one place — Nike, Adidas, Puma, Jordan & more\n⭐ Better quality, 100% authentic products\n🔥 New collections dropping every week\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\nNo more scrolling TikTok — browse everything easily on our site:\n👉 https://srkcollection.shop/shop\n\nWe saved something special for our TikTok family. ❤️\n\n— ${siteName} Team 🇰🇼`,
    custom: `Hi ${name},\n\nRegarding your order ${num}:\n\n`,
  } as const;
};

type TemplateKey = keyof ReturnType<typeof buildTemplates>;

const templateLabels: Record<TemplateKey, string> = {
  invoice: '🧾 Invoice / Receipt',
  pending: 'Order Received',
  confirmed: 'Order Confirmed',
  shipped: 'Order Shipped',
  delivered: 'Order Delivered',
  cancelled: 'Order Cancelled',
  no_answer: '📞 Not Picking Call',
  cod_emotional: '💔 COD Emotional Plea',
  elite_promo: '👑 Elite Customer Promo',
  video_review: '🎥 Video Review Offer',
  tiktok_old: '📱 TikTok → Website',
  custom: 'Custom Message',
};

const SendWhatsAppDialog = ({ order, trigger }: Props) => {
  const [open, setOpen] = useState(false);
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';

  const templates = useMemo(() => buildTemplates(order, siteName), [order, siteName]);
  const initialKey: TemplateKey = (Object.keys(templates) as TemplateKey[]).includes(order.status as TemplateKey)
    ? (order.status as TemplateKey)
    : 'custom';

  const [templateKey, setTemplateKey] = useState<TemplateKey>(initialKey);
  const [message, setMessage] = useState<string>(templates[initialKey]);

  useEffect(() => {
    if (open) {
      setTemplateKey(initialKey);
      setMessage(templates[initialKey]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order.id]);

  const handleTemplateChange = (key: TemplateKey) => {
    setTemplateKey(key);
    setMessage(templates[key]);
  };

  const handleSend = () => {
    const phone = sanitizePhone(order.customer_phone || '');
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold uppercase tracking-wider">
            Send WhatsApp to {order.customer_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div>
            <Label className="font-body text-xs">Recipient</Label>
            <p className="font-body text-sm text-foreground">{order.customer_phone || '— no phone —'}</p>
          </div>

          <div>
            <Label className="font-body text-xs">Template</Label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {(Object.keys(templates) as TemplateKey[]).map(key => (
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
              onChange={e => setMessage(e.target.value)}
              rows={9}
              className="font-body text-sm"
            />
            <p className="font-body text-xs text-muted-foreground mt-1">
              Opens WhatsApp with this message pre-filled. Tap "Send" inside WhatsApp to deliver.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              onClick={handleSend}
              disabled={!order.customer_phone || !message.trim()}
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

export default SendWhatsAppDialog;
