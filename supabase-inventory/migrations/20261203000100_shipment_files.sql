-- =====================================================================================
-- Africell Aba INVENTORY: waybill photos on shipments.
-- Lets Lagos or Aba attach the signed paper waybill (photo or PDF) to a shipment, so both
-- branches can see it. Files go in the existing private "inv-receipts" bucket under shipments/.
-- Safe to run more than once.
-- =====================================================================================

-- !! RUN THIS ONLY IN THE INVENTORY PROJECT. !!
do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

create table if not exists public.inv_shipment_files (
  id            uuid primary key default gen_random_uuid(),
  shipment_id   uuid not null references public.inv_shipments (id) on delete cascade,
  storage_path  text not null,
  file_name     text,
  content_type  text,
  uploaded_by   uuid references public.inv_profiles (id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists inv_shipment_files_shipment_idx on public.inv_shipment_files (shipment_id);

alter table public.inv_shipment_files enable row level security;

drop policy if exists inv_shipment_files_read on public.inv_shipment_files;
create policy inv_shipment_files_read on public.inv_shipment_files for select to authenticated
  using ((select public.inv_is_member()));
drop policy if exists inv_shipment_files_insert on public.inv_shipment_files;
create policy inv_shipment_files_insert on public.inv_shipment_files for insert to authenticated
  with check ((select public.inv_role()) in ('admin', 'aba_staff', 'lagos'));

grant select, insert on public.inv_shipment_files to authenticated;
revoke all on public.inv_shipment_files from anon;

-- Every upload is recorded in the audit log, like the other tables.
drop trigger if exists inv_shipment_files_audit on public.inv_shipment_files;
create trigger inv_shipment_files_audit after insert or update or delete on public.inv_shipment_files
  for each row execute function public.inv_audit();

-- Lagos may upload too, but only into the shipments/ folder of the bucket.
drop policy if exists inv_shipment_waybills_upload on storage.objects;
create policy inv_shipment_waybills_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'inv-receipts'
    and (storage.foldername(name))[1] = 'shipments'
    and (select public.inv_role()) in ('admin', 'aba_staff', 'lagos')
  );

-- Allow bigger phone photos (10 MB) for scanned waybills.
update storage.buckets set file_size_limit = 10485760 where id = 'inv-receipts';
