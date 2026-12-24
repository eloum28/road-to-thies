create function public.thies_keep_debt_comparison() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(new.payload#>'{plan,debts}')='array' and jsonb_array_length(new.payload#>'{plan,debts}')>0 then
  new.payload := jsonb_set(new.payload,'{plan,debts}',(
   select jsonb_agg(coalesce((select jsonb_strip_nulls(jsonb_build_object('originalBalance',p->'originalBalance','paidDown',p->'paidDown'))
    from jsonb_array_elements(old.payload#>'{plan,debts}') p where p->>'roadId'=d->>'roadId' and p->>'name'=d->>'name' limit 1),'{}'::jsonb) || d order by ord)
   from jsonb_array_elements(new.payload#>'{plan,debts}') with ordinality as items(d,ord)
  ));
 end if;
 return new;
end $$;
revoke execute on function public.thies_keep_debt_comparison() from public, anon, authenticated;
create trigger thies_keep_debt_comparison before update on public.road_to_thies_plans for each row execute function public.thies_keep_debt_comparison();
