-- Revision 3 of the private subcontractor paysheet.
-- Owner-confirmed updates:
--   Fresco patio cover: $10/sqft
--   Aria patio cover: $8/sqft
--   Solé patio cover: $12/sqft (not a Motorized Units bracket)
--   Concrete at or below 400 sqft: $10/sqft
-- Measured screen/enclosure labor uses the existing Renaissance Screen
-- Framing row ($20/PLF), so no duplicate rate row is introduced.

insert into ez_private.sub_pay_rates(rate_key,category,item,unit,unit_pay,schedule_revision,active)
select rate_key,category,item,unit,unit_pay,3,active
  from ez_private.sub_pay_rates
 where schedule_revision=2
on conflict (rate_key,schedule_revision) do nothing;

insert into ez_private.sub_pay_rates(rate_key,category,item,unit,unit_pay,schedule_revision,active)
values
  ('patio-fresco','Patio Covers','Fresco patio cover','Per sqft',10,3,true),
  ('patio-aria','Patio Covers','Aria patio cover','Per sqft',8,3,true),
  ('patio-sole','Patio Covers','Solé patio cover','Per sqft',12,3,true),
  ('outdoor-concrete-small','Outdoor Living','Concrete 400sqft or less','Per sqft',10,3,true)
on conflict (rate_key,schedule_revision) do nothing;
