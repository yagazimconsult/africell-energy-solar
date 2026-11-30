-- =====================================================================================
-- Africell Aba INVENTORY database  (Supabase project: "inventory app")
-- Run this file FIRST, then 20261113000200_inventory_functions.sql.
--
-- Rules the design follows:
--   * Every table is prefixed inv_ and has Row Level Security switched on.
--   * Nobody who is not signed in (the "anon" role) can see or change anything.
--   * Only people with a role in inv_profiles can read data.
--   * Shipments, sales and stock changes are written ONLY through the functions in the second
--     file, which check the person's role, validate the data and keep stock correct.
-- =====================================================================================

-- !! RUN THIS ONLY IN THE INVENTORY PROJECT (…/vghwxfronwgwwyhqsnbz). NEVER in the website project. !!
-- Safety guard: stop immediately if this looks like the public website's database.
do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

-- ---------- People and roles -------------------------------------------------------
create table if not exists public.inv_profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  email       text,
  -- admin    : everything, including users and the audit log
  -- aba_staff: Aba branch staff (receive shipments, make sales, manage stock)
  -- lagos    : Lagos branch (register shipments, see stock, alerts, sales and receipts)
  -- pending  : signed up but not approved yet; sees nothing
  role        text not null default 'pending' check (role in ('admin', 'aba_staff', 'lagos', 'pending')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- The very first person to sign up becomes the admin; everyone after that waits as "pending".
create or replace function public.inv_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.inv_profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.inv_profiles where role = 'admin') then 'pending' else 'admin' end
  );
  return new;
end;
$$;

drop trigger if exists inv_on_auth_user_created on auth.users;
create trigger inv_on_auth_user_created
  after insert on auth.users
  for each row execute function public.inv_handle_new_user();

-- Role helpers used by the security policies.
create or replace function public.inv_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.inv_profiles where id = (select auth.uid()) and active
$$;

create or replace function public.inv_is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select public.inv_role()) in ('admin', 'aba_staff', 'lagos'), false)
$$;

revoke all on function public.inv_role() from public, anon;
revoke all on function public.inv_is_member() from public, anon;
grant execute on function public.inv_role() to authenticated;
grant execute on function public.inv_is_member() to authenticated;

-- ---------- Products ----------------------------------------------------------------
create table if not exists public.inv_products (
  id             uuid primary key default gen_random_uuid(),
  sku            text not null unique,
  name           text not null,
  category       text not null check (category in ('solar_panel', 'battery', 'inverter', 'accessory', 'other')),
  brand          text,
  rating_value   numeric(10, 2),
  rating_unit    text check (rating_unit in ('W', 'kW', 'kVA', 'VA', 'Ah', 'kWh', 'V')),
  description    text,
  unit_price     numeric(14, 2) not null default 0 check (unit_price >= 0),
  reorder_level  integer not null default 10 check (reorder_level >= 0),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create or replace function public.inv_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists inv_products_touch on public.inv_products;
create trigger inv_products_touch before update on public.inv_products
  for each row execute function public.inv_touch_updated_at();

-- ---------- Customers ---------------------------------------------------------------
create table if not exists public.inv_customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  phone       text,
  email       text,
  address     text,
  created_by  uuid references public.inv_profiles (id),
  created_at  timestamptz not null default now()
);

-- ---------- Shipments from Lagos ------------------------------------------------------
create sequence if not exists public.inv_shipment_seq;

create table if not exists public.inv_shipments (
  id                    uuid primary key default gen_random_uuid(),
  reference             text not null unique
                          default ('SHP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.inv_shipment_seq')::text, 4, '0')),
  status                text not null default 'in_transit' check (status in ('in_transit', 'arrived', 'received')),
  origin                text not null default 'Lagos',
  waybill_no            text,
  truck_plate           text,
  driver_name           text,
  driver_phone          text,
  -- Filled in by Lagos
  left_lagos_at         timestamptz not null,
  lagos_notes           text,
  -- Filled in by Aba
  arrived_at            timestamptz,
  offload_started_at    timestamptz,
  offload_completed_at  timestamptz,
  all_good              boolean,
  aba_notes             text,
  received_by           uuid references public.inv_profiles (id),
  received_at           timestamptz,
  created_by            uuid references public.inv_profiles (id),
  created_at            timestamptz not null default now(),
  constraint inv_ship_arrival_order check (arrived_at is null or arrived_at >= left_lagos_at),
  constraint inv_ship_offload_start_order check (offload_started_at is null or arrived_at is null or offload_started_at >= arrived_at),
  constraint inv_ship_offload_end_order check (offload_completed_at is null or offload_started_at is null or offload_completed_at >= offload_started_at)
);

create table if not exists public.inv_shipment_items (
  id            uuid primary key default gen_random_uuid(),
  shipment_id   uuid not null references public.inv_shipments (id) on delete cascade,
  product_id    uuid not null references public.inv_products (id),
  qty_sent      integer not null check (qty_sent > 0),
  qty_good      integer check (qty_good >= 0),            -- null until Aba has counted it
  qty_damaged   integer not null default 0 check (qty_damaged >= 0),
  damage_notes  text,
  unique (shipment_id, product_id),
  constraint inv_item_counts check (qty_good is null or qty_good + qty_damaged <= qty_sent)
);
create index if not exists inv_shipment_items_shipment_idx on public.inv_shipment_items (shipment_id);
create index if not exists inv_shipment_items_product_idx on public.inv_shipment_items (product_id);

-- ---------- Sales out of Aba ----------------------------------------------------------
create sequence if not exists public.inv_receipt_seq;

create table if not exists public.inv_sales (
  id                  uuid primary key default gen_random_uuid(),
  receipt_no          text not null unique
                        default ('ABA-' || to_char(now(), 'YYMM') || '-' || lpad(nextval('public.inv_receipt_seq')::text, 5, '0')),
  customer_id         uuid references public.inv_customers (id),
  customer_name       text not null,
  customer_phone      text,
  sold_at             timestamptz not null default now(),
  payment_method      text not null default 'transfer' check (payment_method in ('cash', 'transfer', 'pos', 'cheque', 'other')),
  payment_reference   text,
  total               numeric(14, 2) not null default 0,
  amount_paid         numeric(14, 2) not null default 0 check (amount_paid >= 0),
  -- Who collected the goods
  vehicle_plate       text,
  collector_name      text,
  collector_phone     text,
  collected_on_foot   boolean not null default false,
  goods_condition_ok  boolean not null default true,      -- goods left in good condition
  goods_notes         text,
  status              text not null default 'completed' check (status in ('completed', 'void')),
  void_reason         text,
  voided_by           uuid references public.inv_profiles (id),
  voided_at           timestamptz,
  recorded_by         uuid references public.inv_profiles (id),
  created_at          timestamptz not null default now(),
  constraint inv_sale_collection check (collected_on_foot or coalesce(btrim(vehicle_plate), '') <> '')
);
create index if not exists inv_sales_sold_at_idx on public.inv_sales (sold_at desc);
create index if not exists inv_sales_customer_idx on public.inv_sales (customer_id);

create table if not exists public.inv_sale_items (
  id            uuid primary key default gen_random_uuid(),
  sale_id       uuid not null references public.inv_sales (id) on delete cascade,
  product_id    uuid not null references public.inv_products (id),
  product_name  text not null,                            -- name as it was at the time of sale
  qty           integer not null check (qty > 0),
  unit_price    numeric(14, 2) not null check (unit_price >= 0),
  line_total    numeric(14, 2) generated always as (qty * unit_price) stored,
  unique (sale_id, product_id)
);
create index if not exists inv_sale_items_sale_idx on public.inv_sale_items (sale_id);
create index if not exists inv_sale_items_product_idx on public.inv_sale_items (product_id);

-- Payment proof / receipt files attached to a sale (the files themselves live in Storage).
create table if not exists public.inv_receipt_files (
  id            uuid primary key default gen_random_uuid(),
  sale_id       uuid not null references public.inv_sales (id) on delete cascade,
  storage_path  text not null,
  file_name     text,
  content_type  text,
  uploaded_by   uuid references public.inv_profiles (id),
  created_at    timestamptz not null default now()
);
create index if not exists inv_receipt_files_sale_idx on public.inv_receipt_files (sale_id);

-- ---------- Manual stock corrections ----------------------------------------------------
create table if not exists public.inv_stock_adjustments (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.inv_products (id),
  qty_change  integer not null check (qty_change <> 0),
  reason      text not null,
  created_by  uuid references public.inv_profiles (id),
  created_at  timestamptz not null default now()
);
create index if not exists inv_stock_adjustments_product_idx on public.inv_stock_adjustments (product_id);

-- ---------- Audit log: who changed what, and when ---------------------------------------
create table if not exists public.inv_audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  row_id      text,
  action      text not null,
  actor       uuid,
  changed_at  timestamptz not null default now(),
  old_data    jsonb,
  new_data    jsonb
);
create index if not exists inv_audit_log_changed_idx on public.inv_audit_log (changed_at desc);

create or replace function public.inv_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.inv_audit_log (table_name, row_id, action, actor, old_data, new_data)
  values (
    tg_table_name,
    coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'),
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['inv_profiles', 'inv_products', 'inv_customers', 'inv_shipments', 'inv_shipment_items',
                           'inv_sales', 'inv_sale_items', 'inv_receipt_files', 'inv_stock_adjustments']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.inv_audit()', t || '_audit', t);
  end loop;
end $$;

-- ---------- Stock and reporting views ---------------------------------------------------
-- on_hand = good items received - items sold + manual corrections. Damaged items are tracked
-- separately and never count as sellable stock. security_invoker makes the views obey the
-- same row security as the tables underneath.
create or replace view public.inv_stock with (security_invoker = true) as
select
  p.id                                  as product_id,
  p.sku,
  p.name,
  p.category,
  p.brand,
  p.rating_value,
  p.rating_unit,
  p.unit_price,
  p.reorder_level,
  p.active,
  coalesce(r.good, 0)                   as received_good,
  coalesce(r.damaged, 0)                as received_damaged,
  coalesce(s.sold, 0)                   as sold,
  coalesce(a.adj, 0)                    as adjustments,
  coalesce(i.incoming, 0)               as incoming,
  coalesce(r.good, 0) - coalesce(s.sold, 0) + coalesce(a.adj, 0) as on_hand,
  case
    when coalesce(r.good, 0) - coalesce(s.sold, 0) + coalesce(a.adj, 0) <= 0 then 'out'
    when coalesce(r.good, 0) - coalesce(s.sold, 0) + coalesce(a.adj, 0) <= p.reorder_level then 'low'
    else 'ok'
  end                                   as stock_status
from public.inv_products p
left join (
  select si.product_id, sum(si.qty_good)::int as good, sum(si.qty_damaged)::int as damaged
  from public.inv_shipment_items si
  join public.inv_shipments sh on sh.id = si.shipment_id
  where sh.status = 'received'
  group by si.product_id
) r on r.product_id = p.id
left join (
  select it.product_id, sum(it.qty)::int as sold
  from public.inv_sale_items it
  join public.inv_sales sa on sa.id = it.sale_id
  where sa.status = 'completed'
  group by it.product_id
) s on s.product_id = p.id
left join (
  select product_id, sum(qty_change)::int as adj
  from public.inv_stock_adjustments
  group by product_id
) a on a.product_id = p.id
left join (
  select si.product_id, sum(si.qty_sent)::int as incoming
  from public.inv_shipment_items si
  join public.inv_shipments sh on sh.id = si.shipment_id
  where sh.status in ('in_transit', 'arrived')
  group by si.product_id
) i on i.product_id = p.id;

-- Sales per month and product (Africa/Lagos time) for the charts and the forecast.
create or replace view public.inv_monthly_product_sales with (security_invoker = true) as
select
  date_trunc('month', sa.sold_at at time zone 'Africa/Lagos')::date as month,
  it.product_id,
  p.name   as product_name,
  p.category,
  sum(it.qty)::int           as units,
  sum(it.line_total)         as revenue
from public.inv_sale_items it
join public.inv_sales sa on sa.id = it.sale_id and sa.status = 'completed'
join public.inv_products p on p.id = it.product_id
group by 1, 2, 3, 4;

create or replace view public.inv_monthly_sales with (security_invoker = true) as
select
  date_trunc('month', sold_at at time zone 'Africa/Lagos')::date as month,
  count(*)::int      as sales_count,
  sum(total)         as revenue
from public.inv_sales
where status = 'completed'
group by 1;

-- ---------- Row Level Security -----------------------------------------------------------
alter table public.inv_profiles          enable row level security;
alter table public.inv_products          enable row level security;
alter table public.inv_customers         enable row level security;
alter table public.inv_shipments         enable row level security;
alter table public.inv_shipment_items    enable row level security;
alter table public.inv_sales             enable row level security;
alter table public.inv_sale_items        enable row level security;
alter table public.inv_receipt_files     enable row level security;
alter table public.inv_stock_adjustments enable row level security;
alter table public.inv_audit_log         enable row level security;

-- Profiles: you can see your own; approved members can see everyone (to show "received by" names).
drop policy if exists inv_profiles_read on public.inv_profiles;
create policy inv_profiles_read on public.inv_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.inv_is_member()));
drop policy if exists inv_profiles_admin_update on public.inv_profiles;
create policy inv_profiles_admin_update on public.inv_profiles for update to authenticated
  using ((select public.inv_role()) = 'admin') with check ((select public.inv_role()) = 'admin');

-- Products: members read; admin, Aba staff and Lagos can add; admin and Aba staff can edit.
drop policy if exists inv_products_read on public.inv_products;
create policy inv_products_read on public.inv_products for select to authenticated
  using ((select public.inv_is_member()));
drop policy if exists inv_products_insert on public.inv_products;
create policy inv_products_insert on public.inv_products for insert to authenticated
  with check ((select public.inv_role()) in ('admin', 'aba_staff', 'lagos'));
drop policy if exists inv_products_update on public.inv_products;
create policy inv_products_update on public.inv_products for update to authenticated
  using ((select public.inv_role()) in ('admin', 'aba_staff'))
  with check ((select public.inv_role()) in ('admin', 'aba_staff'));

-- Customers: members read; admin and Aba staff write.
drop policy if exists inv_customers_read on public.inv_customers;
create policy inv_customers_read on public.inv_customers for select to authenticated
  using ((select public.inv_is_member()));
drop policy if exists inv_customers_insert on public.inv_customers;
create policy inv_customers_insert on public.inv_customers for insert to authenticated
  with check ((select public.inv_role()) in ('admin', 'aba_staff'));
drop policy if exists inv_customers_update on public.inv_customers;
create policy inv_customers_update on public.inv_customers for update to authenticated
  using ((select public.inv_role()) in ('admin', 'aba_staff'))
  with check ((select public.inv_role()) in ('admin', 'aba_staff'));

-- Shipments, sales and adjustments: members can READ. There are deliberately no insert/update/delete
-- policies, so every change has to go through the checked functions in the next file.
drop policy if exists inv_shipments_read on public.inv_shipments;
create policy inv_shipments_read on public.inv_shipments for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_shipment_items_read on public.inv_shipment_items;
create policy inv_shipment_items_read on public.inv_shipment_items for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_sales_read on public.inv_sales;
create policy inv_sales_read on public.inv_sales for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_sale_items_read on public.inv_sale_items;
create policy inv_sale_items_read on public.inv_sale_items for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_stock_adjustments_read on public.inv_stock_adjustments;
create policy inv_stock_adjustments_read on public.inv_stock_adjustments for select to authenticated using ((select public.inv_is_member()));

-- Receipt files: members read; admin and Aba staff attach.
drop policy if exists inv_receipt_files_read on public.inv_receipt_files;
create policy inv_receipt_files_read on public.inv_receipt_files for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_receipt_files_insert on public.inv_receipt_files;
create policy inv_receipt_files_insert on public.inv_receipt_files for insert to authenticated
  with check ((select public.inv_role()) in ('admin', 'aba_staff'));

-- Audit log: admin only.
drop policy if exists inv_audit_log_read on public.inv_audit_log;
create policy inv_audit_log_read on public.inv_audit_log for select to authenticated
  using ((select public.inv_role()) = 'admin');

-- Table privileges: signed-out visitors get nothing; signed-in users get only what the policies allow.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname like 'inv\_%' and c.relkind in ('r', 'v', 'S')
  loop
    execute format('revoke all on public.%I from anon', r.relname);
  end loop;
end $$;

revoke insert, update, delete on public.inv_shipments, public.inv_shipment_items, public.inv_sales,
  public.inv_sale_items, public.inv_stock_adjustments, public.inv_audit_log from authenticated;
revoke delete on public.inv_products, public.inv_customers, public.inv_receipt_files, public.inv_profiles from authenticated;
revoke insert on public.inv_profiles from authenticated;

-- ---------- Private storage bucket for receipt / payment-proof files ---------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inv-receipts', 'inv-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists inv_receipts_read on storage.objects;
create policy inv_receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'inv-receipts' and (select public.inv_is_member()));
drop policy if exists inv_receipts_upload on storage.objects;
create policy inv_receipts_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'inv-receipts' and (select public.inv_role()) in ('admin', 'aba_staff'));
