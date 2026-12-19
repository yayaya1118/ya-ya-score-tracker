-- Ya-ya score tracker.
-- Create the administrator in Supabase Auth first, then replace every
-- Replaced with the administrator Auth user UUID 8ed9d52d-0fde-4772-b24b-fc3a01bc48dc.
-- This creates the documented table only when absent and never deletes rows.

begin;

create table if not exists public.tracker_state (
  id text primary key,
  target integer not null check (target > 0),
  rate integer not null check (rate > 0),
  entries jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracker_state'
      and column_name = 'id'
      and data_type = 'text'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracker_state'
      and column_name = 'target'
      and data_type = 'integer'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracker_state'
      and column_name = 'rate'
      and data_type = 'integer'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracker_state'
      and column_name = 'entries'
      and data_type = 'jsonb'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracker_state'
      and column_name = 'updated_at'
      and data_type = 'timestamp with time zone'
  ) then
    raise exception 'public.tracker_state has an unexpected schema; no policies or grants were changed';
  end if;
end
$$;

alter table public.tracker_state enable row level security;

revoke all on table public.tracker_state from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.tracker_state to anon, authenticated;
grant insert, update, delete on table public.tracker_state to authenticated;

-- Remove old policies on this tracker table so permissive policies cannot
-- accidentally leave anonymous writes enabled. This does not remove data.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'tracker_state'
  loop
    execute format(
      'drop policy %I on public.tracker_state',
      existing_policy.policyname
    );
  end loop;
end
$$;

create policy tracker_state_public_read
  on public.tracker_state
  for select
  to anon, authenticated
  using (true);

create policy tracker_state_admin_insert
  on public.tracker_state
  for insert
  to authenticated
  with check (auth.uid() = '8ed9d52d-0fde-4772-b24b-fc3a01bc48dc'::uuid);

create policy tracker_state_admin_update
  on public.tracker_state
  for update
  to authenticated
  using (auth.uid() = '8ed9d52d-0fde-4772-b24b-fc3a01bc48dc'::uuid)
  with check (auth.uid() = '8ed9d52d-0fde-4772-b24b-fc3a01bc48dc'::uuid);

create policy tracker_state_admin_delete
  on public.tracker_state
  for delete
  to authenticated
  using (auth.uid() = '8ed9d52d-0fde-4772-b24b-fc3a01bc48dc'::uuid);

commit;
