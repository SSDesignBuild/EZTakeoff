const assert = require('node:assert/strict');
const load = require('./load-project-ts.cjs');
const { makeConsultationProject } = load('src/lib/consultationProject');
const { createEstimateHandoff } = load('src/lib/estimatingBridge');
const { buildDeckModel, buildLowerTierDeckModel } = load('src/lib/deckModel');
const { planConstructionRailing } = load('src/lib/constructionRailing');
const { railVisualProducts } = load('src/data/visualCatalog');
const board = 'Trex Enhance Naturals - Foggy Wharf';
const project = makeConsultationProject('installed-service-fixture');
const values = project.values;
Object.assign(values, { quickWidth:16, quickProjection:12,deckHeight:4,deckingMaterial:board,
  deckShape:'[]',manualRailingEdges:'[0,1,2,3]', multiTierEnabled:true,lowerDeckHeight:2,
  lowerDeckShape:JSON.stringify([{x:16,y:0},{x:24,y:0},{x:24,y:6},{x:16,y:6}]),
  lowerManualRailingEdges:'[0,1,2]',stairCount:1,stairEdgeIndex:1,stairWidth:4,stairOffset:2,stairRailingLeft:true,stairRailingRight:true });
const scope = () => createEstimateHandoff(project).installedScope;
const main=buildDeckModel(values),lower=buildLowerTierDeckModel(values);
function checkGuard(tier,model,height,lowerTier){
  const real=planConstructionRailing(model,values,height,{project,lowerTier});
  assert.equal(tier.guard.levelFt,real.levels.reduce((sum,r)=>sum+r.lengthFt,0));
  assert.equal(tier.guard.stairFt,real.stairs.reduce((sum,r)=>sum+r.slopedLengthFt,0));
  assert.equal(tier.drinkRailFt,real.drinkPieces.reduce((sum,r)=>sum+r.lengthFt,0));
}
let [upper,second]=scope().tiers;
assert.deepEqual([upper.areaSqFt,second.areaSqFt,second.board],[192,48,board]);
assert.equal(upper.guard.family,'aluminum');assert.ok(upper.guard.levelFt>0 && upper.guard.stairFt>0 && upper.guard.levelFt<main.perimeter);
checkGuard(upper,main,4,false);checkGuard(second,lower,2,true);
assert.equal(scope().stairSteps.compositePvc,[...main.stairPlacements,...lower.stairPlacements].reduce((sum,flight)=>
  sum+(flight.destination.kind==='unresolved'?0:flight.destination.treads),0),'Only resolved stair flights are billed');
assert.equal(main.stairPlacements[0].destination.kind,'lower-deck','The main flight lands on the measured lower tier');
assert.equal(scope().concreteStairPadCount,0);
Object.assign(values,{stairLandingSurface:'bare-ground',lowerStairEdgeIndex:1,lowerStairOffset:1,
  intermediateLandingSqFt:12.5,concretePumping:true,surveyFee:1500});
let handoff=createEstimateHandoff(project);
const resolvedFlights=[...buildDeckModel(values).stairPlacements,...buildLowerTierDeckModel(values).stairPlacements];
assert.equal(handoff.installedScope.stairSteps.compositePvc,resolvedFlights.reduce((sum,flight)=>sum+flight.destination.treads,0));
assert.equal(handoff.installedScope.concreteStairPadCount,resolvedFlights.filter(flight=>flight.destination.kind==='bare-ground-pad').length);
assert.equal(handoff.installedScope.concreteStairPadCount,1,'Main-to-lower stair does not receive a ground pad');
assert.deepEqual(handoff.installedScope.intermediateLanding,{areaSqFt:12.5,deckingType:'composite',board});
assert.equal(handoff.installedScope.concretePumping,true);
assert.equal(handoff.projectFees.surveyFee,0,'Estimator location rule owns the survey fee');
values.stairLandingWidthFt=6;
handoff=createEstimateHandoff(project);
assert.equal(handoff.installedScope.concreteStairPadCount,0,'oversized pads do not use the standard 4 x 4 footer price');
assert.ok(handoff.installedScope.priceHolds.some(item=>item.includes('enlarged stair landing pad')));
values.stairLandingWidthFt=4;
Object.assign(values,{stairLandingSurface:'existing',intermediateLandingSqFt:0,concretePumping:false});
assert.equal(scope().concreteStairPadCount,0);
assert.equal(scope().intermediateLanding,null);
for(const [style,infill,family] of [['tt-ire-modern','horizontal-cable','cable'],['tt-reliance','square-white','vinyl'],['sns-wood-pickets','wood-picket','wood'],['tt-ire-modern','glass',null],['tt-premier','square-white',null],['sns-wood-round','round-black','wood']]){
  const selected=railVisualProducts.find(p=>p.id===style);
  Object.assign(values,{railingVisualId:style,railingType:selected.family==='metal'?'aluminum':selected.family==='wood'?'wood':'vinyl-composite',railingInfill:infill});
  assert.equal(scope().tiers[0].guard.family,family,style+' '+infill);
}
Object.assign(values,{railingVisualId:'tt-ire-drink',railingType:'aluminum',railingInfill:'aluminum'});
upper=scope().tiers[0];checkGuard(upper,main,4,false);assert.ok(upper.drinkRailFt>0);
Object.assign(values,{lowerUseCustomSettings:true,lowerDeckingType:'pressure-treated',lowerRailingType:'wood'});
second=scope().tiers[1];assert.equal(second.deckingType,'pressure-treated');assert.equal(second.board,null);assert.equal(second.guard.family,null);
Object.assign(values,{deckingType:'pressure-treated',lowerDeckingType:'composite'});assert.equal(scope().tiers[1].board,null);
Object.assign(values,{deckingType:'composite',lowerDeckingType:'pressure-treated',
  intermediateLandingSqFt:12.5,lowerIntermediateLandingSqFt:8.25,
  lowerStairEdgeIndex:1,lowerStairOffset:1});
handoff=createEstimateHandoff(project);
assert.deepEqual(handoff.installedScope.intermediateLandings,[
  {tier:'main',areaSqFt:12.5,deckingType:'composite',board},
  {tier:'lower',areaSqFt:8.25,deckingType:'pressure-treated',board:null},
]);
Object.assign(values,{multiTierEnabled:false,skirtingEnabled:true,existingSiteItems:JSON.stringify([{id:'fixture-remove',kind:'Railing',action:'remove',quantity:12,unit:'lin ft',note:''}])});
const trimmed=scope();assert.equal(trimmed.tiers.length,1);assert.ok(trimmed.priceHolds.some(s=>s.includes('skirting')));assert.ok(trimmed.review.some(s=>s.includes('Demolition')&&s.includes('12 lin ft')));
values.existingSiteItems=JSON.stringify([
  {id:'wood-removal',kind:'Existing deck',action:'remove',quantity:120,unit:'sq ft',note:''},
  {id:'concrete-removal',kind:'Concrete',action:'remove',quantity:80,unit:'sq ft',note:''},
]);
handoff=createEstimateHandoff(project);
assert.equal(handoff.projectFees.woodTearOutSqFt,120);
assert.equal(handoff.projectFees.tearOutSqFt,80);
project.coverFamily='Moderno';project.coverScreenStyle='dolce-standard';project.coverScreenFabric='suntex-90';
handoff=createEstimateHandoff(project);
assert.ok(handoff.installedScope.screenRoom.linearFt>0);
assert.equal(handoff.installedScope.screenRoom.fabric,'suntex-90');
assert.equal(handoff.installedScope.screenRoom.framing,'renaissance');
assert.ok(handoff.installedScope.screenRoom.heightSegments.length>0);
assert.equal('heightUpgradeLinearFt' in handoff.installedScope.screenRoom,false,'Estimator owns the live height threshold');
project.coverHeightFt=12;
assert.ok(scope().screenRoom.heightSegments.some(segment=>Math.max(segment.heightFromFt,segment.heightToFt)>8),
  'Measured screen heights must reach Estimator for its current extra-height service');
project.coverScreenFabric='tuff';
assert.equal(scope().screenRoom.fabric,'tuff');
project.coverWallSections={front:{fabric:'suntex-80'}};
const mixed=scope().screenRoom;
assert.ok(mixed.fabricSegments.some(segment=>segment.fabric==='suntex-80'));
assert.ok(mixed.fabricSegments.some(segment=>segment.fabric==='tuff'));
assert.ok(Math.abs(mixed.fabricSegments.reduce((sum,segment)=>sum+segment.widthFt,0)-mixed.linearFt)<.01);
console.log('Installed-service handoff passed tier areas, stair steps and pads, intermediate landing, pumping, survey ownership, screen fabric and guard measurements.');
require('./test-installed-finish-price-scope.cjs');
