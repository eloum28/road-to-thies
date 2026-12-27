create table public.thies_workspace_data (
 user_id uuid not null references auth.users(id) on delete cascade,
 app_id text not null check (app_id ~ '^[a-z0-9-]{1,50}$'),
 revision bigint not null check (revision > 0),
 payload jsonb not null check (jsonb_typeof(payload) = 'object'),
 updated_at timestamptz not null default now(),
 primary key (user_id,app_id)
);
alter table public.thies_workspace_data enable row level security;
revoke all on public.thies_workspace_data from public, anon, authenticated;
grant select, insert, update on public.thies_workspace_data to authenticated;
create policy own_app_records on public.thies_workspace_data for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
