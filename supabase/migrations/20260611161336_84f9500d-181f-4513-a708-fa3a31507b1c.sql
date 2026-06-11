
-- 1. Settings columns
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS whatsapp_cloud_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id text,
  ADD COLUMN IF NOT EXISTS whatsapp_access_token text,
  ADD COLUMN IF NOT EXISTS whatsapp_business_account_id text,
  ADD COLUMN IF NOT EXISTS whatsapp_verify_token text,
  ADD COLUMN IF NOT EXISTS whatsapp_app_secret text,
  ADD COLUMN IF NOT EXISTS whatsapp_default_template text;

-- 2. Conversations
CREATE TABLE IF NOT EXISTS public.whatsapp_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  customer_name text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_message_preview text,
  last_direction text,
  last_inbound_at timestamptz,
  unread_count integer NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_conversations TO authenticated;
GRANT ALL ON public.whatsapp_conversations TO service_role;

ALTER TABLE public.whatsapp_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wa convos admins all" ON public.whatsapp_conversations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp'));

CREATE INDEX IF NOT EXISTS idx_wa_convos_last_message ON public.whatsapp_conversations (last_message_at DESC);

-- 3. Messages
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  phone text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
  message_type text NOT NULL DEFAULT 'text',  -- text | image | audio | voice | video | document | template | system
  body text,
  media_url text,         -- public/signed storage URL
  media_path text,        -- storage path
  media_mime text,
  wa_message_id text,     -- Meta's id (wamid.xxx)
  status text NOT NULL DEFAULT 'sent',  -- sent | delivered | read | failed | received
  error text,
  template_name text,
  raw jsonb,
  sent_by uuid,           -- admin user id (outbound)
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wa msgs admins all" ON public.whatsapp_messages
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp'));

CREATE INDEX IF NOT EXISTS idx_wa_msgs_convo ON public.whatsapp_messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_msgs_wa_id ON public.whatsapp_messages (wa_message_id);

-- 4. updated_at trigger on conversations
DROP TRIGGER IF EXISTS trg_wa_convos_updated ON public.whatsapp_conversations;
CREATE TRIGGER trg_wa_convos_updated BEFORE UPDATE ON public.whatsapp_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
