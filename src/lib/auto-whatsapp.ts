// Auto-send WhatsApp template on order create / status change.
import { supabase } from '@/integrations/supabase/client';
import { sendViaCloudAPI, isWhatsAppCloudEnabled, sanitizeWaPhone } from './whatsapp-send';
import { buildOrderTemplatePayload } from './whatsapp-template-payload';

const STATUS_TO_KEY: Record<string, string> = {
  pending: 'pending',
  confirmed: 'confirmed',
  shipped: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
  no_answer: 'no_answer',
};

const SITE_BASE = 'https://srkcollection.shop';

function buildProductLinksText(items: any): string {
  try {
    const arr = Array.isArray(items) ? items : (typeof items === 'string' ? JSON.parse(items) : []);
    if (!Array.isArray(arr) || arr.length === 0) return '';
    const lines: string[] = [];
    const seen = new Set<string>();
    for (const it of arr) {
      const id = it?.productId || it?.product_id || it?.id;
      const name = it?.productName || it?.product_name || it?.name || 'Product';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      lines.push(`• ${name}\n${SITE_BASE}/product/${id}`);
    }
    if (lines.length === 0) return '';
    return `🛍️ Your order items:\n\n${lines.join('\n\n')}`;
  } catch {
    return '';
  }
}

export async function sendOrderStatusWhatsApp(order: {
  customer_phone?: string | null;
  customer_name?: string | null;
  order_number?: string | null;
  total?: number | string | null;
  items?: any;
}, status: string): Promise<void> {
  try {
    if (!order?.customer_phone) return;
    const key = STATUS_TO_KEY[status];
    if (!key) return;

    const { data: settings } = await supabase
      .from('site_settings')
      .select('*')
      .limit(1)
      .maybeSingle();
    const s: any = settings || {};
    if (s.auto_order_whatsapp_enabled === false) return;
    const perStatusKey = `auto_wa_status_${key}`;
    if (s[perStatusKey] === false) return;

    const enabled = await isWhatsAppCloudEnabled();
    if (!enabled) return;

    const payload = buildOrderTemplatePayload(key, 'en', {
      customer_name: order.customer_name,
      order_number: order.order_number,
      total: order.total,
    });
    if (!payload) return;

    const phone = sanitizeWaPhone(order.customer_phone);

    await sendViaCloudAPI({
      phone,
      customerName: order.customer_name || undefined,
      type: 'template',
      templateName: payload.templateName,
      language: payload.language,
      components: payload.components,
    });

    // Follow-up free-form text with product links (only delivers if 24h window is open).
    if (s.auto_wa_include_product_links !== false) {
      const linksText = buildProductLinksText(order.items);
      if (linksText) {
        await sendViaCloudAPI({
          phone,
          customerName: order.customer_name || undefined,
          type: 'text',
          text: linksText,
        });
      }
    }
  } catch (e) {
    console.warn('[auto-whatsapp] failed', e);
  }
}
