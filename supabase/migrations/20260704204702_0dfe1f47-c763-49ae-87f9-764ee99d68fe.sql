
CREATE TABLE public.payment_methods (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  instructions_ar TEXT NOT NULL DEFAULT '',
  account_details TEXT NOT NULL DEFAULT '',
  is_cod BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.payment_methods TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_methods TO authenticated;
GRANT ALL ON public.payment_methods TO service_role;

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active payment methods"
  ON public.payment_methods FOR SELECT
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins manage payment methods"
  ON public.payment_methods FOR ALL
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_payment_methods_updated_at
  BEFORE UPDATE ON public.payment_methods
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed with Cash on Delivery + typical Kuwait manual methods
INSERT INTO public.payment_methods (name, name_ar, instructions, instructions_ar, is_cod, sort_order) VALUES
  ('Cash on Delivery', 'الدفع عند الاستلام', 'Pay in cash when you receive your order.', 'ادفع نقداً عند استلام طلبك.', true, 1),
  ('KNET / Bank Transfer', 'كي نت / تحويل بنكي', 'Transfer the total amount to the account shown after checkout and send us the receipt on WhatsApp.', 'حوّل المبلغ الإجمالي إلى الحساب الظاهر بعد إتمام الطلب وأرسل لنا الإيصال عبر واتساب.', false, 2);
