ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS assigned_driver_email text,
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz,
  ADD COLUMN IF NOT EXISTS cash_collected boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cash_collected_at timestamptz,
  ADD COLUMN IF NOT EXISTS cash_collected_by_email text;