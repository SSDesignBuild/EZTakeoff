const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildDeckModel}=load('src/lib/deckModel');
const {planConstructionRailing}=load('src/lib/constructionRailing');
const {buildTimberTechIRE}=load('src/lib/deckRailing');
const {railingStockLimit,IRE_PANEL_LENGTH_FT}=load('src/lib/railingLayout');
const {planGraspableStairHandrails,graspableHandrailCodeReview}=load('src/lib/graspableStairHandrail');
const {changeRailingFinishStyle,getFinishDockTabs}=load('src/lib/consultationFinishDock');
const {railVisualProducts,selectableRailProducts}=load('src/data/visualCatalog');
const {calculateEstimate}=load('src/lib/estimate');

assert.equal(selectableRailProducts.filter(style=>style.family==='wood').length,1,
 'Only one PT wood style remains selectable');
assert.ok(railVisualProducts.some(style=>style.id==='sns-wood-round'),
 'Saved legacy wood-round projects retain their visual ID');
const oldWood={railingVisualId:'sns-wood-round',railingType:'wood',railingInfill:'round-black',
 spindleType:'black-round',railingColor:'pressure-treated'};
const migrated=changeRailingFinishStyle(oldWood,'sns-wood-pickets');
assert.equal(migrated.railingInfill,'round-black');
assert.equal(migrated.spindleType,'black-round');

const project=makeConsultationProject('part2-railing-fixture');
const values=project.values;
Object.assign(values,{quickWidth:16,quickProjection:12,deckShape:'[]',deckHeight:5,
 manualRailingEdges:'[0,1,2,3]',railingType:'aluminum',railingSystem:'timbertech-ire',
 railingVisualId:'tt-ire-modern',railingTopProfile:'modern',railingInfill:'aluminum',
 railingColor:'dark-bronze',railingHeightIn:'36',railingPostSize:'3x3',
 stairCount:1,stairEdgeIndex:1,stairOffset:2,stairWidth:4});
const deck=buildDeckModel(values);
assert.ok(!getFinishDockTabs(project).some(tab=>tab.category==='drink-rail'),
 'Drink board belongs to the Railing tab');
values.railingMaxPanelFt='6';
let plan=planConstructionRailing(deck,values,5);
let kits=buildTimberTechIRE(deck,values,'Main deck',plan);
assert.equal(railingStockLimit(values),6);
assert.ok(kits.panels.length>0&&kits.panels.every(panel=>panel.stockFt===6));
assert.ok(plan.levelBays.every(bay=>bay.clearLengthFt<=IRE_PANEL_LENGTH_FT[6]+.001));
values.railingMaxPanelFt='8';
plan=planConstructionRailing(deck,values,5);
kits=buildTimberTechIRE(deck,values,'Main deck',plan);
assert.equal(railingStockLimit(values),8);
assert.ok(kits.panels.some(panel=>panel.stockFt===8),'Published 8 ft stock is used on an eligible run');
assert.ok(plan.levelBays.every(bay=>bay.clearLengthFt<=IRE_PANEL_LENGTH_FT[8]+.001));
values.railingVisualId='tt-radiance';
assert.equal(railingStockLimit(values),6,'Unverified 8 ft stock cannot be selected for another product');
values.railingVisualId='tt-ire-modern';

values.graspableHandrailEnabled=true;values.graspableHandrailSide='left';values.graspableHandrailColor='bronze';
let handrail=planGraspableStairHandrails(deck,values,5);
assert.equal(handrail.runs.length,1);assert.equal(handrail.color,'bronze');
assert.ok(handrail.linearFt>deck.stairRunFt);
assert.equal(handrail.runs[0].supportStationsFt[0],0);
assert.equal(handrail.runs[0].supportStationsFt.at(-1),deck.stairRunFt);
const singleFt=handrail.linearFt;
values.graspableHandrailSide='both';
handrail=planGraspableStairHandrails(deck,values,5);
assert.equal(handrail.runs.length,2);assert.equal(handrail.linearFt,singleFt*2);
const takeoff=calculateEstimate('decks',values);
const row=takeoff.materials.find(item=>item.name==='1.5 in round graspable stair handrail system');
assert.ok(row);assert.ok(Math.abs(row.quantity-handrail.linearFt)<.01);assert.equal(row.color,'bronze');
values.graspableHandrailEnabled=false;
const absent=planGraspableStairHandrails(deck,values,5);
assert.equal(absent.linearFt,0);
assert.ok(graspableHandrailCodeReview('Clarksville, TN',deck,absent).some(issue=>issue.includes('four or more risers')));
assert.ok(graspableHandrailCodeReview('Lebanon, TN',deck,absent).some(issue=>issue.includes('project jurisdiction')));
assert.ok(!graspableHandrailCodeReview('Clarksville, TN',deck,handrail).length);
console.log('PASS one PT style, product-specific 6/8 ft rail kits, drink board placement, measured graspable handrail, BOM and jurisdiction review');
