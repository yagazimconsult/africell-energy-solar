-- =====================================================================================
-- Africell Aba INVENTORY: app settings (currently the Lagos WhatsApp contact for sale notices).
-- Members can read the settings; only an administrator can change them.
-- Run in the INVENTORY project's SQL Editor. Safe to run more than once.
-- =====================================================================================

do $$
begin
  if to_regclass('public.site_settings') is not null or to_regclass('public.enquiries') is not null then
    raise exception 'STOP: this is the website database, not the inventory database. Nothing was changed.';
  end if;
end $$;

create table if not exists public.inv_settings (
  key         text primary key,
  value       text,
  updated_by  uuid references public.inv_profiles (id) default auth.uid(),
  updated_at  timestamptz not null default now()
);

alter table public.inv_settings enable row level security;

drop policy if exists inv_settings_read on public.inv_settings;
create policy inv_settings_read on public.inv_settings for select to authenticated using ((select public.inv_is_member()));
drop policy if exists inv_settings_admin_insert on public.inv_settings;
create policy inv_settings_admin_insert on public.inv_settings for insert to authenticated with check ((select public.inv_role()) = 'admin');
drop policy if exists inv_settings_admin_update on public.inv_settings;
create policy inv_settings_admin_update on public.inv_settings for update to authenticated
  using ((select public.inv_role()) = 'admin') with check ((select public.inv_role()) = 'admin');

revoke all on public.inv_settings from anon;
grant select, insert, update on public.inv_settings to authenticated;

drop trigger if exists inv_settings_audit on public.inv_settings;
create trigger inv_settings_audit after insert or update or delete on public.inv_settings
  for each row execute function public.inv_audit();

insert into public.inv_settings (key, value) values
  ('lagos_whatsapp_name', 'Mr Mark'),
  ('lagos_whatsapp_phone', '+2348128403570')
on conflict (key) do nothing;

select key, value from public.inv_settings order by key;
