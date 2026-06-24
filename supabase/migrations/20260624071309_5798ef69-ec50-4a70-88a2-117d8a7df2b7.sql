ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS auto_reply_disabled boolean NOT NULL DEFAULT false;