create or replace function public.resolve_order_item_product_id(_item jsonb)
returns uuid
language plpgsql
stable
set search_path = public
as $$
declare
  _product_id uuid;
  _product_name text;
begin
  begin
    _product_id := nullif(coalesce(_item->>'productId', _item->>'product_id'), '')::uuid;
  exception when invalid_text_representation then
    _product_id := null;
  end;

  if _product_id is not null then
    return _product_id;
  end if;

  _product_name := nullif(trim(coalesce(_item->>'productName', _item->>'product_name', _item->>'name')), '');

  if _product_name is not null then
    select p.id into _product_id
    from public.products p
    where lower(trim(p.name)) = lower(_product_name)
    order by p.created_at desc
    limit 1;
  end if;

  return _product_id;
end;
$$;

create or replace function public.apply_order_stock_delta(_items jsonb, _sign integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _item jsonb;
  _product_id uuid;
  _size text;
  _color text;
  _quantity integer;
  _delta integer;
  _variation_id uuid;
begin
  if jsonb_typeof(_items) <> 'array' then
    return;
  end if;

  for _item in select value from jsonb_array_elements(_items)
  loop
    _product_id := public.resolve_order_item_product_id(_item);
    _size := trim(coalesce(_item->>'size', ''));
    _color := lower(trim(coalesce(_item->>'color', '')));
    _quantity := greatest(coalesce(nullif(_item->>'quantity', '')::integer, 0), 0);
    _delta := _sign * _quantity;

    if _product_id is null or _quantity <= 0 then
      continue;
    end if;

    select pv.id into _variation_id
    from public.product_variations pv
    where pv.product_id = _product_id
      and trim(pv.size) = _size
      and lower(trim(coalesce(pv.color, ''))) = _color
    order by pv.created_at desc
    limit 1;

    if _variation_id is null then
      select pv.id into _variation_id
      from public.product_variations pv
      where pv.product_id = _product_id
        and trim(pv.size) = _size
        and trim(coalesce(pv.color, '')) = ''
      order by pv.created_at desc
      limit 1;
    end if;

    if _variation_id is not null then
      update public.product_variations
      set stock = greatest(0, stock + _delta),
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
$$;

create or replace function public.handle_order_stock_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'cancelled' then
      perform public.apply_order_stock_delta(new.items, -1);
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status <> 'cancelled' and new.status = 'cancelled' then
      perform public.apply_order_stock_delta(old.items, 1);
    elsif old.status = 'cancelled' and new.status <> 'cancelled' then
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
$$;

drop trigger if exists orders_stock_change_trigger on public.orders;
create trigger orders_stock_change_trigger
after insert or update of status or delete on public.orders
for each row
execute function public.handle_order_stock_change();