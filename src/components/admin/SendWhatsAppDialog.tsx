import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MessageCircle, Send, Cloud } from 'lucide-react';
import type { DbOrder } from '@/hooks/useDatabase';
import { useSettings } from '@/hooks/useDatabase';
import { getOrderCharges } from '@/lib/order-charges';
import { sendViaCloudAPI, openWaMe, sanitizeWaPhone } from '@/lib/whatsapp-send';
import { toast } from 'sonner';
import { buildOrderTemplatePayload } from '@/lib/whatsapp-template-payload';

interface Props {
  order: DbOrder;
  trigger?: ReactNode;
}

const sanitizePhone = (phone: string) => phone.replace(/[^\d]/g, '');

const buildTemplates = (order: DbOrder, siteName: string, whatsappNumber: string) => {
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
  const saveNumberNote = whatsappNumber
    ? `\n\n📲 *Save our number ${whatsappNumber} on WhatsApp* to get:\n✅ Instant updates on every order\n🆕 New collection alerts\n🔥 Exclusive discounts & offers\n— ${siteName}`
    : `\n\n📲 *Save our number on WhatsApp* to get:\n✅ Instant updates on every order\n🆕 New collection alerts\n🔥 Exclusive discounts & offers\n— ${siteName}`;
  return {
    invoice,
    driver_location: `Hello ${name}, 👋\n\nI'm ${driverName || '[Driver name]'}, your delivery driver from ${siteName}. I am on my way with your products for order ${num}. 🚚\n\n📍 *Please send your location.*\nYou can share your WhatsApp location or a Google Maps link so I can reach you easily.${driverPhone ? `\n\nYou can contact me at ${driverPhone}.` : ''}\n\nThank you!`,
    pending: `Hi ${name},\n\nThank you for your order ${num} at ${siteName}!\nTotal: ${total}\n\nWe have received your order and will confirm it shortly.${saveNumberNote}`,
    confirmed: `Hi ${name},\n\nGreat news! Your order ${num} has been confirmed.\nTotal: ${total}\n\nWe will prepare it for shipping soon.${saveNumberNote}`,
    shipped: `Hi ${name},\n\nYour order ${num} has been shipped and is on the way! 🚚\nTotal: ${total}${hasDriver ? `\n\nYour delivery partner:\n👤 ${driverName || 'Driver'}${driverPhone ? `\n📞 ${driverPhone}` : ''}\n\nHe will contact you before delivery.` : '\n\nOur courier will contact you before delivery.'}${saveNumberNote}`,
    delivered: `Hi ${name},\n\nYour order ${num} has been delivered. ✅\nWe hope you love it!\n\nPlease share your feedback with us.${saveNumberNote}`,
    cancelled: `Hi ${name},\n\nYour order ${num} has been cancelled.\nIf this was a mistake or you need help, please reply to this message.\n\n— ${siteName}`,
    no_answer: `Hello ${name}, 👋\n\nThis is ${siteName}. We tried calling you multiple times regarding your order ${num} (Total: ${total}), but couldn't reach you. 📞\n\nCould you please confirm the following so we can deliver your order:\n\n1️⃣ Is your order still confirmed?\n2️⃣ Best time to call you back?\n3️⃣ Delivery address & area?\n\nKindly reply to this message or call us back. If we don't hear from you within 24 hours, your order may be cancelled automatically. 🙏\n\nThank you,\n${siteName}`,
    cod_emotional: `Dear ${name}, 💔\n\nWe noticed you placed a Cash on Delivery order ${num} (Total: ${total}) with us at ${siteName}, but we are unable to reach you on call. 📞\n\nWe are a small business 🏪 — every single order matters to us. When a COD order is cancelled without picking our call, it causes us a *huge loss*:\n\n• We pay the courier both ways 🚚\n• Products are reserved & blocked from other customers 📦\n• Our team spends hours preparing & packing your order 👨‍💼\n• Delivery fuel & time is wasted ⛽\n\nIf you no longer want the order, please just reply with *"Cancel"* — we will understand. 🙏\nBut if you still want it, kindly answer our call or reply *"Confirm"* and we will deliver it to you with a smile. 😊\n\nYour one small reply means the world to us. ❤️\n\nWith love,\n${siteName} Team`,
    elite_promo: `Hello ${name}! 👑✨\n\nYou are one of our *Elite Customers* at ${siteName} — and we are truly grateful you trusted us with your order ${num}. ❤️\n\nAs a thank-you, we have something special waiting for you:\n\n🎁 *EXCLUSIVE NEW ARRIVALS* — fresh sports shoes from Nike, Adidas, Puma & more\n🔥 *LIMITED-TIME DEALS* — only for our loyal customers\n🚚 *FREE Delivery* across Kuwait\n💵 *Cash on Delivery* available\n\n👉 Visit now: https://srkcollection.shop/shop\n\nUse this message as your VIP pass — just reply with your favourite product and we'll reserve it for you instantly. 🙌\n\nThank you for being part of the ${siteName} family. 🇰🇼\n\n— ${siteName} Team`,
    video_review: `Hello ${name}! 🎉\n\nGreat news — your order ${num} has been delivered successfully! ✅ We hope you love your new shoes.\n\nWe have an *exclusive offer* just for you:\n\n🎥 *Give us a quick video review* wearing/using your product\n🎁 *Get 40% OFF* on *any ONE pair* of your choice!\n\nHow it works:\n1️⃣ Record a short video (10-30 sec) of your product\n2️⃣ Send it to us on WhatsApp\n3️⃣ We will send you a personal *40% discount code* instantly\n\nIt's our way of saying THANK YOU for trusting ${siteName}. ❤️\n\nReady? Just reply with *"I want to review!"* and we will guide you.\n\n— ${siteName} Team 🇰🇼`,
    tiktok_old: `Hello ${name}! 👋\n\nYou already bought shoes from us on TikTok — thank you for that trust! 🙏\n\nWe have exciting news: ${siteName} is now LIVE on our own website! 🎉\n\n🛒 All top brands in one place — Nike, Adidas, Puma, Jordan & more\n⭐ Better quality, 100% authentic products\n🔥 New collections dropping every week\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\nNo more scrolling TikTok — browse everything easily on our site:\n👉 https://srkcollection.shop/shop\n\nWe saved something special for our TikTok family. ❤️\n\n— ${siteName} Team 🇰🇼`,
    gift_socks: `Hello ${name}! 🧦🎁\n\nThis is ${siteName} — we hope you are enjoying your order ${num}! ❤️\n\nWe wanted to quickly check: *did you receive the FREE pair of socks* 🧦 we sent as a complimentary gift with your delivery?\n\n✅ If YES — we're so happy! Please reply *"Received 🎁"* and let us know how you liked them.\n❌ If NO — we're really sorry! Please reply *"Not received"* and we will make it right immediately. 🙏\n\nYour happiness means everything to us. 💙\n\n— ${siteName} Team 🇰🇼`,
    save_number: `Hello ${name}! 👋\n\nThank you for shopping with ${siteName}! ❤️\n\n📲 *Please save our WhatsApp number ${whatsappNumber || ''} as a contact* so you never miss:\n\n✅ Instant updates on every order you place\n🆕 First look at new collections & arrivals\n🔥 Exclusive discounts & flash sales\n📦 Delivery notifications & tracking\n\nJust tap *Save* on this chat — it's that simple! 🙏\n\nWe promise to only send updates that matter to you.\n\n— ${siteName} Team 🇰🇼`,
    custom: `Hi ${name},\n\nRegarding your order ${num}:\n\n`,
  } as const;
};

const buildArabicTemplates = (order: DbOrder, siteName: string, whatsappNumber: string) => {
  const name = order.customer_name || 'عميلنا العزيز';
  const num = order.order_number;
  const total = `${Number(order.total).toFixed(3)} د.ك`;
  const driverName = (order as any).driver_name || '';
  const driverPhone = (order as any).driver_phone || '';
  const hasDriver = driverName || driverPhone;
  const c = getOrderCharges(order);
  const items = (order.items as any[]) || [];
  const itemsLines = items.map((i: any) => `• ${i.productName} — ${i.size}/${i.color} ×${i.quantity} = ${(Number(i.price) * Number(i.quantity)).toFixed(3)} د.ك`).join('\n');
  const invoice = `🧾 *فاتورة — ${num}*\n${siteName}\nالتاريخ: ${new Date(order.created_at).toLocaleDateString('en-GB')}\n\n*فاتورة إلى:*\n${name}\n${order.customer_phone}\n${order.shipping_address}\n\n*المنتجات:*\n${itemsLines}\n\n*المجموع الفرعي:* ${c.itemsSubtotal.toFixed(3)} د.ك\n*التوصيل:* ${c.deliveryCharge === 0 ? 'مجاني' : c.deliveryCharge.toFixed(3) + ' د.ك'}${c.extraCharge > 0 ? `\n*رسوم إضافية:* ${c.extraCharge.toFixed(3)} د.ك` : ''}\n*الإجمالي:* ${c.total.toFixed(3)} د.ك\n\nطريقة الدفع: ${order.payment_method.toUpperCase()}\n\nشكراً لتسوقك مع ${siteName}! ❤️`;
  const saveNumberNote = whatsappNumber
    ? `\n\n📲 *احفظ رقمنا ${whatsappNumber} على واتساب* لتصلك:\n✅ تحديثات فورية لكل طلب\n🆕 تنبيهات المجموعات الجديدة\n🔥 خصومات وعروض حصرية\n— ${siteName}`
    : `\n\n📲 *احفظ رقمنا على واتساب* لتصلك:\n✅ تحديثات فورية لكل طلب\n🆕 تنبيهات المجموعات الجديدة\n🔥 خصومات وعروض حصرية\n— ${siteName}`;
  return {
    invoice,
    driver_location: `السلام عليكم ${name}، 👋\n\nأنا ${driverName || '[اسم المندوب]'}، مندوب التوصيل من ${siteName}. أنا في الطريق إليك ومعي منتجات طلبك ${num}. 🚚\n\n📍 *يرجى إرسال موقعك.*\nيمكنك مشاركة موقعك عبر واتساب أو رابط خرائط Google حتى أتمكن من الوصول إليك بسهولة.${driverPhone ? `\n\nيمكنك التواصل معي على الرقم ${driverPhone}.` : ''}\n\nشكراً لك!`,
    pending: `مرحبا ${name}،\n\nشكراً لطلبك ${num} من ${siteName}!\nالإجمالي: ${total}\n\nلقد استلمنا طلبك وسنقوم بتأكيده قريباً.${saveNumberNote}`,
    confirmed: `مرحبا ${name}،\n\nأخبار رائعة! تم تأكيد طلبك ${num}.\nالإجمالي: ${total}\n\nسنقوم بتجهيزه للشحن قريباً.${saveNumberNote}`,
    shipped: `مرحبا ${name}،\n\nتم شحن طلبك ${num} وهو في الطريق إليك! 🚚\nالإجمالي: ${total}${hasDriver ? `\n\nمندوب التوصيل:\n👤 ${driverName || 'المندوب'}${driverPhone ? `\n📞 ${driverPhone}` : ''}\n\nسيتواصل معك قبل التوصيل.` : '\n\nسيتواصل معك المندوب قبل التوصيل.'}${saveNumberNote}`,
    delivered: `مرحبا ${name}،\n\nتم توصيل طلبك ${num}. ✅\nنتمنى أن ينال إعجابك!\n\nيسعدنا سماع رأيك.${saveNumberNote}`,
    cancelled: `مرحبا ${name}،\n\nتم إلغاء طلبك ${num}.\nإذا كان هذا عن طريق الخطأ أو تحتاج مساعدة، يرجى الرد على هذه الرسالة.\n\n— ${siteName}`,
    no_answer: `مرحبا ${name}، 👋\n\nنحن ${siteName}. حاولنا الاتصال بك عدة مرات بخصوص طلبك ${num} (الإجمالي: ${total})، لكن لم نتمكن من الوصول إليك. 📞\n\nيرجى تأكيد التالي حتى نتمكن من توصيل طلبك:\n\n1️⃣ هل ما زلت تريد الطلب؟\n2️⃣ ما هو الوقت المناسب للاتصال بك؟\n3️⃣ عنوان ومنطقة التوصيل؟\n\nيرجى الرد على هذه الرسالة أو الاتصال بنا. إذا لم نسمع منك خلال 24 ساعة، قد يتم إلغاء طلبك تلقائياً. 🙏\n\nشكراً لك،\n${siteName}`,
    cod_emotional: `عزيزي ${name}، 💔\n\nلاحظنا أنك طلبت بنظام الدفع عند الاستلام ${num} (الإجمالي: ${total}) من ${siteName}، لكن لا نستطيع الوصول إليك. 📞\n\nنحن مشروع صغير 🏪 — كل طلب يعني لنا الكثير. عندما يُلغى طلب COD بدون الرد على المكالمة، يسبب لنا *خسارة كبيرة*:\n\n• ندفع للمندوب ذهاباً وإياباً 🚚\n• المنتجات محجوزة وممنوعة عن عملاء آخرين 📦\n• فريقنا يقضي ساعات في التجهيز والتغليف 👨‍💼\n• وقت ووقود التوصيل يضيع ⛽\n\nإذا لم تعد تريد الطلب، فقط رد بكلمة *"إلغاء"* — سنتفهم. 🙏\nأما إذا كنت ما زلت تريده، يرجى الرد على المكالمة أو رد بكلمة *"تأكيد"* وسنوصله لك بكل سرور. 😊\n\nردك البسيط يعني لنا العالم. ❤️\n\nمع التحية،\nفريق ${siteName}`,
    elite_promo: `مرحبا ${name}! 👑✨\n\nأنت من *عملائنا المميزين* في ${siteName} — ونحن ممتنون لثقتك بنا في طلبك ${num}. ❤️\n\nكشكر منا، لدينا شيء مميز ينتظرك:\n\n🎁 *وصل حديثاً حصرياً* — أحذية رياضية جديدة من Nike و Adidas و Puma وغيرها\n🔥 *عروض محدودة* — لعملائنا المخلصين فقط\n🚚 *توصيل مجاني* في جميع مناطق الكويت\n💵 *الدفع عند الاستلام* متوفر\n\n👉 زر الآن: https://srkcollection.shop/shop\n\nاعتبر هذه الرسالة بطاقة VIP لك — فقط رد بالمنتج المفضل لديك وسنحجزه لك فوراً. 🙌\n\nشكراً لكونك جزءاً من عائلة ${siteName}. 🇰🇼\n\n— فريق ${siteName}`,
    video_review: `مرحبا ${name}! 🎉\n\nأخبار رائعة — تم توصيل طلبك ${num} بنجاح! ✅ نتمنى أن ينال الحذاء الجديد إعجابك.\n\nلدينا *عرض حصري* لك:\n\n🎥 *سجل فيديو تقييم سريع* وأنت ترتدي/تستخدم المنتج\n🎁 *احصل على خصم 40%* على *أي حذاء* من اختيارك!\n\nالطريقة:\n1️⃣ سجل فيديو قصير (10-30 ثانية) للمنتج\n2️⃣ أرسله لنا على واتساب\n3️⃣ سنرسل لك *كود خصم 40%* شخصي فوراً\n\nهذه طريقتنا لقول شكراً لثقتك بـ ${siteName}. ❤️\n\nجاهز؟ فقط رد بـ *"أريد التقييم!"* وسنوجهك.\n\n— فريق ${siteName} 🇰🇼`,
    tiktok_old: `مرحبا ${name}! 👋\n\nلقد اشتريت منا أحذية عبر TikTok سابقاً — شكراً على ثقتك! 🙏\n\nلدينا أخبار مثيرة: ${siteName} الآن متاح على موقعنا الإلكتروني! 🎉\n\n🛒 جميع الماركات الكبرى في مكان واحد — Nike و Adidas و Puma و Jordan وغيرها\n⭐ جودة أفضل، منتجات أصلية 100%\n🔥 مجموعات جديدة كل أسبوع\n🚚 توصيل مجاني في جميع مناطق الكويت\n💵 الدفع عند الاستلام متوفر\n\nلا داعي للبحث في TikTok — تصفح كل شيء بسهولة على موقعنا:\n👉 https://srkcollection.shop/shop\n\nاحتفظنا بشيء مميز لعائلة TikTok. ❤️\n\n— فريق ${siteName} 🇰🇼`,
    gift_socks: `مرحبا ${name}! 🧦🎁\n\nنحن ${siteName} — نتمنى أن تكون مستمتعاً بطلبك ${num}! ❤️\n\nأردنا أن نسألك بسرعة: *هل استلمت زوج الجوارب المجاني* 🧦 الذي أرسلناه كهدية مجانية مع طلبك؟\n\n✅ إذا نعم — نحن سعداء جداً! يرجى الرد بـ *"استلمت 🎁"* وأخبرنا برأيك.\n❌ إذا لا — نعتذر بشدة! يرجى الرد بـ *"لم أستلم"* وسنصلح الأمر فوراً. 🙏\n\nسعادتك تعني لنا كل شيء. 💙\n\n— فريق ${siteName} 🇰🇼`,
    save_number: `مرحبا ${name}! 👋\n\nشكراً لتسوقك مع ${siteName}! ❤️\n\n📲 *يرجى حفظ رقمنا ${whatsappNumber || ''} على واتساب* حتى لا تفوتك:\n\n✅ تحديثات فورية لكل طلب تقوم به\n🆕 نظرة أولى على المجموعات الجديدة\n🔥 خصومات حصرية وعروض محدودة\n📦 إشعارات التوصيل والتتبع\n\nفقط اضغط *حفظ* في هذه المحادثة — بهذه البساطة! 🙏\n\nنعدك بإرسال التحديثات المهمة فقط.\n\n— فريق ${siteName} 🇰🇼`,
    custom: `مرحبا ${name}،\n\nبخصوص طلبك ${num}:\n\n`,
  } as const;
};

type TemplateKey = keyof ReturnType<typeof buildTemplates>;

const templateLabels: Record<TemplateKey, { en: string; ar: string }> = {
  invoice: { en: '🧾 Invoice / Receipt', ar: '🧾 فاتورة' },
  driver_location: { en: '📍 Please send your location', ar: '📍 يرجى إرسال موقعك' },
  pending: { en: 'Order Received', ar: 'تم استلام الطلب' },
  confirmed: { en: 'Order Confirmed', ar: 'تم تأكيد الطلب' },
  shipped: { en: 'Order Shipped', ar: 'تم شحن الطلب' },
  delivered: { en: 'Order Delivered', ar: 'تم توصيل الطلب' },
  cancelled: { en: 'Order Cancelled', ar: 'تم إلغاء الطلب' },
  no_answer: { en: '📞 Not Picking Call', ar: '📞 لا يرد على المكالمة' },
  cod_emotional: { en: '💔 COD Emotional Plea', ar: '💔 رسالة عاطفية COD' },
  elite_promo: { en: '👑 Elite Customer Promo', ar: '👑 عرض العملاء المميزين' },
  video_review: { en: '🎥 Video Review Offer', ar: '🎥 عرض فيديو التقييم' },
  tiktok_old: { en: '📱 TikTok → Website', ar: '📱 من TikTok إلى الموقع' },
  gift_socks: { en: '🧦 Gift Socks Followup', ar: '🧦 متابعة هدية الجوارب' },
  save_number: { en: '💾 Save Our Number', ar: '💾 احفظ رقمنا' },
  custom: { en: 'Custom Message', ar: 'رسالة مخصصة' },
};

const SendWhatsAppDialog = ({ order, trigger }: Props) => {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';
  const whatsappNumber = (settings as any)?.whatsapp_number || '';

  const enTemplates = useMemo(() => buildTemplates(order, siteName, whatsappNumber), [order, siteName, whatsappNumber]);
  const arTemplates = useMemo(() => buildArabicTemplates(order, siteName, whatsappNumber), [order, siteName, whatsappNumber]);
  const templates = lang === 'ar' ? arTemplates : enTemplates;

  const initialKey: TemplateKey = (Object.keys(enTemplates) as TemplateKey[]).includes(order.status as TemplateKey)
    ? (order.status as TemplateKey)
    : 'custom';

  const [templateKey, setTemplateKey] = useState<TemplateKey>(initialKey);
  const [message, setMessage] = useState<string>(enTemplates[initialKey]);

  useEffect(() => {
    if (open) {
      setTemplateKey(initialKey);
      setMessage((lang === 'ar' ? arTemplates : enTemplates)[initialKey]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order.id]);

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
    const phone = sanitizeWaPhone(order.customer_phone || '');
    if (!phone) return;
    openWaMe(phone, message);
    setOpen(false);
  };

  const handleSendCloud = async () => {
    const phone = sanitizeWaPhone(order.customer_phone || '');
    if (!phone) return;
    setSending(true);
    const templatePayload = buildOrderTemplatePayload(templateKey, lang, order, whatsappNumber);
    if (!templatePayload) {
      setSending(false);
      toast.error('This is not an approved WhatsApp template. Select an approved template or use WhatsApp Web.');
      return;
    }
    const res = await sendViaCloudAPI({
      phone,
      text: message,
      customerName: order.customer_name || undefined,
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
          <DialogTitle className="font-heading text-lg font-bold uppercase tracking-wider">
            Send WhatsApp to {order.customer_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="flex items-center justify-between">
            <div>
              <Label className="font-body text-xs">Recipient</Label>
              <p className="font-body text-sm text-foreground">{order.customer_phone || '— no phone —'}</p>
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
                  {templateLabels[key][lang]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor={`order-whatsapp-message-${order.id}`} className="font-body text-xs">Message</Label>
            <Textarea
              id={`order-whatsapp-message-${order.id}`}
              value={message}
              onChange={e => setMessage(e.target.value)}
              rows={10}
              className={`font-body text-sm ${lang === 'ar' ? 'text-right' : 'text-left'}`}
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
            />
            {templateKey === 'driver_location' && (
              <p className="font-body text-xs text-muted-foreground mt-1">
                {lang === 'ar'
                  ? 'أرسل هذه الرسالة يدوياً عبر واتساب بعد تأكيد أن المندوب في الطريق. تحقق من اسم المندوب قبل الإرسال.'
                  : 'Send this message manually through WhatsApp once the driver is on the way. Check the driver name before sending.'}
              </p>
            )}
            <p className="font-body text-xs text-muted-foreground mt-1">
              Opens WhatsApp with this message pre-filled. Tap "Send" inside WhatsApp to deliver.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenWa}
              disabled={!order.customer_phone || !message.trim()}
              className="gap-1.5"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp Web
            </Button>
            {cloudEnabled && (
              <Button
                size="sm"
                onClick={handleSendCloud}
                disabled={!order.customer_phone || !message.trim() || sending}
                className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
              >
                <Cloud className="h-3.5 w-3.5" /> {sending ? 'Sending…' : 'Send via Cloud API'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendWhatsAppDialog;
