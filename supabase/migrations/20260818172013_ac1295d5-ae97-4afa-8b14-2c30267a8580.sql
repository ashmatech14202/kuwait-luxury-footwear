
CREATE OR REPLACE FUNCTION public.complete_leads_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d text;
BEGIN
  d := right(regexp_replace(coalesce(NEW.customer_phone,''), '\D', '', 'g'), 8);
  IF length(d) < 8 THEN RETURN NEW; END IF;
  UPDATE public.checkout_leads
     SET status = 'completed', updated_at = now()
   WHERE status <> 'completed'
     AND right(regexp_replace(coalesce(customer_phone,''), '\D', '', 'g'), 8) = d;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complete_leads_on_order ON public.orders;
CREATE TRIGGER trg_complete_leads_on_order
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.complete_leads_on_order();

UPDATE public.checkout_leads cl
SET status = 'completed', updated_at = now()
WHERE cl.status <> 'completed'
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE right(regexp_replace(coalesce(o.customer_phone,''), '\D', '', 'g'), 8)
        = right(regexp_replace(coalesce(cl.customer_phone,''), '\D', '', 'g'), 8)
      AND length(right(regexp_replace(coalesce(cl.customer_phone,''), '\D', '', 'g'), 8)) = 8
  );
