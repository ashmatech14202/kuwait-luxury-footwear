// Shared helper: send WhatsApp message via Cloud API when enabled, else fall back to wa.me.
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type WaSendInput = {
  phone: string;
  text?: string;
  customerName?: string;
  type?: 'text' | 'template' | 'image' | 'audio' | 'voice' | 'video' | 'document';
  templateName?: string;
  language?: string;
  components?: Array<Record<string, unknown>>;
  mediaUrl?: string;
  mediaDataUrl?: string;
  mediaMime?: string;
  caption?: string;
  filename?: string;
};

export const sanitizeWaPhone = (phone: string) => {
  let p = (phone || '').replace(/[^\d]/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  // Kuwait default: local 8-digit number → prepend 965
  if (p.length === 8 && /^[2569]/.test(p)) p = '965' + p;
  return p;
};

export async function isWhatsAppCloudEnabled(): Promise<boolean> {
  try {
    const { data } = await supabase
      .from('site_settings')
      .select('whatsapp_cloud_enabled, whatsapp_phone_number_id, whatsapp_access_token')
      .limit(1)
      .maybeSingle();
    return !!(data?.whatsapp_cloud_enabled && data?.whatsapp_phone_number_id && data?.whatsapp_access_token);
  } catch {
    return false;
  }
}

// Send via edge function. Returns true on success.
export async function sendViaCloudAPI(input: WaSendInput): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('whatsapp-send', {
      body: {
        phone: sanitizeWaPhone(input.phone),
        customer_name: input.customerName || null,
        type: input.type || 'text',
        text: input.text,
        template_name: input.templateName,
        language: input.language,
        components: input.components,
        media_url: input.mediaUrl,
        media_data_url: input.mediaDataUrl,
        media_mime: input.mediaMime,
        caption: input.caption,
        filename: input.filename,
      },
    });
    if (error) return { ok: false, error: error.message };
    if ((data as any)?.error) return { ok: false, error: (data as any).error };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Failed' };
  }
}

// Open WhatsApp Web (fallback or explicit user choice).
export function openWaMe(phone: string, text?: string) {
  const p = sanitizeWaPhone(phone);
  const url = `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

// Smart sender: if Cloud API enabled → send silently; else open wa.me.
export async function smartSendWhatsApp(input: WaSendInput): Promise<void> {
  const enabled = await isWhatsAppCloudEnabled();
  if (enabled && input.text) {
    const res = await sendViaCloudAPI(input);
    if (res.ok) {
      toast.success('Sent via WhatsApp Cloud API');
    } else {
      toast.error(`Cloud API failed: ${res.error}. Opening WhatsApp Web…`);
      openWaMe(input.phone, input.text);
    }
  } else {
    openWaMe(input.phone, input.text);
  }
}
