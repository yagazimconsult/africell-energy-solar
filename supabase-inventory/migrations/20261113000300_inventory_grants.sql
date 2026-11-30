-- =====================================================================================
-- Africell Aba INVENTORY: table permissions for signed-in users.
-- Run AFTER the schema and functions files. Safe to run more than once.
--
-- New Supabase projects no longer hand out table permissions automatically, so signed-in users got
-- "permission denied". This file grants the minimum needed. Row Level Security (the policies in the
-- schema file) still decides which rows each role may actually see or change. Signed-out visitors
-- (the "anon" role) get nothing.
-- =====================================================================================

-- !! RUN THIS ONLY IN THE INVENTORY PROJECT. !!
do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

grant usage on schema public to authenticated;

-- Read access (rows are still filtered by the policies).
grant select on
  public.inv_profiles,
  public.inv_products,
  public.inv_customers,
  public.inv_shipments,
  public.inv_shipment_items,
  public.inv_sales,
  public.inv_sale_items,
  public.inv_receipt_files,
  public.inv_stock_adjustments,
  public.inv_audit_log,
  public.inv_stock,
  public.inv_monthly_product_sales,
  public.inv_monthly_sales
to authenticated;

-- Direct writes the app does on its own (everything else goes through the checked functions).
grant insert, update on public.inv_products to authenticated;
grant insert, update on public.inv_customers to authenticated;
grant insert on public.inv_receipt_files to authenticated;
-- Administrators may change only a person's role and on/off switch.
grant update (role, active) on public.inv_profiles to authenticated;

-- Make sure signed-out visitors still have nothing.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname like 'inv\_%' and c.relkind in ('r', 'v', 'S')
  loop
    execute format('revoke all on public.%I from anon', r.relname);
  end loop;
end $$;
