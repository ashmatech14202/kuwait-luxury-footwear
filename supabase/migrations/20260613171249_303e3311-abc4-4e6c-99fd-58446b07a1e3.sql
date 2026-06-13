
CREATE OR REPLACE FUNCTION public.get_admin_display_names(_ids uuid[])
RETURNS TABLE(user_id uuid, display_name text, email text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp')
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT u.id,
         COALESCE(
           NULLIF(u.raw_user_meta_data->>'full_name', ''),
           NULLIF(u.raw_user_meta_data->>'name', ''),
           split_part(u.email, '@', 1)
         ) AS display_name,
         u.email::text AS email
  FROM auth.users u
  WHERE u.id = ANY(_ids);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_display_names(uuid[]) TO authenticated;
