-- =====================================================================================
-- Africell Aba INVENTORY: agents. Some customers are brought by an agent, others come on their own.
-- inv_customers.agent holds the agent's name (empty = came directly). Agents are just names, so any new
-- agent can be typed in; the app suggests names already used so the spelling stays the same.
-- The sale and invoice functions are re-created so a new customer saved from those forms keeps the agent.
-- Run in the INVENTORY project's SQL Editor. Safe to run more than once.
-- =====================================================================================

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

alter table public.inv_customers add column if not exists agent text;
create index if not exists inv_customers_agent_idx on public.inv_customers (lower(agent)) where agent is not null;

-- ---------- Record a sale (unchanged apart from saving the agent) ---------------------
create or replace function public.inv_create_sale(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_customer uuid := nullif(p ->> 'customer_id', '')::uuid;
  v_name text := nullif(btrim(p ->> 'customer_name'), '');
  v_phone text := nullif(btrim(p ->> 'customer_phone'), '');
  v_on_foot boolean := coalesce((p ->> 'collected_on_foot')::boolean, false);
  v_plate text := nullif(btrim(p ->> 'vehicle_plate'), '');
  v_item jsonb;
  v_product public.inv_products;
  v_qty int;
  v_price numeric;
  v_on_hand int;
  v_total numeric;
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can record a sale.' using errcode = '42501';
  end if;
  if v_name is null then raise exception 'Enter the customer name.'; end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then raise exception 'Add at least one product to the sale.'; end if;
  if not v_on_foot and v_plate is null then
    raise exception 'Enter the vehicle number that came for the goods, or tick "came on foot".';
  end if;

  if v_customer is null and coalesce((p ->> 'save_customer')::boolean, false) then
    insert into public.inv_customers (name, phone, agent, created_by)
    values (v_name, v_phone, nullif(btrim(p ->> 'agent'), ''), auth.uid()) returning id into v_customer;
  end if;

  insert into public.inv_sales (
    customer_id, customer_name, customer_phone, sold_at, payment_method, payment_reference, amount_paid,
    vehicle_plate, collector_name, collector_phone, collected_on_foot, goods_condition_ok, goods_notes, recorded_by
  ) values (
    v_customer, v_name, v_phone,
    coalesce(nullif(p ->> 'sold_at', '')::timestamptz, now()),
    coalesce(nullif(p ->> 'payment_method', ''), 'transfer'),
    nullif(btrim(p ->> 'payment_reference'), ''),
    coalesce(nullif(p ->> 'amount_paid', '')::numeric, 0),
    case when v_on_foot then null else v_plate end,
    nullif(btrim(p ->> 'collector_name'), ''),
    nullif(btrim(p ->> 'collector_phone'), ''),
    v_on_foot,
    coalesce((p ->> 'goods_condition_ok')::boolean, true),
    nullif(btrim(p ->> 'goods_notes'), ''),
    auth.uid()
  ) returning id into v_id;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    v_qty := (v_item ->> 'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Every quantity must be at least 1.'; end if;

    -- Lock the product so two people selling the last unit at the same time cannot both succeed.
    select * into v_product from public.inv_products where id = (v_item ->> 'product_id')::uuid for update;
    if not found then raise exception 'A product in the sale no longer exists.'; end if;

    select on_hand into v_on_hand from public.inv_stock where product_id = v_product.id;
    if v_qty > coalesce(v_on_hand, 0) then
      raise exception 'Not enough stock for %: % in stock, % requested.', v_product.name, coalesce(v_on_hand, 0), v_qty;
    end if;

    v_price := coalesce(nullif(v_item ->> 'unit_price', '')::numeric, v_product.unit_price);
    if v_price < 0 then raise exception 'A price cannot be negative.'; end if;

    insert into public.inv_sale_items (sale_id, product_id, product_name, qty, unit_price)
    values (v_id, v_product.id, v_product.name, v_qty, v_price);
  end loop;

  select sum(line_total) into v_total from public.inv_sale_items where sale_id = v_id;
  update public.inv_sales set total = coalesce(v_total, 0) where id = v_id;
  return v_id;
end;
$$;

-- ---------- Create an invoice (unchanged apart from saving the agent) ------------------
create or replace function public.inv_create_invoice(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_customer uuid := nullif(p ->> 'customer_id', '')::uuid;
  v_name text := nullif(btrim(p ->> 'customer_name'), '');
  v_phone text := nullif(btrim(p ->> 'customer_phone'), '');
  v_item jsonb;
  v_product public.inv_products;
  v_qty int;
  v_price numeric;
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can make an invoice.' using errcode = '42501';
  end if;
  if v_name is null then raise exception 'Enter the customer name.'; end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then raise exception 'Add at least one product to the invoice.'; end if;

  if v_customer is null and coalesce((p ->> 'save_customer')::boolean, false) then
    insert into public.inv_customers (name, phone, address, agent, created_by)
    values (v_name, v_phone, nullif(btrim(p ->> 'customer_address'), ''), nullif(btrim(p ->> 'agent'), ''), auth.uid()) returning id into v_customer;
  end if;

  insert into public.inv_invoices (customer_id, customer_name, customer_phone, customer_address, issued_on, valid_until, notes, delivery)
  values (
    v_customer, v_name, v_phone,
    nullif(btrim(p ->> 'customer_address'), ''),
    coalesce(nullif(p ->> 'issued_on', '')::date, current_date),
    nullif(p ->> 'valid_until', '')::date,
    nullif(btrim(p ->> 'notes'), ''),
    coalesce(nullif(btrim(p ->> 'delivery'), ''), 'Pickup at Aba store')
  ) returning id into v_id;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    v_qty := (v_item ->> 'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Every quantity must be at least 1.'; end if;
    select * into v_product from public.inv_products where id = (v_item ->> 'product_id')::uuid;
    if not found then raise exception 'A product on the invoice no longer exists.'; end if;
    v_price := coalesce(nullif(v_item ->> 'unit_price', '')::numeric, v_product.unit_price);
    if v_price < 0 then raise exception 'A price cannot be negative.'; end if;
    insert into public.inv_invoice_items (invoice_id, product_id, product_name, qty, unit_price)
    values (v_id, v_product.id, v_product.name, v_qty, v_price);
  end loop;

  update public.inv_invoices
     set total = (select coalesce(sum(line_total), 0) from public.inv_invoice_items where invoice_id = v_id)
   where id = v_id;
  return v_id;
end $$;


select 'agents ready' as result, (select count(*) from public.inv_customers where agent is not null) as customers_with_agent;
