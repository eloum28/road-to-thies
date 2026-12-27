create table public.road_to_thies_budgets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload jsonb not null check (jsonb_typeof(payload) = 'object'),
 updated_at timestamptz not null default now()
);
alter table public.road_to_thies_budgets enable row level security;
revoke all on public.road_to_thies_budgets from public, anon, authenticated;
grant select, insert, update on public.road_to_thies_budgets to authenticated;
create policy own_budget on public.road_to_thies_budgets for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
