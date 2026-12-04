const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject,updateConsultation}=load('src/lib/consultationProject');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {createSunroomSection}=load('src/lib/sectioning');

const base=makeConsultationProject('handoff-holds-base');
let scope=createEstimateHandoff(base).installedScope;
assert.deepEqual(scope.priceHolds,[],
  'Default composite deck picture frame is included in its installed deck service');
assert.ok(scope.review.some(note=>note.includes('Picture-frame')));
const pt={...base,values:{...base.values,deckingType:'pressure-treated',
  deckingMaterial:'Pressure treated 5/4x6',pictureFrameCount:1}};
assert.ok(createEstimateHandoff(pt).installedScope.priceHolds.some(note=>
  note.includes('Pressure-treated picture-frame')),
  'PT trim needs an exact installed add-on before pricing');
const staleDualRoof={...base,coverFamily:'Moderno',values:{...base.values,woodRoofEnabled:true}};
assert.ok(createEstimateHandoff(staleDualRoof).installedScope.priceHolds.some(note=>
  note.includes('Wood roof and Renaissance patio cover are both enabled')),
  'A legacy design with two roof systems must not show a complete price for only one');

const screen={...base,coverFamily:'Moderno',coverScreenStyle:'dolce-standard',
  coverWallDoors:{front:{enabled:true,kind:'single',positionPercent:25,model:'A-100',
    pet:'none',kickPlateIn:8,additionalEntries:[{enabled:true,kind:'single',
      positionPercent:75,model:'A-100',pet:'medium',kickPlateIn:8}]},
    left:{enabled:true,kind:'french',positionPercent:50,model:'A-100',pet:'none',kickPlateIn:8}}};
scope=createEstimateHandoff(screen).installedScope;
assert.deepEqual(scope.screenDoors,[
  {wall:'front',entryIndex:0,kind:'single',model:'A-100',pet:'none',kickPlateIn:8,widthFt:3},
  {wall:'front',entryIndex:1,kind:'single',model:'A-100',pet:'medium',kickPlateIn:24,widthFt:3},
  {wall:'left',entryIndex:0,kind:'french',model:'A-100',pet:'none',kickPlateIn:8,widthFt:6},
]);
assert.deepEqual(scope.priceHolds,[],
  'All three physically placed entries are available for exact Estimator mapping');
const overlap={...screen,coverWallDoors:{front:{enabled:true,kind:'single',
  positionPercent:25,model:'A-100',pet:'none',kickPlateIn:8,
  additionalEntries:[{enabled:true,kind:'single',positionPercent:26,
    model:'A-100',pet:'medium',kickPlateIn:8}]}}};
scope=createEstimateHandoff(overlap).installedScope;
assert.deepEqual(scope.screenDoors,[]);
assert.ok(scope.priceHolds.some(note=>note.includes('cannot fit the measured clear wall')));

const eliteBase=updateConsultation(base,{coverFamily:'Moderno',
  coverScreenStyle:'elite-add-a-room'});
const valid=createEstimateHandoff(eliteBase).installedScope;
assert.ok(valid.sunroomSections.length>0);
assert.ok(!valid.priceHolds.some(note=>note.includes('invalid measured section')));
const bad=createSunroomSection(0,{width:2,height:9,mainSection:'horizontal-sliders',
  kickSection:'insulated'});
const eliteBad=updateConsultation(eliteBase,{eliteSunroom:{walls:{front:JSON.stringify([bad])}}});
scope=createEstimateHandoff(eliteBad).installedScope;
assert.ok(scope.sunroomSections.length<valid.sunroomSections.length,
  'Invalid Elite wall sections are never sent as billable linear footage');
assert.ok(scope.priceHolds.some(note=>note.includes('Elite sunroom front wall has an invalid measured section')),
  'The omitted measured wall must suppress the client total');

console.log('PASS separate pricing holds, included composite trim, PT trim hold, all placed PCA entries, rejected entry hold, and invalid Elite section hold');
