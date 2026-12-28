-- Older clients send only the original calendar. An explicit [] clears later events.
create or replace function public.thies_keep_later_calendar() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(old.payload#>'{notebook,calendarLater}') = 'array'
    and new.payload#>'{notebook,calendarLater}' is null then
   new.payload := jsonb_set(new.payload, '{notebook,calendarLater}', old.payload#>'{notebook,calendarLater}');
 end if;
 return new;
end $$;
revoke execute on function public.thies_keep_later_calendar() from public, anon, authenticated;
create or replace trigger thies_keep_later_calendar before update of payload on public.road_to_thies_plans
for each row execute function public.thies_keep_later_calendar();
