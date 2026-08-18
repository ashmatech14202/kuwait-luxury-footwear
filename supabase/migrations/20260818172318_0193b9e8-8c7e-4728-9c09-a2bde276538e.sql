CREATE OR REPLACE FUNCTION public.complete_leads_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d text;
  lead_id uuid;
BEGIN
  d := right(regexp_replace(coalesce(NEW.customer_phone, ''), '\D', '', 'g'), 8);
  IF length(d) < 8 THEN
    RETURN NEW;
  END IF;

  SELECT cl.id
    INTO lead_id
    FROM public.checkout_leads cl
   WHERE cl.status = 'pending_checkout'
     AND right(regexp_replace(coalesce(cl.customer_phone, ''), '\D', '', 'g'), 8) = d
     AND cl.created_at <= NEW.created_at
     AND cl.created_at >= NEW.created_at - interval '24 hours'
   ORDER BY cl.created_at DESC
   LIMIT 1;

  IF lead_id IS NOT NULL THEN
    UPDATE public.checkout_leads
       SET status = 'completed', updated_at = now()
     WHERE id = lead_id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.complete_leads_on_order() FROM anon, authenticated, public;