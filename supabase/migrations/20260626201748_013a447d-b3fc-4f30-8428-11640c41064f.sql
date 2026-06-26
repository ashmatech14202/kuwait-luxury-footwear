CREATE OR REPLACE FUNCTION public.get_inbound_first_conversations()
RETURNS TABLE(conversation_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (m.conversation_id) m.conversation_id
  FROM public.whatsapp_messages m
  WHERE (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp')
  )
  ORDER BY m.conversation_id, m.created_at ASC
$$;

CREATE OR REPLACE FUNCTION public.get_lead_conversations()
RETURNS TABLE(conversation_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT conversation_id FROM (
    SELECT DISTINCT ON (m.conversation_id) m.conversation_id, m.direction
    FROM public.whatsapp_messages m
    ORDER BY m.conversation_id, m.created_at ASC
  ) t
  WHERE t.direction = 'inbound'
    AND (
      public.has_role(auth.uid(), 'admin'::app_role)
      OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp')
    )
$$;

GRANT EXECUTE ON FUNCTION public.get_lead_conversations() TO authenticated;
DROP FUNCTION IF EXISTS public.get_inbound_first_conversations();