-- ===== helpers =====
create or replace function public.normalize_customer_phone(_p text)
returns text language sql immutable set search_path = public as $$
  select case when d ~ '^965[0-9]{8}$' then right(d, 8) else d end
  from (
    select regexp_replace(
      regexp_replace(translate(coalesce(_p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g'),
      '^00', '') as d
  ) s
$$;
grant execute on function public.normalize_customer_phone(text) to anon, authenticated, service_role;

create or replace function public.bi_num(_t text)
returns numeric language sql immutable set search_path = public as $$
  select case when _t ~ '^-?[0-9]+(\.[0-9]+)?$' then _t::numeric else 0 end
$$;
grant execute on function public.bi_num(text) to anon, authenticated, service_role;

create index if not exists orders_phone_norm_idx on public.orders (public.normalize_customer_phone(customer_phone));
create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- ===== order verification (optional workflow) =====
alter table public.orders
  add column if not exists verification_status text not null default 'not_verified',
  add column if not exists verification_note text,
  add column if not exists verification_updated_at timestamptz,
  add column if not exists verification_updated_by_email text;

-- ===== reason categories =====
create table public.bi_reason_categories (
  key text primary key,
  label text not null,
  reason_group text not null default 'other' check (reason_group in ('customer','product','delivery','other')),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.bi_reason_categories to authenticated;
grant all on public.bi_reason_categories to service_role;
alter table public.bi_reason_categories enable row level security;
create policy "Signed-in team reads reasons" on public.bi_reason_categories for select to authenticated using (true);
create policy "BI managers add reasons" on public.bi_reason_categories for insert to authenticated
  with check ((select public.is_admin_or_staff('business_intelligence')));
create policy "BI managers edit reasons" on public.bi_reason_categories for update to authenticated
  using ((select public.is_admin_or_staff('business_intelligence')))
  with check ((select public.is_admin_or_staff('business_intelligence')));
create trigger bi_reason_categories_updated_at before update on public.bi_reason_categories
  for each row execute function public.update_updated_at_column();

insert into public.bi_reason_categories (key, label, reason_group, sort_order) values
  ('customer_changed_mind', 'Customer Changed Mind', 'customer', 10),
  ('customer_unreachable', 'Customer Unreachable', 'customer', 20),
  ('customer_refused_delivery', 'Customer Refused Delivery', 'customer', 30),
  ('incorrect_address', 'Incorrect Address', 'customer', 40),
  ('incorrect_phone', 'Incorrect Phone Number', 'customer', 50),
  ('product_quality', 'Product Quality Issue', 'product', 60),
  ('damaged_product', 'Damaged Product', 'product', 70),
  ('wrong_product', 'Wrong Product Delivered', 'product', 80),
  ('size_variant', 'Size or Variant Issue', 'product', 90),
  ('delivery_delay', 'Delivery Delay', 'delivery', 100),
  ('out_of_stock', 'Out of Stock', 'product', 110),
  ('duplicate_order', 'Duplicate Order', 'other', 120),
  ('other', 'Other', 'other', 130);

-- ===== BI settings (single row) =====
create table public.bi_settings (
  id boolean primary key default true check (id),
  thresholds jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by_email text
);
grant select, insert, update on public.bi_settings to authenticated;
grant all on public.bi_settings to service_role;
alter table public.bi_settings enable row level security;
create policy "Signed-in team reads BI settings" on public.bi_settings for select to authenticated using (true);
create policy "BI managers add BI settings" on public.bi_settings for insert to authenticated
  with check ((select public.is_admin_or_staff('business_intelligence')));
create policy "BI managers edit BI settings" on public.bi_settings for update to authenticated
  using ((select public.is_admin_or_staff('business_intelligence')))
  with check ((select public.is_admin_or_staff('business_intelligence')));
insert into public.bi_settings (id, thresholds) values (true, '{}'::jsonb);

-- ===== return / cancellation events (append-only) =====
create table public.order_outcome_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check (event_type in ('cancelled','returned')),
  is_partial boolean not null default false,
  reason_key text not null,
  reason_label text not null,
  reason_group text not null default 'other' check (reason_group in ('customer','product','delivery','other')),
  notes text,
  refund_amount numeric not null default 0 check (refund_amount >= 0),
  items jsonb not null default '[]'::jsonb,
  created_by uuid default auth.uid(),
  created_by_email text,
  created_at timestamptz not null default now()
);
create index order_outcome_events_order_idx on public.order_outcome_events (order_id, created_at desc);
create index order_outcome_events_reason_idx on public.order_outcome_events (reason_key);
grant select, insert on public.order_outcome_events to authenticated;
grant all on public.order_outcome_events to service_role;
alter table public.order_outcome_events enable row level security;
create policy "Order team reads outcome events" on public.order_outcome_events for select to authenticated
  using ((select public.is_admin_or_staff('orders')) or (select public.is_admin_or_staff('business_intelligence')) or (select public.has_role((select auth.uid()), 'driver'::app_role)));
create policy "Order team adds outcome events" on public.order_outcome_events for insert to authenticated
  with check (((select public.is_admin_or_staff('orders')) or (select public.has_role((select auth.uid()), 'driver'::app_role)))
    and (created_by is null or created_by = (select auth.uid())));

-- ===== status history (append-only, written by trigger) =====
create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid,
  changed_by_email text,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);
grant select on public.order_status_history to authenticated;
grant all on public.order_status_history to service_role;
alter table public.order_status_history enable row level security;
create policy "Order team reads status history" on public.order_status_history for select to authenticated
  using ((select public.is_admin_or_staff('orders')) or (select public.is_admin_or_staff('business_intelligence')) or (select public.has_role((select auth.uid()), 'driver'::app_role)));

create or replace function public.log_order_status_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      insert into public.order_status_history (order_id, from_status, to_status, changed_by, changed_by_email)
      values (new.id, null, new.status, auth.uid(), auth.jwt() ->> 'email');
    elsif new.status is distinct from old.status then
      insert into public.order_status_history (order_id, from_status, to_status, changed_by, changed_by_email)
      values (new.id, old.status, new.status, auth.uid(), auth.jwt() ->> 'email');
    end if;
  exception when others then
    -- history must never block an order from being saved
    null;
  end;
  return new;
end;
$$;
revoke execute on function public.log_order_status_history() from public, anon, authenticated;
create trigger orders_log_status_history after insert or update of status on public.orders
  for each row execute function public.log_order_status_history();

-- ===== access for Business Intelligence staff =====
alter policy "Staff view orders" on public.orders
  using (is_admin_or_staff('orders'::text) or has_role(auth.uid(), 'driver'::app_role) or is_admin_or_staff('business_intelligence'::text));

drop policy "Staff manage customer profiles" on public.customer_profiles;
create policy "Staff manage customer profiles" on public.customer_profiles for all to authenticated
  using ((select public.is_admin_or_staff('customers')) or (select public.is_admin_or_staff('business_intelligence')))
  with check ((select public.is_admin_or_staff('customers')) or (select public.is_admin_or_staff('business_intelligence')));

-- ===== reporting views (run with the caller's own access) =====
create view public.bi_order_facts with (security_invoker = true) as
select
  o.id, o.order_number, o.created_at, o.status, coalesce(o.total, 0)::numeric as total,
  o.customer_name, o.customer_phone,
  public.normalize_customer_phone(o.customer_phone) as phone_norm,
  o.shipping_address, o.source, o.items,
  coalesce(nullif(o.driver_name, ''), o.assigned_driver_email) as driver,
  o.cancellation_note, o.verification_status,
  case
    when o.status = 'delivered' then 'delivered'
    when o.status = 'undelivered' then 'returned'
    when o.status = 'cancelled' and (o.products_returned or ev.event_type = 'returned') then 'returned'
    when o.status = 'cancelled' then 'cancelled'
    else 'pending'
  end as outcome,
  ev.reason_key, ev.reason_label, ev.reason_group, ev.notes as reason_notes,
  case
    when o.status = 'delivered' then coalesce((select sum(e.refund_amount) from public.order_outcome_events e where e.order_id = o.id and e.is_partial), 0)
    when o.status in ('cancelled', 'undelivered') then coalesce(ev.refund_amount, 0)
    else 0
  end as refund_amount
from public.orders o
left join lateral (
  select e.event_type, e.reason_key, e.reason_label, e.reason_group, e.notes, e.refund_amount
  from public.order_outcome_events e
  where e.order_id = o.id and not e.is_partial
  order by e.created_at desc
  limit 1
) ev on o.status in ('cancelled', 'undelivered');

create view public.bi_order_item_facts with (security_invoker = true) as
select
  f.id as order_id, f.order_number, f.created_at, f.status, f.outcome, f.phone_norm, f.customer_name,
  f.reason_key, f.reason_label, f.reason_group, f.cancellation_note,
  (t.ord - 1)::int as line_index,
  coalesce(nullif(t.i ->> 'productId', ''), 'name:' || lower(trim(coalesce(t.i ->> 'productName', '')))) as product_key,
  nullif(t.i ->> 'productId', '') as product_id,
  trim(coalesce(t.i ->> 'productName', '')) as product_name,
  coalesce(t.i ->> 'size', '') as size,
  coalesce(t.i ->> 'color', '') as color,
  q.qty as quantity,
  public.bi_num(t.i ->> 'price') as price,
  pr.partial_returned,
  case when f.outcome = 'delivered' then q.qty - pr.partial_returned else 0 end as delivered_qty,
  case when f.outcome = 'returned' then q.qty else pr.partial_returned end as returned_qty,
  case when f.outcome = 'cancelled' then q.qty else 0 end as cancelled_qty,
  case when f.outcome = 'pending' then q.qty else 0 end as pending_qty
from public.bi_order_facts f
cross join lateral jsonb_array_elements(case when jsonb_typeof(f.items) = 'array' then f.items else '[]'::jsonb end) with ordinality as t(i, ord)
cross join lateral (select greatest(public.bi_num(t.i ->> 'quantity'), 0) as qty) q
cross join lateral (
  select case when f.status = 'delivered' then least(q.qty, coalesce((
    select sum(public.bi_num(ei ->> 'quantity'))
    from public.order_outcome_events e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.items) = 'array' then e.items else '[]'::jsonb end) ei
    where e.order_id = f.id and e.is_partial and (ei ? 'lineIndex') and public.bi_num(ei ->> 'lineIndex') = t.ord - 1
  ), 0)) else 0 end as partial_returned
) pr;

revoke all on public.bi_order_facts, public.bi_order_item_facts from anon, public;
grant select on public.bi_order_facts, public.bi_order_item_facts to authenticated, service_role;

-- ===== report functions (caller's access applies) =====
create or replace function public.bi_overview(_from timestamptz default null, _to timestamptz default null)
returns jsonb language sql stable set search_path = public as $$
  with f as (
    select * from public.bi_order_facts
    where (_from is null or created_at >= _from) and (_to is null or created_at < _to)
  ),
  alld as (
    select phone_norm, count(*) as d from public.bi_order_facts
    where outcome = 'delivered' and phone_norm <> '' and (_to is null or created_at < _to)
    group by phone_norm
  ),
  cust as (
    select phone_norm, count(*) filter (where outcome = 'returned') as r from f where phone_norm <> '' group by phone_norm
  ),
  days as (
    select (created_at at time zone 'Asia/Kuwait')::date as day,
      count(*) as orders,
      count(*) filter (where outcome = 'delivered') as delivered,
      count(*) filter (where outcome = 'returned') as returned,
      count(*) filter (where outcome = 'cancelled') as cancelled,
      count(*) filter (where outcome = 'pending') as pending,
      coalesce(sum(total) filter (where outcome = 'delivered'), 0) as revenue
    from f group by 1
  )
  select jsonb_build_object(
    'total_orders', (select count(*) from f),
    'delivered', (select count(*) from f where outcome = 'delivered'),
    'returned', (select count(*) from f where outcome = 'returned'),
    'cancelled', (select count(*) from f where outcome = 'cancelled'),
    'pending', (select count(*) from f where outcome = 'pending'),
    'delivered_revenue', (select coalesce(sum(total), 0) from f where outcome = 'delivered'),
    'refund_total', (select coalesce(sum(refund_amount), 0) from f),
    'refund_orders', (select count(*) from f where refund_amount > 0),
    'customers', (select count(*) from cust),
    'repeat_customers', (select count(*) from cust c join alld a on a.phone_norm = c.phone_norm where a.d >= 2),
    'multi_return_customers', (select count(*) from cust where r >= 2),
    'daily', coalesce((select jsonb_agg(to_jsonb(days) order by days.day) from days), '[]'::jsonb)
  )
$$;

create or replace function public.bi_product_performance(_from timestamptz default null, _to timestamptz default null, _size text default null)
returns table (
  product_key text, product_id text, product_name text, sku text, image text, category text,
  is_active boolean, in_catalog boolean, stock numeric, unit_cost numeric,
  order_count bigint, ordered_qty numeric, delivered_qty numeric, returned_qty numeric, cancelled_qty numeric, pending_qty numeric,
  delivered_revenue numeric, returned_after_delivery_value numeric,
  top_return_reason text, top_cancel_reason text, last_delivered_at timestamptz
) language sql stable set search_path = public as $$
  with it as (
    select * from public.bi_order_item_facts
    where (_from is null or created_at >= _from) and (_to is null or created_at < _to)
      and (_size is null or _size = '' or upper(trim(size)) = upper(trim(_size)))
  ),
  agg as (
    select it.product_key,
      max(it.product_id) as product_id,
      max(it.product_name) as product_name,
      count(distinct it.order_id) as order_count,
      sum(it.quantity) as ordered_qty,
      sum(it.delivered_qty) as delivered_qty,
      sum(it.returned_qty) as returned_qty,
      sum(it.cancelled_qty) as cancelled_qty,
      sum(it.pending_qty) as pending_qty,
      sum(case when it.outcome = 'delivered' then it.quantity * it.price else 0 end) as delivered_revenue,
      sum(it.partial_returned * it.price) as returned_after_delivery_value,
      mode() within group (order by it.reason_label) filter (where it.outcome = 'returned' and it.reason_label is not null) as top_return_reason,
      mode() within group (order by it.reason_label) filter (where it.outcome = 'cancelled' and it.reason_label is not null) as top_cancel_reason,
      max(it.created_at) filter (where it.outcome = 'delivered') as last_delivered_at
    from it group by it.product_key
  )
  select a.product_key, a.product_id, coalesce(p.name, a.product_name), p.sku, p.image, p.category,
    p.is_active, (p.id is not null),
    case when p.id is null then null
         else coalesce((select sum(v.stock) from public.product_variations v where v.product_id = p.id), p.stock, 0)::numeric end,
    nullif(p.supplier_price, 0),
    a.order_count, a.ordered_qty, a.delivered_qty, a.returned_qty, a.cancelled_qty, a.pending_qty,
    a.delivered_revenue, a.returned_after_delivery_value, a.top_return_reason, a.top_cancel_reason, a.last_delivered_at
  from agg a
  left join public.products p on p.id::text = a.product_id
  order by a.ordered_qty desc, a.product_key
$$;

create or replace function public.bi_inventory()
returns table (
  product_id uuid, product_name text, sku text, image text, category text, is_active boolean, stock numeric,
  delivered_30d numeric, delivered_90d numeric, open_qty numeric, last_delivered_at timestamptz
) language sql stable set search_path = public as $$
  with agg as (
    select it.product_id,
      sum(it.delivered_qty) filter (where it.created_at >= now() - interval '30 days') as d30,
      sum(it.delivered_qty) filter (where it.created_at >= now() - interval '90 days') as d90,
      sum(it.pending_qty) as open_qty,
      max(it.created_at) filter (where it.outcome = 'delivered') as last_delivered_at
    from public.bi_order_item_facts it
    where it.product_id is not null
    group by it.product_id
  )
  select p.id, p.name, p.sku, p.image, p.category, coalesce(p.is_active, false),
    coalesce((select sum(v.stock) from public.product_variations v where v.product_id = p.id), p.stock, 0)::numeric,
    coalesce(a.d30, 0), coalesce(a.d90, 0), coalesce(a.open_qty, 0), a.last_delivered_at
  from public.products p
  left join agg a on a.product_id = p.id::text
  order by p.name, p.id
$$;

create or replace function public.bi_customers(
  _search text default null, _sort text default 'recent',
  _min_delivered integer default 0, _min_returned integer default 0, _min_cancelled integer default 0,
  _limit integer default 30, _offset integer default 0
)
returns table (
  phone_norm text, customer_name text, customer_phone text, first_order_at timestamptz, last_order_at timestamptz,
  total_orders bigint, delivered_orders bigint, returned_orders bigint, cancelled_orders bigint, pending_orders bigint,
  delivered_value numeric, refund_total numeric, total_count bigint
) language sql stable set search_path = public as $$
  with c as (
    select f.phone_norm,
      (array_agg(f.customer_name order by f.created_at desc))[1] as customer_name,
      (array_agg(f.customer_phone order by f.created_at desc))[1] as customer_phone,
      min(f.created_at) as first_order_at, max(f.created_at) as last_order_at,
      count(*) as total_orders,
      count(*) filter (where f.outcome = 'delivered') as delivered_orders,
      count(*) filter (where f.outcome = 'returned') as returned_orders,
      count(*) filter (where f.outcome = 'cancelled') as cancelled_orders,
      count(*) filter (where f.outcome = 'pending') as pending_orders,
      coalesce(sum(f.total) filter (where f.outcome = 'delivered'), 0) as delivered_value,
      coalesce(sum(f.refund_amount), 0) as refund_total
    from public.bi_order_facts f
    where f.phone_norm <> ''
    group by f.phone_norm
  ),
  s as (select coalesce(trim(_search), '') as q, public.normalize_customer_phone(_search) as d)
  select c.*, count(*) over () as total_count
  from c, s
  where (s.q = '' or (s.d <> '' and c.phone_norm like '%' || s.d || '%') or position(lower(s.q) in lower(coalesce(c.customer_name, ''))) > 0)
    and c.delivered_orders >= coalesce(_min_delivered, 0)
    and c.returned_orders >= coalesce(_min_returned, 0)
    and c.cancelled_orders >= coalesce(_min_cancelled, 0)
  order by
    case when _sort = 'orders' then c.total_orders end desc nulls last,
    case when _sort = 'returned' then c.returned_orders end desc nulls last,
    case when _sort = 'cancelled' then c.cancelled_orders end desc nulls last,
    case when _sort = 'value' then c.delivered_value end desc nulls last,
    c.last_order_at desc, c.phone_norm
  limit least(greatest(coalesce(_limit, 30), 1), 1000) offset greatest(coalesce(_offset, 0), 0)
$$;

create or replace function public.bi_customer_history(_phone text)
returns jsonb language sql stable set search_path = public as $$
  with n as (select public.normalize_customer_phone(_phone) as p),
  o as (
    select f.* from public.bi_order_facts f, n
    where length(n.p) >= 6 and f.phone_norm = n.p
  )
  select case when not exists (select 1 from o) then null else jsonb_build_object(
    'phone_norm', (select p from n),
    'summary', (select jsonb_build_object(
        'customer_name', (array_agg(customer_name order by created_at desc))[1],
        'customer_phone', (array_agg(customer_phone order by created_at desc))[1],
        'first_order_at', min(created_at), 'last_order_at', max(created_at),
        'total_orders', count(*),
        'delivered_orders', count(*) filter (where outcome = 'delivered'),
        'returned_orders', count(*) filter (where outcome = 'returned'),
        'cancelled_orders', count(*) filter (where outcome = 'cancelled'),
        'pending_orders', count(*) filter (where outcome = 'pending'),
        'delivered_value', coalesce(sum(total) filter (where outcome = 'delivered'), 0),
        'refund_total', coalesce(sum(refund_amount), 0)
      ) from o),
    'addresses', coalesce((select jsonb_agg(a.addr order by a.last_used desc) from (
        select trim(shipping_address) as addr, max(created_at) as last_used from o
        where coalesce(trim(shipping_address), '') <> '' group by 1 order by 2 desc limit 10) a), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'order_number', x.order_number, 'created_at', x.created_at, 'status', x.status, 'outcome', x.outcome,
        'total', x.total, 'items', x.items, 'shipping_address', x.shipping_address,
        'reason_key', x.reason_key, 'reason_label', x.reason_label, 'reason_group', x.reason_group,
        'reason_notes', x.reason_notes, 'cancellation_note', x.cancellation_note,
        'refund_amount', x.refund_amount, 'verification_status', x.verification_status
      ) order by x.created_at desc) from (select * from o order by created_at desc limit 200) x), '[]'::jsonb),
    'profile', (select jsonb_build_object('id', cp.id, 'notes', cp.notes, 'tag', cp.tag)
        from public.customer_profiles cp, n
        where public.normalize_customer_phone(cp.phone) = n.p
        order by cp.updated_at desc limit 1)
  ) end
$$;

-- Records a cancellation / return with its reason in one step.
create or replace function public.record_order_outcome(
  _order_id uuid, _status text, _event_type text, _reason_key text,
  _notes text default null, _refund_amount numeric default 0, _items jsonb default '[]'::jsonb, _is_partial boolean default false
)
returns public.orders language plpgsql set search_path = public as $$
declare
  _reason public.bi_reason_categories%rowtype;
  _order public.orders%rowtype;
  _email text := auth.jwt() ->> 'email';
  _clean_notes text := nullif(trim(coalesce(_notes, '')), '');
begin
  select * into _reason from public.bi_reason_categories where key = _reason_key and is_active;
  if not found then raise exception 'A valid reason is required'; end if;
  if _reason_key = 'other' and _clean_notes is null then raise exception 'Please add a note for "Other"'; end if;
  if _event_type not in ('cancelled', 'returned') then raise exception 'Invalid event type'; end if;
  if coalesce(_refund_amount, 0) < 0 then raise exception 'Refund amount cannot be negative'; end if;

  select * into _order from public.orders where id = _order_id;
  if not found then raise exception 'Order not found'; end if;

  if _is_partial then
    if _order.status <> 'delivered' then raise exception 'Partial returns can only be recorded on delivered orders'; end if;
    if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then raise exception 'Select the returned products'; end if;
  else
    if _status not in ('cancelled', 'undelivered') then raise exception 'Invalid status'; end if;
    update public.orders set
      status = _status,
      status_updated_by_email = _email,
      cancellation_note = case when _status = 'cancelled' then _reason.label || coalesce(' — ' || _clean_notes, '') else cancellation_note end,
      cancelled_at = case when _status = 'cancelled' then now() else cancelled_at end,
      cancelled_by_email = case when _status = 'cancelled' then _email else cancelled_by_email end
    where id = _order_id
    returning * into _order;
    if not found then raise exception 'You are not allowed to update this order'; end if;
  end if;

  insert into public.order_outcome_events
    (order_id, event_type, is_partial, reason_key, reason_label, reason_group, notes, refund_amount, items, created_by, created_by_email)
  values
    (_order_id, case when _is_partial then 'returned' else _event_type end, coalesce(_is_partial, false),
     _reason.key, _reason.label, _reason.reason_group, _clean_notes, coalesce(_refund_amount, 0),
     case when jsonb_typeof(_items) = 'array' then _items else '[]'::jsonb end, auth.uid(), _email);

  return _order;
end;
$$;

revoke execute on function public.bi_overview(timestamptz, timestamptz) from public, anon;
revoke execute on function public.bi_product_performance(timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.bi_inventory() from public, anon;
revoke execute on function public.bi_customers(text, text, integer, integer, integer, integer, integer) from public, anon;
revoke execute on function public.bi_customer_history(text) from public, anon;
revoke execute on function public.record_order_outcome(uuid, text, text, text, text, numeric, jsonb, boolean) from public, anon;
grant execute on function public.bi_overview(timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.bi_product_performance(timestamptz, timestamptz, text) to authenticated, service_role;
grant execute on function public.bi_inventory() to authenticated, service_role;
grant execute on function public.bi_customers(text, text, integer, integer, integer, integer, integer) to authenticated, service_role;
grant execute on function public.bi_customer_history(text) to authenticated, service_role;
grant execute on function public.record_order_outcome(uuid, text, text, text, text, numeric, jsonb, boolean) to authenticated, service_role;