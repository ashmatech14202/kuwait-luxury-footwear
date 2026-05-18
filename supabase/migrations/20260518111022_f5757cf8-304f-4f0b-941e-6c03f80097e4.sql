CREATE OR REPLACE FUNCTION public.apply_order_stock_delta(_items jsonb, _sign integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  _item jsonb;
  _product_id uuid;
  _size text;
  _color text;
  _quantity integer;
  _delta integer;
  _variation_id uuid;
begin
  if _items is null or jsonb_typeof(_items) <> 'array' then
    return;
  end if;

  for _item in select value from jsonb_array_elements(_items)
  loop
    _product_id := public.resolve_order_item_product_id(_item);
    _size := upper(trim(coalesce(_item->>'size', '')));
    _color := lower(trim(coalesce(_item->>'color', '')));
    _quantity := greatest(coalesce(nullif(_item->>'quantity', '')::integer, 0), 0);
    _delta := _sign * _quantity;
    _variation_id := null;

    if _product_id is null or _quantity <= 0 then
      continue;
    end if;

    if _size <> '' then
      select pv.id into _variation_id
      from public.product_variations pv
      where pv.product_id = _product_id
        and upper(trim(pv.size)) = _size
        and lower(trim(coalesce(pv.color, ''))) = _color
      order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
      limit 1;

      if _variation_id is null then
        select pv.id into _variation_id
        from public.product_variations pv
        where pv.product_id = _product_id
          and upper(trim(pv.size)) = _size
          and trim(coalesce(pv.color, '')) = ''
        order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
        limit 1;
      end if;

      if _variation_id is null and _color = '' then
        select pv.id into _variation_id
        from public.product_variations pv
        where pv.product_id = _product_id
          and upper(trim(pv.size)) = _size
        order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
        limit 1;
      end if;
    end if;

    if _variation_id is not null then
      update public.product_variations
      set stock = greatest(0, coalesce(stock, 0) + _delta),
          updated_at = now()
      where id = _variation_id;
    else
      update public.products
      set stock = greatest(0, coalesce(stock, 0) + _delta),
          updated_at = now()
      where id = _product_id;
    end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_order_stock_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'cancelled' then
      perform public.apply_order_stock_delta(new.items, -1);
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status <> 'cancelled' then
      perform public.apply_order_stock_delta(old.items, 1);
    end if;

    if new.status <> 'cancelled' then
      perform public.apply_order_stock_delta(new.items, -1);
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'cancelled' then
      perform public.apply_order_stock_delta(old.items, 1);
    end if;
    return old;
  end if;

  return null;
end;
$function$;

DROP TRIGGER IF EXISTS orders_stock_change_trigger ON public.orders;
CREATE TRIGGER orders_stock_change_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_stock_change();