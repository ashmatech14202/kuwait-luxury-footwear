
-- Visitor tracking: remove public read
DROP POLICY IF EXISTS "Visitor sessions viewable by everyone" ON public.visitor_sessions;
CREATE POLICY "Admins/staff can view visitor sessions"
ON public.visitor_sessions FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role)
   OR public.has_staff_permission(auth.uid(), 'visitor_analytics')
   OR public.has_staff_permission(auth.uid(), 'analytics'));

DROP POLICY IF EXISTS "Page views viewable by everyone" ON public.page_views;
CREATE POLICY "Admins/staff can view page views"
ON public.page_views FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role)
   OR public.has_staff_permission(auth.uid(), 'visitor_analytics')
   OR public.has_staff_permission(auth.uid(), 'analytics'));

-- Driver profiles: restrict read
DROP POLICY IF EXISTS "Authenticated can view driver profiles" ON public.driver_profiles;
CREATE POLICY "Admins staff and drivers can view driver profiles"
ON public.driver_profiles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role)
   OR public.has_staff_permission(auth.uid(), 'team')
   OR public.has_role(auth.uid(), 'driver'::app_role));

-- Push subscriptions: no anonymous updates
DROP POLICY IF EXISTS "Anyone can update own subscription by endpoint" ON public.push_subscriptions;
CREATE POLICY "Admins can update subscriptions"
ON public.push_subscriptions FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
