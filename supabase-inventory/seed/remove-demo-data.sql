-- Removes everything added by seed/demo-data.sql (all rows are marked "DEMO").
-- Real records are never touched. The 10 sample products stay; delete or edit them on the Products page.
-- Run in the INVENTORY project's SQL Editor.

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

delete from public.inv_sales where payment_reference = 'DEMO';   -- also removes their items and attached files
delete from public.inv_shipments where waybill_no = 'DEMO';      -- also removes their items
