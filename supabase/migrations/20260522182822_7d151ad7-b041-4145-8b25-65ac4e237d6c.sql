CREATE OR REPLACE FUNCTION public.has_staff_permission(_user_id uuid, _key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_permissions
    WHERE user_id = _user_id AND _key = ANY(permissions)
  )
$$;