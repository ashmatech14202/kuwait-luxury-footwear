UPDATE public.checkout_leads l
SET status = 'completed'
WHERE l.status <> 'completed'
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE regexp_replace(o.customer_phone, '\D', '', 'g') = regexp_replace(l.customer_phone, '\D', '', 'g')
      AND o.created_at >= l.created_at - interval '1 day'
  );