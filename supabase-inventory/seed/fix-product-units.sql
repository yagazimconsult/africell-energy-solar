-- One-off tidy-up for products added BEFORE the brand/unit rules (e.g. by an earlier demo-data run).
-- Applies the app's rules to every existing product:
--   solar panels -> W, batteries -> kWh, inverters -> kVA, accessories/other -> no unit;
--   missing brand -> Africell; name rebuilt as "<Brand> <Type> <Rating><Unit>".
-- Safe to run more than once. Run in the INVENTORY project's SQL Editor.

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

-- The old sample 200Ah battery has no kWh figure; give it the same 2.5kWh as the new sample list.
update public.inv_products set rating_value = 2.5 where sku = 'BAT-200A' and rating_unit = 'Ah';

update public.inv_products p
   set brand = coalesce(nullif(p.brand, ''), 'Africell'),
       rating_unit = case p.category when 'solar_panel' then 'W' when 'battery' then 'kWh' when 'inverter' then 'kVA' end,
       rating_value = case when p.category in ('solar_panel', 'battery', 'inverter') then p.rating_value end;

update public.inv_products p
   set name = p.brand || ' ' ||
              case p.category when 'solar_panel' then 'Solar Panel' when 'battery' then 'Battery' when 'inverter' then 'Inverter'
                              when 'accessory' then 'Accessory' else 'Item' end ||
              case when p.rating_unit is not null and p.rating_value is not null
                   then ' ' || trim_scale(p.rating_value)::text || p.rating_unit
                   else ' (' || p.sku || ')' end;
