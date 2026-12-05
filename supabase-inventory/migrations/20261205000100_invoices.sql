-- =====================================================================================
-- Africell Aba INVENTORY: proforma invoices (price offers sent to a customer before payment).
-- An invoice does NOT take anything out of stock. When the customer pays, staff record the sale
-- from the invoice; the invoice is then marked paid and linked to that sale's receipt.
-- Numbers look like PI-ABA-2612-001. Bank accounts and branch details printed on the invoice are
-- kept in inv_settings, so an administrator can change them in Settings.
-- Run in the INVENTORY project's SQL Editor. Safe to run more than once.
-- Needs the inv_settings table from 20261116000200_settings.sql (run that first if it is missing;
-- on 5 Dec 2026 both were run together in one go).
-- =====================================================================================

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

create sequence if not exists public.inv_invoice_seq;

create table if not exists public.inv_invoices (
  id                uuid primary key default gen_random_uuid(),
  invoice_no        text not null unique
                      default ('PI-ABA-' || to_char(now(), 'YYMM') || '-' || lpad(nextval('public.inv_invoice_seq')::text, 3, '0')),
  customer_id       uuid references public.inv_customers (id),
  customer_name     text not null,
  customer_phone    text,
  customer_address  text,
  issued_on         date not null default current_date,
  valid_until       date,
  notes             text,
  delivery          text,
  total             numeric(14, 2) not null default 0,
  status            text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  sale_id           uuid references public.inv_sales (id),
  created_by        uuid references public.inv_profiles (id) default auth.uid(),
  created_at        timestamptz not null default now()
);
alter table public.inv_invoices add column if not exists delivery text;
create index if not exists inv_invoices_created_idx on public.inv_invoices (created_at desc);

create table if not exists public.inv_invoice_items (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.inv_invoices (id) on delete cascade,
  product_id    uuid not null references public.inv_products (id),
  product_name  text not null,
  qty           integer not null check (qty > 0),
  unit_price    numeric(14, 2) not null check (unit_price >= 0),
  line_total    numeric(14, 2) generated always as (qty * unit_price) stored,
  unique (invoice_id, product_id)
);
create index if not exists inv_invoice_items_invoice_idx on public.inv_invoice_items (invoice_id);

alter table public.inv_invoices enable row level security;
alter table public.inv_invoice_items enable row level security;

drop policy if exists inv_invoices_read on public.inv_invoices;
create policy inv_invoices_read on public.inv_invoices for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_invoice_items_read on public.inv_invoice_items;
create policy inv_invoice_items_read on public.inv_invoice_items for select to authenticated using ((select public.inv_is_member()));

-- Reading only: invoices are created and changed through the functions below.
revoke all on public.inv_invoices, public.inv_invoice_items from anon;
revoke insert, update, delete on public.inv_invoices, public.inv_invoice_items from authenticated;
grant select on public.inv_invoices, public.inv_invoice_items to authenticated;

drop trigger if exists inv_invoices_audit on public.inv_invoices;
create trigger inv_invoices_audit after insert or update or delete on public.inv_invoices
  for each row execute function public.inv_audit();

-- ---------- Create an invoice ----------------------------------------------------------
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
    insert into public.inv_customers (name, phone, address, created_by)
    values (v_name, v_phone, nullif(btrim(p ->> 'customer_address'), ''), auth.uid()) returning id into v_customer;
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

-- ---------- Mark paid (linked to the sale) or cancel ----------------------------------
create or replace function public.inv_set_invoice_status(p_id uuid, p_status text, p_sale_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can change an invoice.' using errcode = '42501';
  end if;
  if p_status not in ('open', 'paid', 'cancelled') then raise exception 'Unknown invoice status.'; end if;
  if p_sale_id is not null and not exists (select 1 from public.inv_sales where id = p_sale_id) then
    raise exception 'That sale does not exist.';
  end if;
  update public.inv_invoices
     set status = p_status,
         sale_id = case when p_status = 'paid' then coalesce(p_sale_id, sale_id) else sale_id end
   where id = p_id;
  if not found then raise exception 'Invoice not found.'; end if;
end $$;

revoke all on function public.inv_create_invoice(jsonb) from public, anon;
revoke all on function public.inv_set_invoice_status(uuid, text, uuid) from public, anon;
grant execute on function public.inv_create_invoice(jsonb) to authenticated;
grant execute on function public.inv_set_invoice_status(uuid, text, uuid) to authenticated;

-- ---------- What is printed on every invoice (editable in Settings) -------------------
insert into public.inv_settings (key, value) values
  ('invoice_address', 'No. 13 Factory Road, Aba, Abia State, Nigeria'),
  ('invoice_phone', '+234 707 518 4478'),
  ('invoice_email', 'africellaba@gmail.com'),
  ('invoice_bank_1_bank', 'UBA'),
  ('invoice_bank_1_number', '1024750029'),
  ('invoice_bank_1_name', 'Uchechi Kalunta Uche'),
  ('invoice_bank_2_bank', 'Opay'),
  ('invoice_bank_2_number', '9130229219'),
  ('invoice_bank_2_name', 'Uchechi Kalunta Uche'),
  ('invoice_valid_days', '7')
on conflict (key) do nothing;

select 'invoices ready' as result, (select count(*) from public.inv_settings where key like 'invoice_%') as invoice_settings;
