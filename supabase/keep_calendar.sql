-- Older open tabs submit only notebook.topics. An explicit [] still clears the calendar.
create function public.thies_keep_calendar() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(old.payload#>'{notebook,calendar}') = 'array'
    and (new.payload#>'{notebook,calendar}') is null then
   new.payload := jsonb_set(new.payload, '{notebook,calendar}', old.payload#>'{notebook,calendar}');
 end if;
 return new;
end $$;
revoke execute on function public.thies_keep_calendar() from public, anon, authenticated;
create trigger thies_keep_calendar before update of payload on public.road_to_thies_plans
for each row execute function public.thies_keep_calendar();
