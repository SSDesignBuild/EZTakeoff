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
-- These Studio fields are serialized arrays. Project their numeric geometry instead
-- of copying the input strings, which may include unrelated metadata from other editors.
create function sns_client_review_private.deck_array(field text,raw text) returns jsonb
language plpgsql immutable set search_path=pg_catalog as $$
declare a jsonb; item jsonb; clean jsonb:='[]'; n integer; ring point[]:='{}'; i integer; j integer; next_i integer;
 area2 numeric:=0; x numeric; y numeric;
begin
 if raw is null or raw='' then return clean; end if;
 if length(raw)>16384 then raise exception 'Unsupported review design scope'; end if;
 a:=raw::jsonb;
 if jsonb_typeof(a) is distinct from 'array' then raise exception 'Unsupported review design scope'; end if;
 n:=jsonb_array_length(a);
 if n>128 or (field='deckShape' and n in (1,2)) then raise exception 'Unsupported review design scope'; end if;
 for item in select value from jsonb_array_elements(a) loop
  if field='deckShape' then
   if jsonb_typeof(item->'x') is distinct from 'number' or jsonb_typeof(item->'y') is distinct from 'number' then raise exception 'Unsupported review design scope'; end if;
   x:=(item->>'x')::numeric; y:=(item->>'y')::numeric;
   if greatest(abs(x),abs(y))>1000 then raise exception 'Unsupported review design scope'; end if;
   ring:=array_append(ring,point(x,y));clean:=clean||jsonb_build_array(jsonb_build_object('x',x,'y',y));
  elsif field='railCoverage' then
   if jsonb_typeof(item->'edgeIndex') is distinct from 'number' or (item->>'edgeIndex') !~ '^[0-9]{1,3}$'
    or jsonb_typeof(item->'start') is distinct from 'number' or jsonb_typeof(item->'end') is distinct from 'number'
    or (item->>'start')::numeric<0 or (item->>'end')::numeric<=(item->>'start')::numeric
    or (item->>'end')::numeric>3000 or coalesce(item->>'kind','level') not in ('level','angled') then raise exception 'Unsupported review design scope'; end if;
   clean:=clean||jsonb_build_array(jsonb_build_object('edgeIndex',item->'edgeIndex','start',item->'start','end',item->'end','kind',coalesce(item->>'kind','level')));
  else
   if jsonb_typeof(item) is distinct from 'number' or item::text !~ '^[0-9]{1,3}$' then raise exception 'Unsupported review design scope'; end if;
   clean:=clean||jsonb_build_array(item);
  end if;
 end loop;
 if field='deckShape' and n>0 then
  for i in 1..n loop
   next_i:=i%n+1;
   if (ring[i]<->ring[next_i])<0.00001 then raise exception 'Unsupported review design scope'; end if;
   area2:=area2+(ring[i])[0]*(ring[next_i])[1]-(ring[next_i])[0]*(ring[i])[1];
   for j in i+2..n loop
    if not (i=1 and j=n) and lseg(ring[i],ring[next_i]) ?# lseg(ring[j],ring[j%n+1]) then raise exception 'Unsupported review design scope'; end if;
   end loop;
  end loop;
  if abs(area2)<0.2 then raise exception 'Unsupported review design scope'; end if;
 end if;
 return clean;
exception when invalid_text_representation then raise exception 'Unsupported review design scope';
end $$;
create function sns_client_review_private.safe_snapshot(p jsonb) returns jsonb
language plpgsql immutable set search_path = pg_catalog as $$
declare v jsonb; out_v jsonb; field text; shape jsonb;
begin
 if p->>'schemaVersion' is distinct from '1' or coalesce(p->>'coverFamily','none')<>'none' or coalesce(p->>'kind','deck')<>'deck' then raise exception 'Unsupported review design scope'; end if;
 v:=p->'values';
 if jsonb_typeof(v) is distinct from 'object' then raise exception 'Unsupported review design scope'; end if;
 if coalesce(p->>'photoPresent','false')='true' or coalesce(v->>'housePhotoModel','') ~ '^\s*\{'
 or coalesce(v->>'propertySitePlan','') ~ '^\s*\{' or coalesce(v->>'existingSiteItems','[]') not in ('','[]') then raise exception 'Unsupported review design scope'; end if;
 if coalesce(v->>'woodRoofEnabled','false')='true' or coalesce(v->>'multiTierEnabled','false')='true' or coalesce(v->>'houseContextEnabled','false')='true'
 or coalesce(v->>'skirtingEnabled','false')='true' or coalesce(v->>'drinkRail','false')='true'
 or coalesce(v->>'stairCount','0') not in ('0','1') or coalesce(v->>'stairEdgeIndex','-1') !~ '^(-1|[0-9]{1,3})$'
 or coalesce(v->>'siteConcreteAreas','[]') not in ('','[]') or coalesce(v->>'additionalStairs','[]') not in ('','[]')
 or coalesce(v->>'deckGateEntries','[]') not in ('','[]')
 or coalesce(v->>'lockedPosts','[]') not in ('','[]') or coalesce(v->>'beamEdits','[]') not in ('','[]')
 or coalesce(v->>'customBeamYs','[]') not in ('','[]') then raise exception 'Unsupported review design scope'; end if;
 if coalesce(v->>'lightingPostFixture','none') not in ('none','tt-small-accent','tt-reversible-accent','tt-accent')
 or coalesce(v->>'lightingPostCapFixture','none') not in ('none','tt-ire-post-cap','tt-lantern')
 or coalesce(v->>'lightingStairFixture','none') not in ('none','tt-riser','tt-recessed-riser')
 or coalesce(v->>'lightingDeckFixture','none') not in ('none','tt-in-deck')
 or coalesce(v->>'patioFanCount','0')<>'0' or coalesce(v->>'patioCanLightCount','0')<>'0'
 then raise exception 'Unsupported review design scope'; end if;
 if coalesce(v->>'stairProposalBeamSize','2x10') not in ('2x8','2x10','2x12') or coalesce(v->>'stairProposalPostSize','6x6') not in ('6x6','8x8')
 or coalesce(v->>'stairFasciaStyle','profiled') not in ('profiled','straight') or coalesce(v->>'stairLandingSurface','unknown') not in ('unknown','existing','bare-ground','site-plan') then raise exception 'Unsupported review design scope'; end if;
 -- The browser offers public catalog labels for individual tread, fascia and riser selections.
 foreach field in array array['stairTreadStyle','stairFasciaMaterial','stairRiserStyle'] loop
  if v?field and (v->>field is null or v->>field not in (
    'match','auto','fascia','open',
    'match-fascia','TimberTech Vintage - Weathered Teak','TimberTech Vintage - Cypress',
    'TimberTech Vintage - Coastline','TimberTech Vintage - Mahogany','TimberTech Vintage - English Walnut','TimberTech Vintage - Dark Hickory',
    'TimberTech Landmark - French White Oak','TimberTech Landmark - American Walnut','TimberTech Landmark - Castle Gate','TimberTech Landmark - Boardwalk',
    'TimberTech Harvest+ - Toasted Wheat','TimberTech Harvest+ - Timber Gray','TimberTech Harvest - Slate Gray','TimberTech Harvest - Kona',
    'TimberTech Harvest - Brownstone','TimberTech Legacy - Whitewash Cedar','TimberTech Legacy - Ashwood','TimberTech Legacy - Pecan',
    'TimberTech Legacy - Tigerwood','TimberTech Legacy - Mocha','TimberTech Legacy - Espresso','TimberTech Reserve - Antique Leather',
    'TimberTech Reserve - Dark Roast','TimberTech Reserve - Driftwood','TimberTech Reserve - Reclaimed Chestnut','TimberTech Terrain+ - Dark Oak',
    'TimberTech Terrain+ - Natural White Oak','TimberTech Terrain+ - Weathered Oak','TimberTech Terrain - Silver Maple','TimberTech Terrain - Brown Oak',
    'TimberTech Premier+ - Natural Oak','TimberTech Prime+ - Sea Salt Gray','TimberTech Prime+ - Coconut Husk','TimberTech Prime+ - Dark Cocoa',
    'TimberTech Premier - Maritime Gray','TimberTech Premier - Dark Teak','Trex Enhance Naturals - Foggy Wharf','Trex Enhance Naturals - Rocky Harbor',
    'Trex Enhance Naturals - Toasted Sand','Trex Enhance Naturals - Honey Grove','Trex Enhance Naturals - Cinnamon Cove','Trex Enhance Naturals - Golden Hour',
    'Trex Enhance Basics - Saddle','Trex Enhance Basics - Clam Shell','Trex Enhance Basics - Tide Pool','Trex Enhance Basics - Pebble Beach',
    'Trex Enhance Naturals - Coastal Bluff','Trex Enhance Naturals - Sunset Cove','Trex Enhance Basics - Beach Dune','Trex Enhance Basics - Golden Hour',
    'Trex Enhance Naturals - Pebble Beach'
  )) then raise exception 'Unsupported review design scope'; end if;
 end loop;
 shape:=sns_client_review_private.deck_array('deckShape',v->>'deckShape');
 if (coalesce(v->>'stairCount','0')='0' and coalesce(v->>'stairEdgeIndex','-1')<>'-1')
 or coalesce(v->>'stairCount','0')='1' and ((v->>'stairEdgeIndex') is null or (v->>'stairEdgeIndex')::integer not between 0 and
 (case when jsonb_array_length(shape)=0 then 4 else jsonb_array_length(shape) end)-1) then raise exception 'Unsupported review design scope'; end if;
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into out_v from jsonb_each(v)
 where key in ('quickWidth','quickProjection','deckHeight','attachment','boardRun','deckingType','deckingSurface','deckingMaterial','breakerBoardCount','breakerBoardMaterial','breakerBoardMaterial2','breakerBoardMaterial3','pictureFrameCount','pictureFrameMaterial','pictureFrameMaterial2','pictureFrameMaterial3','pictureFrameHouseSide','borderSameBoard','fasciaMaterial','fasciaHouseSide','finishSupportMethod','joistSizeChoice','beamSizeChoice','postSizeChoice','beamCantilever','footingDiameterIn','footingDepthIn','railingType','railingSystem','railingVisualId','railingTopProfile','railingColor','railingInfill','railingHeightIn','railingPostSize','railingPostTermination','railingPostCap','spindleType','perimeterRailingFt','manualRailingEdges','houseEdgeIndices','railCoverage')
 and jsonb_typeof(value) in ('number','boolean','string') and length(value::text)<=16384;
 foreach field in array array['manualRailingEdges','houseEdgeIndices','railCoverage'] loop
  if v?field then out_v:=jsonb_set(out_v,array[field],to_jsonb(sns_client_review_private.deck_array(field,v->>field)::text)); end if;
 end loop;
 if jsonb_array_length(shape)>0 then out_v:=out_v||jsonb_build_object('deckShape',shape::text);end if;
 -- Preserve measured values and catalog selections consumed by the visible stair, guard and light plans.
 for field in select unnest(array['deckBoardFaceIn','deckBoardThicknessIn','fasciaFaceIn','fasciaThicknessIn','railingMaxPanelFt',
  'stairCount','stairEdgeIndex','stairOffset','stairWidth','stairRise','stairTreadFaceIn','stairTreadThicknessIn','stairRiserFaceIn','stairRiserThicknessIn',
  'stairLandingWidthFt','stairLandingDepthFt','stairLandingThicknessIn','stairLandingAllowancePercent','stairProposalGradeFt','stairProposalFootingDiaIn','stairProposalFootingDepthIn','lightingDeckSpacingFt','lightingStairPerRiser']) loop
  if v?field then
   if coalesce(v->>field,'') !~ '^-?[0-9]{1,5}([.][0-9]{1,14})?$' then raise exception 'Unsupported review design scope'; end if;
   out_v:=out_v||jsonb_build_object(field,v->field);
  end if;
 end loop;
 foreach field in array array['stairRailingLeft','stairRailingRight','stairProposalVisible'] loop
  if v?field then
   if coalesce(v->>field,'') not in ('true','false') then raise exception 'Unsupported review design scope'; end if;
   out_v:=out_v||jsonb_build_object(field,v->field);
  end if;
 end loop;
 select out_v||coalesce(jsonb_object_agg(key,value),'{}') into out_v from jsonb_each(v)
 where (key in ('lightingPostFixture','lightingPostCapFixture','lightingStairFixture','lightingDeckFixture')
  or (key in ('lightingPostPattern','lightingPostCapPattern','lightingStairPattern') and value#>>'{}' in ('all','alternating'))
  or (key='lightingTier' and value#>>'{}' in ('all','main','lower'))
  or (key in ('stairProposalBeamSize','stairProposalPostSize','stairTreadStyle','stairRiserStyle','stairFasciaStyle','stairFasciaMaterial','stairLandingSurface') and jsonb_typeof(value)='string' and length(value#>>'{}')<=180));
 return jsonb_build_object('schemaVersion',1,'id','shared-design','revision',1,'createdAt','2026-01-01T00:00:00Z','updatedAt','2026-01-01T00:00:00Z','title','Shared outdoor living design','kind','deck','client',jsonb_build_object('name','','address','','email','','phone',''),'values',out_v,'coverFamily','none','coverColor','White','photoPresent',false,'calibration',jsonb_build_object('scale',1,'offsetX',0,'offsetY',0,'rotationDeg',0),'estimatingResponse',null);
end $$;
create function sns_client_review_private.preview_snapshot(p_design uuid,p_revision integer) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare design jsonb;
begin
 select d.design_json into design from public.quote_designs d join public.quotes q on q.id=d.quote_id
 where d.id=p_design and d.owner_id=auth.uid() and d.current_revision=p_revision and q.sold_at is null
 and q.id=any(public.sns_my_quote_ids_v404());
 if not found then raise exception 'Design revision unavailable'; end if;
 return sns_client_review_private.safe_snapshot(design);
end $$;
create function public.sns_review_preview_snapshot_v1(p_design uuid,p_revision integer) returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$ select sns_client_review_private.preview_snapshot(p_design,p_revision) $$;
revoke all on function public.sns_review_preview_snapshot_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.sns_review_preview_snapshot_v1(uuid,integer) to authenticated;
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
grant execute on function sns_client_review_private.preview_snapshot(uuid,integer) to authenticated;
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
create function sns_client_review_private.accept(p_link uuid,p_version integer,p_handoff jsonb) returns integer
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
 if p_handoff is not null then
  -- Only the owning rep can supply Studio's material calculation. The server chooses the design
  -- and accepted proposal, and independently checks the revision, lead and submitted finishes.
  if jsonb_typeof(p_handoff) is distinct from 'object' or octet_length(p_handoff::text)>1048576
   or p_handoff->>'schemaVersion' is distinct from '1' or p_handoff->>'messageType' is distinct from 'sns.eztakeoff.estimate-request'
   or p_handoff->>'projectId' is distinct from d.id::text or p_handoff->'revision' is distinct from next_design->'revision'
   or nullif(next_design->>'ghlContactId','') is null or p_handoff#>>'{customer,ghlContactId}' is distinct from next_design->>'ghlContactId'
   or jsonb_typeof(p_handoff->'materials') is distinct from 'array' or jsonb_typeof(p_handoff->'geometry') is distinct from 'object'
   or jsonb_typeof(p_handoff->'selections') is distinct from 'object' or jsonb_typeof(p_handoff->'assumptions') is distinct from 'array'
   or jsonb_typeof(p_handoff->'blockers') is distinct from 'array' then raise exception 'Refresh the design takeoff before approval'; end if;
  for k,v in select * from jsonb_each(l.proposal) loop
   if k='coverScreenColor' and v='"match"'::jsonb then v:=next_design->'coverColor'; end if;
   if p_handoff->'selections'->k is distinct from v then raise exception 'Takeoff does not match the proposed finish'; end if;
  end loop;
  next_design:=next_design||jsonb_build_object('estimateHandoff',p_handoff||jsonb_build_object('exportedAt',next_design->'updatedAt'));
 end if;
 update public.quote_designs set current_revision=l.revision+1,design_json=next_design where id=d.id returning current_revision into saved_revision;
 update sns_client_review_private.links set revoked_at=clock_timestamp() where id=p_link;
 return saved_revision;
end $$;
create function public.sns_review_accept(p_link uuid,p_version integer) returns integer
language sql security invoker set search_path=pg_catalog as $$ select sns_client_review_private.accept(p_link,p_version,null) $$;
create function public.sns_review_accept_priced_v1(p_link uuid,p_version integer,p_handoff jsonb) returns integer
language sql strict security invoker set search_path=pg_catalog as $$ select sns_client_review_private.accept(p_link,p_version,p_handoff) $$;
revoke all on function sns_client_review_private.accept(uuid,integer,jsonb),public.sns_review_accept(uuid,integer),public.sns_review_accept_priced_v1(uuid,integer,jsonb) from public,anon;
grant execute on function sns_client_review_private.accept(uuid,integer,jsonb),public.sns_review_accept(uuid,integer),public.sns_review_accept_priced_v1(uuid,integer,jsonb) to authenticated;
create function sns_client_review_private.quote_activity(p_quote_ids uuid[]) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 with issued as materialized (
  select l.* from sns_client_review_private.links l
  join public.quote_designs d on d.id=l.design_id and d.quote_id=l.quote_id and d.owner_id=l.owner_id
  where auth.uid() is not null and cardinality(p_quote_ids) between 1 and 100
   and l.quote_id=any(p_quote_ids) and l.quote_id=any(public.sns_my_quote_ids_v404())
 ), groups as (
  select distinct on(quote_id,design_id,revision) quote_id,design_id,revision,created_at,issued_estimate
  -- Pair the latest proposal with the estimate issued on that specific link.
  -- An unopened reissue on the same design revision may carry a different price.
  from issued order by quote_id,design_id,revision,submitted_at desc nulls last,created_at desc,id desc
 ), views as (
  select i.design_id,i.revision,count(*) view_count,max(v.viewed_at) last_viewed_at,
   array_agg(v.viewed_at order by v.viewed_at) view_times
  from issued i join sns_client_review_private.views v on v.link_id=i.id group by i.design_id,i.revision
 ), edits as (
  select i.design_id,i.revision,count(*) edit_count,max(p.proposed_at) last_edited_at,
   array_agg(p.proposed_at order by p.proposed_at) edit_times,
   (jsonb_agg(p.patch order by p.proposed_at desc,i.created_at desc,i.id desc,p.proposal_version desc)->0) proposal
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
