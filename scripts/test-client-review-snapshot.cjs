const assert=require('node:assert/strict');
const {randomBytes,createHash}=require('node:crypto');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {omittedReviewScope,applyReviewPatch,reviewOptions,reviewDeckChoices}=load('src/lib/clientReview');
const {coverVisualProducts}=load('src/data/visualCatalog');
const {planRenaissanceCoverWalls,visibleEnclosureRailModel}=load('src/lib/renaissanceCoverWallLayout');
const {studioRoofModules}=load('src/lib/studioOverheadLayout');
const {buildDeckModel,buildLowerTierDeckModel}=load('src/lib/deckModel');
const {planConstructionRailing}=load('src/lib/constructionRailing');
const {planConstructionStair}=load('src/lib/constructionStairs');
const {planGraspableStairHandrails}=load('src/lib/graspableStairHandrail');
const {planStairLandingForValues}=load('src/lib/stairConcreteLanding');
const {planLightingAddons,planLightingPreviewSources}=load('src/lib/lightingAddons');
const clean=value=>JSON.parse(JSON.stringify(value));

function renderPlan(project){
 const v=project.values,model=buildDeckModel(v),height=Number(v.deckHeight);
 const center=[(model.minX+model.maxX)/2,(model.minY+model.maxY)/2];
 const visible=visibleEnclosureRailModel(model,project,height);
 const guard=planConstructionRailing(visible,v,height,{project,center});
 const lighting=planLightingAddons(project,center);
 const cover=project.coverFamily==='none'?null:planRenaissanceCoverWalls(model,project,center,height);
 const lower=buildLowerTierDeckModel(v);
 const lowerGuard=lower?planConstructionRailing(lower,v,Number(v.lowerDeckHeight??3),{project,center,lowerTier:true}):null;
 return clean({model,lower,lowerGuard,cover,coverGuardColumns:visible.coverGuardColumns??[],roofPanels:cover?studioRoofModules(project,cover.plan.roofWidthFt,cover):null,levelBays:guard.levelBays,stairRails:guard.stairs,drinkPieces:guard.drinkPieces,
  stairs:model.stairPlacements.map(placement=>planConstructionStair(model,placement,height,v)),
  graspable:planGraspableStairHandrails(model,v,height,center),
  landings:model.stairPlacements.map(()=>planStairLandingForValues(Number(v.stairWidth),v)),
  fixtures:lighting.fixtures,evening:planLightingPreviewSources(lighting.fixtures)});
}

module.exports=async function verifySnapshots(db,standalone){
 // Reuse the exact rollback-only fixture, including the SQL projection called by the guest endpoint.
 await db.exec(standalone.split('create function sns_r7_isolated_qa.check_true',1)[0]);
 const project=makeConsultationProject('private-project-reference');
 const projectSnapshot=async p=>(await db.query('select sns_r7_isolated_qa_private.safe_snapshot($1::jsonb) as snapshot',[JSON.stringify(p)])).rows[0].snapshot;
 const choices=(await db.query('select sns_r7_isolated_qa_private.deck_choices() as c')).rows[0].c;
 assert.deepEqual(choices,reviewDeckChoices,'The database uses the same board, railing and finish options as the app');
 const allowed=async o=>(await db.query('select sns_r7_isolated_qa_private.allowed_options($1::jsonb) as ok',[JSON.stringify(o)])).rows[0].ok;
 assert.equal(await allowed({deckingMaterial:['PRIVATE_MARKER']}),false);
 assert.equal(await allowed({railingColor:['PRIVATE_MARKER']}),false);
 const schema='sns_r7_isolated_qa',design='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 const rpc=async (expression,params)=>(await db.query('select '+schema+'.'+expression+' as value',params)).rows[0].value;
 const staffRole=()=>db.exec("set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';set local role authenticated;");
 async function share(p){
  await db.query('update '+schema+'.quote_designs set design_json=$1 where id=$2',[JSON.stringify(p),design]);
  await staffRole();
  const preview=await rpc('sns_review_preview_snapshot_v1($1,2)',[design]);
  const token=randomBytes(32).toString('hex'),digest=createHash('sha256').update(token).digest('hex');
  const link=await rpc('sns_review_create($1,2,$2,14,false,\'{}\')',[design,digest]);
  await db.exec("reset role;set local request.jwt.claim.sub='';set local role anon;");
  const opened=await rpc('sns_review_open($1)',[token]);
  assert.deepEqual(opened.snapshot,preview,'Staff preview matches exact guest response');
  await db.exec('reset role');await staffRole();await rpc('sns_review_revoke($1)',[link.id]);await db.exec('reset role');
  return opened.snapshot;
 }
 const decks={rect:[[0,0],[18,0],[18,12],[0,12]],concave:[[0,0],[20,0],[20,8],[10,8],[10,16],[0,16]],
  angled:[[0,0],[17,0],[19,3],[19,12],[4,12],[0,8]],rotated:[[0,0],[12,9],[6,17],[-6,8]]};
 let count=0,fixtures=0;
 try{
  for(const [shape,points] of Object.entries(decks))for(const stair of [false,true]){
   const values={...project.values,
    deckShape:JSON.stringify(points.map(([x,y])=>({x,y,note:'PRIVATE_MARKER'}))),deckHeight:4.5,
    houseEdgeIndices:'[0]',manualRailingEdges:'[1,2]',railingMaxPanelFt:6,
    railCoverage:JSON.stringify([{edgeIndex:1,start:0,end:7,note:'PRIVATE_MARKER'},{edgeIndex:2,start:.7,end:7}]),
    stairCount:stair?1:0,stairEdgeIndex:stair?1:-1,stairOffset:1,stairWidth:3.5,stairRailingRight:stair,
    stairLandingSurface:'bare-ground',stairLandingDepthFt:4.5,stairFasciaStyle:'straight',
    graspableHandrailEnabled:stair,graspableHandrailSide:stair?'both':'left',graspableHandrailColor:'bronze',
    lightingPostFixture:'tt-small-accent',lightingPostCapFixture:'tt-ire-post-cap',lightingDeckFixture:'tt-in-deck',
    lightingStairFixture:stair?'tt-riser':'none',lightingPostPattern:'alternating',lightingDeckSpacingFt:4.5,
    staffNotes:'PRIVATE_MARKER',jobAddress:'PRIVATE_MARKER'};
   const staff={...project,client:{name:'PRIVATE_MARKER',phone:'PRIVATE_MARKER',address:'PRIVATE_MARKER',email:'PRIVATE_MARKER'},
    title:'PRIVATE_MARKER',values,estimatingResponse:{notes:'PRIVATE_MARKER'}};
   assert.deepEqual(omittedReviewScope(staff,true),[]);
   assert.ok(omittedReviewScope(staff).length,'Dedicated backend retains its earlier gate');
   const guest=await share(staff);
   assert.ok(!JSON.stringify(guest).includes('PRIVATE_MARKER'));
   assert.equal(guest.photoPresent,false);assert.equal(guest.estimatingResponse,null);
   const originalPlan=renderPlan(staff),guestPlan=renderPlan(guest);
   assert.deepEqual(guestPlan,originalPlan,shape+' physical deck, stair, guard and lighting plans');
   assert.ok(originalPlan.fixtures.some(f=>f.category==='post'),'Post fixtures exercised');
   assert.ok(originalPlan.fixtures.some(f=>f.category==='post-cap'),'Cap fixtures exercised');
   assert.ok(originalPlan.fixtures.some(f=>f.category==='deck'),'In-deck fixtures exercised');
   if(stair)assert.ok(originalPlan.stairs.length&&originalPlan.fixtures.some(f=>f.category==='stair'),'Stair and riser fixture geometry exercised');
   if(stair)assert.equal(originalPlan.graspable.runs.length,2,'Both graspable handrail sides survive the private projection');
   count++;fixtures+=originalPlan.fixtures.length;
  }
  for(const custom of [false,true]){
   const values={...project.values,multiTierEnabled:true,deckHeight:4,stairCount:1,stairEdgeIndex:2,stairWidth:3,lowerDeckHeight:2.5,lowerUseCustomSettings:custom,
    lowerDeckShape:'[{"x":3,"y":12,"label":"PRIVATE_MARKER"},{"x":14,"y":12},{"x":15,"y":17},{"x":3,"y":17}]',
    lowerRailCoverage:'[{"edgeIndex":2,"start":0,"end":6,"memo":"PRIVATE_MARKER"}]',lowerManualRailingEdges:'[2]',
    lowerHouseEdgeIndices:'[0]',lowerStairEdgeIndex:1,lowerStairOffset:0.5,lowerStairRailingLeft:true,lowerPictureFrameHouseSide:true,
    lowerPictureFrameCount:'2',lowerDeckingType:'pressure-treated',lowerRailingType:'wood',lightingPostFixture:'tt-small-accent'};
   const original={...project,values};assert.deepEqual(omittedReviewScope(original,true),[]);
   assert.equal(await allowed(reviewOptions(original)),true);
   const snapshot=await share(original);
   assert.ok(!JSON.stringify(snapshot).includes('PRIVATE_MARKER'));
   const drawing=renderPlan(original);assert.ok(drawing.lower?.area>0&&drawing.lower.stairPlacements.length>0);
   assert.deepEqual(renderPlan(snapshot),drawing,'Lower deck, guard and stair geometry with inherited and custom settings');
  }
  console.log('PASS two measured lower-deck layouts including separate guard and stair geometry.');
  let roofs=0;
  for(const family of coverVisualProducts.filter(p=>p.id!=='none')){
   for(const roofStyle of family.roofStyles){
    const staff={...project,kind:'covered-deck',coverFamily:family.id,coverColor:'Bronze',coverRoofColor:'Silver',
     coverScreenStyle:'none',coverCeilingFinish:'Hickory Wood Grain',coverMount:roofs%2?'freestanding':'wall-attached',
     coverRoofStyle:roofStyle,coverWidthFt:24,coverProjectionFt:16,coverHeightFt:10,coverPostCount:3,
     coverSideOverhangFt:1.5,coverFrontOverhangFt:1,coverTrussMount:'raised',coverAccentEnd:'curved',
     coverFraming:'wide-insert',coverLouverAngle:31,coverShadePercent:80,coverDownspoutPosts:[1],
     title:'PRIVATE_MARKER',values:{...project.values,quickWidth:28,quickProjection:20,deckHeight:4,
      coverGuardReuse:roofs%2===0,patioFanCount:family.id==='Classico'?2:0,patioFanLight:true,patioFanMount:'auto',patioFanAttachment:'panel',
      patioFanFinish:'black',panelWidth:4,patioCanLightCount:family.id==='Classico'?4:0,
      patioCanLightLayout:'perimeter',patioCanLightCustom0:true,patioCanLightAcross0:38,patioCanLightAlong0:62}};
    assert.deepEqual(omittedReviewScope(staff,true),[],family.id+' preflight');
    const guest=await share(staff);
    assert.ok(!JSON.stringify(guest).includes('PRIVATE_MARKER'));
    assert.deepEqual(renderPlan(guest),renderPlan(staff),family.id+' '+roofStyle+' frame, roof, guard and fixtures');
    for(const key of ['coverColor','coverRoofColor','coverCeilingFinish','coverFraming','coverLouverAngle','coverShadePercent','coverDownspoutPosts'])
     assert.deepEqual(guest[key],staff[key],key);
    const requested={coverColor:'Black',coverCeilingFinish:'White'};
    const finishes=reviewOptions(staff);
    assert.deepEqual(renderPlan(applyReviewPatch(guest,requested,finishes)),renderPlan(applyReviewPatch(staff,requested,finishes)));
    roofs++;
   }
  }
  const template={...project,kind:'covered-deck',coverFamily:'Classico'};
  for(const reuse of [true,false]){
   const staff={...template,values:{...template.values,coverGuardReuse:reuse,railingVisualId:'tt-ire-modern'}};
   const opened=await share(staff);
   const original=renderPlan(staff);assert.equal(original.coverGuardColumns.length>0,reuse);
   assert.deepEqual(renderPlan(opened),original,'Open cover guard columns and independent post layout');
  }
  const staleGuard={...template,coverPrivacyGuardProposal:{front:{geometryKey:'PRIVATE_MARKER',reference:'PRIVATE_MARKER'}}};
  assert.ok(omittedReviewScope(staleGuard,true).length);

  for(const changes of [{coverPrivacyGuardProposal:staleGuard.coverPrivacyGuardProposal},{coverSpanLimits:{reference:'PRIVATE'}},{coverScreenStyle:'elite-add-a-room'},
    {coverPrivacyWallGaps:{front:4}},{coverRoofColor:'PRIVATE'},{values:{...project.values,coverReceiverMode:'wall'}},
    {values:{...project.values,fanBeamSelections:'[{}]'}}]){
   await db.exec('savepoint bad_cover');
   await assert.rejects(()=>projectSnapshot({...template,...changes}));
   await db.exec('rollback to savepoint bad_cover;release savepoint bad_cover');
  }
  console.log('PASS '+roofs+' open Renaissance roof/family variants with anonymous, staff and revised finish geometry parity.');
  const nativeShape=[{x:0,y:0},{x:3,y:0},{x:1,y:3}];
  const blockedFields=[...Object.keys(reviewDeckChoices),'quickWidth','beamCantilever','railingHeightIn','coverGuardReuse','borderSameBoard'];
  const invalid=[...blockedFields.map(k=>({[k]:'PRIVATE_MARKER'})),{deckShape:nativeShape},{multiTierEnabled:true,lowerDeckShape:nativeShape},
   {multiTierEnabled:true,lowerDeckShape:JSON.stringify(nativeShape),lowerRailCoverage:[{edgeIndex:1,start:0,end:1}]},
   {deckShape:'[[0,0],[2,0],[2,2]]'},{deckShape:'[{"x":0,"y":0},{"x":1,"y":2},{"x":0,"y":2},{"x":2,"y":0}]'},
   {deckShape:'[{"x":0,"y":0},{"x":2,"y":0},{"x":"private","y":2}]'},{deckShape:'broken'},
   {multiTierEnabled:true},{woodRoofEnabled:true},{deckGateEntries:'[{}]'},{stairCount:2},{stairCount:1,stairEdgeIndex:700},
   {lightingDeckFixture:'private note'},{stairRiserStyle:'private note'},{graspableHandrailEnabled:'PRIVATE_MARKER'},{propertySitePlan:'{"placement":{}}'},
   {railCoverage:'[{"edgeIndex":"note","start":1,"end":2}]'}];
  for(const key of blockedFields)assert.ok(omittedReviewScope({...project,values:{...project.values,[key]:'PRIVATE_MARKER'}},true).length,key);
  for(const overrides of invalid){
   await db.exec('savepoint bad_scope');
   await assert.rejects(()=>projectSnapshot({...project,values:{...project.values,...overrides}}));
   await db.exec('rollback to savepoint bad_scope;release savepoint bad_scope');
  }
  console.log('PASS '+count+' Estimator SQL snapshots matched the original shape, framing, stair, guard, fixture and evening plans ('+
   fixtures+' fixtures). '+invalid.length+' unsupported or malformed inputs refused.');
 }finally{await db.exec('rollback');}
};
