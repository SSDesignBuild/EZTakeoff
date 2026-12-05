-- Private subcontractor-pay schedule and immutable design snapshots.
-- This migration is intentionally separate from client-facing design/review
-- data. Deploy it only to the dedicated EZTakeoff Supabase project.
create table ez_private.sub_pay_rates (
  rate_key text primary key check(rate_key ~ '^[a-z0-9-]{1,80}$'),
  category text not null,
  item text not null,
  unit text not null,
  unit_pay numeric(12,2) not null check(unit_pay >= 0),
  schedule_revision integer not null check(schedule_revision > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table ez_private.sub_pay_rates enable row level security;
revoke all on ez_private.sub_pay_rates from public, anon, authenticated;

insert into ez_private.sub_pay_rates(rate_key,category,item,unit,unit_pay,schedule_revision,active)
values
  ('screen-framing','Screen Framing','Renaissance Screen Framing','PLF',20,1,true),
  ('screen-8ft-framing','Screen Framing','Screen at 8'' high w/ 2x2" framing','PLF',25,1,true),
  ('screen-chair-rail','Screen Framing','Chair Railings (Add)','PLF',4,1,true),
  ('screen-picket-railing','Screen Framing','Railing with Pickett','PLF',10,1,true),
  ('screen-insulated-kick','Screen Framing','Insulated Kick panel @2ft tall','linear ft',5,1,true),
  ('screen-trim-coil-kick','Screen Framing','Trim coil kick plate','linear ft',5,1,true),
  ('screen-insulated-trapezoid','Screen Framing','Insulated Trapezoid','linear ft',10,1,true),
  ('screen-suntex','Screen Framing','Suntex 80/90 (Add)','PLF',10,1,true),
  ('screen-arch-gable','Screen Framing','Screen Arches/Gables','PLF',35,1,true),
  ('screen-trap-high','Screen Framing','Screen Traps 10 Ft high or over','PLF',30,1,true),
  ('screen-under-deck','Screen Framing','Screen Under Decks (regular screen)','Per sqft',2.5,1,true),
  ('screen-replace-bad-wood','Screen Framing','Replace Bad Wood','PLF',3,1,true),
  ('screen-wrap-header','Screen Framing','Wrap Header with Aluminum','PLF',3,1,true),
  ('screen-post-3x3','Screen Framing','Replace Posts 3x3"','each',50,1,true),
  ('screen-post-4x4','Screen Framing','Replace Posts 4x4"','each',50,1,true),
  ('screen-post-6x6','Screen Framing','Replace Posts 6x6"','each',50,1,true),
  ('screen-post-8x8','Screen Framing','Replace Posts 8x8"','each',50,1,true),
  ('motorized-under-10','Motorized Units','Motorized Unit <10ft width/height','each',300,1,true),
  ('motorized-16-to-22','Motorized Units','Motorized Unit >16ft but <22ft','each',500,1,true),
  ('electrical-home-run','Electrical','Home run (connect at panel)','each',160,1,true),
  ('electrical-110-plug','Electrical','110 Plug (Add)','each',140,1,true),
  ('electrical-switch','Electrical','Switch (Add)','each',140,1,true),
  ('electrical-220-plug','Electrical','220 Plug (Add)','each',525,1,true),
  ('electrical-light','Electrical','Install Customer''s Light','each',105,1,true),
  ('electrical-fan','Electrical','Install Customer''s Ceiling Fan','each',210,1,true),
  ('electrical-gfci','Electrical','Install Outside GFCI''s','each',128,1,true),
  ('custom-underpinning','Custom Extras','Install Underpinning Vinyl','Per sqft',7,1,true),
  ('custom-mule-hide','Custom Extras','Mule Hide Shingles (10x10'')','Per square',85,1,true),
  ('custom-roof-shingles','Custom Extras','Shingles Attached to Roof','Per square',85,1,true),
  ('custom-gutters','Custom Extras','6" House Gutters','PLF',8,1,true),
  ('custom-footers','Custom Extras','Footers for System','each',50,1,true),
  ('custom-water-tap','Custom Extras','Water tap for sinks 10''','each',100,1,true),
  ('custom-tankless-water-heater','Custom Extras','Tankless Water Heater Install','each',100,1,true),
  ('custom-demo','Custom Extras','Tear Out / Demo','per sqft',2,1,true),
  ('custom-stain-paint','Custom Extras','Stain / Paint','Per sqft',4,1,true),
  ('cover-my-pergola-hercules','Cover My Pergola','Hercules system','Per sqft',4,1,true),
  ('cover-my-pergola-apollo','Cover My Pergola','Apollo System','Per sqft',3,1,true),
  ('patio-flat-minimum','Patio Covers','Flat Pan anything under 120sqft','Minimum',500,1,true),
  ('patio-flat-non-insulated','Patio Covers','Flat Pan / Non-insulated Wheat/White','Per sqft',4,1,true),
  ('patio-insulated-3','Patio Covers','3" Insulated Cover','Per sqft',6,1,true),
  ('patio-insulated-6','Patio Covers','6" Insulated Cover','Per sqft',10,1,true),
  ('patio-structural-gutter-beam','Patio Covers','Structural Gutter & Beam 24''','Each',200,1,true),
  ('patio-column-10x10','Patio Covers','10x10 Column','each',100,1,true),
  ('patio-column-8x8','Patio Covers','8x8 Column','each',90,1,true),
  ('patio-column-6x6','Patio Covers','6x6 Column','each',80,1,true),
  ('patio-custom-wood','Patio Covers','Custom wood structures','Per sqft',12,1,true),
  ('patio-gabled-aluminum','Patio Covers','Gabled Aluminum Structure','Per sqft',12,1,true),
  ('patio-lean-to','Patio Covers','Standard Lean to','Per sqft',8,1,true),
  ('patio-pt-pergola','Patio Covers','Standard PT Wood Pergola','Per sqft',5,1,true),
  ('patio-louvered','Patio Covers','Louvered Roof System','Per sqft',8,1,true),
  ('patio-tv-wall','Patio Covers','TV wall 3" Insulated Panel 4''wide','PLF',25,1,true),
  ('patio-privacy-wall','Patio Covers','Privacy Wall 2" tubes 2" spacing','height',3,1,true),
  ('sunroom-eze-breeze','Sunrooms','Eze Breeze Vinyl 4 Track','PLF',25,1,true),
  ('sunroom-transom','Sunrooms','Add Transom','PLF',10,1,true),
  ('sunroom-insulated-picture-door','Sunrooms','Insulated glass - horizontal sliders - Picture window kick panel - W/ door','PLF',25,1,true),
  ('sunroom-insulated-slider-door','Sunrooms','Insulated glass - horizontal sliders - Insulated Panel kick panel - W/ door','PLF',25,1,true),
  ('deck-pressure-treated','Decking','Pressure Treated Wood Decks','Per sqft',8,1,true),
  ('deck-pressure-treated-railing','Decking','Pressure Treated Wood railing','PLF',5,1,true),
  ('deck-skirting','Decking','Deck Skirting','Sqft',1,1,true),
  ('deck-trex-enhance','Decking','Trex Enhance','Per sqft',12,1,true),
  ('deck-composite','Decking','Composite Deck','Per sqft',12,1,true),
  ('deck-pvc','Decking','PVC Deck','Per sqft',12,1,true),
  ('deck-post-lights','Decking','Post Lights','Each',25,1,true),
  ('deck-add-drink-rail','Decking','Add Drink Rail','PLF',5,1,true),
  ('deck-lvp','Decking','LVP Flooring','Per sqft',2,1,true),
  ('deck-subfloor','Decking','Replace Decking with Subfloor','Per sqft',2,1,true),
  ('deck-skylights','Decking','Sky Lights','each',200,1,true),
  ('deck-cable-railing','Decking','Cable Railing','PLF',25,1,true),
  ('deck-vinyl-railing','Decking','Vinyl Railing','PLF',15,1,true),
  ('deck-aluminum-railing','Decking','Aluminum Railing','PLF',15,1,true),
  ('deck-budget-aluminum-railing','Decking','HomeDepot Budget Aluminum Railing','PLF',15,1,true),
  ('deck-aluminum-underdeck','Decking','Aluminum UnderDecking','Per sqft',6,1,true),
  ('deck-steel-underdeck','Decking','Steel wood grain UnderDecking','Per sqft',6,1,true),
  ('deck-tongue-groove-ceiling','Decking','Tongue & Groove Ceiling','Per sqft',3,1,true),
  ('deck-stair-footers','Decking','Install Footers per code *Stairpad*','each',50,1,true),
  ('deck-graspable-handrail','Decking','Graspable Handrail','linear foot',3,1,true),
  ('deck-drink-rail','Decking','Drink Rail','PLF',5,1,true),
  ('outdoor-concrete-large','Outdoor Living','Concrete > 400sqft','Per sqft',8,1,true),
  ('outdoor-concrete-steps','Outdoor Living','Concrete Steps 4'' Wide','each',115,1,true),
  ('outdoor-pavers','Outdoor Living','Pavers','Per sqft',6,1,true),
  ('outdoor-firepit','Outdoor Living','Firepit','each',345,1,true),
  ('outdoor-wood-fireplace','Outdoor Living','Custom Wood Burning Fireplace','Per sqft',20,1,true),
  ('outdoor-electric-fireplace','Outdoor Living','Electric Fireplace Insert','each',310,1,true),
  ('outdoor-kitchen','Outdoor Living','Outdoor Kitchen Block, Stucco, PVC Deck','Per sqft',10,1,true),
  ('outdoor-stone-veneer','Outdoor Living','Installing Stacked Stone Veneer','Per sqft',9,1,true),
  ('outdoor-retaining-wall','Outdoor Living','Retaining Wall','Per sqft',15.5,1,true),
  ('outdoor-stone-columns','Outdoor Living','Stone Columns 2x2x4','each',155,1,true),
  ('outdoor-fencing','Outdoor Living','Fencing','PLF',8,1,true),
  ('outdoor-rosetta-wall','Outdoor Living','Rosetta Out-Cropping retaining wall our Cost','Per sqft',20,1,true) ;

create table ez_private.sub_pay_snapshots (
  design_id uuid not null references public.ez_projects(id) on delete cascade,
  design_revision integer not null check(design_revision > 0),
  schedule_revision integer not null check(schedule_revision > 0),
  snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=524288),
  total numeric(12,2) not null check(total >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key(design_id,design_revision)
);
alter table ez_private.sub_pay_snapshots enable row level security;
revoke all on ez_private.sub_pay_snapshots from public, anon, authenticated;

-- The RPC is the only write path. It verifies staff membership, project
-- access, the exact revision, every schedule rate, every line total and the
-- top-level total before saving an immutable snapshot.
create function ez_private.save_sub_pay_snapshot(
  p_design_id uuid,
  p_revision integer,
  p_snapshot jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  design public.ez_projects;
  line jsonb;
  expected numeric(12,2);
  line_total numeric(12,2);
  computed numeric(12,2) := 0;
  existing jsonb;
  active_revision integer;
begin
  if actor is null or not exists(select from ez_private.staff where user_id=actor) then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_design_id is null or p_revision is null or p_revision < 1
    or p_snapshot is null or jsonb_typeof(p_snapshot)<>'object'
    or octet_length(p_snapshot::text)>524288 then
    raise exception 'Invalid sub-pay snapshot';
  end if;
  select * into design
    from public.ez_projects
   where id=p_design_id and current_revision=p_revision
     and ez_private.can_access(p_design_id)
   for update;
  if not found then raise exception 'Design revision unavailable'; end if;
  if p_snapshot->>'schemaVersion' <> '1'
    or p_snapshot->>'messageType' <> 'sns.eztakeoff.sub-pay-v1'
    or p_snapshot->>'projectId' is distinct from p_design_id::text
    or (p_snapshot->>'designRevision')::integer is distinct from p_revision
    or jsonb_typeof(p_snapshot->'lines')<>'array'
    or jsonb_typeof(p_snapshot->'total')<>'number' then
    raise exception 'Invalid sub-pay snapshot';
  end if;
  select max(schedule_revision) into active_revision
    from ez_private.sub_pay_rates where active;
  if active_revision is null
    or (p_snapshot->>'scheduleRevision')::integer is distinct from active_revision then
    raise exception 'Unknown or stale sub-pay schedule revision';
  end if;
  if jsonb_array_length(p_snapshot->'lines') > 500 then
    raise exception 'Sub-pay snapshot has too many lines';
  end if;
  for line in select value from jsonb_array_elements(p_snapshot->'lines') loop
    if jsonb_typeof(line)<>'object'
      or jsonb_typeof(line->'quantity')<>'number'
      or jsonb_typeof(line->'unitPay')<>'number'
      or jsonb_typeof(line->'total')<>'number'
      or coalesce((line->>'quantity')::numeric, -1) < 0 then
      raise exception 'Invalid sub-pay line';
    end if;
    select unit_pay into expected from ez_private.sub_pay_rates
      where rate_key=line->>'rateKey' and active
        and schedule_revision=active_revision;
    if expected is null then raise exception 'Unknown sub-pay rate'; end if;
    if round((line->>'unitPay')::numeric,2) is distinct from expected
      or round((line->>'total')::numeric,2) is distinct from
         round((line->>'quantity')::numeric * expected,2) then
      raise exception 'Sub-pay line total does not match the approved schedule';
    end if;
    line_total:=round((line->>'quantity')::numeric * expected,2);
    computed:=computed+line_total;
  end loop;
  if round((p_snapshot->>'total')::numeric,2) is distinct from round(computed,2) then
    raise exception 'Sub-pay total does not match its itemized lines';
  end if;
  select snapshot into existing from ez_private.sub_pay_snapshots
   where design_id=p_design_id and design_revision=p_revision;
  if existing is not null then
    if existing is distinct from p_snapshot then
      raise exception 'An immutable sub-pay snapshot already exists for this design revision';
    end if;
    return existing;
  end if;
  insert into ez_private.sub_pay_snapshots(
    design_id,design_revision,schedule_revision,snapshot,total,created_by
  ) values(
    p_design_id,p_revision,active_revision,p_snapshot,
    round((p_snapshot->>'total')::numeric,2),actor
  );
  return p_snapshot;
end
$$;

create function public.ez_save_sub_pay_snapshot(
  p_design_id uuid,
  p_revision integer,
  p_snapshot jsonb
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select ez_private.save_sub_pay_snapshot(p_design_id,p_revision,p_snapshot)
$$;

revoke all on function ez_private.save_sub_pay_snapshot(uuid,integer,jsonb),
  public.ez_save_sub_pay_snapshot(uuid,integer,jsonb) from public, anon;
grant execute on function ez_private.save_sub_pay_snapshot(uuid,integer,jsonb),
  public.ez_save_sub_pay_snapshot(uuid,integer,jsonb) to authenticated;
