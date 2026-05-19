
CREATE TABLE public.imported_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  phone text NOT NULL,
  tag text DEFAULT '',
  notes text DEFAULT '',
  source text DEFAULT 'vcf_import',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_imported_customers_phone ON public.imported_customers(phone);
CREATE INDEX idx_imported_customers_name ON public.imported_customers(lower(name));

ALTER TABLE public.imported_customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Imported customers viewable by everyone" ON public.imported_customers FOR SELECT USING (true);
CREATE POLICY "Imported customers insertable by anyone" ON public.imported_customers FOR INSERT WITH CHECK (true);
CREATE POLICY "Imported customers updatable by anyone" ON public.imported_customers FOR UPDATE USING (true);
CREATE POLICY "Imported customers deletable by anyone" ON public.imported_customers FOR DELETE USING (true);

CREATE TRIGGER update_imported_customers_updated_at
BEFORE UPDATE ON public.imported_customers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
