
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivered_by_email text,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS status_updated_by_email text;
