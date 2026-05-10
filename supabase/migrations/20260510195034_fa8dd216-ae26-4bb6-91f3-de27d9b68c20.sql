ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS badge_authentic text DEFAULT '100% Authentic - Verified by SRK Collection',
  ADD COLUMN IF NOT EXISTS badge_free_delivery text DEFAULT 'Free delivery across Kuwait on orders over 30 KWD',
  ADD COLUMN IF NOT EXISTS badge_return_policy text DEFAULT '30-day easy return policy',
  ADD COLUMN IF NOT EXISTS badge_cod text DEFAULT 'Cash on Delivery available';