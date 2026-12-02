-- Dedicated EZTakeoff project. Staff and project assignments are provisioned by administrators.
create schema ez_private;
revoke all on schema ez_private from public;
grant usage on schema ez_private to authenticated;

create table ez_private.staff (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.ez_projects (
  id uuid primary key,
  owner_id uuid not null references auth.users,
  current_revision integer not null check (current_revision >= 1),
  design_json jsonb not null,
  updated_at timestamptz not null default now()
);
create table ez_private.project_members (
  project_id uuid references public.ez_projects on delete cascade,
  user_id uuid references ez_private.staff on delete cascade,
  primary key (project_id, user_id)
);
create table public.ez_project_revisions (
  project_id uuid references public.ez_projects on delete cascade,
  revision integer not null,
  author_id uuid not null references auth.users,
  saved_at timestamptz not null default now(),
  design_json jsonb not null,
  primary key (project_id, revision)
);
alter table ez_private.staff enable row level security;
alter table ez_private.project_members enable row level security;
alter table public.ez_projects enable row level security;
alter table public.ez_project_revisions enable row level security;
revoke all on ez_private.staff, ez_private.project_members, public.ez_projects,
  public.ez_project_revisions from public, anon, authenticated;
grant select on public.ez_projects, public.ez_project_revisions to authenticated;

create function ez_private.can_access(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from ez_private.staff s join public.ez_projects p on p.id = p_id
    where s.user_id = (select auth.uid()) and
      (p.owner_id = s.user_id or exists (select from ez_private.project_members m
        where m.project_id = p.id and m.user_id = s.user_id))
  )
$$;
revoke all on function ez_private.can_access(uuid) from public, anon;
grant execute on function ez_private.can_access(uuid) to authenticated;
create policy staff_read_projects on public.ez_projects for select to authenticated
  using (ez_private.can_access(id));
create policy staff_read_revisions on public.ez_project_revisions for select to authenticated
  using (ez_private.can_access(project_id));

create function ez_private.save_project(p_id uuid, p_expected integer, p_design jsonb)
returns public.ez_projects language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved public.ez_projects;
begin
  if not exists (select from ez_private.staff where user_id = actor) then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_id is null or p_expected is null or p_expected < 0
    or (p_design ->> 'id') is distinct from p_id::text
    or (p_design -> 'schemaVersion') is distinct from '1'::jsonb
    or jsonb_typeof(p_design -> 'values') is distinct from 'object'
    or octet_length(p_design::text) > 2097152 then raise exception 'Invalid design'; end if;
  p_design := p_design || '{"photoPresent":false,"estimatingResponse":null}'::jsonb;
  if p_expected = 0 then
    insert into public.ez_projects(id, owner_id, current_revision, design_json)
      values (p_id, actor, 1, p_design) on conflict do nothing returning * into saved;
  else
    update public.ez_projects set current_revision=current_revision+1, design_json=p_design,
      updated_at=now() where id=p_id and current_revision=p_expected and ez_private.can_access(p_id)
      returning * into saved;
  end if;
  if saved.id is null then raise exception 'Revision unavailable. Reload the saved design.'; end if;
  insert into public.ez_project_revisions(project_id,revision,author_id,design_json)
    values(saved.id,saved.current_revision,actor,saved.design_json);
  return saved;
end $$;
create function public.ez_save_project(p_id uuid, p_expected integer, p_design jsonb)
returns public.ez_projects language sql security invoker set search_path = '' as $$
  select * from ez_private.save_project(p_id,p_expected,p_design)
$$;
revoke all on function ez_private.save_project(uuid,integer,jsonb),
  public.ez_save_project(uuid,integer,jsonb) from public,anon;
grant execute on function ez_private.save_project(uuid,integer,jsonb),
  public.ez_save_project(uuid,integer,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ez-property-photos','ez-property-photos',false,10485760,array['image/jpeg','image/png','image/webp']);
create function ez_private.can_access_photo(object_name text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select case when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/house-photo$'
    then ez_private.can_access(split_part(object_name,'/',1)::uuid) else false end
$$;
revoke all on function ez_private.can_access_photo(text) from public,anon;
grant execute on function ez_private.can_access_photo(text) to authenticated;
create policy ez_photo_read on storage.objects for select to authenticated
  using (bucket_id='ez-property-photos' and ez_private.can_access_photo(name));
create policy ez_photo_add on storage.objects for insert to authenticated
  with check (bucket_id='ez-property-photos' and ez_private.can_access_photo(name));
create policy ez_photo_replace on storage.objects for update to authenticated
  using (bucket_id='ez-property-photos' and ez_private.can_access_photo(name))
  with check (bucket_id='ez-property-photos' and ez_private.can_access_photo(name));
