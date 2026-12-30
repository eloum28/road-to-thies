-- Apply after workspace.sql and account_pin.sql. Keep the owner check
-- from own_app_records and require the same PIN session as Notebook.
create policy tm_budget_release on public.thies_workspace_data
 as restrictive for all to authenticated
 using (app_id <> 'tm-budget-v1' or (select tm_pin_private.allowed()))
 with check (app_id <> 'tm-budget-v1');
create policy tm_budget_immutable on public.thies_workspace_data
 as restrictive for update to authenticated
 using (app_id <> 'tm-budget-v1');
create policy tm_budget_journal_pin on public.thies_workspace_data
 as restrictive for all to authenticated
 using (app_id <> 'tm-budget-journal' or (select tm_pin_private.allowed()))
 with check (app_id <> 'tm-budget-journal' or (select tm_pin_private.allowed()));
