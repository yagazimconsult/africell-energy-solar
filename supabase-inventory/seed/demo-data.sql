-- =====================================================================================
-- DEMO DATA, for showing the app (charts, alerts, receipts) before real sales exist.
--
-- !! Everything this file adds is FAKE and clearly marked, and can be removed in one go with
-- !! seed/remove-demo-data.sql. Do not leave demo data in the system once real records start.
--
-- Run in the INVENTORY project's SQL Editor, after the three migration files.
-- Adds: 10 sample products with illustrative prices, ~12 months of sales with a seasonal pattern,
-- a shipment received in good condition, one received with damage, one still on the road, and a few
-- products that are low or out of stock so the alerts show.
-- =====================================================================================

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
  if exists (select 1 from public.inv_sales where payment_reference is distinct from 'DEMO') then
    raise exception 'STOP: real sales already exist. Demo data is only for an empty system. Nothing was changed.';
  end if;
end $$;

-- Sample products (prices are illustrative; real prices are set on the Products page).
insert into public.inv_products (sku, name, category, brand, rating_value, rating_unit, unit_price, reorder_level) values
  ('PNL-450',  'Africell Solar Panel 450W', 'solar_panel', 'Africell', 450, 'W',   95000,   20),
  ('PNL-550',  'Africell Solar Panel 550W', 'solar_panel', 'Africell', 550, 'W',   115000,  20),
  ('PNL-600',  'Deye Solar Panel 600W',     'solar_panel', 'Deye',     600, 'W',   125000,  20),
  ('BAT-200A', 'Africell Battery 2.5kWh',    'battery',     'Africell', 2.5, 'kWh', 420000,  10),
  ('BAT-5K',   'Deye Battery 5kWh',          'battery',     'Deye',     5,   'kWh', 1450000, 5),
  ('BAT-10K',  'Deye Battery 10kWh',         'battery',     'Deye',     10,  'kWh', 2650000, 5),
  ('INV-3K',   'Africell Inverter 3.5kVA',  'inverter',    'Africell', 3.5, 'kVA', 520000,  5),
  ('INV-5K',   'Deye Inverter 5kVA',        'inverter',    'Deye',     5,   'kVA', 780000,  5),
  ('INV-8K',   'Deye Inverter 8kVA',        'inverter',    'Deye',     8,   'kVA', 1350000, 3),
  ('INV-10K',  'Deye Inverter 10kVA',       'inverter',    'Deye',     10,  'kVA', 1650000, 3)
on conflict (sku) do update
  set name = excluded.name, brand = excluded.brand, rating_value = excluded.rating_value, rating_unit = excluded.rating_unit,
      unit_price = case when public.inv_products.unit_price = 0 then excluded.unit_price else public.inv_products.unit_price end;

do $$
declare
  v_skus text[] := array['PNL-450','PNL-550','PNL-600','BAT-5K','BAT-10K','BAT-200A','INV-3K','INV-5K','INV-8K','INV-10K'];
  v_names text[] := array['Chukwuemeka Okoro','Ngozi Eze','Abia Farms Ltd','St. Mary Clinic Aba','Emmanuel Nwosu','Grace Obi','Aba Ultra Plastics','Ikenna Uche','Blessing Ahamefula','Hope Hotels'];
  v_plates text[] := array['ABA-214-XY','ABJ-873-KT','OW-441-AB','ENU-092-RM','IMO-318-OS','FST-675-AE'];
  -- Illustrative seasonal pattern by calendar month (Jan..Dec): strongest in the festive season.
  v_season numeric[] := array[1.0,0.9,1.1,1.2,0.8,0.6,0.5,0.55,0.7,1.0,1.4,1.8];
  v_k int; v_i int; v_items int; v_n int; v_qty int;
  v_month_start timestamptz; v_when timestamptz; v_factor numeric;
  v_on_foot boolean; v_sale uuid; v_ship uuid; v_prod record; v_sum numeric;
begin
  perform setseed(0.37);

  for v_k in reverse 11..0 loop
    v_month_start := (date_trunc('month', now() at time zone 'Africa/Lagos') - make_interval(months => v_k)) at time zone 'Africa/Lagos';
    v_factor := v_season[extract(month from v_month_start at time zone 'Africa/Lagos')::int] * (0.7 + (11 - v_k) * 0.05);
    v_n := greatest(2, round(v_factor * 9)::int);

    for v_i in 1..v_n loop
      v_when := v_month_start + random() * least(interval '27 days', greatest(interval '1 minute', now() - v_month_start));
      v_on_foot := random() < 0.12;
      v_items := 1 + floor(random() * 3)::int;

      insert into public.inv_sales (
        customer_name, customer_phone, sold_at, payment_method, payment_reference, amount_paid,
        vehicle_plate, collector_name, collected_on_foot, goods_condition_ok
      ) values (
        v_names[1 + floor(random() * array_length(v_names, 1))::int],
        '0803' || lpad(floor(random() * 10000000)::int::text, 7, '0'),
        v_when,
        (array['cash', 'transfer', 'pos', 'transfer'])[1 + floor(random() * 4)::int],
        'DEMO',
        0,
        case when v_on_foot then null else v_plates[1 + floor(random() * array_length(v_plates, 1))::int] end,
        'Demo collector',
        v_on_foot,
        random() > 0.04
      ) returning id into v_sale;

      for v_prod in
        select id, name, category, unit_price from public.inv_products where sku = any (v_skus) order by random() limit v_items
      loop
        v_qty := case when v_prod.category = 'solar_panel' then 2 + floor(random() * 10)::int else 1 + floor(random() * 2)::int end;
        insert into public.inv_sale_items (sale_id, product_id, product_name, qty, unit_price)
        values (v_sale, v_prod.id, v_prod.name, v_qty, v_prod.unit_price);
      end loop;

      select sum(line_total) into v_sum from public.inv_sale_items where sale_id = v_sale;
      update public.inv_sales set total = coalesce(v_sum, 0), amount_paid = coalesce(v_sum, 0) where id = v_sale;
    end loop;
  end loop;

  -- Shipment A (13 months ago, all good), sized to cover everything sold. Two products are left
  -- out of stock / low on purpose so the alerts have something to show.
  insert into public.inv_shipments (status, waybill_no, truck_plate, driver_name, driver_phone, left_lagos_at, arrived_at,
                                    offload_started_at, offload_completed_at, all_good, aba_notes, received_at, lagos_notes)
  values ('received', 'DEMO', 'LAG-552-KJ', 'Demo Driver', '08030000000',
          now() - interval '13 months',
          now() - interval '13 months' + interval '1 day 4 hours',
          now() - interval '13 months' + interval '1 day 5 hours',
          now() - interval '13 months' + interval '1 day 9 hours',
          true, 'DEMO: everything arrived in good condition.',
          now() - interval '13 months' + interval '1 day 10 hours', 'DEMO DATA')
  returning id into v_ship;

  insert into public.inv_shipment_items (shipment_id, product_id, qty_sent, qty_good, qty_damaged)
  select v_ship, x.id, greatest(1, x.sold + x.rem), greatest(1, x.sold + x.rem), 0
  from (
    select p.id,
           coalesce((select sum(si.qty) from public.inv_sale_items si join public.inv_sales s on s.id = si.sale_id
                      where si.product_id = p.id and s.payment_reference = 'DEMO'), 0)::int as sold,
           case row_number() over (order by p.sku) when 1 then 0 when 2 then p.reorder_level - 1 else p.reorder_level + 12 end as rem
    from public.inv_products p
    where p.sku = any (v_skus)
  ) x;

  -- Shipment B (4 months ago) with some damage, so the damaged-goods flow is visible.
  insert into public.inv_shipments (status, waybill_no, truck_plate, driver_name, left_lagos_at, arrived_at,
                                    offload_started_at, offload_completed_at, all_good, aba_notes, received_at, lagos_notes)
  values ('received', 'DEMO', 'LAG-871-BD', 'Demo Driver 2',
          now() - interval '4 months', now() - interval '4 months' + interval '1 day 2 hours',
          now() - interval '4 months' + interval '1 day 3 hours', now() - interval '4 months' + interval '1 day 6 hours',
          false, 'DEMO: two inverters arrived with dented casings.', now() - interval '4 months' + interval '1 day 7 hours', 'DEMO DATA')
  returning id into v_ship;

  insert into public.inv_shipment_items (shipment_id, product_id, qty_sent, qty_good, qty_damaged, damage_notes)
  select v_ship, id, 10, 8, 2, 'Dented casing (demo)' from public.inv_products where sku = 'INV-5K';
  insert into public.inv_shipment_items (shipment_id, product_id, qty_sent, qty_good, qty_damaged)
  select v_ship, id, 40, 40, 0 from public.inv_products where sku = 'PNL-550';

  -- Shipment C: left Lagos yesterday and is still on the road.
  insert into public.inv_shipments (status, waybill_no, truck_plate, driver_name, left_lagos_at, lagos_notes)
  values ('in_transit', 'DEMO', 'LAG-309-QW', 'Demo Driver 3', now() - interval '1 day', 'DEMO DATA')
  returning id into v_ship;

  insert into public.inv_shipment_items (shipment_id, product_id, qty_sent)
  select v_ship, id, 12 from public.inv_products where sku = 'BAT-10K';
  insert into public.inv_shipment_items (shipment_id, product_id, qty_sent)
  select v_ship, id, 8 from public.inv_products where sku = 'BAT-200A';
end $$;
