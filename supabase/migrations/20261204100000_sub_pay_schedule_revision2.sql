-- Revision 2 of the private subcontractor paysheet.
-- Includes owner updates: 3-inch insulated cover $8, Picture Frame $5,
-- Add Drink Rail $10, Aluminum Railing $25, Wrap Post and beams $5, and the
-- corrected Privacy Wall unit label. Revision 1 rows remain immutable.
alter table ez_private.sub_pay_rates drop constraint if exists sub_pay_rates_pkey;
alter table ez_private.sub_pay_rates add primary key(rate_key,schedule_revision);

insert into ez_private.sub_pay_rates(rate_key,category,item,unit,unit_pay,schedule_revision,active)
values
  ('screen-framing','Screen Framing','Renaissance Screen Framing','PLF',20,2,true),
  ('screen-8ft-framing','Screen Framing','Screen at 8'' high w/ 2x2" framing','PLF',25,2,true),
  ('screen-chair-rail','Screen Framing','Chair Railings (Add)','PLF',4,2,true),
  ('screen-picket-railing','Screen Framing','Railing with Pickett','PLF',10,2,true),
  ('screen-insulated-kick','Screen Framing','Insulated Kick panel @2ft tall','linear ft',5,2,true),
  ('screen-trim-coil-kick','Screen Framing','Trim coil kick plate','linear ft',5,2,true),
  ('screen-insulated-trapezoid','Screen Framing','Insulated Trapezoid','linear ft',10,2,true),
  ('screen-suntex','Screen Framing','Suntex 80/90 (Add)','PLF',10,2,true),
  ('screen-arch-gable','Screen Framing','Screen Arches/Gables','PLF',35,2,true),
  ('screen-trap-high','Screen Framing','Screen Traps 10 Ft high or over','PLF',30,2,true),
  ('screen-under-deck','Screen Framing','Screen Under Decks (regular screen)','Per sqft',2.5,2,true),
  ('screen-replace-bad-wood','Screen Framing','Replace Bad Wood','PLF',3,2,true),
  ('screen-wrap-header','Screen Framing','Wrap Header with Aluminum','PLF',3,2,true),
  ('screen-post-3x3','Screen Framing','Replace Posts 3x3"','each',50,2,true),
  ('screen-post-4x4','Screen Framing','Replace Posts 4x4"','each',50,2,true),
  ('screen-post-6x6','Screen Framing','Replace Posts 6x6"','each',50,2,true),
  ('screen-post-8x8','Screen Framing','Replace Posts 8x8"','each',50,2,true),
  ('motorized-under-10','Motorized Units','Motorized Unit <10ft width/height','each',300,2,true),
  ('motorized-16-to-22','Motorized Units','Motorized Unit >16ft but <22ft','each',500,2,true),
  ('electrical-home-run','Electrical','Home run (connect at panel)','each',160,2,true),
  ('electrical-110-plug','Electrical','110 Plug (Add)','each',140,2,true),
  ('electrical-switch','Electrical','Switch (Add)','each',140,2,true),
  ('electrical-220-plug','Electrical','220 Plug (Add)','each',525,2,true),
  ('electrical-light','Electrical','Install Customer''s Light','each',105,2,true),
  ('electrical-fan','Electrical','Install Customer''s Ceiling Fan','each',210,2,true),
  ('electrical-gfci','Electrical','Install Outside GFCI''s','each',128,2,true),
  ('custom-underpinning','Custom Extras','Install Underpinning Vinyl','Per sqft',7,2,true),
  ('custom-mule-hide','Custom Extras','Mule Hide Shingles (10x10'')','Per square',85,2,true),
  ('custom-roof-shingles','Custom Extras','Shingles Attached to Roof','Per square',85,2,true),
  ('custom-gutters','Custom Extras','6" House Gutters','PLF',8,2,true),
  ('custom-footers','Custom Extras','Footers for System','each',50,2,true),
  ('custom-water-tap','Custom Extras','Water tap for sinks 10''','each',100,2,true),
  ('custom-tankless-water-heater','Custom Extras','Tankless Water Heater Install','each',100,2,true),
  ('custom-demo','Custom Extras','Tear Out / Demo','per sqft',2,2,true),
  ('custom-stain-paint','Custom Extras','Stain / Paint','Per sqft',4,2,true),
  ('cover-my-pergola-hercules','Cover My Pergola','Hercules system','Per sqft',4,2,true),
  ('cover-my-pergola-apollo','Cover My Pergola','Apollo System','Per sqft',3,2,true),
  ('patio-flat-minimum','Patio Covers','Flat Pan anything under 120sqft','Minimum',500,2,true),
  ('patio-flat-non-insulated','Patio Covers','Flat Pan / Non-insulated Wheat/White','Per sqft',4,2,true),
  ('patio-insulated-3','Patio Covers','3" Insulated Cover','Per sqft',8,2,true),
  ('patio-insulated-6','Patio Covers','6" Insulated Cover','Per sqft',10,2,true),
  ('patio-structural-gutter-beam','Patio Covers','Structural Gutter & Beam 24''','Each',200,2,true),
  ('patio-column-10x10','Patio Covers','10x10 Column','each',100,2,true),
  ('patio-column-8x8','Patio Covers','8x8 Column','each',90,2,true),
  ('patio-column-6x6','Patio Covers','6x6 Column','each',80,2,true),
  ('patio-custom-wood','Patio Covers','Custom wood structures','Per sqft',12,2,true),
  ('patio-gabled-aluminum','Patio Covers','Gabled Aluminum Structure','Per sqft',12,2,true),
  ('patio-lean-to','Patio Covers','Standard Lean to','Per sqft',8,2,true),
  ('patio-pt-pergola','Patio Covers','Standard PT Wood Pergola','Per sqft',5,2,true),
  ('patio-louvered','Patio Covers','Louvered Roof System','Per sqft',8,2,true),
  ('patio-tv-wall','Patio Covers','TV wall 3" Insulated Panel 4''wide','PLF',25,2,true),
  ('patio-privacy-wall','Patio Covers','Privacy Wall 2" tubes 2" spacing','Sqft length x height',3,2,true),
  ('sunroom-eze-breeze','Sunrooms','Eze Breeze Vinyl 4 Track','PLF',25,2,true),
  ('sunroom-transom','Sunrooms','Add Transom','PLF',10,2,true),
  ('sunroom-insulated-picture-door','Sunrooms','Insulated glass - horizontal sliders - Picture window kick panel - W/ door','PLF',25,2,true),
  ('sunroom-insulated-slider-door','Sunrooms','Insulated glass - horizontal sliders - Insulated Panel kick panel - W/ door','PLF',25,2,true),
  ('deck-pressure-treated','Decking','Pressure Treated Wood Decks','Per sqft',8,2,true),
  ('deck-pressure-treated-railing','Decking','Pressure Treated Wood railing','PLF',5,2,true),
  ('deck-skirting','Decking','Deck Skirting','Sqft',1,2,true),
  ('deck-trex-enhance','Decking','Trex Enhance','Per sqft',12,2,true),
  ('deck-composite','Decking','Composite Deck','Per sqft',12,2,true),
  ('deck-pvc','Decking','PVC Deck','Per sqft',12,2,true),
  ('deck-picture-frame','Decking','Picture Frame','PLF',5,2,true),
  ('deck-post-lights','Decking','Post Lights','Each',25,2,true),
  ('deck-add-drink-rail','Decking','Add Drink Rail','PLF',10,2,true),
  ('deck-lvp','Decking','LVP Flooring','Per sqft',2,2,true),
  ('deck-subfloor','Decking','Replace Decking with Subfloor','Per sqft',2,2,true),
  ('deck-skylights','Decking','Sky Lights','each',200,2,true),
  ('deck-cable-railing','Decking','Cable Railing','PLF',25,2,true),
  ('deck-vinyl-railing','Decking','Vinyl Railing','PLF',15,2,true),
  ('deck-aluminum-railing','Decking','Aluminum Railing','PLF',25,2,true),
  ('deck-budget-aluminum-railing','Decking','HomeDepot Budget Aluminum Railing','PLF',15,2,true),
  ('deck-aluminum-underdeck','Decking','Aluminum UnderDecking','Per sqft',6,2,true),
  ('deck-steel-underdeck','Decking','Steel wood grain UnderDecking','Per sqft',6,2,true),
  ('deck-tongue-groove-ceiling','Decking','Tongue & Groove Ceiling','Per sqft',3,2,true),
  ('deck-stair-footers','Decking','Install Footers per code *Stairpad*','each',50,2,true),
  ('deck-graspable-handrail','Decking','Graspable Handrail','linear foot',3,2,true),
  ('deck-wrap-post-beams','Decking','Wrap Post and beams','PLF',5,2,true),
  ('outdoor-concrete-large','Outdoor Living','Concrete > 400sqft','Per sqft',8,2,true),
  ('outdoor-concrete-steps','Outdoor Living','Concrete Steps 4'' Wide','each',115,2,true),
  ('outdoor-pavers','Outdoor Living','Pavers','Per sqft',6,2,true),
  ('outdoor-firepit','Outdoor Living','Firepit','each',345,2,true),
  ('outdoor-wood-fireplace','Outdoor Living','Custom Wood Burning Fireplace','Per sqft',20,2,true),
  ('outdoor-electric-fireplace','Outdoor Living','Electric Fireplace Insert','each',310,2,true),
  ('outdoor-kitchen','Outdoor Living','Outdoor Kitchen Block, Stucco, PVC Deck','Per sqft',10,2,true),
  ('outdoor-stone-veneer','Outdoor Living','Installing Stacked Stone Veneer','Per sqft',9,2,true),
  ('outdoor-retaining-wall','Outdoor Living','Retaining Wall','Per sqft',15.5,2,true),
  ('outdoor-stone-columns','Outdoor Living','Stone Columns 2x2x4','each',155,2,true),
  ('outdoor-fencing','Outdoor Living','Fencing','PLF',8,2,true),
  ('outdoor-rosetta-wall','Outdoor Living','Rosetta Out-Cropping retaining wall our Cost','Per sqft',20,2,true) ;

create table ez_private.sub_pay_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table ez_private.pending_sub_pay_admins (
  email text primary key check(email=lower(trim(email)) and email<>'')
);
alter table ez_private.sub_pay_admins enable row level security;
alter table ez_private.pending_sub_pay_admins enable row level security;
revoke all on ez_private.sub_pay_admins,ez_private.pending_sub_pay_admins from public,anon,authenticated;
insert into ez_private.pending_sub_pay_admins(email)
values('sergio@snsdesignbuild.com') on conflict do nothing;

create function ez_private.ensure_sub_pay_admin()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  email text;
begin
  if actor is null then return false; end if;
  if exists(select from ez_private.sub_pay_admins where user_id=actor) then return true; end if;
  select lower(u.email) into email from auth.users u
   where u.id=actor and u.email_confirmed_at is not null;
  if email is null or not exists(select from ez_private.pending_sub_pay_admins where pending_sub_pay_admins.email=email) then
    return false;
  end if;
  insert into ez_private.sub_pay_admins(user_id) values(actor) on conflict do nothing;
  delete from ez_private.pending_sub_pay_admins where pending_sub_pay_admins.email=email;
  return true;
end
$$;

create function ez_private.sub_pay_schedule()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  current_revision integer;
  payload jsonb;
begin
  if actor is null or not exists(select from ez_private.staff where user_id=actor) then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  select max(schedule_revision) into current_revision from ez_private.sub_pay_rates;
  select jsonb_agg(jsonb_build_object(
    'key',rate_key,'category',category,'item',item,'unit',unit,
    'unitPay',unit_pay,'active',active
  ) order by category,item) into payload
    from ez_private.sub_pay_rates
   where schedule_revision=current_revision;
  return jsonb_build_object('revision',current_revision,'rates',coalesce(payload,'[]'::jsonb));
end
$$;

create function ez_private.save_sub_pay_schedule(
  p_expected_revision integer,
  p_rates jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  current_revision integer;
  next_revision integer;
  row jsonb;
  row_count integer;
begin
  if actor is null or not ez_private.ensure_sub_pay_admin() then
    raise exception 'Master sub-pay administrator access required' using errcode='42501';
  end if;
  if p_expected_revision is null or p_rates is null or jsonb_typeof(p_rates)<>'array'
    or jsonb_array_length(p_rates)<1 or jsonb_array_length(p_rates)>500 then
    raise exception 'Invalid sub-pay schedule';
  end if;
  select max(schedule_revision) into current_revision from ez_private.sub_pay_rates;
  if p_expected_revision is distinct from current_revision then
    raise exception 'Sub-pay schedule changed. Reload before saving.' using errcode='40001';
  end if;
  select count(*) into row_count from jsonb_array_elements(p_rates);
  if exists(select 1 from (
    select value->>'key' as rate_key,count(*) as duplicates
      from jsonb_array_elements(p_rates) group by value->>'key' having count(*)>1
  ) duplicate_keys) then raise exception 'Sub-pay keys must be unique'; end if;
  if not exists(select 1 from jsonb_array_elements(p_rates) value
    where not (value ? 'active') or coalesce((value->>'active')::boolean,true)) then
    raise exception 'Keep at least one active sub-pay rate';
  end if;
  for row in select value from jsonb_array_elements(p_rates) loop
    if jsonb_typeof(row)<>'object'
      or coalesce(length(row->>'key'),0)<1 or length(row->>'key')>80
      or row->>'key' !~ '^[a-z0-9-]+$'
      or coalesce(length(row->>'category'),0)<1 or length(row->>'category')>120
      or coalesce(length(row->>'item'),0)<1 or length(row->>'item')>240
      or coalesce(length(row->>'unit'),0)<1 or length(row->>'unit')>80
      or jsonb_typeof(row->'unitPay')<>'number'
      or (row->>'unitPay')::numeric<0
      or (row ? 'active' and jsonb_typeof(row->'active')<>'boolean') then
      raise exception 'Invalid sub-pay rate row';
    end if;
  end loop;
  next_revision:=current_revision+1;
  insert into ez_private.sub_pay_rates(rate_key,category,item,unit,unit_pay,schedule_revision,active)
  select value->>'key',value->>'category',value->>'item',value->>'unit',
    (value->>'unitPay')::numeric,next_revision,coalesce((value->>'active')::boolean,true)
    from jsonb_array_elements(p_rates);
  return ez_private.sub_pay_schedule();
end
$$;

create function public.ez_sub_pay_schedule()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select ez_private.sub_pay_schedule()
$$;
create function public.ez_save_sub_pay_schedule(p_expected_revision integer,p_rates jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select ez_private.save_sub_pay_schedule(p_expected_revision,p_rates)
$$;
revoke all on function ez_private.ensure_sub_pay_admin(),ez_private.sub_pay_schedule(),
  ez_private.save_sub_pay_schedule(integer,jsonb),public.ez_sub_pay_schedule(),
  public.ez_save_sub_pay_schedule(integer,jsonb) from public,anon;
grant execute on function ez_private.ensure_sub_pay_admin(),ez_private.sub_pay_schedule(),
  ez_private.save_sub_pay_schedule(integer,jsonb),public.ez_sub_pay_schedule(),
  public.ez_save_sub_pay_schedule(integer,jsonb) to authenticated;
