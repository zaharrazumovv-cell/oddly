-- Preserve the former Wishwell data while removing its tables from the exposed public schema.
-- This migration is intentionally reversible: no rows are deleted.
create schema if not exists wishwell_legacy;
revoke all on schema wishwell_legacy from public, anon, authenticated;
grant usage on schema wishwell_legacy to service_role;

do $$
declare v_table_name text;
begin
 foreach v_table_name in array array['needs','need_updates','audit_logs','profiles'] loop
  if exists(
   select 1 from information_schema.tables
   where table_schema='public' and information_schema.tables.table_name=v_table_name and table_type='BASE TABLE'
  ) then
   execute format('alter table public.%I set schema wishwell_legacy',v_table_name);
   execute format('alter table wishwell_legacy.%I enable row level security',v_table_name);
   execute format('revoke all on table wishwell_legacy.%I from public, anon, authenticated',v_table_name);
   execute format('grant all on table wishwell_legacy.%I to service_role',v_table_name);
  end if;
 end loop;
end $$;

comment on schema wishwell_legacy is 'Archived Wishwell tables retained during the ODDLY database cutover; not exposed through the public Data API.';
