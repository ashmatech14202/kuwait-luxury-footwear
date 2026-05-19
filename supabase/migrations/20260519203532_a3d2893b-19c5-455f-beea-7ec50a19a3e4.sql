CREATE TABLE public.customer_profiles (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  phone text NOT NULL,
  email text DEFAULT '',
  address text DEFAULT '',
  notes text DEFAULT '',
  tag text DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customer profiles viewable by everyone" ON public.customer_profiles FOR SELECT USING (true);
CREATE POLICY "Customer profiles insertable by anyone" ON public.customer_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Customer profiles updatable by anyone" ON public.customer_profiles FOR UPDATE USING (true);
CREATE POLICY "Customer profiles deletable by anyone" ON public.customer_profiles FOR DELETE USING (true);

CREATE TRIGGER update_customer_profiles_updated_at
BEFORE UPDATE ON public.customer_profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_customer_profiles_phone ON public.customer_profiles(phone);