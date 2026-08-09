-- Helper
CREATE OR REPLACE FUNCTION public.is_admin_or_staff(_perm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin'::app_role)
      OR public.has_staff_permission(auth.uid(), _perm)
$$;

-- ============ BANNERS ============
DROP POLICY IF EXISTS "Banners can be deleted by anyone" ON public.banners;
DROP POLICY IF EXISTS "Banners can be inserted by anyone" ON public.banners;
DROP POLICY IF EXISTS "Banners can be updated by anyone" ON public.banners;
CREATE POLICY "Staff manage banners" ON public.banners FOR ALL TO authenticated
  USING (public.is_admin_or_staff('banners')) WITH CHECK (public.is_admin_or_staff('banners'));
REVOKE INSERT, UPDATE, DELETE ON public.banners FROM anon;

-- ============ CATEGORIES ============
DROP POLICY IF EXISTS "Categories deletable by anyone" ON public.categories;
DROP POLICY IF EXISTS "Categories insertable by anyone" ON public.categories;
DROP POLICY IF EXISTS "Categories updatable by anyone" ON public.categories;
CREATE POLICY "Staff manage categories" ON public.categories FOR ALL TO authenticated
  USING (public.is_admin_or_staff('categories')) WITH CHECK (public.is_admin_or_staff('categories'));
REVOKE INSERT, UPDATE, DELETE ON public.categories FROM anon;

-- ============ PRODUCTS ============
DROP POLICY IF EXISTS "Products can be deleted by anyone" ON public.products;
DROP POLICY IF EXISTS "Products can be inserted by anyone" ON public.products;
DROP POLICY IF EXISTS "Products can be updated by anyone" ON public.products;
CREATE POLICY "Staff manage products" ON public.products FOR ALL TO authenticated
  USING (public.is_admin_or_staff('products')) WITH CHECK (public.is_admin_or_staff('products'));
REVOKE INSERT, UPDATE, DELETE ON public.products FROM anon;

-- ============ PRODUCT VARIATIONS ============
DROP POLICY IF EXISTS "Variations deletable by anyone" ON public.product_variations;
DROP POLICY IF EXISTS "Variations insertable by anyone" ON public.product_variations;
DROP POLICY IF EXISTS "Variations updatable by anyone" ON public.product_variations;
CREATE POLICY "Staff manage variations" ON public.product_variations FOR ALL TO authenticated
  USING (public.is_admin_or_staff('products')) WITH CHECK (public.is_admin_or_staff('products'));
REVOKE INSERT, UPDATE, DELETE ON public.product_variations FROM anon;

-- ============ PRODUCT CATEGORIES ============
DROP POLICY IF EXISTS "Product categories deletable by anyone" ON public.product_categories;
DROP POLICY IF EXISTS "Product categories insertable by anyone" ON public.product_categories;
CREATE POLICY "Staff manage product categories" ON public.product_categories FOR ALL TO authenticated
  USING (public.is_admin_or_staff('products')) WITH CHECK (public.is_admin_or_staff('products'));
REVOKE INSERT, UPDATE, DELETE ON public.product_categories FROM anon;

-- ============ PAGE CONTENTS ============
DROP POLICY IF EXISTS "Page contents deletable by anyone" ON public.page_contents;
DROP POLICY IF EXISTS "Page contents insertable by anyone" ON public.page_contents;
DROP POLICY IF EXISTS "Page contents updatable by anyone" ON public.page_contents;
CREATE POLICY "Staff manage page contents" ON public.page_contents FOR ALL TO authenticated
  USING (public.is_admin_or_staff('pages')) WITH CHECK (public.is_admin_or_staff('pages'));
REVOKE INSERT, UPDATE, DELETE ON public.page_contents FROM anon;

-- ============ SHIPPING METHODS ============
DROP POLICY IF EXISTS "Shipping methods deletable by anyone" ON public.shipping_methods;
DROP POLICY IF EXISTS "Shipping methods insertable by anyone" ON public.shipping_methods;
DROP POLICY IF EXISTS "Shipping methods updatable by anyone" ON public.shipping_methods;
CREATE POLICY "Staff manage shipping methods" ON public.shipping_methods FOR ALL TO authenticated
  USING (public.is_admin_or_staff('shipping')) WITH CHECK (public.is_admin_or_staff('shipping'));
REVOKE INSERT, UPDATE, DELETE ON public.shipping_methods FROM anon;

-- ============ REVIEWS ============
DROP POLICY IF EXISTS "Reviews deletable by anyone" ON public.reviews;
DROP POLICY IF EXISTS "Reviews insertable by anyone" ON public.reviews;
DROP POLICY IF EXISTS "Reviews updatable by anyone" ON public.reviews;
CREATE POLICY "Staff manage reviews" ON public.reviews FOR ALL TO authenticated
  USING (public.is_admin_or_staff('reviews')) WITH CHECK (public.is_admin_or_staff('reviews'));
REVOKE INSERT, UPDATE, DELETE ON public.reviews FROM anon;

-- ============ COUPONS ============
DROP POLICY IF EXISTS "Coupons can be deleted by anyone" ON public.coupons;
DROP POLICY IF EXISTS "Coupons can be inserted by anyone" ON public.coupons;
DROP POLICY IF EXISTS "Coupons can be updated by anyone" ON public.coupons;
CREATE POLICY "Staff manage coupons" ON public.coupons FOR ALL TO authenticated
  USING (public.is_admin_or_staff('coupons')) WITH CHECK (public.is_admin_or_staff('coupons'));
REVOKE INSERT, UPDATE, DELETE ON public.coupons FROM anon;

CREATE OR REPLACE FUNCTION public.increment_coupon_usage(_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.coupons SET used_count = COALESCE(used_count, 0) + 1 WHERE id = _id AND is_active = true;
$$;
GRANT EXECUTE ON FUNCTION public.increment_coupon_usage(uuid) TO anon, authenticated;

-- ============ CUSTOMER PROFILES ============
DROP POLICY IF EXISTS "Customer profiles deletable by anyone" ON public.customer_profiles;
DROP POLICY IF EXISTS "Customer profiles insertable by anyone" ON public.customer_profiles;
DROP POLICY IF EXISTS "Customer profiles updatable by anyone" ON public.customer_profiles;
DROP POLICY IF EXISTS "Customer profiles viewable by everyone" ON public.customer_profiles;
CREATE POLICY "Staff manage customer profiles" ON public.customer_profiles FOR ALL TO authenticated
  USING (public.is_admin_or_staff('customers')) WITH CHECK (public.is_admin_or_staff('customers'));
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.customer_profiles FROM anon;

-- ============ IMPORTED CUSTOMERS ============
DROP POLICY IF EXISTS "Imported customers deletable by anyone" ON public.imported_customers;
DROP POLICY IF EXISTS "Imported customers insertable by anyone" ON public.imported_customers;
DROP POLICY IF EXISTS "Imported customers updatable by anyone" ON public.imported_customers;
DROP POLICY IF EXISTS "Imported customers viewable by everyone" ON public.imported_customers;
CREATE POLICY "Staff manage imported customers" ON public.imported_customers FOR ALL TO authenticated
  USING (public.is_admin_or_staff('imported_customers')) WITH CHECK (public.is_admin_or_staff('imported_customers'));
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.imported_customers FROM anon;

-- ============ CHECKOUT LEADS ============
DROP POLICY IF EXISTS "Checkout leads deletable by anyone" ON public.checkout_leads;
DROP POLICY IF EXISTS "Checkout leads insertable by anyone" ON public.checkout_leads;
DROP POLICY IF EXISTS "Checkout leads updatable by anyone" ON public.checkout_leads;
DROP POLICY IF EXISTS "Checkout leads viewable by everyone" ON public.checkout_leads;
CREATE POLICY "Staff manage checkout leads" ON public.checkout_leads FOR ALL TO authenticated
  USING (public.is_admin_or_staff('leads')) WITH CHECK (public.is_admin_or_staff('leads'));
CREATE POLICY "Visitors can create checkout leads" ON public.checkout_leads FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Visitors can update their recent lead" ON public.checkout_leads FOR UPDATE TO anon
  USING (created_at > now() - interval '1 day') WITH CHECK (created_at > now() - interval '1 day');
REVOKE SELECT, DELETE ON public.checkout_leads FROM anon;

-- ============ ORDERS ============
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS receipt_url text;

DROP POLICY IF EXISTS "Orders are viewable by everyone" ON public.orders;
DROP POLICY IF EXISTS "Orders can be deleted by anyone" ON public.orders;
DROP POLICY IF EXISTS "Orders can be inserted by anyone" ON public.orders;
DROP POLICY IF EXISTS "Orders can be updated by anyone" ON public.orders;

CREATE POLICY "Staff view orders" ON public.orders FOR SELECT TO authenticated
  USING (public.is_admin_or_staff('orders') OR public.has_role(auth.uid(), 'driver'::app_role));
CREATE POLICY "Staff update orders" ON public.orders FOR UPDATE TO authenticated
  USING (public.is_admin_or_staff('orders') OR public.has_role(auth.uid(), 'driver'::app_role))
  WITH CHECK (public.is_admin_or_staff('orders') OR public.has_role(auth.uid(), 'driver'::app_role));
CREATE POLICY "Staff insert orders" ON public.orders FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_staff('orders') OR public.has_role(auth.uid(), 'driver'::app_role));
CREATE POLICY "Admins delete orders" ON public.orders FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Visitors can place orders" ON public.orders FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Visitors can attach receipt to recent order" ON public.orders FOR UPDATE TO anon
  USING (created_at > now() - interval '2 hours') WITH CHECK (created_at > now() - interval '2 hours');

REVOKE SELECT, UPDATE, DELETE ON public.orders FROM anon;
GRANT UPDATE (receipt_url) ON public.orders TO anon;

CREATE OR REPLACE FUNCTION public.get_best_seller_items(_days integer DEFAULT 90)
RETURNS TABLE(items jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.items FROM public.orders o
  WHERE o.status <> 'cancelled' AND o.created_at >= now() - make_interval(days => _days)
$$;
GRANT EXECUTE ON FUNCTION public.get_best_seller_items(integer) TO anon, authenticated;

-- ============ SITE SETTINGS ============
DROP POLICY IF EXISTS "Settings are viewable by everyone" ON public.site_settings;
DROP POLICY IF EXISTS "Settings can be inserted by anyone" ON public.site_settings;
DROP POLICY IF EXISTS "Settings can be updated by anyone" ON public.site_settings;
CREATE POLICY "Admins manage site settings" ON public.site_settings FOR ALL TO authenticated
  USING (public.is_admin_or_staff('settings')) WITH CHECK (public.is_admin_or_staff('settings'));
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.site_settings FROM anon;

CREATE OR REPLACE VIEW public.public_site_settings AS
SELECT id, site_name, site_description, meta_title, meta_description, whatsapp_number,
       instagram_handle, free_shipping_threshold, currency, logo_url, favicon_url,
       footer_description, footer_copyright, footer_tagline, contact_email, contact_phone,
       contact_address, facebook_url, twitter_url, youtube_url, instagram_url, about_short,
       language, badge_authentic, badge_free_delivery, badge_return_policy, badge_cod,
       call_button_enabled, call_button_number,
       facebook_pixel_id, facebook_pixel_enabled, facebook_capi_enabled, facebook_api_version,
       tiktok_pixel_id, tiktok_pixel_enabled, default_content_type,
       tracking_pageview, tracking_viewcontent, tracking_addtocart, tracking_initiatecheckout,
       tracking_purchase, tracking_lead, tracking_complete_registration
FROM public.site_settings;
GRANT SELECT ON public.public_site_settings TO anon, authenticated;

-- ============ STORAGE: product-images ============
DROP POLICY IF EXISTS "Anyone can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update product images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete product images" ON storage.objects;
CREATE POLICY "Staff manage product images" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'product-images' AND (public.is_admin_or_staff('products') OR public.is_admin_or_staff('banners')))
  WITH CHECK (bucket_id = 'product-images' AND (public.is_admin_or_staff('products') OR public.is_admin_or_staff('banners')));

-- ============ FUNCTION EXECUTE HARDENING ============
REVOKE EXECUTE ON FUNCTION public.apply_order_stock_delta(jsonb, integer) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.handle_order_stock_change() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.resolve_order_item_product_id(jsonb) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.get_admin_display_names(uuid[]) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.get_lead_conversations() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_staff_permission(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_admin_or_staff(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_admin_or_staff(text) TO authenticated;