ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS auto_order_whatsapp_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_pending boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_confirmed boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_shipped boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_delivered boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_cancelled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_status_no_answer boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_wa_include_product_links boolean NOT NULL DEFAULT true;