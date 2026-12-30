-- Older notebook clients do not know about the planner. Preserve its metadata
-- on updates that omit the field. Modern clients send an explicit object.
create function public.thies_keep_move_planner() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(old.payload#>'{notebook,movePlanner}') = 'object'
    and new.payload#>'{notebook,movePlanner}' is null then
   new.payload := jsonb_set(new.payload,'{notebook,movePlanner}',old.payload#>'{notebook,movePlanner}');
 end if;
 return new;
end $$;
revoke execute on function public.thies_keep_move_planner() from public, anon, authenticated;
create trigger thies_keep_move_planner before update of payload on public.road_to_thies_plans
for each row execute function public.thies_keep_move_planner();
