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
  _variation_id uuid;
  _current_stock integer;
  _product_stock integer;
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
    _variation_id := null;
    _current_stock := null;
    _product_stock := null;

    if _product_id is null or _quantity <= 0 then
      continue;
    end if;

    if _size <> '' then
      select pv.id, coalesce(pv.stock, 0) into _variation_id, _current_stock
      from public.product_variations pv
      where pv.product_id = _product_id
        and upper(trim(pv.size)) = _size
        and lower(trim(coalesce(pv.color, ''))) = _color
      order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
      limit 1;

      if _variation_id is null then
        select pv.id, coalesce(pv.stock, 0) into _variation_id, _current_stock
        from public.product_variations pv
        where pv.product_id = _product_id
          and upper(trim(pv.size)) = _size
          and trim(coalesce(pv.color, '')) = ''
        order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
        limit 1;
      end if;

      if _variation_id is null then
        select pv.id, coalesce(pv.stock, 0) into _variation_id, _current_stock
        from public.product_variations pv
        where pv.product_id = _product_id
          and upper(trim(pv.size)) = _size
        order by case when coalesce(pv.stock, 0) > 0 then 0 else 1 end, pv.created_at desc
        limit 1;
      end if;
    end if;

    if _variation_id is not null then
      if _sign < 0 and _current_stock < _quantity then
        raise exception 'Insufficient stock for product %, size %, color %. Available: %, requested: %',
          _product_id, _size, _color, _current_stock, _quantity;
      end if;

      update public.product_variations
      set stock = case when _sign < 0 then stock - _quantity else stock + _quantity end,
          updated_at = now()
      where id = _variation_id;
    else
      select coalesce(stock, 0) into _product_stock
      from public.products
      where id = _product_id;

      if _sign < 0 and coalesce(_product_stock, 0) < _quantity then
        raise exception 'Insufficient stock for product %. Available: %, requested: %',
          _product_id, coalesce(_product_stock, 0), _quantity;
      end if;

      update public.products
      set stock = case when _sign < 0 then coalesce(stock, 0) - _quantity else coalesce(stock, 0) + _quantity end,
          updated_at = now()
      where id = _product_id;
    end if;
  end loop;
end;
$function$;