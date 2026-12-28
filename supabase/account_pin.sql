-- Optional TM Home second step. Requires the existing account-owned sync tables
-- and pgcrypto in extensions. No changes to Auth, guest data or other apps.
create schema tm_pin_private;
revoke all on schema tm_pin_private from public, anon, authenticated;
grant usage on schema tm_pin_private to authenticated;

create table tm_pin_private.accounts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  verifier text,
  recovery_hash bytea,
  cache_key bytea not null default extensions.gen_random_bytes(32),
  idle_minutes smallint not null default 15 check (idle_minutes between 1 and 120),
  failures integer not null default 0,
  retry_at timestamptz,
  check ((verifier is null) = (recovery_hash is null))
);
create table tm_pin_private.unlocks (
  owner_id uuid not null references tm_pin_private.accounts(owner_id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  lease_hash bytea not null,
  expires_at timestamptz not null,
  primary key (owner_id,session_id,lease_hash)
);
create index tm_pin_session on tm_pin_private.unlocks(session_id);
alter table tm_pin_private.accounts enable row level security;
alter table tm_pin_private.unlocks enable row level security;
revoke all on all tables in schema tm_pin_private from public, anon, authenticated;

-- A second, restrictive condition. The existing owner checks still apply.
create function tm_pin_private.allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    not exists (select 1 from tm_pin_private.accounts
                where owner_id=auth.uid() and verifier is not null)
    or exists (select 1 from tm_pin_private.unlocks
               where owner_id=auth.uid() and session_id=(auth.jwt()->>'session_id')::uuid
                 and expires_at > statement_timestamp())
  )
$$;
revoke all on function tm_pin_private.allowed() from public, anon, authenticated;
grant execute on function tm_pin_private.allowed() to authenticated;

-- The short-lived server grant belongs to the signed-in Auth session. Only an
-- unlocked page has the in-memory lease required to renew that grant.
create function tm_pin_private.handle(
  p_owner uuid, p_action text, p_current text, p_new text, p_lease text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
  a tm_pin_private.accounts%rowtype;
  enabled boolean;
  valid boolean := false;
  lease text;
  recovery text;
  retry integer;
  minutes integer;
  elapsed_ms bigint;
  deadline timestamptz;
begin
  if uid is null or uid is distinct from p_owner or sid is null
     or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     or not exists (select 1 from auth.sessions where id=sid and user_id=uid)
  then raise insufficient_privilege using message='Sign in again to use TM Home.'; end if;
  if p_action is null or p_action not in ('status','renew','lock','enable','unlock','change','remove','recover','timeout')
     or length(p_current)>64 or length(p_new)>12 or length(p_lease)>64
  then return jsonb_build_object('error','invalid'); end if;

  -- Serialize first setup, changes, lock and failed attempts for this user.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 739421));
  select * into a from tm_pin_private.accounts where owner_id=uid for update;
  enabled := a.verifier is not null;
  if p_action in ('status','renew') then
    if not enabled then
      return jsonb_build_object('enabled',false,'idle_minutes',coalesce(a.idle_minutes,15),'cache',encode(a.cache_key,'hex'));
    end if;
    if p_action='renew' and p_lease is not null then
      -- On renewal p_new is the age of the last user action, in milliseconds.
      -- A background check must not restart the entire inactivity period.
      -- A missing value is supported for clients from before this setting.
      if p_new is not null and p_new !~ '^[0-9]{1,12}$' then
        return jsonb_build_object('error','invalid');
      end if;
      elapsed_ms := least(coalesce(p_new::bigint,0),7200000);
      deadline := clock_timestamp()+make_interval(mins=>a.idle_minutes)-elapsed_ms*interval '1 millisecond';
      update tm_pin_private.unlocks set expires_at=deadline
        where owner_id=uid and session_id=sid and expires_at>clock_timestamp()
          and lease_hash=extensions.digest(p_lease,'sha256');
      valid := found and deadline>clock_timestamp();
    end if;
    return jsonb_build_object('enabled',true,'unlocked',valid,'idle_minutes',a.idle_minutes);
  end if;
  if p_action='lock' then
    delete from tm_pin_private.unlocks where owner_id=uid and session_id=sid
      and (p_lease is null or lease_hash=extensions.digest(p_lease,'sha256'));
    return jsonb_build_object('enabled',enabled);
  end if;
  if (p_action='enable')=enabled then
    return jsonb_build_object('error','changed');
  end if;
  if p_action='timeout' then
    if p_new is null or p_new !~ '^[1-9][0-9]{0,2}$' then
      return jsonb_build_object('error','invalid');
    end if;
    minutes := p_new::integer;
    if minutes>120 then return jsonb_build_object('error','invalid'); end if;
    if not exists (select 1 from tm_pin_private.unlocks where owner_id=uid and session_id=sid
                   and lease_hash=extensions.digest(p_lease,'sha256') and expires_at>clock_timestamp()) then
      return jsonb_build_object('error','locked');
    end if;
  end if;
  if p_action in ('enable','change','recover') and
     (p_new is null or p_new !~ '^[0-9]{4,12}$') then
    return jsonb_build_object('error','invalid');
  end if;
  if enabled then
    if a.retry_at>clock_timestamp() then
      return jsonb_build_object('error','wait','seconds',ceil(extract(epoch from a.retry_at-clock_timestamp())));
    end if;
    if p_action='recover' then
      valid := p_current ~ '^[0-9a-f]{32}$' and extensions.digest(p_current,'sha256')=a.recovery_hash;
    elsif p_current ~ '^[0-9]{4,12}$' then
      valid := extensions.crypt(p_current,a.verifier)=a.verifier;
    end if;
    if valid is not true then
      -- Return a value instead of raising so the counter is committed.
      retry := case when a.failures<4 then 0 else 60*(1<<least(a.failures-4,6)) end;
      update tm_pin_private.accounts set failures=least(failures+1,11),
        retry_at=clock_timestamp()+make_interval(secs=>retry) where owner_id=uid;
      return jsonb_build_object('error',case when retry=0 then 'incorrect' else 'wait' end,'seconds',retry);
    end if;
    update tm_pin_private.accounts set failures=0,retry_at=null where owner_id=uid;
  end if;

  if p_action='timeout' then
    -- Require both the active tab and the current PIN. Keep the same PIN,
    -- recovery code, cache key and leases. Never reopen an expired device.
    update tm_pin_private.unlocks set expires_at=clock_timestamp()+make_interval(mins=>minutes)
      where owner_id=uid and session_id=sid and lease_hash=extensions.digest(p_lease,'sha256')
        and expires_at>clock_timestamp();
    if not found then return jsonb_build_object('error','locked'); end if;
    update tm_pin_private.unlocks set expires_at=expires_at+make_interval(mins=>minutes-a.idle_minutes)
      where owner_id=uid and expires_at>clock_timestamp()
        and (session_id<>sid or lease_hash<>extensions.digest(p_lease,'sha256'));
    update tm_pin_private.accounts set idle_minutes=minutes where owner_id=uid;
    return jsonb_build_object('enabled',true,'unlocked',true,'idle_minutes',minutes);
  end if;
  if p_action<>'unlock' then
    delete from tm_pin_private.unlocks where owner_id=uid;
    if p_action='remove' then
      -- Retain the cache key to keep encrypted pending edits recoverable.
      update tm_pin_private.accounts set verifier=null,recovery_hash=null where owner_id=uid;
      return jsonb_build_object('enabled',false,'idle_minutes',a.idle_minutes,'cache',encode(a.cache_key,'hex'));
    end if;
    recovery := encode(extensions.gen_random_bytes(16),'hex');
    insert into tm_pin_private.accounts(owner_id,verifier,recovery_hash)
      values(uid,extensions.crypt(p_new,extensions.gen_salt('bf',11)),extensions.digest(recovery,'sha256'))
      on conflict(owner_id) do update set verifier=excluded.verifier,recovery_hash=excluded.recovery_hash
      returning * into a;
  end if;
  lease := encode(extensions.gen_random_bytes(32),'hex');
  delete from tm_pin_private.unlocks where owner_id=uid and expires_at<=clock_timestamp();
  insert into tm_pin_private.unlocks(owner_id,session_id,lease_hash,expires_at)
    values(uid,sid,extensions.digest(lease,'sha256'),clock_timestamp()+make_interval(mins=>a.idle_minutes));
  return jsonb_build_object('enabled',true,'unlocked',true,'lease',lease,
    'cache',encode(a.cache_key,'hex'),'recovery',recovery,'idle_minutes',a.idle_minutes);
end $$;
revoke all on function tm_pin_private.handle(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function tm_pin_private.handle(uuid,text,text,text,text) to authenticated;

create function public.tm_home_pin(
  p_owner uuid, p_action text, p_current text default null, p_new text default null, p_lease text default null
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select tm_pin_private.handle(p_owner,p_action,p_current,p_new,p_lease)
$$;
revoke all on function public.tm_home_pin(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tm_home_pin(uuid,text,text,text,text) to authenticated;

create policy tm_pin_plan on public.road_to_thies_plans as restrictive for all to authenticated
  using ((select tm_pin_private.allowed())) with check ((select tm_pin_private.allowed()));
create policy tm_pin_budget on public.road_to_thies_budgets as restrictive for all to authenticated
  using ((select tm_pin_private.allowed())) with check ((select tm_pin_private.allowed()));
create policy tm_pin_links on public.thies_workspace_data as restrictive for all to authenticated
  using (app_id not in ('workspace','home-links') or (select tm_pin_private.allowed()))
  with check (app_id not in ('workspace','home-links') or (select tm_pin_private.allowed()));
