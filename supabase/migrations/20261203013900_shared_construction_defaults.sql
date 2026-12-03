-- Company-wide construction preferences on the dedicated EZTakeoff database.
create table ez_private.defaults_editors (
  user_id uuid primary key references ez_private.staff(user_id) on delete cascade
);
-- A reservation is consumed once by the confirmed recipient of an admin invitation.
-- Bind subsequent authorization to the immutable Auth ID.
create table ez_private.pending_defaults_admins (
  email text primary key check (email=lower(trim(email)) and email<>'')
);
alter table ez_private.pending_defaults_admins enable row level security;
revoke all on ez_private.pending_defaults_admins from public,anon,authenticated;
create table ez_private.company_defaults (
  singleton boolean primary key default true check(singleton),
  revision integer not null default 0,
  preferences jsonb not null default '{}'::jsonb
);
insert into ez_private.company_defaults(singleton) values(true);
alter table ez_private.defaults_editors enable row level security;
alter table ez_private.company_defaults enable row level security;
revoke all on ez_private.defaults_editors,ez_private.company_defaults from public,anon,authenticated;
create function ez_private.construction_defaults(p_expected integer,p_preferences jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  editable boolean;
  saved ez_private.company_defaults;
begin
  if exists(select from ez_private.pending_defaults_admins) then
    delete from ez_private.pending_defaults_admins pending using auth.users account
      where account.id=actor and account.email_confirmed_at is not null
        and account.invited_at is not null and lower(account.email)=pending.email;
    if found then
      insert into ez_private.staff(user_id) values(actor) on conflict do nothing;
      insert into ez_private.defaults_editors(user_id) values(actor) on conflict do nothing;
    end if;
  end if;
  if not exists(select from ez_private.staff where user_id=actor) then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  select exists(select from ez_private.defaults_editors where user_id=actor) into editable;
  if p_preferences is null then
    select * into saved from ez_private.company_defaults where singleton;
  else
    if not editable then raise exception 'Settings editor required' using errcode='42501'; end if;
    if jsonb_typeof(p_preferences)<>'object' or octet_length(p_preferences::text)>4096 then
      raise exception 'Invalid construction preferences';
    end if;
    if exists(select from jsonb_each(p_preferences) e where
      e.key not in ('joistSizeChoice','beamSizeChoice','postSizeChoice','frameFastenerChoice','connectorFastenerChoice',
        'woodPostSize','woodPostBearing','woodBeamSize','woodRafterSize','woodRafterSpacing','footingDiameterIn',
        'footingDepthIn','beamCantilever','woodBeamPlies','woodSawKerfIn','woodStockTrimIn','woodStock2x6',
        'woodStock2x8','woodStock2x10','woodStock2x12','woodStock6x6','woodStock8x8')
      or jsonb_typeof(e.value) not in ('number','string')) then raise exception 'Unknown or invalid preference'; end if;
    update ez_private.company_defaults set revision=revision+1, preferences=p_preferences
      where singleton and revision=p_expected returning * into saved;
    if not found then raise exception 'Company defaults changed. Reopen settings before saving.' using errcode='40001'; end if;
  end if;
  return jsonb_build_object('revision',saved.revision,'preferences',saved.preferences,'editable',editable);
end $$;
create function public.ez_construction_defaults(p_expected integer default null,p_preferences jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select ez_private.construction_defaults(p_expected,p_preferences)
$$;
revoke all on function ez_private.construction_defaults(integer,jsonb),public.ez_construction_defaults(integer,jsonb) from public,anon;
grant execute on function ez_private.construction_defaults(integer,jsonb),public.ez_construction_defaults(integer,jsonb) to authenticated;
