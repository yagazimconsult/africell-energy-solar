-- Website catalogue = the products Africell Aba actually stocks (from the inventory app, waybills of 16 Nov 2026).
-- Old brochure models are UNPUBLISHED, not deleted: set is_published = true to bring any of them back.
-- Only facts from the inventory are shown (rating, voltage, packing); everything else says "ask our team".

-- 1. Hide the old series and their products.
update public.products set is_published = false
where series_id in (select id from public.product_series
                    where slug in ('premium-hybrid-inverters', 'hy-series', 'af-wm-series', 'gl-mono-series'));
update public.product_series set is_published = false
where slug in ('premium-hybrid-inverters', 'hy-series', 'af-wm-series', 'gl-mono-series');

-- 2. Category texts that match the new range, plus a new All-in-One category.
update public.categories set
  short_description = 'Africell inverters from 1.5kVA to 11kVA.',
  description = 'The heart of every solar system. Africell inverters turn battery and solar power into everyday electricity for your home, shop or office, in four sizes from 1.5kVA to 11kVA.'
where slug = 'inverters';

update public.categories set
  short_description = 'Lithium storage from 5kWh to 25kWh.',
  description = 'Africell lithium batteries store solar energy for the evening and keep your power on through outages. Choose 5kWh (24 V) for smaller systems, or 10kWh, 15kWh or 25kWh (51.2 V) for homes and businesses.'
where slug = 'lithium-batteries';

update public.categories set
  short_description = '550W and 650W solar panels.',
  description = 'High-output Africell solar panels in 550W and 650W, packed two per carton, for the rooftops of homes, shops and businesses.'
where slug = 'solar-panels';

insert into public.categories (brand_id, slug, name, singular, short_description, description, image, pairs_with, sort_order)
select b.id, 'all-in-one', 'All-in-One Systems', 'All-in-One System',
       'Inverter and lithium battery in one unit, 1kWh and 2kWh.',
       'Africell All-in-One units put the inverter and the lithium battery in a single box: nothing to wire together, ready for backup power in homes, shops and offices.',
       '/images/products/all-in-one.webp', '{}', 3
from public.brands b where b.slug = 'africell'
on conflict do nothing;

-- 3. New series. Features are what Africell Aba itself guarantees (genuine supply, sizing, installation, support).
with s(cat, slug, name, tagline, overview, extra_title, extra_text, applications, gallery, spec_layout, sort_order) as (values
  ('inverters', 'africell-inverters', 'Africell Inverters', 'Four sizes, from 1.5kVA to 11kVA',
   array['Genuine Africell inverters in four sizes: 1.5kVA, 4.2kVA, 6.2kVA and 11kVA. Small units cover lights, fans, TV and phone charging; the larger ones run whole homes, shops and offices.',
         'Not sure which size you need? Use our sizing guide or send us your list of appliances, and our Aba team will recommend the right inverter.'],
   'Four sizes', 'From 1.5kVA for essential loads up to 11kVA for large homes and businesses.',
   array['Homes and apartments', 'Shops and offices', 'Schools, clinics and churches', 'Commercial premises'],
   array['/images/products/inverter-hybrid.webp'],
   '[{"title":"Overview","rows":[{"label":"Rated power"},{"label":"Brand","shared":"Africell"}]}]'::jsonb, 0),
  ('lithium-batteries', 'africell-lithium-batteries', 'Africell Lithium Batteries', 'Lithium storage from 5kWh to 25kWh',
   array['Africell lithium batteries in four capacities: 5kWh (24 V) for smaller systems, and 10kWh, 15kWh and 25kWh (51.2 V) for homes, shops and businesses.',
         'More storage means more hours of power after sunset and through outages. Our team matches the battery to your inverter and your evening load.'],
   'Four capacities', '5kWh, 10kWh, 15kWh and 25kWh, so you only pay for the storage you need.',
   array['Overnight home backup', 'Solar self-consumption', 'Shops and small offices', 'Reducing generator run time'],
   array['/images/products/hy-300-main.webp', '/images/products/hy-200-main.webp', '/images/products/hy-wall-main.webp'],
   '[{"title":"Overview","rows":[{"label":"Capacity"},{"label":"Nominal voltage"},{"label":"Chemistry","shared":"Lithium"},{"label":"Brand","shared":"Africell"}]}]'::jsonb, 0),
  ('solar-panels', 'africell-solar-panels', 'Africell Solar Panels', 'High-output 550W and 650W panels',
   array['High-output Africell solar panels in two ratings, 550W and 650W, for rooftops of homes, shops and businesses. Panels are packed two per carton.',
         'Our team works out how many panels your inverter and batteries need, and installs them in Aba and across Abia State.'],
   'High output', '550W and 650W panels mean fewer panels for the same power, saving roof space.',
   array['Residential rooftops', 'Commercial rooftops', 'Off-grid systems'],
   array['/images/products/panel-front.webp', '/images/products/panel-pair.webp', '/images/products/panel-detail.webp'],
   '[{"title":"Overview","rows":[{"label":"Peak power"},{"label":"Packing","shared":"2 panels per carton"},{"label":"Brand","shared":"Africell"}]}]'::jsonb, 0),
  ('all-in-one', 'africell-all-in-one', 'Africell All-in-One', 'Inverter and lithium battery in one unit',
   array['Africell All-in-One units combine the inverter and the lithium battery in a single box, in two sizes: 1kWh with 500W output, and 2kWh with 1000W output.',
         'With nothing to wire together, they are a simple way to keep lights, fans, TV, laptops and phones running during outages.'],
   'Inverter and battery together', 'One unit, nothing to wire together.',
   array['Home backup for essential loads', 'Shops and kiosks', 'Small offices'],
   array['/images/products/all-in-one.webp'],
   '[{"title":"Overview","rows":[{"label":"Battery capacity"},{"label":"Output power"},{"label":"Type","shared":"Inverter and lithium battery in one unit"},{"label":"Brand","shared":"Africell"}]}]'::jsonb, 0)
)
insert into public.product_series (category_id, slug, name, tagline, overview, features, applications, gallery,
                                   spec_status, spec_note, spec_layout, sort_order)
select c.id, s.slug, s.name, s.tagline, s.overview,
       jsonb_build_array(
         jsonb_build_object('title', s.extra_title, 'text', s.extra_text),
         jsonb_build_object('title', 'Genuine Africell product', 'text', 'Supplied directly from Africell Energy Solar, Lagos, through our Aba branch.'),
         jsonb_build_object('title', 'Free sizing', 'text', 'We work out the right size for your appliances before you buy, at no cost.'),
         jsonb_build_object('title', 'Installed and supported in Aba', 'text', 'Professional installation, maintenance and repair from our branch at No. 13 Factory Road, Aba.')),
       s.applications, s.gallery, 'pending',
       'Full datasheets for these models are being confirmed with Africell Energy Solar, Lagos. Ask our team for the complete specification before you buy.',
       s.spec_layout, s.sort_order
from s join public.categories c on c.slug = s.cat
on conflict do nothing;

-- 4. The products (same names and sizes as the inventory app).
with p(series, slug, name, model, chips, kva, kwh, watts, image, summary, spec, sort_order) as (values
  ('africell-inverters', 'africell-1-5kva-inverter', 'Africell 1.5kVA Inverter', null::text, array['1.5 kVA'], 1.5::numeric, null::numeric, null::int,
   '/images/products/inverter-hybrid.webp', 'A compact 1.5kVA inverter for essential loads: lights, fans, TV and phone charging.',
   '{"Rated power":"1.5 kVA"}'::jsonb, 0),
  ('africell-inverters', 'africell-4-2kva-inverter', 'Africell 4.2kVA Inverter', null, array['4.2 kVA'], 4.2, null, null,
   '/images/products/inverter-hybrid.webp', 'A 4.2kVA inverter for homes and small shops with everyday appliances.',
   '{"Rated power":"4.2 kVA"}'::jsonb, 1),
  ('africell-inverters', 'africell-6-2kva-inverter', 'Africell 6.2kVA Inverter', null, array['6.2 kVA'], 6.2, null, null,
   '/images/products/inverter-hybrid.webp', 'A 6.2kVA inverter for larger homes, shops and offices.',
   '{"Rated power":"6.2 kVA"}'::jsonb, 2),
  ('africell-inverters', 'africell-11kva-inverter', 'Africell 11kVA Inverter', null, array['11 kVA'], 11, null, null,
   '/images/products/inverter-hybrid.webp', 'Our largest inverter, 11kVA, for big homes, businesses and commercial premises.',
   '{"Rated power":"11 kVA"}'::jsonb, 3),
  ('africell-lithium-batteries', 'africell-5kwh-lithium-battery', 'Africell 5kWh Lithium Battery', null, array['5 kWh', '24 V'], null, 5, null,
   '/images/products/hy-wall-main.webp', 'A 5kWh, 24 V lithium battery for smaller solar and backup systems.',
   '{"Capacity":"5 kWh","Nominal voltage":"24 V (25.6 V)"}'::jsonb, 0),
  ('africell-lithium-batteries', 'africell-10kwh-lithium-battery', 'Africell 10kWh Lithium Battery', null, array['10 kWh', '51.2 V'], null, 10, null,
   '/images/products/hy-200-main.webp', 'A 10kWh, 51.2 V lithium battery for homes and shops.',
   '{"Capacity":"10 kWh","Nominal voltage":"51.2 V"}'::jsonb, 1),
  ('africell-lithium-batteries', 'africell-15kwh-lithium-battery', 'Africell 15kWh Lithium Battery', null, array['15 kWh', '51.2 V'], null, 15, null,
   '/images/products/hy-300-main.webp', 'A 15kWh, 51.2 V lithium battery for whole-home backup and small businesses.',
   '{"Capacity":"15 kWh","Nominal voltage":"51.2 V"}'::jsonb, 2),
  ('africell-lithium-batteries', 'africell-25kwh-lithium-battery', 'Africell 25kWh Lithium Battery', null, array['25 kWh', '51.2 V'], null, 25, null,
   '/images/products/hy-300-main.webp', 'Our largest battery, 25kWh at 51.2 V, for big homes and businesses with heavy night-time loads.',
   '{"Capacity":"25 kWh","Nominal voltage":"51.2 V"}'::jsonb, 3),
  ('africell-solar-panels', 'africell-550w-solar-panel', 'Africell 550W Solar Panel', null, array['550 W', '2 per carton'], null, null, 550,
   '/images/products/panel-front.webp', 'A high-output 550W solar panel for home and business rooftops.',
   '{"Peak power":"550 W"}'::jsonb, 0),
  ('africell-solar-panels', 'africell-650w-solar-panel', 'Africell 650W Solar Panel', null, array['650 W', '2 per carton'], null, null, 650,
   '/images/products/panel-front.webp', 'Our highest-output panel, 650W, for larger rooftops and commercial systems.',
   '{"Peak power":"650 W"}'::jsonb, 1),
  ('africell-all-in-one', 'africell-all-in-one-1kwh', 'Africell All-in-One 1kWh / 500W', null, array['1 kWh', '500 W'], null, 1, null,
   '/images/products/all-in-one.webp', 'Inverter and lithium battery in one unit: 1kWh of storage with 500W output, for essential loads.',
   '{"Battery capacity":"1 kWh","Output power":"500 W"}'::jsonb, 0),
  ('africell-all-in-one', 'africell-all-in-one-2kwh', 'Africell All-in-One 2kWh / 1000W', null, array['2 kWh', '1000 W'], null, 2, null,
   '/images/products/all-in-one.webp', 'Inverter and lithium battery in one unit: 2kWh of storage with 1000W output.',
   '{"Battery capacity":"2 kWh","Output power":"1000 W"}'::jsonb, 1)
)
insert into public.products (series_id, slug, name, model, chips, power_kva, capacity_kwh, wattage, image, summary, spec_values, sort_order)
select s.id, p.slug, p.name, p.model, p.chips, p.kva, p.kwh, p.watts, p.image, p.summary, p.spec, p.sort_order
from p join public.product_series s on s.slug = p.series
on conflict (slug) do nothing;
