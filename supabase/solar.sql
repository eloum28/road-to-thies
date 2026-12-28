-- Apply after workspace.sql and account_pin.sql. Only the owner with an
-- unlocked TM Home session can read this admin-maintained private release.
-- The standalone planner's existing plan row and sign-in remain compatible.
create policy tm_solar_release on public.thies_workspace_data
 as restrictive for all to authenticated
 using (app_id <> 'solar-bundle-v1' or (select tm_pin_private.allowed()))
 with check (app_id <> 'solar-bundle-v1');
create policy tm_solar_immutable on public.thies_workspace_data
 as restrictive for update to authenticated
 using (app_id <> 'solar-bundle-v1');
