// Run against the dedicated project with three disposable Auth fixtures (two staff, one non-staff).
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const {EZ_QA_FIXTURES,VITE_EZTAKEOFF_SUPABASE_URL:url,VITE_EZTAKEOFF_SUPABASE_PUBLISHABLE_KEY:key}=process.env;
assert(url && key && EZ_QA_FIXTURES,'Provide the dedicated project URL, publishable key and private fixture file.');
const users=JSON.parse(await fs.readFile(EZ_QA_FIXTURES,'utf8'));
const guest=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const clients=[];
try {
  for(const user of users) {
    const api=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const result=await api.auth.signInWithPassword({email:user.email,password:user.password});
    assert.ifError(result.error);
    assert.equal(result.data.user.id,user.id);
    clients.push(api);
  }
  const [owner,other,nonStaff]=clients;
  const id=randomUUID();
  const design={id,schemaVersion:1,revision:1,title:'Synthetic library QA',values:{}};
  const save=(api,expected)=>api.rpc('ez_save_project',{p_id:id,p_expected:expected,p_design:design});
  assert((await save(guest,0)).error);
  assert((await save(nonStaff,0)).error);
  assert.ifError((await save(owner,0)).error);
  assert((await save(other,1)).error);
  assert.deepEqual((await other.from('ez_projects').select('id').eq('id',id)).data,[]);
  const concurrent=await Promise.all([save(owner,1),save(owner,1)]);
  assert.equal(concurrent.filter(result=>!result.error).length,1);
  assert.deepEqual((await owner.from('ez_project_revisions').select('revision').eq('project_id',id).order('revision')).data,[{revision:1},{revision:2}]);
  assert.deepEqual((await other.from('ez_project_revisions').select('revision').eq('project_id',id)).data,[]);
  const path=id+'/house-photo', bucket=api=>api.storage.from('ez-property-photos');
  // One synthetic 1x1 pixel. No private or customer media.
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJp0AAAAASUVORK5CYII=','base64');
  assert.ifError((await bucket(owner).upload(path,pixel,{contentType:'image/png'})).error);
  assert.ifError((await bucket(owner).upload(path,pixel,{contentType:'image/png',upsert:true})).error);
  assert.equal((await bucket(owner).download(path)).data?.size,pixel.length);
  assert((await bucket(other).download(path)).error);
  assert((await bucket(guest).download(path)).error);
  assert((await bucket(other).upload(path,pixel,{contentType:'image/png',upsert:true})).error);
  assert.ifError((await bucket(owner).remove([path])).error);
  console.log('PASS live staff Auth, project isolation, revision history, concurrent saves and private photo access.');
  const token=()=>randomBytes(32).toString('hex');
  const link=async(raw,revision,editable=true)=>{
    const args={p_design:id,p_revision:revision,p_token_hash:createHash('sha256').update(raw).digest('hex'),
      p_days:1,p_editable:editable,p_options:{railingColor:['black','white']}};
    assert((await other.rpc('sns_review_create',args)).error);
    const result=await owner.rpc('sns_review_create',args);
    assert.ifError(result.error);
    return result.data.id;
  };
  const raw=token(), linkId=await link(raw,2);
  assert((await guest.rpc('sns_review_open',{p_token:token()})).error);
  const shared=await guest.rpc('sns_review_open',{p_token:raw});
  assert.ifError(shared.error);assert.equal(shared.data.snapshot.title,'Shared outdoor living design');
  assert.ifError((await guest.rpc('sns_review_view',{p_token:raw})).error);
  const submit=(color,expected)=>guest.rpc('sns_review_submit',{p_token:raw,p_expected:expected,p_patch:{railingColor:color}});
  assert((await submit('unknown',0)).error);assert.ifError((await submit('white',0)).error);assert((await submit('black',0)).error);
  const activity=(await owner.rpc('sns_review_list',{p_design:id})).data;
  assert(activity[0].opened_at && activity[0].viewed_at && activity[0].submitted_at);
  assert.deepEqual((await other.rpc('sns_review_list',{p_design:id})).data,[]);
  const accept={p_link:linkId,p_version:1};
  assert((await other.rpc('sns_review_accept',accept)).error);
  assert.ifError((await owner.rpc('sns_review_accept',accept)).error);
  assert((await owner.rpc('sns_review_accept',accept)).error);
  const accepted=(await owner.from('ez_projects').select('current_revision,design_json').eq('id',id).single()).data;
  assert.equal(accepted.current_revision,3);assert.equal(accepted.design_json.values.railingColor,'white');
  assert((await guest.rpc('sns_review_check',{p_token:raw})).error);
  const readonly=token(), readId=await link(readonly,3,false);
  assert.ifError((await guest.rpc('sns_review_open',{p_token:readonly})).error);
  assert((await guest.rpc('sns_review_submit',{p_token:readonly,p_patch:{railingColor:'white'},p_expected:0})).error);
  assert.ifError((await owner.rpc('sns_review_revoke',{p_link:readId})).error);
  assert((await guest.rpc('sns_review_open',{p_token:readonly})).error);
  console.log('PASS live authorized link creation, guest projection, restricted proposals, staff acceptance, activity, revision conflict and revocation.');
  const expiring=token(), expirationId=await link(expiring,3);
  await fs.writeFile(EZ_QA_FIXTURES+'.expiry',expiring,{mode:0o600});
  console.log('Synthetic expiry fixture '+expirationId);
} finally {
  await Promise.all(clients.map(api=>api.auth.signOut({scope:'local'})));
}
