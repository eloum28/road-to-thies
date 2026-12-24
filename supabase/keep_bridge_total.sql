create function public.thies_keep_bridge_total() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(old.payload#>'{plan,bridgeTotal}')='number' and not ((new.payload->'plan') ? 'bridgeTotal') then
   new.payload := jsonb_set(new.payload,'{plan,bridgeTotal}',old.payload#>'{plan,bridgeTotal}');
 end if;
 return new;
end $$;
revoke execute on function public.thies_keep_bridge_total() from public, anon, authenticated;
create trigger thies_keep_bridge_total before update on public.road_to_thies_plans for each row execute function public.thies_keep_bridge_total();
