/* S&S Estimator cloud integration regression contracts. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const api=read('src/lib/consultationCloud.ts');
const ui=read('src/components/ConsultationCloudPanel.tsx');
const signIn=read('src/components/EstimatorSignInForm.tsx');
const access=read('src/components/WorkspaceAccess.tsx');
const app=read('src/App.tsx');
const legacyRecovery=read('src/components/StaffLibrary.tsx');
const companyDefaults=read('src/lib/companyConstructionDefaults.ts');
const settings=read('src/components/ConstructionPreferencesDialog.tsx');
const studio=read('src/components/ConsultationStudio.tsx');
const bridge=read('src/lib/estimatingBridge.ts');
const load=require('./load-project-ts.cjs');
const {estimatorContacts}=load('src/lib/estimatorContact');
const {makeConsultationProject,updateConsultation}=load('src/lib/consultationProject');
const {createEstimateHandoff,parseEstimateResponse}=load('src/lib/estimatingBridge');
const [lead]=estimatorContacts([{id:'synthetic-lead',name:' QA Client ',address1:'1 Example Road',city:'La Vergne',state:'TN',postal_code:'37086',country:'US',email:'qa@example.invalid',phone:'555-0100',source_raw:'internal'},{id:'missing-name'}]);
assert.deepEqual(lead,{id:'synthetic-lead',name:'QA Client',address:'1 Example Road, La Vergne, TN 37086',email:'qa@example.invalid',phone:'555-0100'});
const {id,...client}=lead,design=makeConsultationProject('qa-design');
const savedPrice={schemaVersion:1,projectId:design.id,requestRevision:design.revision,
 externalEstimateId:'saved-quote',quotedAt:'2026-12-03T12:00:00Z',
 tiers:[{id:'tier5',name:'5%',scope:'Saved Estimator quote',price:100,financingPrice:120,
 currency:'USD',includedOptions:[]}]};
assert.equal(parseEstimateResponse(JSON.stringify({...savedPrice,financingEnabled:true}),design).financingEnabled,true);
assert.equal(parseEstimateResponse(JSON.stringify({...savedPrice,financingEnabled:true}),design).selectedTierId,null);
assert.equal(parseEstimateResponse(JSON.stringify({...savedPrice,financingEnabled:true}),design,'authenticated-rpc').selectedTierId,'tier5');
assert.equal(parseEstimateResponse(JSON.stringify({...savedPrice,financingEnabled:false}),design).financingEnabled,false);
assert.equal(parseEstimateResponse(JSON.stringify(savedPrice),design).financingEnabled,false,
 'A manual or older price response without a saved financing flag must show cash');
assert.throws(()=>parseEstimateResponse(JSON.stringify({...savedPrice,financingEnabled:'true'}),design),
 /Financing choice must be true or false/);
const linked=updateConsultation({...design,estimatingResponse:{externalEstimateId:'older'}},{ghlContactId:id,client});
assert.equal(linked.estimatingResponse,null);
assert.equal(linked.revision,design.revision+1);
assert.deepEqual(createEstimateHandoff(linked).customer,{...client,ghlContactId:id});
assert.ok(api.includes('VITE_SUPABASE_URL')&&api.includes('VITE_SUPABASE_PUBLISHABLE_KEY'),
 'Use the scoped Estimator connection, not private credentials');
assert.ok(!/service[_-]?role|SUPABASE_SERVICE|apikey:\\s*['"]eyJ/i.test(api),
 'Never ship privileged service role credentials');
assert.ok(api.includes('sessionStorage')&&api.includes('grant_type=password')&&
 api.includes('grant_type=refresh_token'), 'Use Estimator Supabase Auth session refresh');
assert.ok(access.includes('<EstimatorSignInForm workspace/>')&&
 !access.includes('sharedLogin')&&!access.includes('Continue with S&amp;S Estimator')&&
 access.includes("e.data?.type!=='sns.studio.session.v1'")&&access.includes('estimatorPriceBridgeOrigin'),
 'The EZTakeoff arrival screen signs in directly while Estimator-hosted sessions remain supported');
assert.ok(app.includes("location.pathname==='/staff/invite'" )&&
 app.includes('<LegacyStaffInvitationNotice/>')&&!app.includes('<StaffInvitation/>')&&
 !fs.existsSync('src/components/StaffInvitation.tsx'),
 'Retired staff invitation links must not expose a second password screen');
assert.ok(!/signInWithPassword|resetPasswordForEmail|type=["']password["']/.test(legacyRecovery)&&
 legacyRecovery.includes('staffClient.auth.getUser()')&&
 legacyRecovery.includes('toLowerCase()!==estimatorEmail')&&
 !legacyRecovery.includes('saveStaffDesign'),
 'Legacy library recovery is read-only for a verified matching account and never requests second credentials');
assert.ok(!settings.includes('companyConstructionDefaults({')&&
 settings.includes('saveConstructionPreferences(values)')&&
 !companyDefaults.includes('p_expected')&&
 companyDefaults.includes("staffClient.rpc('ez_construction_defaults',{})"),
 'Construction settings may read matching legacy defaults but save only on this device');
assert.ok(api.includes('return=representation')&&
 api.includes('current_revision=eq.')&&api.includes('cloudRevision+1'),
 'Optimistic concurrency must prevent cross-device edits from overwriting');
assert.ok(api.includes('estimatingResponse:null,photoPresent:false'),
 'Cloud cannot carry stale estimator price or homeowner photo metadata');
assert.ok(ui.includes('An existing cloud design already has this ID. Load its current revision')&&
 ui.includes('accepted_revision')&&signIn.includes('signInEstimator'),
 'Cloud UI must prevent blind overwrite and accepted-design editing');
assert.ok(ui.includes('Quote ID must be an Estimator quote UUID.')&&
 ui.includes('onOpen('), 'Estimator quote IDs and explicit cloud restoration required');
assert.ok(!ui.includes('<EstimatorSignInForm/>')&&
 ui.includes('Return to the sign-in screen'),
 'A stale cloud-panel session must return to the single workspace login');
assert.ok(legacyRecovery.includes('onOpen({...row.design_json,photoPresent:true})')&&
 studio.includes('prior?.photoPresent??remote.photoPresent??false'),
 'Restoring a legacy private photo opens its design with local photo presence retained');
assert.ok(studio.includes('ConsultationCloudPanel')&&
 studio.includes("navigate('/consultation/'+remote.id)"),
 'Cloud library must be integrated into the sales consultation route');
assert.ok(bridge.includes('photoAttachedToThisPayload:false'),
 'Prices and geometry handoff must not contain house photographs');
assert.ok(api.includes("const PHOTO_BUCKET='sns-design-private'")&&
  api.includes('uploadEstimatorHousePhoto')&&api.includes('downloadEstimatorHousePhoto')&&
  api.includes('/storage/v1/object/authenticated/'),
 'Optional house-photo sync must use the private Estimator bucket and authenticated routes');
assert.ok(ui.includes('Upload home photo privately')&&
  ui.includes('Restore private cloud photo')&&
  ui.includes('readHousePhoto')&&ui.includes('saveHousePhoto'),
 'Home photos must sync separately from public design JSON only when requested');
assert.ok(studio.includes('onPhotoRestored')&&studio.includes('prior?.photoPresent??remote.photoPresent??false'),
 'Cross-device photo restoration should not accidentally clear existing local media');
console.log('PASS Estimator Auth, quote-linked private design JSON, conflict and security guards');

require('node:test')('dedicated staff invitation and recovery bind to the verified account',async()=>{
 const {readStaffInvitation,confirmStaffInvitation,markStaffPasswordSaved,finishStaffInvitation}=require('./load-project-ts.cjs')('src/lib/staffInvitation');
 const stored=new Map(),storage={getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
 let account={id:'fixture-a',email:'staff@example.invalid',invited_at:'2026-01-01',email_confirmed_at:'2026-01-01'};
 const result=()=>({data:{user:account},error:null});
 const auth={getUser:async()=>result(),setSession:async()=>result(),verifyOtp:async()=>result()};
 const invite=readStaffInvitation('','#type=invite&access_token=local-test&refresh_token=local-test');
 assert.equal((await confirmStaffInvitation(auth,invite,storage)).id,'fixture-a');
 assert.equal((await confirmStaffInvitation(auth,null,storage)).id,'fixture-a');
 markStaffPasswordSaved(storage,{purpose:'invite',id:'fixture-a'});
 assert.equal((await confirmStaffInvitation(auth,null,storage)).passwordSaved,true);
 account={...account,id:'fixture-b'};
 await assert.rejects(confirmStaffInvitation(auth,null,storage));
 account={...account,invited_at:null};
 await assert.rejects(confirmStaffInvitation(auth,invite,storage));
 const recovery=readStaffInvitation('?token_hash=fixture&type=recovery','');
 assert.equal((await confirmStaffInvitation(auth,recovery,storage)).purpose,'recovery');
 await assert.rejects(confirmStaffInvitation(auth,readStaffInvitation('','#error=access_denied'),storage));
 finishStaffInvitation(storage);
 await assert.rejects(confirmStaffInvitation(auth,null,storage));
});
