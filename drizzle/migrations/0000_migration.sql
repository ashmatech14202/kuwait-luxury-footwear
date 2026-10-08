ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'whatsapp',
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS web_token text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_convos_web_token ON public.whatsapp_conversations(web_token) WHERE web_token IS NOT NULL;