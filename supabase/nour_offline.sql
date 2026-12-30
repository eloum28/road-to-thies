-- Apply after account_pin.sql and nour_notebook.sql (Postgres 14+).
-- The browser generates 32 random bytes and sends only the SHA-256 of
-- their lower-case hexadecimal string during enrollment. No bearer tokens
-- or TM Home credentials are stored here. Send tokens in POST bodies only.
create table tm_pin_private.nour_devices (
  token_hash bytea primary key check (octet_length(token_hash) = 32),
  -- Unlinking an account, even temporarily, permanently disables its devices.
  -- Deleting the auth user unlinks it via the FK on nour_reading_state.
  owner_id uuid references public.nour_reading_state(notebook_user_id)
    on update set null on delete cascade
);
create index nour_devices_owner on tm_pin_private.nour_devices(owner_id);
alter table tm_pin_private.nour_devices enable row level security;
revoke all on tm_pin_private.nour_devices from public, anon, authenticated;

create function tm_pin_private.nour_manage(p_hash text, p_revoke boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
  if uid is null or sid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     or not exists (select 1 from auth.sessions where id=sid and user_id=uid)
  then raise insufficient_privilege using message='Sign in to TM Home.'; end if;

  -- Serialize enrollment and revocation with this user's PIN changes.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,739421));
  if tm_pin_private.allowed() is not true
     or not exists (select 1 from public.nour_reading_state where notebook_user_id=uid)
  then raise insufficient_privilege using message='Unlock TM Home to manage Nour.'; end if;
  if p_revoke then
    delete from tm_pin_private.nour_devices where owner_id=uid;
    return true;
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message='Invalid device digest.';
  end if;
  insert into tm_pin_private.nour_devices(token_hash,owner_id)
    values(decode(p_hash,'hex'),uid) on conflict(token_hash) do nothing;
  if not exists (select 1 from tm_pin_private.nour_devices
                 where token_hash=decode(p_hash,'hex') and owner_id=uid)
  then raise insufficient_privilege using message='Enroll a new device.'; end if;
  return true;
end $$;

create function tm_pin_private.nour_remove(p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_token ~ '^[0-9a-f]{64}$' then
    delete from tm_pin_private.nour_devices
      where token_hash=sha256(convert_to(p_token,'UTF8'));
  end if;
  return true;
end $$;

create function tm_pin_private.nour_sync(p_token text, p_reading jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  counts constant integer[] := array[
    7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,
    112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,
    89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,
    12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,
    30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6
  ];
  latest constant bigint := floor(extract(epoch from statement_timestamp())*1000)+86400000;
  digest bytea;
  uid uuid;
  stored jsonb;
  merged jsonb;
  history jsonb;
  marks jsonb;
  k text;
  v jsonb;
  s integer;
  a integer;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise insufficient_privilege using message='Reconnect Nour from Notebook.';
  end if;
  digest := sha256(convert_to(p_token,'UTF8'));
  -- Serialize against other devices and both existing revision-checked writers.
  -- The device is never allowed to supply or receive an account or reader ID.
  select r.notebook_user_id,r.reading into uid,stored
    from public.nour_reading_state r join tm_pin_private.nour_devices d
      on d.owner_id=r.notebook_user_id
    where d.token_hash=digest for update of r;
  perform 1 from tm_pin_private.nour_devices
    where token_hash=digest and owner_id=uid for share;
  if not found then
    raise insufficient_privilege using message='Reconnect Nour from Notebook.';
  end if;

  if jsonb_typeof(p_reading) is distinct from 'object'
     or jsonb_typeof(p_reading->'h') is distinct from 'object'
     or jsonb_typeof(p_reading->'b') is distinct from 'object'
     or octet_length(p_reading::text)>524288 then
    raise invalid_parameter_value using message='Invalid reading record.';
  end if;
  if (p_reading-'h'-'b') <> '{}'::jsonb then
    raise invalid_parameter_value using message='Unexpected reading fields.';
  end if;
  if stored=p_reading then return stored; end if;
  if jsonb_typeof(stored->'h') is distinct from 'object'
     or jsonb_typeof(stored->'b') is distinct from 'object'
     or (stored-'h'-'b') <> '{}'::jsonb then
    raise invalid_parameter_value using message='Unrecognized saved reading record.';
  end if;

  for k,v in select * from jsonb_each(p_reading->'h') loop
    if k !~ '^[1-9][0-9]{0,2}$' or jsonb_typeof(v)<>'array'
       or jsonb_typeof(v->0) is distinct from 'number'
       or jsonb_typeof(v->1) is distinct from 'number'
       or v->2 is not null or v->>0 !~ '^[1-9][0-9]{0,2}$'
       or v->>1 !~ '^[1-9][0-9]{0,15}$' then
      raise invalid_parameter_value using message='Invalid reading position.';
    end if;
    s := k::integer;
    if s>114 or (v->>0)::integer>counts[s] or (v->>1)::bigint>latest then
      raise invalid_parameter_value using message='Reading position out of range.';
    end if;
  end loop;
  for k,v in select * from jsonb_each(p_reading->'b') loop
    if k !~ '^[1-9][0-9]{0,2}:[1-9][0-9]{0,2}$' or jsonb_typeof(v)<>'number'
       or v::text !~ '^-?[1-9][0-9]{0,15}$' then
      raise invalid_parameter_value using message='Invalid bookmark.';
    end if;
    s := split_part(k,':',1)::integer;
    a := split_part(k,':',2)::integer;
    if s>114 or a>counts[s] or abs(v::text::bigint)>latest then
      raise invalid_parameter_value using message='Bookmark out of range.';
    end if;
  end loop;

  -- jsonb_object_agg keeps the last value of each key. On equal timestamps
  -- the larger verse number or the bookmark removal wins, as in nour-sync.js.
  select coalesce(jsonb_object_agg(key,value order by (value->>1)::bigint,
    (value->>0)::integer),'{}'::jsonb) into history
    from (select * from jsonb_each(stored->'h')
          union all select * from jsonb_each(p_reading->'h')) h;
  select coalesce(jsonb_object_agg(key,value::bigint order by abs(value::bigint),
    value::bigint desc),'{}'::jsonb) into marks
    from (select * from jsonb_each_text(stored->'b')
          union all select * from jsonb_each_text(p_reading->'b')) b;
  merged := jsonb_build_object('h',history,'b',marks);
  if merged<>stored then
    update public.nour_reading_state set reading=merged,revision=revision+1
      where notebook_user_id=uid;
  end if;
  return merged;
end $$;

-- Pre-bound SQL bodies let the invoker call exactly these functions without
-- granting anon USAGE on the PIN schema or any access to its tables.
create function public.nour_device_enroll(p_hash text)
returns boolean language sql volatile security invoker set search_path = ''
return tm_pin_private.nour_manage(p_hash,false);

create function public.nour_device_revoke_all()
returns boolean language sql volatile security invoker set search_path = ''
return tm_pin_private.nour_manage(null,true);

create function public.nour_device_sync(p_token text,p_reading jsonb)
returns jsonb language sql volatile security invoker set search_path = ''
return tm_pin_private.nour_sync(p_token,p_reading);

create function public.nour_device_remove(p_token text)
returns boolean language sql volatile security invoker set search_path = ''
return tm_pin_private.nour_remove(p_token);

revoke all on function tm_pin_private.nour_manage(text,boolean),
  tm_pin_private.nour_sync(text,jsonb), tm_pin_private.nour_remove(text),
  public.nour_device_enroll(text), public.nour_device_revoke_all(),
  public.nour_device_sync(text,jsonb), public.nour_device_remove(text)
  from public,anon,authenticated;
grant execute on function tm_pin_private.nour_manage(text,boolean),
  public.nour_device_enroll(text), public.nour_device_revoke_all() to authenticated;
grant execute on function tm_pin_private.nour_sync(text,jsonb), tm_pin_private.nour_remove(text),
  public.nour_device_sync(text,jsonb), public.nour_device_remove(text) to anon;
notify pgrst, 'reload schema';
