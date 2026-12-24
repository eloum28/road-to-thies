create function public.thies_guard_plan() returns trigger language plpgsql security invoker set search_path = '' as $$
declare blank constant jsonb := '{"asof":"2026-12","exit":"2027-07","spouse":"2027-08","move":"2027-08","end":"2028-07","extend":false,"ss":0,"ssDate":"2032-01","monthlyDraw":0,"monthlyDate":"2028-08","k":0,"goal":100000,"protect":0,"contrib":null,"annual":0,"cash":null,"saving":null,"reserve":null,"reserveGoal":0,"rsu":0,"rsuNet":0,"rsuMonth":"2027-03","bonus":0,"bonusMonth":"2027-03","rent":0,"extra":null,"usIncome":0,"snIncome":0,"rate":540,"draw":0,"drawMonth":"2028-07","ageMonth":"2028-07","tax":20,"exempt":false,"weekly":0,"weeks":0,"uiTax":20,"lag":1,"projects":[],"debts":[],"itineraryVersion":2}'::jsonb;
begin
 if new.revision <> old.revision + 1 then raise exception 'Refresh the plan before saving'; end if;
 if jsonb_typeof(new.payload->'plan') is distinct from 'object' or jsonb_typeof(new.payload#>'{notebook,topics}') is distinct from 'array' then raise exception 'Incomplete plan'; end if;

 if ((new.payload->'plan') - 'extend' - 'itineraryVersion') <@ (blank - 'extend' - 'itineraryVersion')
 and not (((old.payload->'plan') - 'extend' - 'itineraryVersion') <@ (blank - 'extend' - 'itineraryVersion')) then
 raise exception 'Blank plan blocked. Reload the saved plan before syncing.';
 end if;
 return new;
end $$;
revoke execute on function public.thies_guard_plan() from public, anon, authenticated;
create trigger thies_guard_plan before update on public.road_to_thies_plans for each row execute function public.thies_guard_plan();
