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
for(const [style,infill,family] of [['tt-ire-modern','horizontal-cable','cable'],['tt-reliance','square-white','vinyl'],['sns-wood-pickets','wood-picket','wood'],['tt-ire-modern','glass',null],['tt-premier','square-white',null],['sns-wood-round','round-black',null]]){
  const selected=railVisualProducts.find(p=>p.id===style);
  Object.assign(values,{railingVisualId:style,railingType:selected.family==='metal'?'aluminum':selected.family==='wood'?'wood':'vinyl-composite',railingInfill:infill});
  assert.equal(scope().tiers[0].guard.family,family,style+' '+infill);
}
Object.assign(values,{railingVisualId:'tt-ire-drink',railingType:'aluminum',railingInfill:'aluminum'});
upper=scope().tiers[0];checkGuard(upper,main,4,false);assert.ok(upper.drinkRailFt>0);
Object.assign(values,{lowerUseCustomSettings:true,lowerDeckingType:'pressure-treated',lowerRailingType:'wood'});
second=scope().tiers[1];assert.equal(second.deckingType,'pressure-treated');assert.equal(second.board,null);assert.equal(second.guard.family,null);
Object.assign(values,{deckingType:'pressure-treated',lowerDeckingType:'composite'});assert.equal(scope().tiers[1].board,null);
Object.assign(values,{multiTierEnabled:false,skirtingEnabled:true,existingSiteItems:JSON.stringify([{id:'fixture-remove',kind:'Railing',action:'remove',quantity:12,unit:'lin ft',note:''}])});
const trimmed=scope();assert.equal(trimmed.tiers.length,1);assert.ok(trimmed.review.some(s=>s.includes('skirting')));assert.ok(trimmed.review.some(s=>s.includes('Demolition')&&s.includes('12 lin ft')));
console.log('Installed-service handoff passed tier areas, compatible board identity, installed level/stair guards, drink rail, unmapped systems and assembly review.');
