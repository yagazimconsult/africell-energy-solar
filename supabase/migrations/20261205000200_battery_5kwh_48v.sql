-- The 5kWh battery comes in two voltages: 24 V and 48 V (51.2 V nominal). Show both.
update public.products set
  slug = 'africell-5kwh-24v-lithium-battery',
  name = 'Africell 5kWh Lithium Battery (24V)',
  summary = 'A 5kWh, 24 V lithium battery for smaller solar and backup systems with a 24 V inverter.'
where slug = 'africell-5kwh-lithium-battery';

update public.products set sort_order = sort_order + 1
where series_id = (select id from public.product_series where slug = 'africell-lithium-batteries')
  and slug in ('africell-10kwh-lithium-battery', 'africell-15kwh-lithium-battery', 'africell-25kwh-lithium-battery');

insert into public.products (series_id, slug, name, chips, capacity_kwh, image, summary, spec_values, sort_order)
select s.id, 'africell-5kwh-48v-lithium-battery', 'Africell 5kWh Lithium Battery (48V)', array['5 kWh', '48 V'], 5,
       '/images/products/hy-wall-main.webp',
       'A 5kWh, 48 V (51.2 V) lithium battery for homes and shops with a 48 V inverter.',
       '{"Capacity":"5 kWh","Nominal voltage":"48 V (51.2 V)"}'::jsonb, 1
from public.product_series s where s.slug = 'africell-lithium-batteries'
on conflict (slug) do nothing;

update public.categories set
  description = 'Africell lithium batteries store solar energy for the evening and keep your power on through outages. Choose 5kWh (24 V or 48 V) for smaller systems, or 10kWh, 15kWh or 25kWh (51.2 V) for homes and businesses.'
where slug = 'lithium-batteries';

update public.product_series set
  overview = array['Africell lithium batteries in four capacities: 5kWh (in 24 V and 48 V versions) for smaller systems, and 10kWh, 15kWh and 25kWh (51.2 V) for homes, shops and businesses.',
                   'More storage means more hours of power after sunset and through outages. Our team matches the battery to your inverter and your evening load.']
where slug = 'africell-lithium-batteries';
