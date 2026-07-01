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

export async function sendOrderStatusWhatsApp(order: {
  customer_phone?: string | null;
  customer_name?: string | null;
  order_number?: string | null;
  total?: number | string | null;
}, status: string): Promise<void> {
  try {
    if (!order?.customer_phone) return;
    const key = STATUS_TO_KEY[status];
    if (!key) return;

    // Respect a global toggle in settings (default ON if column missing).
    const { data: settings } = await supabase
      .from('site_settings')
      .select('*')
      .limit(1)
      .maybeSingle();
    if (settings && (settings as any).auto_order_whatsapp_enabled === false) return;

    const enabled = await isWhatsAppCloudEnabled();
    if (!enabled) return; // silently skip if Cloud API not configured

    const payload = buildOrderTemplatePayload(key, 'en', {
      customer_name: order.customer_name,
      order_number: order.order_number,
      total: order.total,
    });
    if (!payload) return;

    await sendViaCloudAPI({
      phone: sanitizeWaPhone(order.customer_phone),
      customerName: order.customer_name || undefined,
      type: 'template',
      templateName: payload.templateName,
      language: payload.language,
      components: payload.components,
    });
  } catch (e) {
    console.warn('[auto-whatsapp] failed', e);
  }
}
