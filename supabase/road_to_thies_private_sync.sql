create table public.road_to_thies_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 10000000),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.road_to_thies_plans enable row level security;
revoke all on public.road_to_thies_plans from public, anon, authenticated;
grant select, insert, update on public.road_to_thies_plans to authenticated;
create policy road_to_thies_own_select on public.road_to_thies_plans for select to authenticated
 using ((select auth.uid()) = user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
create policy road_to_thies_own_insert on public.road_to_thies_plans for insert to authenticated
 with check ((select auth.uid()) = user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
create policy road_to_thies_own_update on public.road_to_thies_plans for update to authenticated
 using ((select auth.uid()) = user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false)
 with check ((select auth.uid()) = user_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
