const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {planLightingAddons,getLightingOptions}=load('src/lib/lightingAddons');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');

const base=makeConsultationProject('lower-lighting-regression');
const rect=(x,y,w,d)=>JSON.stringify([{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}]);
const project={...base,values:{...base.values,attachment:'freestanding',
 deckShape:rect(0,0,16,12),deckHeight:4,manualRailingEdges:'[0,1,2,3]',
 railingType:'aluminum',railingVisualId:'tt-ire-classic',railingColor:'black',
 railingInfill:'aluminum',railingPostSize:'3x3',multiTierEnabled:true,
 lowerDeckShape:rect(16,0,10,10),lowerDeckHeight:2,
 lowerManualRailingEdges:'[0,1,2,3]',lowerUseCustomSettings:true,
 lowerDeckingType:base.values.deckingType,lowerRailingType:'vinyl-composite',
 lowerRailingVisualId:'tt-radiance',lowerRailingColor:'matte-black',
 lowerRailingInfill:'square-black',lightingTier:'all',
 lightingPostFixture:'none',lightingPostCapFixture:'tt-lantern',
 lightingStairFixture:'none',lightingDeckFixture:'none'}};
const options=getLightingOptions(project,'post-cap');
assert.equal(options.find(option=>option.id==='tt-lantern').enabled,true);
const plan=planLightingAddons(project);
const main=plan.fixtures.filter(f=>f.tier==='main'&&f.category==='post-cap');
const lower=plan.fixtures.filter(f=>f.tier==='lower'&&f.category==='post-cap');
assert.ok(main.length>0&&lower.length>0,'Both distinct railing tiers receive actual post locations');
assert.ok(main.every(f=>f.finish==='black'&&f.orderSku==='AZTDL3X3LANCAPB'));
assert.ok(lower.every(f=>f.finish==='matte-black'&&f.orderSku==='AZTDL5X55LANCAPMB'));
assert.ok(plan.materials.some(m=>m.stockRecommendation.includes('AZTDL3X3LANCAPB')));
assert.ok(plan.materials.some(m=>m.stockRecommendation.includes('AZTDL5X55LANCAPMB')));
const handoff=createEstimateHandoff(project);
assert.deepEqual(handoff.addOns.fixtures.map(f=>[f.tier,f.orderSku]),
 plan.fixtures.map(f=>[f.tier,f.orderSku]),'Estimator receives exact placed tier-specific SKUs');

const wood={...project,values:{...project.values,lowerRailingType:'wood',
 lowerRailingVisualId:'sns-wood-pickets',lowerRailingColor:'pressure-treated',
 lowerRailingInfill:'wood-picket'}};
assert.equal(getLightingOptions(wood,'post-cap').find(o=>o.id==='tt-lantern').enabled,false);
const woodPlan=planLightingAddons(wood);
assert.ok(woodPlan.fixtures.some(f=>f.tier==='main'&&f.category==='post-cap'));
assert.ok(!woodPlan.fixtures.some(f=>f.tier==='lower'&&f.category==='post-cap'));
assert.ok(woodPlan.issues.some(issue=>/lower/i.test(issue)&&/verified/i.test(issue)));

const unresolved={...project,values:{...project.values,lowerRailingVisualId:'',
 lowerRailingColor:'',lowerRailingInfill:''}};
assert.equal(getLightingOptions(unresolved,'post-cap').find(o=>o.id==='tt-lantern').enabled,false);
assert.ok(!planLightingAddons(unresolved).fixtures.some(f=>f.tier==='lower'&&f.category==='post-cap'));
console.log('PASS mixed-rail lower-tier lighting fit, physical post placement, finish/SKU/order rows, Estimator handoff, and unresolved/incompatible holds');
