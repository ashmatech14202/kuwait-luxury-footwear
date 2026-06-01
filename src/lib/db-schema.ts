// Complete Postgres/Supabase schema for this project.
// Use this to recreate the database in a new Supabase project, then import data via the SQL export.

export const DB_SCHEMA_SQL = `-- =====================================================================
-- SRK Collection — Lovable Cloud database schema
-- Generated for migration to a new Supabase project.
-- Run this in the SQL editor of the NEW project BEFORE importing data.
-- =====================================================================

-- ---------- Extensions ----------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------- Enums ----------
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin','moderator','user','driver','staff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =====================================================================
-- Shared helper: updated_at trigger function
-- =====================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =====================================================================
-- TABLES
-- =====================================================================

-- ---------- products ----------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  brand text NOT NULL,
  price numeric NOT NULL,
  original_price numeric,
  category text NOT NULL DEFAULT 'running',
  image text NOT NULL DEFAULT '/assets/shoe-runner-1.jpg',
  images text[] DEFAULT ARRAY['/assets/shoe-runner-1.jpg'],
  sizes numeric[] DEFAULT ARRAY[40,41,42,43,44]::numeric[],
  colors text[] DEFAULT ARRAY['Black'],
  description text DEFAULT '',
  rating numeric DEFAULT 4.5,
  reviews integer DEFAULT 0,
  stock integer DEFAULT 50,
  is_active boolean DEFAULT true,
  is_trending boolean DEFAULT false,
  is_new boolean DEFAULT false,
  sku text DEFAULT '',
  supplier_price numeric DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO anon, authenticated;
GRANT ALL ON public.products TO service_role;

-- ---------- categories ----------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text DEFAULT '',
  image_url text DEFAULT '',
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;

-- ---------- product_categories (join) ----------
CREATE TABLE IF NOT EXISTS public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_product_categories_product  ON public.product_categories (product_id);
CREATE INDEX IF NOT EXISTS idx_product_categories_category ON public.product_categories (category_id);
GRANT SELECT, INSERT, DELETE ON public.product_categories TO anon, authenticated;
GRANT ALL ON public.product_categories TO service_role;

-- ---------- product_variations ----------
CREATE TABLE IF NOT EXISTS public.product_variations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  size text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '',
  sku text DEFAULT '',
  price numeric,
  stock integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_variations TO anon, authenticated;
GRANT ALL ON public.product_variations TO service_role;

-- ---------- banners ----------
CREATE TABLE IF NOT EXISTS public.banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text DEFAULT '',
  image_url text NOT NULL,
  link_url text DEFAULT '/shop',
  position text NOT NULL DEFAULT 'promo',
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.banners TO anon, authenticated;
GRANT ALL ON public.banners TO service_role;

-- ---------- coupons ----------
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  type text NOT NULL DEFAULT 'percentage',
  value numeric NOT NULL DEFAULT 10,
  min_order numeric DEFAULT 0,
  max_uses integer DEFAULT 100,
  used_count integer DEFAULT 0,
  expires_at date NOT NULL DEFAULT (now() + interval '1 year'),
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO anon, authenticated;
GRANT ALL ON public.coupons TO service_role;

-- ---------- orders ----------
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text DEFAULT '',
  shipping_address text NOT NULL,
  payment_method text NOT NULL DEFAULT 'cod',
  status text NOT NULL DEFAULT 'pending',
  total numeric NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text DEFAULT '',
  driver_name text DEFAULT '',
  driver_phone text DEFAULT '',
  driver_note text DEFAULT '',
  driver_commission numeric NOT NULL DEFAULT 1,
  assigned_driver_email text,
  assigned_at timestamptz,
  status_updated_by_email text,
  delivered_by_email text,
  delivered_at timestamptz,
  cash_collected boolean NOT NULL DEFAULT false,
  cash_collected_by_email text,
  cash_collected_at timestamptz,
  products_returned boolean NOT NULL DEFAULT false,
  products_returned_by_email text,
  products_returned_at timestamptz,
  cancelled_by_email text,
  cancelled_at timestamptz,
  cancellation_note text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO anon, authenticated;
GRANT ALL ON public.orders TO service_role;

-- ---------- checkout_leads ----------
CREATE TABLE IF NOT EXISTS public.checkout_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL,
  customer_name text DEFAULT '',
  customer_phone text NOT NULL,
  customer_email text DEFAULT '',
  shipping_address text DEFAULT '',
  area text DEFAULT '',
  notes text DEFAULT '',
  cart_items jsonb DEFAULT '[]'::jsonb,
  cart_total numeric DEFAULT 0,
  status text NOT NULL DEFAULT 'pending_checkout',
  contacted boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Only one active "pending_checkout" lead per session
CREATE UNIQUE INDEX IF NOT EXISTS idx_checkout_leads_session
  ON public.checkout_leads (session_id)
  WHERE status = 'pending_checkout';
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checkout_leads TO anon, authenticated;
GRANT ALL ON public.checkout_leads TO service_role;

-- ---------- customer_profiles ----------
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  phone text NOT NULL,
  email text DEFAULT '',
  address text DEFAULT '',
  notes text DEFAULT '',
  tag text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_phone ON public.customer_profiles (phone);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_profiles TO anon, authenticated;
GRANT ALL ON public.customer_profiles TO service_role;

-- ---------- imported_customers ----------
CREATE TABLE IF NOT EXISTS public.imported_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  phone text NOT NULL,
  tag text DEFAULT '',
  notes text DEFAULT '',
  source text DEFAULT 'vcf_import',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_imported_customers_phone ON public.imported_customers (phone);
CREATE INDEX IF NOT EXISTS idx_imported_customers_name  ON public.imported_customers (lower(name));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imported_customers TO anon, authenticated;
GRANT ALL ON public.imported_customers TO service_role;

-- ---------- driver_profiles ----------
CREATE TABLE IF NOT EXISTS public.driver_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  email text NOT NULL UNIQUE,
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.driver_profiles TO authenticated;
GRANT ALL ON public.driver_profiles TO service_role;

-- ---------- reviews ----------
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_name text NOT NULL,
  reviewer_image text DEFAULT '',
  review_text text NOT NULL DEFAULT '',
  rating integer NOT NULL DEFAULT 5,
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  show_for_all boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO anon, authenticated;
GRANT ALL ON public.reviews TO service_role;

-- ---------- shipping_methods ----------
CREATE TABLE IF NOT EXISTS public.shipping_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  area_zone text NOT NULL DEFAULT '',
  charge numeric NOT NULL DEFAULT 0,
  estimated_delivery text DEFAULT '',
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipping_methods TO anon, authenticated;
GRANT ALL ON public.shipping_methods TO service_role;

-- ---------- page_contents ----------
CREATE TABLE IF NOT EXISTS public.page_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_slug text NOT NULL UNIQUE,
  page_title text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  meta_title text DEFAULT '',
  meta_description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_contents TO anon, authenticated;
GRANT ALL ON public.page_contents TO service_role;

-- ---------- site_settings ----------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_name text DEFAULT 'SRK Collection',
  site_description text DEFAULT 'Premium sports shoes in Kuwait',
  meta_title text DEFAULT 'SRK Collection - Premium Sports Shoes in Kuwait',
  meta_description text DEFAULT 'Shop authentic Nike, Adidas, Puma sports shoes in Kuwait.',
  logo_url text DEFAULT '/logo.png',
  favicon_url text DEFAULT '/favicon.ico',
  currency text DEFAULT 'KWD',
  language text DEFAULT 'en',
  free_shipping_threshold numeric DEFAULT 30,
  whatsapp_number text DEFAULT '+96512345678',
  contact_email text DEFAULT 'info@srkcollection.kw',
  contact_phone text DEFAULT '+965 1234 5678',
  contact_address text DEFAULT 'Kuwait City, Kuwait',
  about_short text DEFAULT 'Premium sports shoes in Kuwait',
  instagram_handle text DEFAULT 'srkcollectionkw',
  instagram_url text DEFAULT '',
  facebook_url text DEFAULT '',
  twitter_url text DEFAULT '',
  youtube_url text DEFAULT '',
  footer_description text DEFAULT '',
  footer_copyright text DEFAULT '',
  footer_tagline text DEFAULT '',
  badge_authentic text DEFAULT '',
  badge_free_delivery text DEFAULT '',
  badge_return_policy text DEFAULT '',
  badge_cod text DEFAULT '',
  promotion_cost_usd numeric NOT NULL DEFAULT 0,
  facebook_pixel_id text DEFAULT '',
  facebook_pixel_enabled boolean DEFAULT false,
  facebook_capi_enabled boolean DEFAULT false,
  facebook_access_token text DEFAULT '',
  facebook_test_event_code text DEFAULT '',
  facebook_api_version text DEFAULT 'v21.0',
  tiktok_pixel_id text DEFAULT '',
  tiktok_pixel_enabled boolean DEFAULT false,
  tiktok_access_token text DEFAULT '',
  tracking_pageview boolean DEFAULT true,
  tracking_viewcontent boolean DEFAULT true,
  tracking_addtocart boolean DEFAULT true,
  tracking_initiatecheckout boolean DEFAULT true,
  tracking_purchase boolean DEFAULT true,
  tracking_lead boolean DEFAULT true,
  tracking_complete_registration boolean DEFAULT true,
  default_content_type text DEFAULT 'product',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.site_settings TO anon, authenticated;
GRANT ALL ON public.site_settings TO service_role;

-- ---------- page_views ----------
CREATE TABLE IF NOT EXISTS public.page_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  session_id text NOT NULL,
  page_url text NOT NULL,
  page_title text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.page_views TO anon, authenticated;
GRANT ALL ON public.page_views TO service_role;

-- ---------- visitor_sessions ----------
CREATE TABLE IF NOT EXISTS public.visitor_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  session_id text NOT NULL,
  ip_address text DEFAULT '',
  country text DEFAULT '',
  city text DEFAULT '',
  device_type text DEFAULT '',
  browser text DEFAULT '',
  os text DEFAULT '',
  referrer text DEFAULT '',
  entry_page text DEFAULT '',
  exit_page text DEFAULT '',
  is_online boolean DEFAULT true,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_visitor_sessions_session ON public.visitor_sessions (session_id);
GRANT SELECT, INSERT, UPDATE ON public.visitor_sessions TO anon, authenticated;
GRANT ALL ON public.visitor_sessions TO service_role;

-- ---------- activity_logs ----------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  user_email text,
  user_role text,
  action text NOT NULL,
  entity_type text,
  entity_id text,
  description text,
  details jsonb DEFAULT '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity     ON public.activity_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_email ON public.activity_logs (user_email);
GRANT SELECT, INSERT, DELETE ON public.activity_logs TO authenticated;
GRANT ALL ON public.activity_logs TO service_role;

-- ---------- user_roles ----------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

-- ---------- staff_permissions ----------
CREATE TABLE IF NOT EXISTS public.staff_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  permissions text[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.staff_permissions TO authenticated;
GRANT ALL ON public.staff_permissions TO service_role;

-- =====================================================================
-- SECURITY DEFINER HELPERS
-- =====================================================================
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.has_staff_permission(_user_id uuid, _key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_permissions
    WHERE user_id = _user_id AND _key = ANY(permissions)
  )
$$;

-- =====================================================================
-- STOCK MANAGEMENT (functions used by app; trigger optional)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.resolve_order_item_product_id(_item jsonb)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $$
DECLARE
  _product_id uuid;
  _product_name text;
BEGIN
  BEGIN
    _product_id := nullif(coalesce(_item->>'productId', _item->>'product_id'), '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    _product_id := NULL;
  END;

  IF _product_id IS NOT NULL THEN
    RETURN _product_id;
  END IF;

  _product_name := nullif(trim(coalesce(_item->>'productName', _item->>'product_name', _item->>'name')), '');

  IF _product_name IS NOT NULL THEN
    SELECT p.id INTO _product_id
    FROM public.products p
    WHERE lower(trim(p.name)) = lower(_product_name)
    ORDER BY p.created_at DESC
    LIMIT 1;
  END IF;

  RETURN _product_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_order_stock_delta(_items jsonb, _sign integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _item jsonb;
  _product_id uuid;
  _size text;
  _color text;
  _quantity integer;
  _variation_id uuid;
  _current_stock integer;
  _product_stock integer;
BEGIN
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' THEN
    RETURN;
  END IF;

  FOR _item IN SELECT value FROM jsonb_array_elements(_items)
  LOOP
    _product_id := public.resolve_order_item_product_id(_item);
    _size  := upper(trim(coalesce(_item->>'size', '')));
    _color := lower(trim(coalesce(_item->>'color', '')));
    _quantity := greatest(coalesce(nullif(_item->>'quantity','')::integer, 0), 0);
    _variation_id := NULL;
    _current_stock := NULL;
    _product_stock := NULL;

    IF _product_id IS NULL OR _quantity <= 0 THEN CONTINUE; END IF;

    IF _size <> '' THEN
      SELECT pv.id, coalesce(pv.stock,0) INTO _variation_id, _current_stock
      FROM public.product_variations pv
      WHERE pv.product_id = _product_id
        AND upper(trim(pv.size)) = _size
        AND lower(trim(coalesce(pv.color,''))) = _color
      ORDER BY CASE WHEN coalesce(pv.stock,0) > 0 THEN 0 ELSE 1 END, pv.created_at DESC
      LIMIT 1;

      IF _variation_id IS NULL THEN
        SELECT pv.id, coalesce(pv.stock,0) INTO _variation_id, _current_stock
        FROM public.product_variations pv
        WHERE pv.product_id = _product_id
          AND upper(trim(pv.size)) = _size
        ORDER BY CASE WHEN coalesce(pv.stock,0) > 0 THEN 0 ELSE 1 END, pv.created_at DESC
        LIMIT 1;
      END IF;
    END IF;

    IF _variation_id IS NOT NULL THEN
      IF _sign < 0 AND _current_stock < _quantity THEN
        RAISE EXCEPTION 'Insufficient stock for product %, size %, color %. Available: %, requested: %',
          _product_id, _size, _color, _current_stock, _quantity;
      END IF;
      UPDATE public.product_variations
      SET stock = CASE WHEN _sign < 0 THEN stock - _quantity ELSE stock + _quantity END,
          updated_at = now()
      WHERE id = _variation_id;
    ELSE
      SELECT coalesce(stock,0) INTO _product_stock FROM public.products WHERE id = _product_id;
      IF _sign < 0 AND coalesce(_product_stock,0) < _quantity THEN
        RAISE EXCEPTION 'Insufficient stock for product %. Available: %, requested: %',
          _product_id, coalesce(_product_stock,0), _quantity;
      END IF;
      UPDATE public.products
      SET stock = CASE WHEN _sign < 0 THEN coalesce(stock,0) - _quantity ELSE coalesce(stock,0) + _quantity END,
          updated_at = now()
      WHERE id = _product_id;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_order_stock_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF tg_op = 'INSERT' THEN
    IF new.status <> 'cancelled' THEN
      PERFORM public.apply_order_stock_delta(new.items, -1);
    END IF;
    RETURN new;
  END IF;

  IF tg_op = 'UPDATE' THEN
    IF old.status <> 'cancelled' THEN
      PERFORM public.apply_order_stock_delta(old.items, 1);
    END IF;
    IF new.status <> 'cancelled' THEN
      PERFORM public.apply_order_stock_delta(new.items, -1);
    END IF;
    RETURN new;
  END IF;

  IF tg_op = 'DELETE' THEN
    IF old.status <> 'cancelled' THEN
      PERFORM public.apply_order_stock_delta(old.items, 1);
    END IF;
    RETURN old;
  END IF;

  RETURN NULL;
END;
$$;

-- =====================================================================
-- RLS — enable + policies
-- =====================================================================

-- Public tables (open access, matching current project)
ALTER TABLE public.products            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_leads      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imported_customers  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_contents       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_views          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_sessions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_profiles     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permissions   ENABLE ROW LEVEL SECURITY;

-- Helper macro pattern (repeated per table)
-- ---- products ----
CREATE POLICY "Products viewable by everyone"  ON public.products FOR SELECT USING (true);
CREATE POLICY "Products insertable by anyone"  ON public.products FOR INSERT WITH CHECK (true);
CREATE POLICY "Products updatable by anyone"   ON public.products FOR UPDATE USING (true);
CREATE POLICY "Products deletable by anyone"   ON public.products FOR DELETE USING (true);

-- ---- categories ----
CREATE POLICY "Categories viewable by everyone" ON public.categories FOR SELECT USING (true);
CREATE POLICY "Categories insertable by anyone" ON public.categories FOR INSERT WITH CHECK (true);
CREATE POLICY "Categories updatable by anyone"  ON public.categories FOR UPDATE USING (true);
CREATE POLICY "Categories deletable by anyone"  ON public.categories FOR DELETE USING (true);

-- ---- product_categories ----
CREATE POLICY "Product categories viewable by everyone" ON public.product_categories FOR SELECT USING (true);
CREATE POLICY "Product categories insertable by anyone" ON public.product_categories FOR INSERT WITH CHECK (true);
CREATE POLICY "Product categories deletable by anyone"  ON public.product_categories FOR DELETE USING (true);

-- ---- product_variations ----
CREATE POLICY "Variations viewable by everyone" ON public.product_variations FOR SELECT USING (true);
CREATE POLICY "Variations insertable by anyone" ON public.product_variations FOR INSERT WITH CHECK (true);
CREATE POLICY "Variations updatable by anyone"  ON public.product_variations FOR UPDATE USING (true);
CREATE POLICY "Variations deletable by anyone"  ON public.product_variations FOR DELETE USING (true);

-- ---- banners ----
CREATE POLICY "Banners viewable by everyone" ON public.banners FOR SELECT USING (true);
CREATE POLICY "Banners insertable by anyone" ON public.banners FOR INSERT WITH CHECK (true);
CREATE POLICY "Banners updatable by anyone"  ON public.banners FOR UPDATE USING (true);
CREATE POLICY "Banners deletable by anyone"  ON public.banners FOR DELETE USING (true);

-- ---- coupons ----
CREATE POLICY "Coupons viewable by everyone" ON public.coupons FOR SELECT USING (true);
CREATE POLICY "Coupons insertable by anyone" ON public.coupons FOR INSERT WITH CHECK (true);
CREATE POLICY "Coupons updatable by anyone"  ON public.coupons FOR UPDATE USING (true);
CREATE POLICY "Coupons deletable by anyone"  ON public.coupons FOR DELETE USING (true);

-- ---- orders ----
CREATE POLICY "Orders viewable by everyone" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Orders insertable by anyone" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Orders updatable by anyone"  ON public.orders FOR UPDATE USING (true);
CREATE POLICY "Orders deletable by anyone"  ON public.orders FOR DELETE USING (true);

-- ---- checkout_leads ----
CREATE POLICY "Checkout leads viewable by everyone" ON public.checkout_leads FOR SELECT USING (true);
CREATE POLICY "Checkout leads insertable by anyone" ON public.checkout_leads FOR INSERT WITH CHECK (true);
CREATE POLICY "Checkout leads updatable by anyone"  ON public.checkout_leads FOR UPDATE USING (true);
CREATE POLICY "Checkout leads deletable by anyone"  ON public.checkout_leads FOR DELETE USING (true);

-- ---- customer_profiles ----
CREATE POLICY "Customer profiles viewable by everyone" ON public.customer_profiles FOR SELECT USING (true);
CREATE POLICY "Customer profiles insertable by anyone" ON public.customer_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Customer profiles updatable by anyone"  ON public.customer_profiles FOR UPDATE USING (true);
CREATE POLICY "Customer profiles deletable by anyone"  ON public.customer_profiles FOR DELETE USING (true);

-- ---- imported_customers ----
CREATE POLICY "Imported customers viewable by everyone" ON public.imported_customers FOR SELECT USING (true);
CREATE POLICY "Imported customers insertable by anyone" ON public.imported_customers FOR INSERT WITH CHECK (true);
CREATE POLICY "Imported customers updatable by anyone"  ON public.imported_customers FOR UPDATE USING (true);
CREATE POLICY "Imported customers deletable by anyone"  ON public.imported_customers FOR DELETE USING (true);

-- ---- reviews ----
CREATE POLICY "Reviews viewable by everyone" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Reviews insertable by anyone" ON public.reviews FOR INSERT WITH CHECK (true);
CREATE POLICY "Reviews updatable by anyone"  ON public.reviews FOR UPDATE USING (true);
CREATE POLICY "Reviews deletable by anyone"  ON public.reviews FOR DELETE USING (true);

-- ---- shipping_methods ----
CREATE POLICY "Shipping methods viewable by everyone" ON public.shipping_methods FOR SELECT USING (true);
CREATE POLICY "Shipping methods insertable by anyone" ON public.shipping_methods FOR INSERT WITH CHECK (true);
CREATE POLICY "Shipping methods updatable by anyone"  ON public.shipping_methods FOR UPDATE USING (true);
CREATE POLICY "Shipping methods deletable by anyone"  ON public.shipping_methods FOR DELETE USING (true);

-- ---- page_contents ----
CREATE POLICY "Page contents viewable by everyone" ON public.page_contents FOR SELECT USING (true);
CREATE POLICY "Page contents insertable by anyone" ON public.page_contents FOR INSERT WITH CHECK (true);
CREATE POLICY "Page contents updatable by anyone"  ON public.page_contents FOR UPDATE USING (true);
CREATE POLICY "Page contents deletable by anyone"  ON public.page_contents FOR DELETE USING (true);

-- ---- site_settings ----
CREATE POLICY "Settings viewable by everyone" ON public.site_settings FOR SELECT USING (true);
CREATE POLICY "Settings insertable by anyone" ON public.site_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Settings updatable by anyone"  ON public.site_settings FOR UPDATE USING (true);

-- ---- page_views ----
CREATE POLICY "Page views viewable by everyone" ON public.page_views FOR SELECT USING (true);
CREATE POLICY "Page views insertable by anyone" ON public.page_views FOR INSERT WITH CHECK (true);

-- ---- visitor_sessions ----
CREATE POLICY "Visitor sessions viewable by everyone" ON public.visitor_sessions FOR SELECT USING (true);
CREATE POLICY "Visitor sessions insertable by anyone" ON public.visitor_sessions FOR INSERT WITH CHECK (true);
CREATE POLICY "Visitor sessions updatable by anyone"  ON public.visitor_sessions FOR UPDATE USING (true);

-- ---- driver_profiles (auth-only) ----
CREATE POLICY "Admins manage driver profiles" ON public.driver_profiles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated can view driver profiles" ON public.driver_profiles
  FOR SELECT TO authenticated USING (true);

-- ---- activity_logs (auth-only) ----
CREATE POLICY "Admins view all activity logs" ON public.activity_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete activity logs" ON public.activity_logs
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated users insert own activity" ON public.activity_logs
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- ---- user_roles ----
CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can view own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ---- staff_permissions ----
CREATE POLICY "Admins manage staff permissions" ON public.staff_permissions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Staff can read own permissions" ON public.staff_permissions
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- =====================================================================
-- updated_at triggers
-- =====================================================================
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'products','categories','product_variations','banners','coupons','orders',
    'checkout_leads','customer_profiles','imported_customers','driver_profiles',
    'reviews','shipping_methods','page_contents','site_settings','visitor_sessions',
    'staff_permissions'
  ]) LOOP
    EXECUTE format($f$
      DROP TRIGGER IF EXISTS update_%1$s_updated_at ON public.%1$s;
      CREATE TRIGGER update_%1$s_updated_at
        BEFORE UPDATE ON public.%1$s
        FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
    $f$, t);
  END LOOP;
END $$;

-- =====================================================================
-- STORAGE BUCKETS
-- =====================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

-- Public read + open write for product-images (matches current project)
CREATE POLICY "product-images public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

CREATE POLICY "product-images public insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "product-images public update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'product-images');

CREATE POLICY "product-images public delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'product-images');

-- =====================================================================
-- DONE. After running this, import your data via the SQL export.
-- Recommended order: products, categories, product_categories, product_variations,
-- coupons, banners, shipping_methods, customer_profiles, imported_customers,
-- orders, checkout_leads, reviews, page_contents, site_settings,
-- driver_profiles, user_roles, staff_permissions, activity_logs,
-- visitor_sessions, page_views.
-- =====================================================================
`;
