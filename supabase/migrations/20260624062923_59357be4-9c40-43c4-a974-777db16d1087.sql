
CREATE TABLE public.push_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  device_type TEXT,
  language TEXT,
  visitor_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT INSERT, UPDATE ON public.push_subscriptions TO anon;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can subscribe" ON public.push_subscriptions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Anyone can update own subscription by endpoint" ON public.push_subscriptions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Admins/staff can read subscriptions" ON public.push_subscriptions FOR SELECT TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_staff_permission(auth.uid(),'bulk_whatsapp'));
CREATE POLICY "Admins can delete subscriptions" ON public.push_subscriptions FOR DELETE TO authenticated
USING (public.has_role(auth.uid(),'admin'));

CREATE INDEX idx_push_subs_active ON public.push_subscriptions(is_active);

CREATE TABLE public.push_campaigns (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  icon_url TEXT,
  click_url TEXT,
  total_targets INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_campaigns TO authenticated;
GRANT ALL ON public.push_campaigns TO service_role;
ALTER TABLE public.push_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins/staff manage campaigns" ON public.push_campaigns FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_staff_permission(auth.uid(),'bulk_whatsapp'))
WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_staff_permission(auth.uid(),'bulk_whatsapp'));
