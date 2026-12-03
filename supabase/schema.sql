-- Purrttie Ops: database schema
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again: it only creates what is missing and replaces the functions.

create extension if not exists pgcrypto;

-- Products, packaging and bundles. id is the Purrttie SKU.
create table if not exists products (
  id          text primary key,
  name        text not null,
  variant     text not null default '',
  kind        text not null default 'product' check (kind in ('product', 'packaging', 'bundle')),
  stock       integer not null default 0,
  price       numeric(10,2) not null default 0,
  unit_cost   numeric(10,2),
  low_at      integer not null default 10,
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- What else one unit uses up when it sells (packaging, or the parts of a bundle).
create table if not exists recipes (
  parent_id     text not null references products(id) on delete cascade,
  component_id  text not null references products(id) on delete cascade,
  qty           integer not null default 1 check (qty > 0),
  primary key (parent_id, component_id),
  check (parent_id <> component_id)
);

-- Other names a product goes by on a sales channel (old SKUs, or "title / variant" when a channel has no SKU).
create table if not exists sku_aliases (
  alias       text primary key,
  product_id  text not null references products(id) on delete cascade
);

create table if not exists orders (
  id               uuid primary key default gen_random_uuid(),
  channel          text not null check (channel in ('website', 'shopee_my', 'shopee_sg', 'lazada', 'tiktok', 'other')),
  external_id      text,
  order_ref        text,
  order_date       timestamptz not null default now(),
  customer         text,
  total            numeric(10,2) not null default 0,
  status           text not null default 'to_ship' check (status in ('to_ship', 'shipped', 'delivered', 'returned', 'cancelled')),
  courier          text,
  tracking_number  text,
  tracking_url     text,
  shipped_at       timestamptz,
  delivered_at     timestamptz,
  notes            text,
  source           text not null default 'manual' check (source in ('manual', 'sync')),
  affects_stock    boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists orders_channel_external on orders (channel, external_id);
create index if not exists orders_date on orders (order_date desc);
create index if not exists orders_status on orders (status);

create table if not exists order_items (
  id          bigserial primary key,
  order_id    uuid not null references orders(id) on delete cascade,
  product_id  text references products(id) on delete set null,
  raw_sku     text,
  raw_title   text,
  qty         integer not null check (qty >= 0),
  unit_price  numeric(10,2) not null default 0
);
create index if not exists order_items_order on order_items (order_id);
create index if not exists order_items_product on order_items (product_id);

-- Every change to stock, so any product can be traced in and out.
create table if not exists movements (
  id          bigserial primary key,
  product_id  text not null references products(id) on delete cascade,
  delta       integer not null,
  reason      text not null check (reason in ('sale', 'stock_out', 'received', 'count', 'opening')),
  ref_type    text,
  ref_id      text,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists movements_product on movements (product_id, created_at desc);
create index if not exists movements_ref on movements (ref_type, ref_id);
create index if not exists movements_time on movements (created_at desc);

-- Where stock comes from: one row per purchase batch.
create table if not exists inbound_batches (
  id               uuid primary key default gen_random_uuid(),
  product_id       text not null references products(id) on delete restrict,
  supplier         text,
  qty_ordered      integer not null check (qty_ordered > 0),
  qty_received     integer,
  unit_cost        numeric(10,2),
  forwarder        text,
  tracking_number  text,
  tracking_url     text,
  ordered_at       date not null default current_date,
  eta              date,
  received_at      date,
  status           text not null default 'ordered' check (status in ('ordered', 'shipped', 'received', 'cancelled')),
  notes            text,
  created_at       timestamptz not null default now()
);

create table if not exists settings (
  key    text primary key,
  value  text
);
-- Orders dated before this moment are kept for sales reports but never change stock.
insert into settings (key, value) values ('stock_start', now()::text) on conflict (key) do nothing;

-- Lock every table: only the app's server (service role key) can read or write.
alter table products        enable row level security;
alter table recipes         enable row level security;
alter table sku_aliases     enable row level security;
alter table orders          enable row level security;
alter table order_items     enable row level security;
alter table movements       enable row level security;
alter table inbound_batches enable row level security;
alter table settings        enable row level security;

-- ---------------------------------------------------------------------------
-- Stock logic
-- ---------------------------------------------------------------------------

-- Everything one order uses up, with recipes expanded (a bundle uses its parts, a product uses itself plus its packaging).
create or replace function order_consumption(p_order uuid)
returns table (product_id text, qty bigint)
language sql stable as $$
  with recursive need (product_id, qty, depth) as (
    select oi.product_id, oi.qty::bigint, 0
    from order_items oi
    where oi.order_id = p_order and oi.product_id is not null and oi.qty > 0
    union all
    select r.component_id, n.qty * r.qty, n.depth + 1
    from need n
    join recipes r on r.parent_id = n.product_id
    where n.depth < 4
  )
  select n.product_id, sum(n.qty)::bigint
  from need n
  join products p on p.id = n.product_id
  where p.kind <> 'bundle'
  group by n.product_id
$$;

-- Bring stock in line with what an order should have used. Safe to call any number of times:
-- it compares what the order should use now with what was already taken, and only applies the difference.
create or replace function reconcile_order_stock(p_order uuid)
returns void
language plpgsql as $$
declare
  o         orders%rowtype;
  start_at  timestamptz;
  counts    boolean := false;
  rec       record;
begin
  select * into o from orders where id = p_order;
  select value::timestamptz into start_at from settings where key = 'stock_start';
  if o.id is not null then
    -- Manual orders follow their "take out of stock" switch. Synced website orders only count from stock_start,
    -- because older ones were already reflected in the starting count.
    counts := o.affects_stock and o.status <> 'cancelled'
              and (o.source = 'manual' or o.order_date >= coalesce(start_at, '-infinity'::timestamptz));
  end if;

  for rec in
    with desired as (
      select c.product_id, -c.qty as want
      from order_consumption(p_order) c
      where counts
    ),
    applied as (
      select m.product_id, sum(m.delta)::bigint as have
      from movements m
      where m.ref_type = 'order' and m.ref_id = p_order::text
      group by m.product_id
    )
    select coalesce(d.product_id, a.product_id) as pid,
           (coalesce(d.want, 0) - coalesce(a.have, 0))::integer as diff
    from desired d
    full join applied a on a.product_id = d.product_id
  loop
    if rec.diff <> 0 then
      insert into movements (product_id, delta, reason, ref_type, ref_id)
      values (rec.pid, rec.diff, 'sale', 'order', p_order::text);
      update products set stock = stock + rec.diff where id = rec.pid;
    end if;
  end loop;
end;
$$;

-- Match a channel's SKU or "title / variant" to a Purrttie product.
create or replace function resolve_product(p_sku text, p_title text)
returns text
language sql stable as $$
  select coalesce(
    (select product_id from sku_aliases where alias = lower(nullif(trim(p_sku), ''))),
    (select id from products where lower(id) = lower(nullif(trim(p_sku), ''))),
    (select product_id from sku_aliases where alias = lower(nullif(trim(p_title), '')))
  )
$$;

-- Create or update one order with its items, then fix stock. Used by the website sync and by manual entry.
-- payload: { id?, channel, external_id?, order_ref, order_date, customer, total, status, courier, tracking_number,
--            tracking_url, shipped_at, delivered_at, notes, source, affects_stock, items: [{ product_id?, sku?, title?, qty, unit_price }] }
create or replace function save_order(payload jsonb)
returns uuid
language plpgsql as $$
declare
  v_id      uuid := nullif(payload->>'id', '')::uuid;
  v_status  text := coalesce(nullif(payload->>'status', ''), 'to_ship');
  v_source  text := coalesce(nullif(payload->>'source', ''), 'manual');
  existing  orders%rowtype;
  item      jsonb;
begin
  if v_id is null and nullif(payload->>'external_id', '') is not null then
    select id into v_id from orders
    where channel = payload->>'channel' and external_id = payload->>'external_id';
  end if;

  if v_id is not null then
    select * into existing from orders where id = v_id;
    -- A sync never moves an order backwards: delivered or returned set by hand stays put.
    if v_source = 'sync' and existing.status in ('delivered', 'returned') and v_status in ('to_ship', 'shipped') then
      v_status := existing.status;
    end if;
    update orders set
      channel         = coalesce(nullif(payload->>'channel', ''), channel),
      order_ref       = coalesce(payload->>'order_ref', order_ref),
      order_date      = coalesce(nullif(payload->>'order_date', '')::timestamptz, order_date),
      customer        = case when payload ? 'customer' then nullif(payload->>'customer', '') else customer end,
      total           = coalesce(nullif(payload->>'total', '')::numeric, total),
      status          = v_status,
      courier         = case when payload ? 'courier' then nullif(payload->>'courier', '') else courier end,
      tracking_number = case when payload ? 'tracking_number' then nullif(payload->>'tracking_number', '') else tracking_number end,
      tracking_url    = case when payload ? 'tracking_url' then nullif(payload->>'tracking_url', '') else tracking_url end,
      shipped_at      = coalesce(nullif(payload->>'shipped_at', '')::timestamptz, shipped_at,
                                 case when v_status in ('shipped', 'delivered') then now() end),
      delivered_at    = coalesce(nullif(payload->>'delivered_at', '')::timestamptz, delivered_at,
                                 case when v_status = 'delivered' then now() end),
      notes           = case when payload ? 'notes' then nullif(payload->>'notes', '') else notes end,
      affects_stock   = coalesce((payload->>'affects_stock')::boolean, affects_stock),
      updated_at      = now()
    where id = v_id;
  else
    insert into orders (channel, external_id, order_ref, order_date, customer, total, status, courier,
                        tracking_number, tracking_url, shipped_at, delivered_at, notes, source, affects_stock)
    values (
      payload->>'channel',
      nullif(payload->>'external_id', ''),
      nullif(payload->>'order_ref', ''),
      coalesce(nullif(payload->>'order_date', '')::timestamptz, now()),
      nullif(payload->>'customer', ''),
      coalesce(nullif(payload->>'total', '')::numeric, 0),
      v_status,
      nullif(payload->>'courier', ''),
      nullif(payload->>'tracking_number', ''),
      nullif(payload->>'tracking_url', ''),
      coalesce(nullif(payload->>'shipped_at', '')::timestamptz, case when v_status in ('shipped', 'delivered') then now() end),
      coalesce(nullif(payload->>'delivered_at', '')::timestamptz, case when v_status = 'delivered' then now() end),
      nullif(payload->>'notes', ''),
      v_source,
      coalesce((payload->>'affects_stock')::boolean, true)
    )
    returning id into v_id;
  end if;

  if payload ? 'items' then
    delete from order_items where order_id = v_id;
    for item in select * from jsonb_array_elements(payload->'items') loop
      insert into order_items (order_id, product_id, raw_sku, raw_title, qty, unit_price)
      values (
        v_id,
        coalesce(
          (select id from products where id = nullif(item->>'product_id', '')),
          resolve_product(item->>'sku', item->>'title')
        ),
        nullif(item->>'sku', ''),
        nullif(item->>'title', ''),
        greatest(coalesce((item->>'qty')::integer, 0), 0),
        coalesce(nullif(item->>'unit_price', '')::numeric, 0)
      );
    end loop;
  end if;

  perform reconcile_order_stock(v_id);
  return v_id;
end;
$$;

-- Delete an order and give back anything it took from stock.
create or replace function delete_order(p_order uuid)
returns void
language plpgsql as $$
begin
  update orders set status = 'cancelled' where id = p_order;
  perform reconcile_order_stock(p_order);
  delete from orders where id = p_order;
end;
$$;

-- Take stock out for anything that is not a platform order (creator sample, giveaway, expo sale, damaged...).
create or replace function stock_out(p_product text, p_qty integer, p_reason text, p_note text, p_with_packaging boolean)
returns void
language plpgsql as $$
declare
  rec  record;
  ref  text := gen_random_uuid()::text;
begin
  if p_qty <= 0 then raise exception 'Quantity must be more than 0'; end if;
  for rec in
    with recursive need (product_id, qty, depth) as (
      select p_product, p_qty::bigint, 0
      union all
      select r.component_id, n.qty * r.qty, n.depth + 1
      from need n join recipes r on r.parent_id = n.product_id
      where p_with_packaging and n.depth < 4
    )
    select n.product_id, sum(n.qty)::integer as qty
    from need n join products p on p.id = n.product_id
    where p.kind <> 'bundle'
    group by n.product_id
  loop
    insert into movements (product_id, delta, reason, ref_type, ref_id, note)
    values (rec.product_id, -rec.qty, 'stock_out', 'stock_out', ref, trim(both ': ' from coalesce(p_reason, '') || ': ' || coalesce(p_note, '')));
    update products set stock = stock - rec.qty where id = rec.product_id;
  end loop;
end;
$$;

-- Set stock to a counted number (after a physical count).
create or replace function set_count(p_product text, p_count integer, p_note text)
returns void
language plpgsql as $$
declare
  cur integer;
begin
  select stock into cur from products where id = p_product for update;
  if cur is null then raise exception 'Unknown product %', p_product; end if;
  if p_count <> cur then
    insert into movements (product_id, delta, reason, ref_type, note)
    values (p_product, p_count - cur, 'count', 'count', nullif(p_note, ''));
    update products set stock = p_count where id = p_product;
  end if;
end;
$$;

-- Receive a purchase batch into stock.
create or replace function receive_batch(p_batch uuid, p_qty integer, p_date date)
returns void
language plpgsql as $$
declare
  b inbound_batches%rowtype;
begin
  select * into b from inbound_batches where id = p_batch for update;
  if b.id is null then raise exception 'Unknown batch'; end if;
  if b.status = 'received' then raise exception 'This batch is already received'; end if;
  if p_qty < 0 then raise exception 'Quantity cannot be negative'; end if;
  update inbound_batches
     set status = 'received', qty_received = p_qty, received_at = coalesce(p_date, current_date)
   where id = p_batch;
  if p_qty > 0 then
    insert into movements (product_id, delta, reason, ref_type, ref_id, note)
    values (b.product_id, p_qty, 'received', 'batch', p_batch::text, b.supplier);
    update products set stock = stock + p_qty where id = b.product_id;
  end if;
  if b.unit_cost is not null then
    update products set unit_cost = b.unit_cost where id = b.product_id;
  end if;
end;
$$;

-- Teach the app a new name for a product, then fix every order that used that name.
create or replace function add_alias(p_alias text, p_product text)
returns integer
language plpgsql as $$
declare
  rec    record;
  fixed  integer := 0;
begin
  insert into sku_aliases (alias, product_id) values (lower(trim(p_alias)), p_product)
  on conflict (alias) do update set product_id = excluded.product_id;
  for rec in
    select distinct oi.order_id
    from order_items oi
    where oi.product_id is null
      and (lower(oi.raw_sku) = lower(trim(p_alias)) or lower(oi.raw_title) = lower(trim(p_alias)))
  loop
    update order_items set product_id = p_product
     where order_id = rec.order_id and product_id is null
       and (lower(raw_sku) = lower(trim(p_alias)) or lower(raw_title) = lower(trim(p_alias)));
    perform reconcile_order_stock(rec.order_id);
    fixed := fixed + 1;
  end loop;
  return fixed;
end;
$$;
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
