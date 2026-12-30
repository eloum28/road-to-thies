-- One optional binding, provisioned by the operator after confirming ownership.
-- Existing private reader access remains independent of TM Home authentication.
alter table public.nour_reading_state
  add column notebook_user_id uuid unique references auth.users(id) on delete set null;

-- A reader server can continue to create standalone records without linking accounts.
create policy nour_unlinked_inserts on public.nour_reading_state
  as restrictive for insert to anon with check (notebook_user_id is null);
grant select(notebook_user_id,revision,reading), update(revision,reading)
  on public.nour_reading_state to authenticated;

create policy nour_notebook_select on public.nour_reading_state
  for select to authenticated
  using (notebook_user_id=(select auth.uid()) and (select tm_pin_private.allowed()));
create policy nour_notebook_update on public.nour_reading_state
  for update to authenticated
  using (notebook_user_id=(select auth.uid()) and (select tm_pin_private.allowed()))
  with check (notebook_user_id=(select auth.uid()) and (select tm_pin_private.allowed()));

-- The book contains no personal reading data. Like the calculator bundle,
-- its chunks are immutable to web clients and gated by the workspace PIN.
create policy nour_book_unlock on public.thies_workspace_data
  as restrictive for select to authenticated
  using (app_id not like 'nour-book-%' or (select tm_pin_private.allowed()));
create policy nour_book_no_insert on public.thies_workspace_data
  as restrictive for insert to authenticated
  with check (app_id not like 'nour-book-%');
create policy nour_book_no_update on public.thies_workspace_data
  as restrictive for update to authenticated
  using (app_id not like 'nour-book-%') with check (app_id not like 'nour-book-%');
notify pgrst, 'reload schema';
