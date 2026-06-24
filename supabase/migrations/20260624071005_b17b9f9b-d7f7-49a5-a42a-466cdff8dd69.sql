ALTER TABLE public.site_settings 
  ADD COLUMN IF NOT EXISTS whatsapp_auto_reply_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_auto_reply_extra_prompt text;