ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancellation_note text DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancelled_by_email text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancelled_at timestamp with time zone;