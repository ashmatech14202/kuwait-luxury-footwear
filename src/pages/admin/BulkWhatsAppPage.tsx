import { useMemo, useState, useEffect } from 'react';
import { useOrders, useSettings } from '@/hooks/useDatabase';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Send, MessageCircle, CheckCircle2, SkipForward, Users, Cloud } from 'lucide-react';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activity-log';
import { sendViaCloudAPI } from '@/lib/whatsapp-send';
import { buildBulkTemplatePayload } from '@/lib/whatsapp-template-payload';

const sanitizePhone = (phone: string) => phone.replace(/[^\d]/g, '');

type Customer = { name: string; phone: string; lastOrder: string; orderCount: number; status: string; totalSpend: number };
type ApprovedMetaTemplate = { id?: string; name: string; language: string; status: string; components?: Array<{ type?: string; text?: string }> };

const templates: Record<string, string> = {
  elite: `Hello {name}! 👑✨\n\nYou are one of our Elite Customers at {site} — thank you for trusting us! ❤️\n\n🎁 NEW ARRIVALS just dropped — Nike, Adidas, Puma & more\n🔥 LIMITED-TIME DEALS only for our loyal customers\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\n👉 Visit now: https://srkcollection.shop/shop\n\nReply with your favourite product and we'll reserve it instantly. 🙌\n\n— {site} Team 🇰🇼`,
  sale: `Hi {name}! 🔥\n\nFLASH SALE at {site}! 🎉\n\nUp to 50% OFF on top sports shoes — Nike, Adidas, Puma & more.\n\n🚚 Free delivery across Kuwait\n💵 Cash on Delivery\n⏰ Limited time only!\n\nShop now: https://srkcollection.shop/shop\n\n— {site}`,
  new_arrival: `Hi {name}! 👟✨\n\nFresh new arrivals just landed at {site}!\n\nCheck out the latest Nike, Adidas & Puma collection — exclusive styles, limited stock.\n\n👉 https://srkcollection.shop/shop\n\nFree delivery + COD available 🇰🇼\n\n— {site}`,
  video_review: `Hello {name}! 🎉\n\nGreat news — your order has been delivered successfully! ✅ We hope you love your new shoes.\n\nWe have an *exclusive offer* just for you:\n\n🎥 *Give us a quick video review* wearing/using your product\n🎁 *Get 40% OFF* on *any ONE pair* of your choice!\n\nHow it works:\n1️⃣ Record a short video (10-30 sec) of your product\n2️⃣ Send it to us on WhatsApp\n3️⃣ We will send you a personal *40% discount code* instantly\n\nIt's our way of saying THANK YOU for trusting {site}. ❤️\n\nReady? Just reply with *"I want to review!"* and we will guide you.\n\n— {site} Team 🇰🇼`,
  first_order: `Hi {name}! 🎉\n\nWelcome to the {site} family! ❤️\n\nThank you for your *first order* with us. We are preparing it with extra care and it will be on its way to you very soon. 🚚\n\nAs a warm welcome, here is a special gift for your *next order*:\n🎁 Use code *WELCOME20* for 20% OFF\n\n👉 Browse more: https://srkcollection.shop/shop\n\nWe hope you love your purchase. If you need anything, just reply here!\n\n— {site} Team 🇰🇼`,
  abandoned_cart: `Hi {name}! 👋\n\nWe noticed you were checking out some amazing shoes at {site} but didn't complete your order. 😊\n\nYour cart is still waiting for you — and so are these great deals!\n\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n🔥 Stocks are limited — don't miss out!\n\nComplete your order now:\n👉 https://srkcollection.shop/shop\n\nNeed help? Just reply here and we will assist you. 🙌\n\n— {site} Team 🇰🇼`,
  referral: `Hi {name}! 💙\n\nLove shopping at {site}? Share the love and *earn rewards*!\n\nRefer a friend and both of you get:\n🎁 *15% OFF* your next order\n🚚 FREE delivery on referral orders\n\nHow it works:\n1️⃣ Share this message with friends & family\n2️⃣ They place their first order\n3️⃣ You both receive a discount code automatically!\n\n👉 https://srkcollection.shop/shop\n\nThank you for being an amazing customer. ❤️\n\n— {site} Team 🇰🇼`,
  weekend_special: `Hi {name}! 🌟\n\nWEEKEND SPECIAL at {site}! 🎉\n\nThis weekend only — grab your favourite Nike, Adidas & Puma shoes at *unbeatable prices*!\n\n🔥 *BUY 2 GET 1 FREE* on selected items\n🚚 FREE delivery across Kuwait\n💵 Cash on Delivery\n⏰ Offer ends Sunday midnight!\n\nDon't wait — shop now:\n👉 https://srkcollection.shop/shop\n\n— {site} Team 🇰🇼`,
  restock: `Hi {name}! 📦✨\n\nGREAT NEWS from {site}! 🎉\n\nThe sizes you were looking for are *BACK IN STOCK*! 🔥\n\nMany of our best-selling Nike, Adidas & Puma shoes — including the sizes that were sold out — have just been *restocked*. Don't miss your chance this time!\n\n👟 Fresh stock, all sizes available\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery\n⏰ Stocks move fast — order before they're gone again!\n\n👉 Shop now: https://srkcollection.shop/shop\n\nReply with the product/size you want and we'll reserve it for you instantly. 🙌\n\n— {site} Team 🇰🇼`,
  loyalty_coupon: `Hi {name}! 💎\n\nAs a valued customer of {site}, this coupon is *only for you*:\n\n🎁 Use code *{coupon}* for {discount} OFF your next order\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\n👉 Shop now: https://srkcollection.shop/shop\n\nThank you for shopping with us again! ❤️\n\n— {site} Team 🇰🇼`,
  custom: ``,
};

const templateLabels: Record<string, string> = {
  elite: '👑 Elite Customer',
  sale: '🔥 Flash Sale',
  new_arrival: '✨ New Arrivals',
  video_review: '🎥 Video Review Offer',
  first_order: '🎉 First Order Welcome',
  abandoned_cart: '🛒 Abandoned Cart',
  referral: '💙 Refer & Earn',
  weekend_special: '🌟 Weekend Special',
  restock: '📦 Back In Stock',
  loyalty_coupon: '💎 Loyalty Coupon (Repeat Customers)',
  custom: '✍️ Custom Message',
};

const countBodyVariables = (template?: ApprovedMetaTemplate | null) => {
  const body = template?.components?.find(c => String(c.type || '').toUpperCase() === 'BODY')?.text || '';
  const matches = body.match(/\{\{\s*\d+\s*\}\}/g) || [];
  return matches.length;
};

const buildApprovedTemplateComponents = (
  template: ApprovedMetaTemplate | null,
  customerName: string,
  siteName: string,
  extras?: { couponCode?: string; discount?: string },
) => {
  const count = countBodyVariables(template);
  if (!count) return undefined;
  const values = [
    customerName || 'Customer',
    extras?.couponCode || siteName,
    extras?.discount || 'https://srkcollection.shop/shop',
    '96590993896',
    new Date().toLocaleDateString('en-GB'),
  ];
  // For loyalty_coupon template Meta approved with vars: name, code, discount
  if (template?.name === 'loyalty_coupon') {
    return [{
      type: 'body',
      parameters: [
        { type: 'text', text: customerName || 'Customer' },
        { type: 'text', text: extras?.couponCode || 'LOYAL15' },
        { type: 'text', text: extras?.discount || '15%' },
      ].slice(0, count),
    }];
  }
  return [{
    type: 'body',
    parameters: Array.from({ length: count }, (_, i) => ({ type: 'text', text: values[i] || customerName || 'Customer' })),
  }];
};

const BulkWhatsAppPage = () => {
  const { data: orders = [], isLoading } = useOrders();
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';
  const cloudEnabled = !!(settings as any)?.whatsapp_cloud_enabled
    && !!(settings as any)?.whatsapp_phone_number_id
    && !!(settings as any)?.whatsapp_access_token;
  const [useCloud, setUseCloud] = useState(cloudEnabled);
  useEffect(() => { setUseCloud(cloudEnabled); }, [cloudEnabled]);

  const [templateKey, setTemplateKey] = useState<string>('elite');
  const [message, setMessage] = useState<string>(templates.elite);
  const [approvedTemplates, setApprovedTemplates] = useState<ApprovedMetaTemplate[]>([]);
  const [approvedTemplateKey, setApprovedTemplateKey] = useState('');
  const [filter, setFilter] = useState<'all' | 'delivered' | 'pending' | 'confirmed' | 'high_value'>('delivered');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [couponCode, setCouponCode] = useState('LOYAL15');
  const [couponDiscount, setCouponDiscount] = useState('15%');

  const customers = useMemo<Customer[]>(() => {
    const map = new Map<string, Customer>();
    for (const o of orders) {
      const phone = sanitizePhone(o.customer_phone || '');
      if (!phone) continue;
      const existing = map.get(phone);
      if (existing) {
        existing.orderCount += 1;
        existing.totalSpend += Number(o.total || 0);
        if (new Date(o.created_at) > new Date(existing.lastOrder)) {
          existing.lastOrder = o.created_at;
          existing.status = o.status;
          existing.name = o.customer_name || existing.name;
        }
      } else {
        map.set(phone, {
          phone,
          name: o.customer_name || 'Customer',
          lastOrder: o.created_at,
          orderCount: 1,
          status: o.status,
          totalSpend: Number(o.total || 0),
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => new Date(b.lastOrder).getTime() - new Date(a.lastOrder).getTime());
  }, [orders]);

  const filtered = useMemo(() => {
    return customers.filter(c => {
      if (filter === 'high_value') return c.totalSpend > 40;
      if (filter !== 'all' && c.status !== filter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!c.name.toLowerCase().includes(q) && !c.phone.includes(q)) return false;
      }
      return true;
    });
  }, [customers, filter, search]);

  useEffect(() => {
    setSelected(new Set(filtered.map(c => c.phone)));
  }, [filtered]);

  useEffect(() => {
    if (!cloudEnabled) return;
    const loadApprovedTemplates = async () => {
      const { data, error } = await supabase.functions.invoke('whatsapp-templates', { body: { action: 'list' } });
      if (error || (data as any)?.error) {
        toast.error((data as any)?.error || error?.message || 'Failed to load approved WhatsApp templates');
        return;
      }
      const approved = (((data as any)?.data || []) as ApprovedMetaTemplate[])
        .filter(t => String(t.status || '').toUpperCase() === 'APPROVED')
        .sort((a, b) => `${a.name}_${a.language}`.localeCompare(`${b.name}_${b.language}`));
      setApprovedTemplates(approved);
      const mappedName = buildBulkTemplatePayload(templateKey, 'Customer')?.templateName;
      const matched = approved.find(t => t.name === mappedName) || approved[0];
      if (matched) setApprovedTemplateKey(`${matched.name}__${matched.language}`);
    };
    loadApprovedTemplates();
  }, [cloudEnabled, templateKey]);

  const handleTemplateChange = (key: string) => {
    setTemplateKey(key);
    setMessage(templates[key] || '');
  };

  const renderMessage = (name: string) =>
    message
      .replace(/\{name\}/g, name)
      .replace(/\{site\}/g, siteName)
      .replace(/\{coupon\}/g, couponCode || 'LOYAL15')
      .replace(/\{discount\}/g, couponDiscount || '15%');

  const toggle = (phone: string) => {
    const next = new Set(selected);
    next.has(phone) ? next.delete(phone) : next.add(phone);
    setSelected(next);
  };

  const sendTo = async (c: Customer) => {
    if (useCloud) {
      const approvedTemplate = approvedTemplates.find(t => `${t.name}__${t.language}` === approvedTemplateKey) || null;
      const extras = { couponCode, discount: couponDiscount };
      const fallbackPayload = buildBulkTemplatePayload(templateKey, c.name, extras);
      if (!approvedTemplate && !fallbackPayload) {
        toast.error('Select an approved Meta template or use WhatsApp Web.');
        return;
      }
      const res = await sendViaCloudAPI({
        phone: c.phone,
        text: renderMessage(c.name),
        customerName: c.name,
        type: 'template',
        templateName: approvedTemplate?.name || fallbackPayload?.templateName,
        language: approvedTemplate?.language || fallbackPayload?.language,
        components: approvedTemplate ? buildApprovedTemplateComponents(approvedTemplate, c.name, siteName, extras) : fallbackPayload?.components,
      });
      if (res.ok) {
        setSent(prev => new Set(prev).add(c.phone));
        logActivity({
          action: 'whatsapp.bulk_send_cloud', entity_type: 'customer', entity_id: c.phone,
          description: `Cloud API → ${c.name} (${c.phone}) — ${templateLabels[templateKey]}`,
        });
      } else {
        toast.error(`${c.name}: ${res.error}`);
      }
      return;
    }
    const url = `https://wa.me/${c.phone}?text=${encodeURIComponent(renderMessage(c.name))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setSent(prev => new Set(prev).add(c.phone));
    logActivity({
      action: 'whatsapp.bulk_send', entity_type: 'customer', entity_id: c.phone,
      description: `Bulk WhatsApp sent to ${c.name} (${c.phone}) — ${templateLabels[templateKey]}`,
    });
  };

  const sendAll = async () => {
    const pending = filtered.filter(c => selected.has(c.phone) && !sent.has(c.phone));
    if (pending.length === 0) return toast.info('No pending recipients');
    if (useCloud) {
      if (!window.confirm(`Send ${pending.length} messages directly via WhatsApp Cloud API?`)) return;
      toast.info(`Sending ${pending.length}…`);
      let ok = 0, fail = 0;
      for (const c of pending) {
        await sendTo(c);
        // gentle throttle: ~5/sec
        await new Promise(r => setTimeout(r, 220));
      }
      toast.success(`Done — ${pending.length} attempted`);
      return;
    }
    if (!window.confirm(`Open ${pending.length} WhatsApp tabs? Browser may block — allow popups for this site.`)) return;
    for (let i = 0; i < pending.length; i++) {
      const c = pending[i];
      setTimeout(() => sendTo(c), i * 600);
    }
    toast.success(`Opening ${pending.length} WhatsApp chats…`);
  };

  const resetSent = () => setSent(new Set());

  const selectedCount = filtered.filter(c => selected.has(c.phone)).length;
  const pendingCount = filtered.filter(c => selected.has(c.phone) && !sent.has(c.phone)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground">Bulk WhatsApp Sender</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Send promotional messages to all customers via WhatsApp Web. {customers.length} unique customers found.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Message composer */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card border border-border rounded-lg p-5">
            <Label className="font-body text-xs uppercase tracking-wider">Template</Label>
            <div className="flex flex-wrap gap-1.5 mt-2 mb-4">
              {Object.keys(templates).map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTemplateChange(key)}
                  className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                    templateKey === key
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                  }`}
                >
                  {templateLabels[key]}
                </button>
              ))}
            </div>

            <Label className="font-body text-xs uppercase tracking-wider">Message</Label>
            <Textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              rows={14}
              className="font-body text-sm mt-2"
              placeholder="Use {name} and {site} as placeholders"
            />
            <p className="font-body text-xs text-muted-foreground mt-1">
              Placeholders: <code>{'{name}'}</code>, <code>{'{site}'}</code>, <code>{'{coupon}'}</code>, <code>{'{discount}'}</code>
            </p>
            {templateKey === 'loyalty_coupon' && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <Label className="font-body text-xs uppercase tracking-wider">Coupon Code</Label>
                  <Input value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())} placeholder="LOYAL15" className="mt-1" />
                </div>
                <div>
                  <Label className="font-body text-xs uppercase tracking-wider">Discount</Label>
                  <Input value={couponDiscount} onChange={e => setCouponDiscount(e.target.value)} placeholder="15%" className="mt-1" />
                </div>
                <p className="col-span-2 font-body text-xs text-muted-foreground">
                  Make sure this coupon exists & is active in <b>Admin → Coupons</b>. Only your previous customers (filter: Delivered / High-Value) will get it.
                </p>
              </div>
            )}
            {useCloud && (
              <div className="mt-4 space-y-2">
                <Label className="font-body text-xs uppercase tracking-wider">Approved Meta Template</Label>
                <select
                  value={approvedTemplateKey}
                  onChange={e => setApprovedTemplateKey(e.target.value)}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 font-body text-sm text-foreground"
                >
                  {approvedTemplates.length === 0 ? (
                    <option value="">No approved templates loaded</option>
                  ) : approvedTemplates.map(t => (
                    <option key={`${t.name}__${t.language}`} value={`${t.name}__${t.language}`}>
                      {t.name} — {t.language}
                    </option>
                  ))}
                </select>
                <p className="font-body text-xs text-muted-foreground">
                  Cloud API will send this exact approved template/language from Meta.
                </p>
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Selected</span>
              <span className="font-heading text-lg font-bold text-foreground">{selectedCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Sent</span>
              <span className="font-heading text-lg font-bold text-green-600">{sent.size}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Pending</span>
              <span className="font-heading text-lg font-bold text-amber-600">{pendingCount}</span>
            </div>
            <Button
              onClick={sendAll}
              disabled={pendingCount === 0 || !message.trim()}
              className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white mt-2"
            >
              {useCloud ? <Cloud className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              {useCloud ? 'Send via Cloud API' : 'Open WhatsApp Web'} ({pendingCount})
            </Button>
            {cloudEnabled && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground mt-1.5 cursor-pointer">
                <input type="checkbox" checked={useCloud} onChange={e => setUseCloud(e.target.checked)} />
                Use WhatsApp Cloud API (silent, direct send)
              </label>
            )}
            {sent.size > 0 && (
              <Button variant="outline" onClick={resetSent} className="w-full gap-2">
                Reset sent list
              </Button>
            )}
            <div className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
              {useCloud
                ? 'ℹ Cloud API: messages send directly from your business number. Outside the 24h window, freeform messages may be blocked — use an approved template.'
                : '⚠️ Allow popups for this site. Each message opens a new WhatsApp Web tab — tap Send in each. Tabs open 0.6s apart to avoid browser blocking.'}
            </div>
          </div>
        </div>

        {/* Right: Customer list */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Search name or phone…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <div className="flex gap-1.5">
              {(['all', 'delivered', 'confirmed', 'pending', 'high_value'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border capitalize transition-colors ${
                    filter === f ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  {f === 'high_value' ? '40K+' : f}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="w-3.5 h-3.5" /> {filtered.length} customers
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="max-h-[600px] overflow-y-auto divide-y divide-border">
              {isLoading ? (
                <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
              ) : filtered.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">No customers match filters</p>
              ) : filtered.map(c => {
                const isSelected = selected.has(c.phone);
                const isSent = sent.has(c.phone);
                return (
                  <div key={c.phone} className={`flex items-center gap-3 p-3 hover:bg-secondary/30 ${isSent ? 'opacity-60' : ''}`}>
                    <Checkbox checked={isSelected} onCheckedChange={() => toggle(c.phone)} />
                    <div className="flex-1 min-w-0">
                      <p className="font-body text-sm font-semibold text-foreground truncate">{c.name}</p>
                      <p className="font-body text-xs text-muted-foreground">
                        +{c.phone} · {c.orderCount} order{c.orderCount > 1 ? 's' : ''} · {c.totalSpend.toFixed(0)} KWD · last: {c.status}
                      </p>
                    </div>
                    {isSent ? (
                      <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => sendTo(c)} className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                        <MessageCircle className="w-3.5 h-3.5" /> Send
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkWhatsAppPage;
