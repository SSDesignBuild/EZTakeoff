const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildDeckModel,buildLowerTierDeckModel}=load('src/lib/deckModel');
const {planStairFootprints}=load('src/lib/stairPlanGeometry');
const {planConstructionStair}=load('src/lib/constructionStairs');
const {stairSkirtingFaceSqFt}=load('src/lib/installedFinishPriceScope');
const {buildDeckStairSkirting}=load('src/lib/deckStairSkirting');
const {siteConcreteStairLandings,planSiteConcrete}=load('src/lib/siteConcrete');
const {calculateEstimate}=load('src/lib/estimate');
const {buildConstructionAssembly}=load('src/lib/constructionAssembly');
const approx=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<1e-6,`${message}: ${actual} vs ${expected}`);
const square=(left,front,right,back)=>[
 {x:left,y:front},{x:right,y:front},{x:right,y:back},{x:left,y:back}];
const base={...makeConsultationProject('stair-destination-fixture').values,
 deckShape:JSON.stringify(square(0,0,16,12)),attachment:'freestanding',
 deckHeight:8,stairCount:1,stairEdgeIndex:2,stairOffset:5,stairWidth:4,
 stairLandingSurface:'bare-ground',skirtingEnabled:true,skirtingStairsEnabled:true,
 skirtingMaterial:'kdat',skirtingGradeConfirmed:true};

// The same selected ground pad applies to the lower flight. The main flight
// lands on the lower deck because its whole measured toe crosses that surface.
const tiered={...base,multiTierEnabled:true,
 lowerDeckShape:JSON.stringify(square(0,18,16,24)),lowerDeckHeight:3,
 lowerStairEdgeIndex:2,lowerStairOffset:5};
const main=buildDeckModel(tiered),lower=buildLowerTierDeckModel(tiered);
assert.ok(lower);
const upperDestination=main.stairPlacements[0].destination;
assert.deepEqual([upperDestination.kind,upperDestination.elevationFt,upperDestination.risers,upperDestination.treads],
 ['lower-deck',3,8,7]);
approx(upperDestination.runFt,77/12,'main to lower run');
assert.deepEqual([lower.stairPlacements[0].destination.kind,lower.stairPlacements[0].destination.risers,
 lower.stairPlacements[0].destination.treads],['bare-ground-pad',5,4]);
assert.equal(siteConcreteStairLandings(tiered).length,1,'Only the lower flight creates an automatic 4×4 pad');
const plan=planStairFootprints(main)[0],physical=planConstructionStair(main,main.stairPlacements[0],8,tiered);
assert.equal(plan.treads.length,7);
approx(plan.runFt,physical.runFt,'plan and 3D/CAD stair run');
approx(physical.destinationFt,3,'physical toe elevation');
approx(physical.riseFt,5/8,'individual riser height');
assert.ok(physical.stringerProfile.every(p=>p.elevationFt>=3-1e-6),'stringer never penetrates the lower deck');
const skirt=buildDeckStairSkirting(main,tiered);
assert.ok(skirt.sides.length===2&&skirt.sides.every(side=>
 side.physicalMembers.every(member=>member.profile.every(([,z])=>z>=3-1e-6))),
 'Both stair-skirt sides and all cut members end at the lower deck');
const toLowerArea=stairSkirtingFaceSqFt(main,0,8,tiered);
const toGroundArea=stairSkirtingFaceSqFt(buildDeckModel(base),0,8,base);
assert.ok(toLowerArea>0&&toLowerArea<toGroundArea,'Installed skirting area excludes the space beneath the lower tier');

// Without a receiving deck, an unknown toe stays visibly provisional and
// blocks a quote instead of assuming grade or adding an automatic pad.
const unresolved=buildDeckModel({...base,stairLandingSurface:'unknown'});
assert.equal(unresolved.stairPlacements[0].destination.kind,'unresolved');
assert.match(unresolved.stairDestinationIssues[0],/no lower deck or drawn concrete receives the full stair toe/i);
assert.equal(siteConcreteStairLandings({...base,stairLandingSurface:'unknown'}).length,0);

// Concrete toe containment uses the identical quadratic outline as the slab
// renderer. A straight edge misses the near toe; its bowed counterpart reaches
// across the full width, and the complete landing footprint is checked too.
const concreteBase={...base,deckHeight:5,stairLandingSurface:'site-plan'};
const slab=(curved)=>({id:'drawn-pad',name:'Drawn pad',thicknessIn:4,elevationFt:.1,
 points:[{x:0,y:18.65,...(curved?{curveControl:{x:8,y:17.8}}:{})},
  {x:16,y:18.65},{x:16,y:25},{x:0,y:25}]});
const straight={...concreteBase,siteConcreteAreas:JSON.stringify([slab(false)])};
const curved={...concreteBase,siteConcreteAreas:JSON.stringify([slab(true)])};
assert.equal(buildDeckModel(straight).stairPlacements[0].destination.kind,'unresolved');
assert.ok(planSiteConcrete(straight).validationIssues.some(issue=>/full receiving landing footprint/i.test(issue)));
const concreteModel=buildDeckModel(curved),concreteDestination=concreteModel.stairPlacements[0].destination;
assert.equal(concreteDestination.kind,'drawn-concrete');
assert.equal(concreteDestination.id,'drawn-pad');
assert.equal(planSiteConcrete(curved).canQuantify,true,'The full four-foot landing fits the sampled curved slab');
assert.equal(siteConcreteStairLandings(curved,'site-plan').length,1);
assert.equal(siteConcreteStairLandings(curved).length,0,'A drawn slab never duplicates an automatic pad');

// Purchased stringer cuts retain the exact IDs of the installed CAD/3D parts.
const order=calculateEstimate('decks',tiered);
const cuts=order.materials.filter(item=>item.name==='2x12 stringers')
 .flatMap(item=>item.cutPlan?.boards.flatMap(board=>board.cuts.map(cut=>cut.id))??[]);
const installed=buildConstructionAssembly(tiered).parts.filter(part=>part.kind==='stair-stringer').map(part=>part.id);
assert.deepEqual(new Set(cuts),new Set(installed));
assert.equal(cuts.length,main.stairStringers+lower.stairStringers);
console.log('PASS per-flight lower deck, explicit ground pad, unresolved toe, curved drawn concrete, plan/3D/CAD/skirting and stringer BOM IDs');
