/* The workspace must check the Estimator profile before retaining a token or
 * allowing any cloud request. These are synthetic network responses only. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const test=require('node:test');
const ts=require('typescript');

const userId='11111111-1111-4111-8111-111111111111';
const root='https://role-gate-fixture.supabase.co';
const storage=new Map();
const sessionStorage={
 getItem:key=>storage.get(key)??null,
 setItem:(key,value)=>storage.set(key,String(value)),
 removeItem:key=>storage.delete(key),
};
global.window={sessionStorage,dispatchEvent:()=>{}};

function loadCloud(){
 const source=fs.readFileSync('src/lib/consultationCloud.ts','utf8')
  .replaceAll('import.meta.env','__fixtureEnv');
 const js=ts.transpileModule(source,{fileName:'consultationCloud.ts',compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
 }}).outputText;
 const entry={exports:{}};
 new Function('require','module','exports','__fixtureEnv',js)(id=>{
  if(id==='./estimatingBridge')return {};
  if(id==='./estimatorContact')return {estimatorContacts:rows=>rows};
  throw Error('Unexpected cloud dependency: '+id);
 },entry,entry.exports,{VITE_SUPABASE_URL:root,VITE_SUPABASE_PUBLISHABLE_KEY:'public-fixture'});
 return entry.exports;
}

test('pending, missing and revoked Estimator roles cannot enter EZTakeoff or call cloud designs',async()=>{
 let role='pending',profileVisible=true,designRequests=0,profileRequests=0;
 const payload=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 global.fetch=async(input,options={})=>{
  const url=new URL(String(input));
  assert.equal(url.origin,root);
  if(url.pathname==='/auth/v1/token')return payload({
   access_token:'fixture-token',refresh_token:'fixture-refresh',expires_in:3600,
   user:{id:userId,email:'staff@example.invalid'},
  });
  if(url.pathname==='/auth/v1/user')return payload({id:userId,email:'staff@example.invalid'});
  if(url.pathname==='/rest/v1/profiles'){
   profileRequests++;
   assert.equal(url.searchParams.get('id'),'eq.'+userId);
   assert.equal(options.headers.Authorization,'Bearer fixture-token');
   return payload(profileVisible?[{id:userId,role}]:[]);
  }
  if(url.pathname==='/rest/v1/quote_designs'){
   designRequests++;
   return payload([]);
  }
  throw Error('Unexpected request: '+url.pathname);
 };

 const cloud=loadCloud();
 await assert.rejects(cloud.signInEstimator('staff@example.invalid','synthetic-password'),/waiting for admin approval/);
 assert.equal(storage.size,0,'pending sign-in must not persist its token');
 await assert.rejects(cloud.listEstimatorDesigns(),/Sign in using your Estimator account/);
 assert.equal(designRequests,0);

 // Older builds could have stored a token before checking the user's role.
 storage.set('sns-estimator-cloud-session-v1',JSON.stringify({
  access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Date.now()+3600000,
  user:{id:userId,email:'staff@example.invalid'},
 }));
 await assert.rejects(cloud.validateWorkspaceUser(),/waiting for admin approval/);
 await assert.rejects(cloud.listEstimatorDesigns(),/waiting for admin approval/);
 assert.equal(designRequests,0,'a restored pending token must never reach design APIs');

 profileVisible=false;
 await assert.rejects(cloud.validateWorkspaceUser(),/waiting for admin approval/);
 profileVisible=true;
 role='unknown-role';
 await assert.rejects(cloud.validateWorkspaceUser(),/waiting for admin approval/);
 assert.equal(designRequests,0);

 role='sales_rep';
 assert.equal((await cloud.signInEstimator('staff@example.invalid','synthetic-password')).id,userId);
 assert.ok(storage.has('sns-estimator-cloud-session-v1'),'approved sign-in retains the shared Estimator session');
 assert.equal((await cloud.validateWorkspaceUser()).id,userId);
 assert.deepEqual(await cloud.listEstimatorDesigns(),[]);
 assert.equal(designRequests,1,'an approved role can access its cloud designs');

 role='pending';
 await assert.rejects(cloud.listEstimatorDesigns(),/waiting for admin approval/);
 assert.equal(designRequests,1,'revocation must deny the next cloud request');
 assert.ok(profileRequests>=7,'approval is checked for each cloud request');
});

test('embedded Estimator session also rejects pending roles before entering the workspace',async()=>{
 storage.clear();
 const cloud=loadCloud();
 const token='header.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.signature';
 let role='pending';
 global.fetch=async input=>{
  const path=new URL(String(input)).pathname;
  if(path==='/auth/v1/user')return new Response(JSON.stringify({id:userId,email:'staff@example.invalid'}));
  if(path==='/rest/v1/profiles')return new Response(JSON.stringify([{id:userId,role}]));
  throw Error('Unexpected request: '+path);
 };
 await assert.rejects(cloud.estimatorHostSession(token,'https://snsestimating.netlify.app',()=>true),/waiting for admin approval/);
 assert.equal(cloud.currentEstimatorHost(),'');
 assert.equal(cloud.currentCloudUser(),null);
 role='manager';
 assert.equal((await cloud.estimatorHostSession(token,'https://snsestimating.netlify.app',()=>true)).id,userId);
 assert.equal(cloud.currentEstimatorHost(),'https://snsestimating.netlify.app');
});
