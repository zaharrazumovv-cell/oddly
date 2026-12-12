-- Preserve the former Wishwell data while removing its tables from the exposed public schema.
-- This migration is intentionally reversible: no rows are deleted.
create schema if not exists wishwell_legacy;
revoke all on schema wishwell_legacy from public, anon, authenticated;
grant usage on schema wishwell_legacy to service_role;

do $$
declare table_name text;
begin
 foreach table_name in array array['needs','need_updates','audit_logs','profiles'] loop
  if exists(
   select 1 from information_schema.tables
   where table_schema='public' and information_schema.tables.table_name=table_name and table_type='BASE TABLE'
  ) then
   execute format('alter table public.%I set schema wishwell_legacy',table_name);
   execute format('alter table wishwell_legacy.%I enable row level security',table_name);
   execute format('revoke all on table wishwell_legacy.%I from public, anon, authenticated',table_name);
   execute format('grant all on table wishwell_legacy.%I to service_role',table_name);
  end if;
 end loop;
end $$;

comment on schema wishwell_legacy is 'Archived Wishwell tables retained during the ODDLY database cutover; not exposed through the public Data API.';
