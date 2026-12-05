"""Generate a rollback-only SQL integration test of the exact draft.
No access to existing quote/design tables, no persistent objects, no data export.
Execute only on an isolated PostgreSQL/Supabase test connection with anon and
 authenticated roles and auth.uid(), or use --standalone on disposable Postgres.
Do not enable the customer portal based on this test alone (Data API, concurrent
requests, exact geometry parity and privacy still require staging).
"""
import argparse
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parent
SCHEMA='sns_r7_isolated_qa'
PRIVATE='sns_r7_isolated_qa_private'

def build(standalone=False):
    draft=(ROOT/'draft.sql').read_text(encoding='utf-8')
    assert len(re.findall(r'^begin;\s*$',draft,re.M|re.I))==1
    assert len(re.findall(r'^rollback;\s*$',draft,re.M|re.I))==1
    draft=re.sub(r'^\s*(begin|rollback);\s*$', '',draft,flags=re.M|re.I)
    draft=draft.replace('sns_client_review_private',PRIVATE)
    draft=re.sub(r'\bpublic\.(quotes|quote_designs|quote_lines|sns_[a-z0-9_]+)\b', r'%s.\1' % SCHEMA, draft)
    # Restrict the transformed draft to its disposable schemas; never run against quote data.
    if 'public.' in draft or 'sns_client_review_private' in draft:raise RuntimeError('Non-isolated SQL reference')
    setup='''begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
'''
    if standalone:
        setup+='''create role anon nologin; create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
'''
    setup+=f'''create schema {SCHEMA};
revoke all on schema {SCHEMA} from public;
grant usage on schema {SCHEMA} to anon,authenticated;
create table {SCHEMA}.quotes(id uuid primary key,owner_id uuid,cash_price numeric,financing_price numeric,tier text,sold_at timestamptz);
insert into {SCHEMA}.quotes values ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111',2400,2600,'5%',null);
create table {SCHEMA}.quote_lines(id uuid,quote_id uuid,category text,service_name text,service_key text,unit text,quantity numeric,unit_price numeric,line_total numeric,created_at timestamptz);
create function {SCHEMA}.sns_my_quote_ids_v404() returns uuid[] language sql security definer set search_path='' as $$ select array(select q.id from {SCHEMA}.quotes q where q.owner_id=auth.uid() or (q.id='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb' and auth.uid()='33333333-3333-4333-8333-333333333333')) $$;
create table {SCHEMA}.quote_designs(id uuid primary key,owner_id uuid not null,current_revision integer not null,design_json jsonb not null,quote_id uuid default 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',accepted_revision integer);
revoke all on {SCHEMA}.quote_designs from public,anon,authenticated;
insert into {SCHEMA}.quote_designs values ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',2,'{{"schemaVersion":1,"id":"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa","revision":7,"ghlContactId":"fixture-lead","kind":"deck","coverFamily":"none","client":{{"name":"PRIVATE_MARKER","address":"PRIVATE_MARKER"}},"title":"PRIVATE_MARKER","values":{{"quickWidth":16,"quickProjection":12,"deckHeight":4,"deckingMaterial":"TimberTech Vintage - Coastline","propertySitePlan":"PRIVATE_MARKER","housePhotoFacade":"PRIVATE_MARKER"}},"estimatingResponse":{{"private":"PRIVATE_MARKER"}}}}'::jsonb);
'''
    # Store only synthetic data. Test the actual wrapper permissions and capability checks.
    tests=f'''
create function {SCHEMA}.check_true(p boolean, label text) returns void language plpgsql security invoker set search_path=pg_catalog as $$ begin if p is distinct from true then raise exception 'FAIL: %',label;end if;end $$;
create function {SCHEMA}.expect_failure(statement text,label text) returns void language plpgsql security invoker set search_path=pg_catalog as $$ begin begin execute statement;exception when others then return;end;raise exception 'FAIL: % unexpectedly succeeded',label;end $$;
grant execute on function {SCHEMA}.check_true(boolean,text),{SCHEMA}.expect_failure(text,text) to anon,authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
set local role authenticated;
select {SCHEMA}.check_true({SCHEMA}.sns_review_preview_snapshot_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2)->>'title'='Shared outdoor living design','owner preflight projects the guest model');
select {SCHEMA}.check_true({SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')='[]'::jsonb,'preflight generates no shared link');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_preview_snapshot_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',1)$q$,'stale preflight');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',1,repeat('0',64),14,true,'{{}}')$q$,'stale revision');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,repeat('0',64),31,true,'{{}}')$q$,'overlong expiry');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,repeat('0',64),14,true,'{{"deckHeight":["40"]}}')$q$,'unapproved edit field');
select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'),14,true,'{{"deckingMaterial":["TimberTech Vintage - Weathered Teak","TimberTech Vintage - English Walnut"]}}');
select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,encode(sha256(convert_to(repeat('b',64),'UTF8')),'hex'),14,false,'{{"deckingMaterial":["TimberTech Vintage - Weathered Teak"]}}');
select {SCHEMA}.check_true(jsonb_array_length({SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'))=2,'owner list');
select {SCHEMA}.check_true({SCHEMA}.sns_quote_design_activity_v1(array['bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'::uuid])->0->>'view_count'='0','issued with zero views');
select {SCHEMA}.check_true(not ({SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')::text like '%token_hash%'),'owner hash secrecy');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_preview_snapshot_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2)$q$,'other rep cannot preview');
select {SCHEMA}.check_true({SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')='[]'::jsonb,'other owner list');
select {SCHEMA}.check_true({SCHEMA}.sns_quote_design_activity_v1(array['bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'::uuid])='[]'::jsonb,'other rep cannot see quote activity');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,repeat('0',64),14,true,'{{}}')$q$,'other owner create');
reset role;
select set_config('sns.qa.link',(select id::text from {PRIVATE}.links where editable),true);
set local role authenticated;
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_revoke(current_setting('sns.qa.link')::uuid)$q$,'other owner revoke');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
select {SCHEMA}.expect_failure($q$select token_hash from {PRIVATE}.links$q$,'guest token read');
select {SCHEMA}.expect_failure($q$update {PRIVATE}.links set revoked_at=now()$q$,'guest table write');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')$q$,'guest owner RPC');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_open(repeat('c',64))$q$,'wrong token');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_open('invalid')$q$,'malformed token');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_view(repeat('a',64))$q$,'view before open');
select {SCHEMA}.check_true(not ({SCHEMA}.sns_review_open(repeat('a',64))::text like '%PRIVATE_MARKER%'),'private fields excluded');
select {SCHEMA}.check_true({SCHEMA}.sns_review_check(repeat('a',64))->>'active'='true','active token');
select {SCHEMA}.sns_review_view(repeat('a',64));
select {SCHEMA}.sns_review_view(repeat('a',64));
select {SCHEMA}.sns_review_visit_v1(repeat('a',64),'33333333-3333-4333-8333-333333333333');
select {SCHEMA}.sns_review_visit_v1(repeat('a',64),'33333333-3333-4333-8333-333333333333');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_quote_design_activity_v1(array['bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'::uuid])$q$,'guest cannot inspect quote activity');
select {SCHEMA}.check_true(not ({SCHEMA}.sns_review_open(repeat('a',64)) ?| array['issued_estimate','issued_cash_price','issued_lines','quote_id']),'staff pricing stays private');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckHeight":"40"}}',0)$q$,'structural proposal denied');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckingMaterial":"Unknown"}}',0)$q$,'unknown option denied');
select {SCHEMA}.check_true({SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckingMaterial":"TimberTech Vintage - Weathered Teak"}}',0)->>'proposal_version'='1','accepted proposal');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckingMaterial":"TimberTech Vintage - English Walnut"}}',0)$q$,'stale proposal conflict');
select {SCHEMA}.check_true({SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckingMaterial":"TimberTech Vintage - Weathered Teak"}}',1)->>'proposal_version'='1','idempotent proposal');
select {SCHEMA}.sns_review_open(repeat('b',64));
select {SCHEMA}.check_true({SCHEMA}.sns_review_submit(repeat('a',64),'{{"deckingMaterial":"TimberTech Vintage - English Walnut"}}',1)->>'proposal_version'='2','second distinct edit');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_submit(repeat('b',64),'{{"deckingMaterial":"TimberTech Vintage - Weathered Teak"}}',0)$q$,'read-only proposal denied');
reset role;
select {SCHEMA}.check_true((select count(*) from {PRIVATE}.proposals)=2,'proposal history');
update {SCHEMA}.quotes set cash_price=9999;
select {SCHEMA}.check_true((select design_json->'values'->>'deckingMaterial' from {SCHEMA}.quote_designs)='TimberTech Vintage - Coastline','original unchanged');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select {SCHEMA}.check_true({SCHEMA}.sns_review_preview_snapshot_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2)->>'kind'='deck','shared rep preflight');
select {SCHEMA}.check_true(jsonb_array_length({SCHEMA}.sns_review_list('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'))=2,'shared rep sees both links');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_revoke(current_setting('sns.qa.link')::uuid)$q$,'shared rep cannot revoke another issuer link');
-- The same geometry can be reissued at a new price before an earlier proposal is reviewed.
select {SCHEMA}.sns_review_create('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',2,encode(sha256(convert_to(repeat('c',64),'UTF8')),'hex'),14,false,'{{}}');
select {SCHEMA}.check_true((r->>'view_count')::int=2 and jsonb_array_length(r->'view_times')=2 and (r->>'edit_count')::int=2
 and jsonb_array_length(r->'edit_times')=2 and r->>'issued_cash_price'='2400' and r->'proposal'->>'deckingMaterial'='TimberTech Vintage - English Walnut','timestamped activity and immutable issued price')
 from (select {SCHEMA}.sns_quote_design_activity_v1(array['bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'::uuid])->0 r) results;
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_accept(current_setting('sns.qa.link')::uuid,1)$q$,'stale approval');
select set_config('sns.qa.handoff','{{"schemaVersion":1,"messageType":"sns.eztakeoff.estimate-request","projectId":"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa","revision":8,"customer":{{"ghlContactId":"fixture-lead"}},"geometry":{{"areaSqFt":192}},"selections":{{"deckingMaterial":"TimberTech Vintage - English Walnut"}},"materials":[{{"name":"Deck board","quantity":12,"unit":"each"}}],"blockers":[],"assumptions":[]}}',true);
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_accept_priced_v1(current_setting('sns.qa.link')::uuid,2,jsonb_set(current_setting('sns.qa.handoff')::jsonb,'{{customer,ghlContactId}}','"other-lead"'))$q$,'refuse another lead for approval');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_accept_priced_v1(current_setting('sns.qa.link')::uuid,2,jsonb_set(current_setting('sns.qa.handoff')::jsonb,'{{selections,deckingMaterial}}','"TimberTech Vintage - Weathered Teak"'))$q$,'refuse takeoff from an earlier finish');
select {SCHEMA}.check_true({SCHEMA}.sns_review_accept_priced_v1(current_setting('sns.qa.link')::uuid,2,current_setting('sns.qa.handoff')::jsonb)=3,'staff accepts exact proposal and takeoff in one revision');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_accept(current_setting('sns.qa.link')::uuid,2)$q$,'duplicate approval');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select {SCHEMA}.check_true({SCHEMA}.sns_review_revoke(current_setting('sns.qa.link')::uuid)->>'revoked'='true','owner revoke');
reset role;
select {SCHEMA}.check_true((select current_revision=3 and design_json#>>'{{estimateHandoff,revision}}'='8'
 and design_json#>>'{{estimateHandoff,selections,deckingMaterial}}'='TimberTech Vintage - English Walnut'
 and design_json#>>'{{estimateHandoff,exportedAt}}'=design_json->>'updatedAt' and design_json->'estimatingResponse'='null'::jsonb
 from {SCHEMA}.quote_designs where id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),'atomic accepted takeoff and stale price removal');
update {PRIVATE}.links set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where not editable;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_open(repeat('a',64))$q$,'revoked rejected');
select {SCHEMA}.expect_failure($q$select {SCHEMA}.sns_review_open(repeat('b',64))$q$,'expired rejected');
reset role;
rollback;
select 'PASS synthetic rollback-only SQL authorization cases (not live Data API or browser tests)' as result;
'''
    return setup+draft+tests
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--standalone',action='store_true');args=parser.parse_args()
    sys.stdout.write(build(args.standalone))
