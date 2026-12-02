const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),sql=fs.readFileSync(path.join(root,'backend/client-review/draft.sql'),'utf8'),gate=fs.readFileSync(path.join(root,'src/lib/clientReviewFeature.ts'),'utf8');
assert.ok(/rollback;\s*$/i.test(sql),'draft must not commit');
for(const table of ['links','proposals']){assert.ok(sql.includes(`alter table sns_client_review_private.${table} enable row level security`));assert.ok(sql.includes(`revoke all on sns_client_review_private.${table} from public, anon, authenticated`));}
assert.ok(sql.includes('owner_id=auth.uid()'));assert.ok(sql.includes('token_hash=h'));assert.ok(sql.includes('l.expires_at<=now_at'));assert.ok(sql.includes('l.revoked_at is not null'));assert.ok(sql.includes('p_expected is distinct from l.proposal_version'));assert.ok(sql.includes('set search_path=pg_catalog'));assert.ok(sql.includes('Unsupported review design scope'));assert.ok(!sql.includes('service_role'));
assert.match(gate,/clientReviewEnabled=\(\)=>false/);
console.log('PASS draft rollback, private RLS and ACL, capability/expiry/ownership guards and fail-closed feature contract (static checks; isolated SQL execution still required).');
