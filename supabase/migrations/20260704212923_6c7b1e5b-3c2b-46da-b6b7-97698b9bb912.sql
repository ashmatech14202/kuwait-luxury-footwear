ALTER TABLE public.imported_customers 
  ADD COLUMN IF NOT EXISTS last_messaged_at timestamptz,
  ADD COLUMN IF NOT EXISTS message_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_imported_customers_last_messaged_at 
  ON public.imported_customers(last_messaged_at NULLS FIRST);