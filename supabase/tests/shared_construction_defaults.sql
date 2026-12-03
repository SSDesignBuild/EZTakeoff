-- Run on the migrated EZTakeoff database. All fixture writes roll back.
begin;
insert into auth.users(id,email,invited_at,email_confirmed_at) values
 ('e7aa0000-aaaa-4040-8aaa-000000000001','ez-admin-fixture@example.invalid',now(),null),
 ('e7aa0000-aaaa-4040-8aaa-000000000002','ez-staff-fixture@example.invalid',null,now());
insert into ez_private.staff(user_id) values('e7aa0000-aaaa-4040-8aaa-000000000002');
insert into ez_private.pending_defaults_admins(email) values('ez-admin-fixture@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','e7aa0000-aaaa-4040-8aaa-000000000001',true);
do $$ begin begin perform public.ez_construction_defaults(); raise exception 'Unconfirmed account accepted'; exception when insufficient_privilege then null;end;end $$;
reset role;
update auth.users set email_confirmed_at=now() where id='e7aa0000-aaaa-4040-8aaa-000000000001';
set local role authenticated;
do $$ declare result jsonb; rev integer; begin
result:=public.ez_construction_defaults(); if not (result->>'editable')::boolean then raise exception 'Manager claim failed';end if;
rev:=(result->>'revision')::integer;
result:=public.ez_construction_defaults(rev,'{"woodBeamPlies":3}');
if result->'preferences'->>'woodBeamPlies'<>'3' then raise exception 'Save failed';end if;
begin perform public.ez_construction_defaults(rev,'{}'); raise exception 'Stale revision accepted';exception when serialization_failure then null;end;
begin perform public.ez_construction_defaults(rev+1,'{"invalidKey":1}'); raise exception 'Invalid key accepted';exception when raise_exception then if sqlerrm<>'Unknown or invalid preference' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','e7aa0000-aaaa-4040-8aaa-000000000002',true);
do $$ declare result jsonb; begin result:=public.ez_construction_defaults();
if (result->>'editable')::boolean or result->'preferences'->>'woodBeamPlies'<>'3' then raise exception 'Cross-account read failed';end if;
begin perform public.ez_construction_defaults((result->>'revision')::integer,'{}');raise exception 'Read-only account saved';exception when insufficient_privilege then null;end;
end $$;
set local role anon;
do $$ begin begin perform public.ez_construction_defaults();raise exception 'Anonymous read accepted';exception when insufficient_privilege then null;end;end $$;
reset role;
do $$ begin if exists(select from ez_private.pending_defaults_admins where email='ez-admin-fixture@example.invalid') then raise exception 'Reservation not consumed';end if;end $$;
select 'verified manager activation, cross-account read, editor write, anonymous/reader denial, stale and invalid rejection' as passed;
rollback;
