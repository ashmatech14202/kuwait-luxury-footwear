type TemplateComponent = {
  type: 'body';
  parameters: Array<{ type: 'text'; text: string }>;
};

export type WhatsAppTemplatePayload = {
  type: 'template';
  templateName: string;
  language: string;
  components: TemplateComponent[];
};

const asText = (value: unknown, fallback = '—') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

const bodyParams = (...values: unknown[]): TemplateComponent[] => [
  {
    type: 'body',
    parameters: values.map((value) => ({ type: 'text', text: asText(value) })),
  },
];

const orderTemplateNames: Record<string, string> = {
  pending: 'order_received',
  confirmed: 'order_confirmed',
  shipped: 'order_shipped',
  delivered: 'order_delivered',
  cancelled: 'order_cancelled',
  no_answer: 'order_no_answer',
  video_review: 'video_review_offer',
  save_number: 'save_our_number',
};

export const buildOrderTemplatePayload = (
  key: string,
  language: 'en' | 'ar',
  order: { customer_name?: string | null; order_number?: string | null; total?: number | string | null },
  whatsappNumber?: string,
): WhatsAppTemplatePayload | null => {
  const templateName = orderTemplateNames[key];
  if (!templateName) return null;
  if (language === 'ar' && !['confirmed', 'shipped'].includes(key)) return null;

  const customerName = asText(order.customer_name, language === 'ar' ? 'عميلنا العزيز' : 'Customer');
  const orderNumber = asText(order.order_number, 'Order');
  const total = `${Number(order.total || 0).toFixed(3)} ${language === 'ar' ? 'د.ك' : 'KWD'}`;
  const langCode = language === 'ar' ? 'ar' : 'en';

  if (['pending', 'confirmed', 'shipped', 'no_answer'].includes(key)) {
    return { type: 'template', templateName, language: langCode, components: bodyParams(customerName, orderNumber, total) };
  }
  if (['delivered', 'cancelled', 'video_review'].includes(key)) {
    return { type: 'template', templateName, language: langCode, components: bodyParams(customerName, orderNumber) };
  }
  if (key === 'save_number') {
    return { type: 'template', templateName, language: langCode, components: bodyParams(customerName, whatsappNumber || '96590993896') };
  }
  return null;
};

const leadTemplateNames: Record<string, string> = {
  reminder: 'cart_reminder',
  discount: 'cart_discount_offer',
  stock_warning: 'cart_low_stock',
  cod_offer: 'cart_cod_offer',
  last_chance: 'cart_last_chance',
};

export const buildLeadTemplatePayload = (
  key: string,
  language: 'en' | 'ar',
  lead: { customer_name?: string | null; cart_total?: number | string | null },
): WhatsAppTemplatePayload | null => {
  const templateName = leadTemplateNames[key];
  if (!templateName) return null;
  if (language === 'ar' && key !== 'reminder') return null;

  const customerName = asText(lead.customer_name, language === 'ar' ? 'عميلنا العزيز' : 'Customer');
  const total = `${Number(lead.cart_total || 0).toFixed(3)} ${language === 'ar' ? 'د.ك' : 'KWD'}`;
  return { type: 'template', templateName, language: language === 'ar' ? 'ar' : 'en', components: bodyParams(customerName, total) };
};

const bulkTemplateNames: Record<string, string> = {
  elite: 'elite_customer_promo',
  sale: 'flash_sale',
  new_arrival: 'new_arrivals',
  video_review: 'video_review_offer',
  first_order: 'first_order_welcome',
  abandoned_cart: 'abandoned_cart_followup',
  referral: 'refer_and_earn',
  weekend_special: 'weekend_special',
  restock: 'back_in_stock',
  loyalty_coupon: 'loyalty_coupon',
};

export const buildBulkTemplatePayload = (
  key: string,
  customerName: string,
  extras?: { couponCode?: string; discount?: string },
): WhatsAppTemplatePayload | null => {
  const templateName = bulkTemplateNames[key];
  if (!templateName) return null;
  if (key === 'video_review') {
    return { type: 'template', templateName, language: 'en', components: bodyParams(customerName || 'Customer', 'your recent order') };
  }
  if (key === 'loyalty_coupon') {
    return {
      type: 'template',
      templateName,
      language: 'en',
      components: bodyParams(
        customerName || 'Customer',
        extras?.couponCode || 'LOYAL15',
        extras?.discount || '15%',
      ),
    };
  }
  return { type: 'template', templateName, language: 'en', components: bodyParams(customerName || 'Customer') };
};
