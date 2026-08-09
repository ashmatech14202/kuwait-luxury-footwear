DROP VIEW IF EXISTS public.public_site_settings;

CREATE POLICY "Public can read safe settings" ON public.site_settings
  FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT (id, site_name, site_description, meta_title, meta_description, whatsapp_number,
       instagram_handle, free_shipping_threshold, currency, logo_url, favicon_url,
       footer_description, footer_copyright, footer_tagline, contact_email, contact_phone,
       contact_address, facebook_url, twitter_url, youtube_url, instagram_url, about_short,
       language, badge_authentic, badge_free_delivery, badge_return_policy, badge_cod,
       call_button_enabled, call_button_number,
       facebook_pixel_id, facebook_pixel_enabled, facebook_capi_enabled, facebook_api_version,
       tiktok_pixel_id, tiktok_pixel_enabled, default_content_type,
       tracking_pageview, tracking_viewcontent, tracking_addtocart, tracking_initiatecheckout,
       tracking_purchase, tracking_lead, tracking_complete_registration)
  ON public.site_settings TO anon;

CREATE OR REPLACE VIEW public.public_site_settings
WITH (security_invoker = on) AS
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

-- payment_methods public SELECT policy calls has_role(), so anon needs EXECUTE
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO anon;