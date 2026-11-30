-- =====================================================================================
-- Africell Aba INVENTORY: checked write operations.  Run AFTER 20261113000100_inventory_schema.sql.
--
-- The app never writes shipments, sales or stock directly. It calls these functions, which:
--   1. check the signed-in person's role,
--   2. validate the details (times in order, enough stock, vehicle or "on foot", ...),
--   3. save everything in one step, so records are never half-written.
-- =====================================================================================

-- ---------- Lagos registers a shipment that has left Lagos -----------------------------
create or replace function public.inv_create_shipment(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_item jsonb;
begin
  if (select public.inv_role()) not in ('admin', 'lagos') then
    raise exception 'Only the Lagos branch or an admin can register a shipment.' using errcode = '42501';
  end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then
    raise exception 'Add at least one item to the shipment.';
  end if;
  if nullif(p ->> 'left_lagos_at', '') is null then
    raise exception 'Enter the date and time the truck left Lagos.';
  end if;

  insert into public.inv_shipments (waybill_no, truck_plate, driver_name, driver_phone, left_lagos_at, lagos_notes, created_by)
  values (
    nullif(btrim(p ->> 'waybill_no'), ''),
    nullif(btrim(p ->> 'truck_plate'), ''),
    nullif(btrim(p ->> 'driver_name'), ''),
    nullif(btrim(p ->> 'driver_phone'), ''),
    (p ->> 'left_lagos_at')::timestamptz,
    nullif(btrim(p ->> 'lagos_notes'), ''),
    auth.uid()
  )
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    insert into public.inv_shipment_items (shipment_id, product_id, qty_sent)
    values (v_id, (v_item ->> 'product_id')::uuid, (v_item ->> 'qty_sent')::int);
  end loop;

  return v_id;
end;
$$;

-- ---------- Aba records that the truck has arrived ---------------------------------------
create or replace function public.inv_mark_arrived(p_id uuid, p_arrived_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.inv_shipments;
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can record an arrival.' using errcode = '42501';
  end if;
  select * into v from public.inv_shipments where id = p_id for update;
  if not found then raise exception 'Shipment not found.'; end if;
  if v.status <> 'in_transit' then raise exception 'This shipment has already been marked as arrived.'; end if;
  if p_arrived_at < v.left_lagos_at then raise exception 'The arrival time cannot be before the truck left Lagos.'; end if;

  update public.inv_shipments set status = 'arrived', arrived_at = p_arrived_at where id = p_id;
end;
$$;

-- ---------- Aba offloads, counts and acknowledges the shipment ----------------------------
-- p = { arrived_at, offload_started_at, offload_completed_at, all_good, notes,
--       items: [ { item_id, qty_good, qty_damaged, damage_notes } ] }
create or replace function public.inv_receive_shipment(p_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.inv_shipments;
  v_arrived timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_item jsonb;
  v_row public.inv_shipment_items;
  v_good int;
  v_damaged int;
  v_all_good boolean;
  v_given int;
  v_expected int;
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can acknowledge a shipment.' using errcode = '42501';
  end if;
  select * into v from public.inv_shipments where id = p_id for update;
  if not found then raise exception 'Shipment not found.'; end if;
  if v.status = 'received' then raise exception 'This shipment has already been acknowledged.'; end if;

  v_arrived := coalesce(nullif(p ->> 'arrived_at', '')::timestamptz, v.arrived_at);
  v_start := nullif(p ->> 'offload_started_at', '')::timestamptz;
  v_end := nullif(p ->> 'offload_completed_at', '')::timestamptz;
  if v_arrived is null then raise exception 'Enter the time the truck arrived in Aba.'; end if;
  if v_start is null or v_end is null then raise exception 'Enter when offloading started and finished.'; end if;
  if v_arrived < v.left_lagos_at then raise exception 'The arrival time cannot be before the truck left Lagos.'; end if;
  if v_start < v_arrived then raise exception 'Offloading cannot start before the truck arrived.'; end if;
  if v_end < v_start then raise exception 'Offloading cannot finish before it started.'; end if;

  v_all_good := coalesce((p ->> 'all_good')::boolean, false);

  if v_all_good then
    update public.inv_shipment_items
       set qty_good = qty_sent, qty_damaged = 0, damage_notes = null
     where shipment_id = p_id;
  else
    select count(*) into v_expected from public.inv_shipment_items where shipment_id = p_id;
    v_given := coalesce(jsonb_array_length(p -> 'items'), 0);
    if v_given <> v_expected then
      raise exception 'Record the good and damaged count for every item, or tick "all in good condition".';
    end if;
    for v_item in select * from jsonb_array_elements(p -> 'items') loop
      select * into v_row from public.inv_shipment_items
       where id = (v_item ->> 'item_id')::uuid and shipment_id = p_id;
      if not found then raise exception 'An item in the list does not belong to this shipment.'; end if;
      v_good := coalesce((v_item ->> 'qty_good')::int, 0);
      v_damaged := coalesce((v_item ->> 'qty_damaged')::int, 0);
      if v_good < 0 or v_damaged < 0 then raise exception 'Counts cannot be negative.'; end if;
      if v_good + v_damaged > v_row.qty_sent then
        raise exception 'Good plus damaged is more than what Lagos sent for one of the items.';
      end if;
      update public.inv_shipment_items
         set qty_good = v_good, qty_damaged = v_damaged, damage_notes = nullif(btrim(v_item ->> 'damage_notes'), '')
       where id = v_row.id;
    end loop;
  end if;

  -- "All good" is true only when every item arrived complete and undamaged.
  v_all_good := not exists (
    select 1 from public.inv_shipment_items
     where shipment_id = p_id and (qty_good is distinct from qty_sent or qty_damaged > 0)
  );

  update public.inv_shipments
     set status = 'received',
         arrived_at = v_arrived,
         offload_started_at = v_start,
         offload_completed_at = v_end,
         all_good = v_all_good,
         aba_notes = nullif(btrim(p ->> 'notes'), ''),
         received_by = auth.uid(),
         received_at = now()
   where id = p_id;
end;
$$;

-- ---------- Aba records a sale ----------------------------------------------------------
-- p = { customer_id?, customer_name, customer_phone?, save_customer?, sold_at?, payment_method,
--       payment_reference?, amount_paid?, vehicle_plate?, collected_on_foot, collector_name?,
--       collector_phone?, goods_condition_ok, goods_notes?,
--       items: [ { product_id, qty, unit_price? } ] }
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
    insert into public.inv_customers (name, phone, created_by) values (v_name, v_phone, auth.uid()) returning id into v_customer;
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

-- ---------- Admin cancels a sale (stock goes back automatically) --------------------------
create or replace function public.inv_void_sale(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.inv_role()) <> 'admin' then
    raise exception 'Only an admin can cancel a sale.' using errcode = '42501';
  end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Give a reason for cancelling the sale.'; end if;
  update public.inv_sales
     set status = 'void', void_reason = btrim(p_reason), voided_by = auth.uid(), voided_at = now()
   where id = p_id and status = 'completed';
  if not found then raise exception 'Sale not found or already cancelled.'; end if;
end;
$$;

-- ---------- Manual stock correction (stock-take, write-off, breakage in store) ------------
create or replace function public.inv_adjust_stock(p_product uuid, p_change int, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on_hand int;
begin
  if (select public.inv_role()) not in ('admin', 'aba_staff') then
    raise exception 'Only Aba staff or an admin can adjust stock.' using errcode = '42501';
  end if;
  if p_change = 0 then raise exception 'The change cannot be zero.'; end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Give a reason for the correction.'; end if;

  perform 1 from public.inv_products where id = p_product for update;
  if not found then raise exception 'Product not found.'; end if;
  select on_hand into v_on_hand from public.inv_stock where product_id = p_product;
  if coalesce(v_on_hand, 0) + p_change < 0 then
    raise exception 'That would take stock below zero (% in stock).', coalesce(v_on_hand, 0);
  end if;

  insert into public.inv_stock_adjustments (product_id, qty_change, reason, created_by)
  values (p_product, p_change, btrim(p_reason), auth.uid());
end;
$$;

-- Only signed-in people may call these; each one checks the role itself as well.
revoke all on function public.inv_create_shipment(jsonb) from public, anon;
revoke all on function public.inv_mark_arrived(uuid, timestamptz) from public, anon;
revoke all on function public.inv_receive_shipment(uuid, jsonb) from public, anon;
revoke all on function public.inv_create_sale(jsonb) from public, anon;
revoke all on function public.inv_void_sale(uuid, text) from public, anon;
revoke all on function public.inv_adjust_stock(uuid, int, text) from public, anon;
grant execute on function public.inv_create_shipment(jsonb) to authenticated;
grant execute on function public.inv_mark_arrived(uuid, timestamptz) to authenticated;
grant execute on function public.inv_receive_shipment(uuid, jsonb) to authenticated;
grant execute on function public.inv_create_sale(jsonb) to authenticated;
grant execute on function public.inv_void_sale(uuid, text) to authenticated;
grant execute on function public.inv_adjust_stock(uuid, int, text) to authenticated;
