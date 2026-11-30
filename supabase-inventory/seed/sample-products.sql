-- OPTIONAL starter products so the app is not empty on day one.
-- Units follow the app's rule: solar panels in W, batteries in kWh, inverters in kVA, accessories none.
-- Brands are Africell and Deye. Names follow the app's automatic format. Edit prices in the app.
-- Safe to run more than once.

insert into public.inv_products (sku, name, category, brand, rating_value, rating_unit, unit_price, reorder_level) values
  ('PNL-450',  'Africell Solar Panel 450W',  'solar_panel', 'Africell', 450, 'W',   0, 20),
  ('PNL-550',  'Africell Solar Panel 550W',  'solar_panel', 'Africell', 550, 'W',   0, 20),
  ('PNL-600',  'Deye Solar Panel 600W',      'solar_panel', 'Deye',     600, 'W',   0, 20),
  ('BAT-200A', 'Africell Battery 2.5kWh',     'battery',     'Africell', 2.5, 'kWh', 0, 10),
  ('BAT-5K',   'Deye Battery 5kWh',           'battery',     'Deye',     5,   'kWh', 0, 5),
  ('BAT-10K',  'Deye Battery 10kWh',          'battery',     'Deye',     10,  'kWh', 0, 5),
  ('INV-3K',   'Africell Inverter 3.5kVA',   'inverter',    'Africell', 3.5, 'kVA', 0, 5),
  ('INV-5K',   'Deye Inverter 5kVA',         'inverter',    'Deye',     5,   'kVA', 0, 5),
  ('INV-8K',   'Deye Inverter 8kVA',         'inverter',    'Deye',     8,   'kVA', 0, 3),
  ('INV-10K',  'Deye Inverter 10kVA',        'inverter',    'Deye',     10,  'kVA', 0, 3),
  ('ACC-MC4',  'Africell Accessory (ACC-MC4)', 'accessory', 'Africell', null, null, 0, 20)
on conflict (sku) do update
  set name = excluded.name, brand = excluded.brand, rating_value = excluded.rating_value, rating_unit = excluded.rating_unit;
