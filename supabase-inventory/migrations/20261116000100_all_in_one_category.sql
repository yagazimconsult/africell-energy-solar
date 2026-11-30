-- =====================================================================================
-- Africell Aba INVENTORY: "All-in-one" products (inverter and battery in one unit).
-- Adds the category, an inverter-output column (W) and the two units on the 16 Nov 2026 price list:
--   1kWh / 500W  = ₦270,000      2kWh / 1000W = ₦590,000
-- Run in the INVENTORY project's SQL Editor. Safe to run more than once.
-- =====================================================================================

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

alter table public.inv_products drop constraint if exists inv_products_category_check;
alter table public.inv_products add constraint inv_products_category_check
  check (category in ('solar_panel', 'battery', 'inverter', 'all_in_one', 'accessory', 'other'));

-- Inverter output in watts, used by all-in-one units (their main rating is the battery in kWh).
alter table public.inv_products add column if not exists power_w integer check (power_w is null or power_w > 0);

insert into public.inv_products (sku, name, category, brand, rating_value, rating_unit, power_w, description, unit_price, reorder_level) values
  ('AIO-1KWH', 'Africell All-in-One 1kWh / 500W',  'all_in_one', 'Africell', 1, 'kWh', 500,  'Inverter and lithium battery in one unit', 270000, 3),
  ('AIO-2KWH', 'Africell All-in-One 2kWh / 1000W', 'all_in_one', 'Africell', 2, 'kWh', 1000, 'Inverter and lithium battery in one unit', 590000, 3)
on conflict (sku) do update
  set name = excluded.name, category = excluded.category, brand = excluded.brand, rating_value = excluded.rating_value,
      rating_unit = excluded.rating_unit, power_w = excluded.power_w, unit_price = excluded.unit_price;

select sku, name, unit_price from public.inv_products where category = 'all_in_one' order by rating_value;
