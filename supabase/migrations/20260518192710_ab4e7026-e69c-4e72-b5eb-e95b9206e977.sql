ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS products_returned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS products_returned_at timestamptz,
  ADD COLUMN IF NOT EXISTS products_returned_by_email text;