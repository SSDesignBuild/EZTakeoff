-- DRAFT ONLY: no production execution. Requires isolated test + reviewed migration.
begin;
create schema if not exists sns_client_review_private;
revoke all on schema sns_client_review_private from public, anon, authenticated;
create table sns_client_review_private.links (
 id uuid primary key default gen_random_uuid(),
 design_id uuid not null references public.quote_designs(id) on delete cascade,
 quote_id uuid not null references public.quotes(id) on delete cascade,
 issued_estimate jsonb not null,
 owner_id uuid not null,
 revision integer not null check(revision>0),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 opened_at timestamptz,
 viewed_at timestamptz,
 submitted_at timestamptz,
 snapshot jsonb not null,
 options jsonb not null,
 editable boolean not null,
 proposal jsonb not null default '{}'::jsonb,
 proposal_version integer not null default 0 check(proposal_version between 0 and 100),
 check(expires_at>created_at and expires_at<=created_at+interval '30 days 5 seconds'),
 check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=1000000),
 check(jsonb_typeof(options)='object' and octet_length(options::text)<=32768),
 check(jsonb_typeof(proposal)='object' and octet_length(proposal::text)<=4096)
);
alter table sns_client_review_private.links enable row level security;
revoke all on sns_client_review_private.links from public, anon, authenticated;
create index sns_review_design_owner on sns_client_review_private.links(design_id,owner_id);
create index sns_review_quote_revision on sns_client_review_private.links(quote_id,design_id,revision);
create table sns_client_review_private.views (
 link_id uuid not null references sns_client_review_private.links(id) on delete cascade,
 visit_id uuid not null,
 viewed_at timestamptz not null default clock_timestamp(),
 primary key(link_id, visit_id)
);
alter table sns_client_review_private.views enable row level security;
revoke all on sns_client_review_private.views from public,anon,authenticated;
create table sns_client_review_private.proposals (
 link_id uuid not null references sns_client_review_private.links(id) on delete cascade,
 proposal_version integer not null,
 proposed_at timestamptz not null,
 patch jsonb not null,
 primary key(link_id,proposal_version)
);
alter table sns_client_review_private.proposals enable row level security;
revoke all on sns_client_review_private.proposals from public, anon, authenticated;
-- Private functions bypass table RLS only after exact owner / capability checks.
-- All names fully qualified, search_path pinned, no dynamic SQL.
create function sns_client_review_private.allowed_options(p jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
 select coalesce(jsonb_typeof(p)='object' and octet_length(p::text)<=32768 and not exists(
  select 1 from jsonb_each(case when jsonb_typeof(p)='object' then p else '{}'::jsonb end) x
  where x.key not in ('deckingMaterial','railingColor','coverColor','coverRoofColor','coverCeilingFinish','coverScreenColor')
    or jsonb_typeof(x.value)<>'array' or jsonb_array_length(case when jsonb_typeof(x.value)='array' then x.value else '[]'::jsonb end)>120
    or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(x.value)='array' then x.value else '[]'::jsonb end) a where jsonb_typeof(a)<>'string' or length(a#>>'{}')>180)
 ),false)
$$;
-- Privacy and geometry approval must be completed before this draft is deployed.
-- This deliberately supports ONLY the simple non-custom deck scope so an
-- unsupported layout never becomes an inaccurate shared model. Expand by
-- explicitly mapping fields + parity testing each family; never send full design_json.
create function sns_client_review_private.safe_snapshot(p jsonb) returns jsonb
language plpgsql immutable set search_path = pg_catalog as $$
declare v jsonb; out_v jsonb;
begin
 if p->>'schemaVersion'<>'1' or coalesce(p->>'coverFamily','none')<>'none' or coalesce(p->>'kind','deck')<>'deck' then raise exception 'Unsupported review design scope'; end if;
 v:=p->'values';
 if jsonb_typeof(v)<>'object' then raise exception 'Unsupported review design scope'; end if;
 if coalesce(v->>'woodRoofEnabled','false')='true' or coalesce(v->>'multiTierEnabled','false')='true' or coalesce(v->>'houseContextEnabled','false')='true'
 or coalesce(v->>'skirtingEnabled','false')='true' or coalesce(v->>'drinkRail','false')='true'
 or coalesce(v->>'stairEdgeIndex','-1')<>'-1' or coalesce(v->>'stairCount','0')<>'0'
 or coalesce(v->>'siteConcreteAreas','[]') not in ('','[]') or coalesce(v->>'additionalStairs','[]') not in ('','[]')
 or coalesce(v->>'deckGateEntries','[]') not in ('','[]') or coalesce(v->>'deckShape','[]') not in ('','[]')
 or coalesce(v->>'lockedPosts','[]') not in ('','[]') or coalesce(v->>'beamEdits','[]') not in ('','[]')
 or coalesce(v->>'customBeamYs','[]') not in ('','[]') then raise exception 'Unsupported review design scope'; end if;
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into out_v from jsonb_each(v)
 where key in ('quickWidth','quickProjection','deckHeight','attachment','boardRun','deckingType','deckingSurface','deckingMaterial','breakerBoardCount','breakerBoardMaterial','breakerBoardMaterial2','breakerBoardMaterial3','pictureFrameCount','pictureFrameMaterial','pictureFrameMaterial2','pictureFrameMaterial3','pictureFrameHouseSide','borderSameBoard','fasciaMaterial','fasciaHouseSide','finishSupportMethod','joistSizeChoice','beamSizeChoice','postSizeChoice','beamCantilever','footingDiameterIn','footingDepthIn','railingType','railingSystem','railingVisualId','railingTopProfile','railingColor','railingInfill','railingHeightIn','railingPostSize','railingPostTermination','railingPostCap','spindleType','perimeterRailingFt','manualRailingEdges','houseEdgeIndices','railCoverage')
 and jsonb_typeof(value) in ('number','boolean','string') and length(value::text)<=16384;
 return jsonb_build_object('schemaVersion',1,'id','shared-design','revision',1,'createdAt','2026-01-01T00:00:00Z','updatedAt','2026-01-01T00:00:00Z','title','Shared outdoor living design','kind','deck','client',jsonb_build_object('name','','address','','email','','phone',''),'values',out_v,'coverFamily','none','coverColor','White','photoPresent',false,'calibration',jsonb_build_object('scale',1,'offsetX',0,'offsetY',0,'rotationDeg',0),'estimatingResponse',null);
end $$;
-- Owner-side creation is serialized by the current design row and cannot share another user's revision.
create function sns_client_review_private.create_link(p_design uuid,p_revision integer,p_token_hash text,p_days integer,p_editable boolean,p_options jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare d public.quote_designs%rowtype; new_id uuid; expire timestamptz; snap jsonb; issued jsonb;
begin
 if auth.uid() is null or p_revision is null or p_days is null or p_days not between 1 and 30 or p_editable is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or not sns_client_review_private.allowed_options(p_options) then raise exception 'Invalid review settings'; end if;
 select * into d from public.quote_designs where id=p_design and owner_id=auth.uid() and current_revision=p_revision for update;
 if not found then raise exception 'Design revision unavailable'; end if;
 if d.quote_id is null or not (d.quote_id=any(public.sns_my_quote_ids_v404())) then raise exception 'Quote unavailable'; end if;
 select jsonb_build_object('cash',q.cash_price,'financing',q.financing_price,'tier',q.tier,
  'lines',coalesce((select jsonb_agg(jsonb_build_object('service_name',s.service_name,'service_key',s.service_key,
  'category',s.category,'quantity',s.quantity,'unit',s.unit,'unit_price',s.unit_price,'line_total',s.line_total)
  order by s.created_at,s.id) from public.quote_lines s where s.quote_id=q.id),'[]'::jsonb))
 into issued from public.quotes q where q.id=d.quote_id and q.sold_at is null;
 if not found then raise exception 'Quote unavailable'; end if;
 if (select count(*) from sns_client_review_private.links where design_id=d.id and owner_id=d.owner_id and revoked_at is null and expires_at>clock_timestamp())>=10 then raise exception 'Revoke an active link first'; end if;
 snap:=sns_client_review_private.safe_snapshot(d.design_json);
 expire:=clock_timestamp()+make_interval(days=>p_days);
 insert into sns_client_review_private.links(design_id,quote_id,issued_estimate,owner_id,revision,token_hash,expires_at,snapshot,options,editable)
 values(d.id,d.quote_id,issued,d.owner_id,p_revision,p_token_hash,expire,snap,p_options,p_editable) returning id into new_id;
 return jsonb_build_object('id',new_id,'expires_at',expire);
end $$;
create function sns_client_review_private.list_links(p_design uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(r order by r.created_at desc),'[]'::jsonb) from (
 select l.id,l.revision,l.created_at,l.expires_at,l.revoked_at,l.opened_at,l.viewed_at,l.submitted_at,l.proposal,l.proposal_version,l.editable
 from sns_client_review_private.links l join public.quote_designs d on d.id=l.design_id and d.owner_id=l.owner_id
 where auth.uid() is not null and l.owner_id=auth.uid() and l.design_id=p_design order by l.created_at desc limit 100) r
$$;
create function sns_client_review_private.revoke_link(p_link uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin
 update sns_client_review_private.links l set revoked_at=coalesce(l.revoked_at,clock_timestamp()) where l.id=p_link and auth.uid() is not null and l.owner_id=auth.uid() and exists(select 1 from public.quote_designs d where d.id=l.design_id and d.owner_id=auth.uid());
 if not found then raise exception 'Review link unavailable'; end if;return jsonb_build_object('revoked',true);
end $$;
-- Shared validation and row locking make revocation, expiry and stale proposal races explicit.
create function sns_client_review_private.guest(p_token text,p_action text,p_patch jsonb default null,p_expected integer default null,p_visit uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare l sns_client_review_private.links%rowtype; h text; now_at timestamptz;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Review link unavailable'; end if;
 h:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 select a.* into l from sns_client_review_private.links a join public.quote_designs d on d.id=a.design_id and d.owner_id=a.owner_id and d.quote_id=a.quote_id where a.token_hash=h for update of a;
 now_at:=clock_timestamp();
 if not found or l.revoked_at is not null or l.expires_at<=now_at then raise exception 'Review link unavailable'; end if;
 if p_action='open' then
  update sns_client_review_private.links set opened_at=coalesce(opened_at,now_at) where id=l.id;
  return jsonb_build_object('id',l.id,'expires_at',l.expires_at,'revision',l.revision,'snapshot',l.snapshot,'options',l.options,'proposal',l.proposal,'proposal_version',l.proposal_version,'editable',l.editable);
 elsif p_action='check' then return jsonb_build_object('active',true,'expires_at',l.expires_at);
 elsif p_action='view' then
  if l.opened_at is null then raise exception 'Review link unavailable'; end if;
  if (select count(*) from sns_client_review_private.views where link_id=l.id)<1000 then
   insert into sns_client_review_private.views(link_id,visit_id,viewed_at) values(l.id,coalesce(p_visit,l.id),now_at)
   on conflict(link_id,visit_id) do nothing;
  elsif not exists(select from sns_client_review_private.views where link_id=l.id and visit_id=coalesce(p_visit,l.id)) then
   raise exception 'Review visit limit reached';
  end if;
  update sns_client_review_private.links set viewed_at=coalesce(viewed_at,now_at) where id=l.id;return jsonb_build_object('recorded',true);
 elsif p_action='submit' then
  if not exists(select from public.quote_designs d join public.quotes q on q.id=d.quote_id
   where d.id=l.design_id and d.current_revision=l.revision and d.accepted_revision is null and q.sold_at is null)
   then raise exception 'Proposal unavailable'; end if;
  if not l.editable or l.opened_at is null or p_expected is distinct from l.proposal_version or l.proposal_version>=100 or p_patch is null or jsonb_typeof(p_patch)<>'object' or octet_length(p_patch::text)>4096 then raise exception 'Proposal unavailable'; end if;
  if exists(select 1 from jsonb_each(p_patch) x where jsonb_typeof(x.value)<>'string' or not coalesce((l.options->x.key) @> jsonb_build_array(x.value),false)) then raise exception 'Proposal unavailable'; end if;
  if p_patch=l.proposal then return jsonb_build_object('proposal_version',l.proposal_version); end if;
  insert into sns_client_review_private.proposals(link_id,proposal_version,proposed_at,patch) values(l.id,l.proposal_version+1,now_at,p_patch);
  update sns_client_review_private.links set proposal=p_patch,proposal_version=l.proposal_version+1,submitted_at=now_at where id=l.id;
  return jsonb_build_object('proposal_version',l.proposal_version+1);
 else raise exception 'Review link unavailable'; end if;
end $$;
revoke all on all functions in schema sns_client_review_private from public, anon, authenticated;
-- Narrow public invoker wrappers. Internal schema must NOT be a Data API exposed schema.
create function public.sns_review_create(p_design uuid,p_revision integer,p_token_hash text,p_days integer,p_editable boolean,p_options jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.create_link(p_design,p_revision,p_token_hash,p_days,p_editable,p_options) $$;
create function public.sns_review_list(p_design uuid) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.list_links(p_design) $$;
create function public.sns_review_revoke(p_link uuid) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.revoke_link(p_link) $$;
create function public.sns_review_open(p_token text) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.guest(p_token,'open') $$;
create function public.sns_review_check(p_token text) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.guest(p_token,'check') $$;
create function public.sns_review_view(p_token text) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.guest(p_token,'view') $$;
create function public.sns_review_visit_v1(p_token text,p_visit uuid) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.guest(p_token,'view',null,null,p_visit) $$;
create function public.sns_review_submit(p_token text,p_patch jsonb,p_expected integer) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.guest(p_token,'submit',p_patch,p_expected) $$;
revoke all on function public.sns_review_create(uuid,integer,text,integer,boolean,jsonb),public.sns_review_list(uuid),public.sns_review_revoke(uuid),public.sns_review_open(text),public.sns_review_check(text),public.sns_review_view(text),public.sns_review_submit(text,jsonb,integer) from public,anon,authenticated;
grant usage on schema sns_client_review_private to authenticated,anon;
grant execute on function sns_client_review_private.create_link(uuid,integer,text,integer,boolean,jsonb),sns_client_review_private.list_links(uuid),sns_client_review_private.revoke_link(uuid),public.sns_review_create(uuid,integer,text,integer,boolean,jsonb),public.sns_review_list(uuid),public.sns_review_revoke(uuid) to authenticated;
revoke all on function public.sns_review_visit_v1(text,uuid) from public;
grant execute on function sns_client_review_private.guest(text,text,jsonb,integer,uuid),public.sns_review_visit_v1(text,uuid),public.sns_review_open(text),public.sns_review_check(text),public.sns_review_view(text),public.sns_review_submit(text,jsonb,integer) to anon,authenticated;
create function sns_client_review_private.accept(p_link uuid,p_version integer) returns integer
language plpgsql security definer set search_path=pg_catalog as $$
declare l sns_client_review_private.links%rowtype; d public.quote_designs%rowtype; k text; v jsonb; next_design jsonb; saved_revision integer;
begin
 select * into l from sns_client_review_private.links where id=p_link and owner_id=auth.uid() for update;
 if not found or l.revoked_at is not null or l.expires_at<=clock_timestamp() or not l.editable or
   l.proposal_version is distinct from p_version or l.proposal='{}'::jsonb or not (l.quote_id=any(public.sns_my_quote_ids_v404()))
   then raise exception 'Proposal unavailable'; end if;
 perform 1 from public.quotes where id=l.quote_id and sold_at is null for share;
 if not found then raise exception 'Quote unavailable'; end if;
 select * into d from public.quote_designs where id=l.design_id and owner_id=auth.uid() and quote_id=l.quote_id
  and current_revision=l.revision and accepted_revision is null for update;
 if not found then raise exception 'Design revision unavailable'; end if;
 next_design:=d.design_json-'estimateHandoff';
 for k,v in select * from jsonb_each(l.proposal) loop
  if not coalesce((l.options->k) @> jsonb_build_array(v),false) then raise exception 'Invalid finish'; end if;
  if k in ('deckingMaterial','railingColor') then next_design:=jsonb_set(next_design,array['values',k],v);
  elsif k in ('coverColor','coverRoofColor','coverCeilingFinish','coverScreenColor') then next_design:=jsonb_set(next_design,array[k],v);
  else raise exception 'Invalid finish'; end if;
 end loop;
 next_design:=next_design || jsonb_build_object('revision',coalesce((d.design_json->>'revision')::integer,0)+1,
  'updatedAt',clock_timestamp(),'estimatingResponse',null);
 update public.quote_designs set current_revision=l.revision+1,design_json=next_design where id=d.id returning current_revision into saved_revision;
 update sns_client_review_private.links set revoked_at=clock_timestamp() where id=p_link;
 return saved_revision;
end $$;
create function public.sns_review_accept(p_link uuid,p_version integer) returns integer
language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.accept(p_link,p_version) $$;
revoke all on function sns_client_review_private.accept(uuid,integer),public.sns_review_accept(uuid,integer) from public,anon;
grant execute on function sns_client_review_private.accept(uuid,integer),public.sns_review_accept(uuid,integer) to authenticated;
create function sns_client_review_private.quote_activity(p_quote_ids uuid[]) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 with issued as materialized (
  select l.* from sns_client_review_private.links l
  join public.quote_designs d on d.id=l.design_id and d.quote_id=l.quote_id and d.owner_id=l.owner_id
  where auth.uid() is not null and cardinality(p_quote_ids) between 1 and 100
   and l.quote_id=any(p_quote_ids) and l.quote_id=any(public.sns_my_quote_ids_v404())
 ), groups as (
  select distinct on(quote_id,design_id,revision) quote_id,design_id,revision,created_at,issued_estimate
  from issued order by quote_id,design_id,revision,created_at desc,id desc
 ), views as (
  select i.design_id,i.revision,count(*) view_count,max(v.viewed_at) last_viewed_at,
   array_agg(v.viewed_at order by v.viewed_at) view_times
  from issued i join sns_client_review_private.views v on v.link_id=i.id group by i.design_id,i.revision
 ), edits as (
  select i.design_id,i.revision,count(*) edit_count,max(p.proposed_at) last_edited_at,
   array_agg(p.proposed_at order by p.proposed_at) edit_times,
   (jsonb_agg(p.patch order by p.proposed_at desc,i.id,p.proposal_version desc)->0) proposal
  from issued i join sns_client_review_private.proposals p on p.link_id=i.id group by i.design_id,i.revision
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'quote_id',g.quote_id,'design_id',g.design_id,'revision',g.revision,'issued_at',g.created_at,
  'issued_cash_price',g.issued_estimate->'cash','issued_financing_price',g.issued_estimate->'financing',
  'issued_tier',g.issued_estimate->'tier','issued_lines',g.issued_estimate->'lines',
  'view_count',coalesce(v.view_count,0),'edit_count',coalesce(e.edit_count,0),
  'last_viewed_at',v.last_viewed_at,'last_edited_at',e.last_edited_at,
  'view_times',coalesce(v.view_times,'{}'),'edit_times',coalesce(e.edit_times,'{}'),
  'proposal',coalesce(e.proposal,'{}'::jsonb)) order by g.created_at desc),'[]'::jsonb)
 from groups g left join views v using(design_id,revision) left join edits e using(design_id,revision)
$$;
create function public.sns_quote_design_activity_v1(p_quote_ids uuid[]) returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$ select sns_client_review_private.quote_activity(p_quote_ids) $$;
revoke all on function sns_client_review_private.quote_activity(uuid[]),public.sns_quote_design_activity_v1(uuid[]) from public,anon;
grant execute on function sns_client_review_private.quote_activity(uuid[]),public.sns_quote_design_activity_v1(uuid[]) to authenticated;
-- Rollback until the isolated tests, full snapshot parity and staging review pass.
rollback;
