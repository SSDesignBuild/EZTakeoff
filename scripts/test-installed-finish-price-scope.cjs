const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildDeckModel,buildLowerTierDeckModel}=load('src/lib/deckModel');
const {planConstructionRailing}=load('src/lib/constructionRailing');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');
const {installedFinishPriceScope}=load('src/lib/installedFinishPriceScope');

const project=makeConsultationProject('finish-price-scope-fixture');
const values=project.values;
Object.assign(values,{quickWidth:16,quickProjection:12,deckHeight:4,deckShape:'[]',
 manualRailingEdges:'[0,1,2,3]',railingType:'aluminum',
 railingVisualId:'tt-ire-modern',railingInfill:'aluminum'});
const scope=()=>{
 const deck=buildDeckModel(values),lowerDeck=buildLowerTierDeckModel(values);
 const deckY=Number(values.deckHeight??5);
 const mainRailPlan=planConstructionRailing(deck,values,deckY,{project});
 const cover=project.coverFamily==='none'?null:planRenaissanceCoverWalls(deck,project,
  [(deck.minX+deck.maxX)/2,(deck.minY+deck.maxY)/2],deckY);
 return installedFinishPriceScope(project,{deck,lowerDeck,cover,mainRailPlan});
};
const line=(code,tier)=>scope().finishLines.find(item=>item.code===code&&item.tier===tier);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.002,`${actual} != ${expected}`);

for(const [style,type,infill,code] of [
 ['tt-ire-modern','aluminum','glass','premium-glass-railing'],
 ['tt-radiance-express','vinyl-composite','square-white','composite-railing'],
 ['tt-reliance','vinyl-composite','square-white',null],
 ['tt-statement','vinyl-composite','square-white','pvc-railing'],
 ['sns-wood-pickets','wood','wood-picket','wood-picket-railing'],
 ['sns-wood-round','wood','round-black','wood-picket-railing'],
]){
 Object.assign(values,{railingVisualId:style,railingType:type,railingInfill:infill});
 const result=scope();
 const rail=result.finishLines.filter(item=>item.unit==='linear ft');
 assert.equal(rail.length,code?1:0,style);
 if(code){assert.equal(rail[0].code,code);assert.ok(rail[0].quantity>0);assert.equal(rail[0].tier,'main');}
}

Object.assign(values,{railingVisualId:'tt-radiance-express',railingType:'vinyl-composite',
 railingInfill:'square-white',deckGateEntries:JSON.stringify([
  {id:'four',label:'Four-foot gate',widthFt:4,heightFt:4,edgeIndex:1,offsetFt:1,placement:'edge'},
  {id:'six',label:'Six-foot gate',widthFt:6,heightFt:4,edgeIndex:2,offsetFt:1,placement:'edge'},
 ])});
near(line('railing-gate','main').quantity,2.5);
assert.equal(line('railing-gate','main').unit,'4-ft gate equivalent');

Object.assign(values,{skirtingEnabled:true,skirtingEdges:'[1]',skirtingGradeConfirmed:true,
 skirtingMaterial:'kdat',skirtingOpenings:JSON.stringify([
  {edgeIndex:1,offset:1,width:3,kind:'hinged-gate',heightFt:3},
 ])});
near(line('pt-skirting','main').quantity,30.21);
near(line('skirting-gate','main').quantity,1);
assert.equal(line('skirting-gate','main').unit,'9-sq-ft gate equivalent');
values.skirtingMaterial='composite';
near(line('composite-pvc-skirting','main').quantity,30.21);
values.skirtingMaterial='pvc';
near(line('composite-pvc-skirting','main').quantity,30.21);
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:4,kind:'hinged-gate',heightFt:3}]);
assert.equal(line('skirting-gate','main').quantity,1.333333,
 'A 4 × 3 ft gate retains six-decimal 9-sq-ft equivalents for accurate Estimator rounding');
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:3,kind:'hinged-gate',heightFt:3}]);
values.skirtingMaterial='lattice';
assert.equal(line('pt-skirting','main'),undefined);
assert.equal(line('composite-pvc-skirting','main'),undefined);
assert.ok(scope().finishReview.some(item=>item.includes('no confirmed installed service')));
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:3,kind:'opening'}]);
values.skirtingStairsEnabled=false;
values.skirtingMaterial='lattice-wood';
const woodLattice=line('lattice-skirting','main');
assert.ok(woodLattice?.quantity>0);
assert.equal(woodLattice.unit,'sq ft');
const latticeDeck=buildDeckModel(values);
const {buildDeckSkirting}=load('src/lib/deckSkirting');
const latticePlan=buildDeckSkirting(latticeDeck.edgeSegments,latticeDeck.exposedSegments,4,7.25,values);
assert.equal(latticePlan.cuts.length,0,'Lattice has no invented board cut schedule');
assert.equal(latticePlan.materials.length,0,'Lattice has no invented supplier stock');
values.skirtingMaterial='lattice-vinyl';
near(line('lattice-skirting','main').quantity,woodLattice.quantity);
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:3,kind:'hinged-gate',heightFt:3}]);
assert.equal(line('lattice-skirting','main'),undefined,'Unapproved lattice gates block measured pricing');
assert.ok(scope().finishReview.some(item=>item.includes('invalid measured sides or openings')));
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:3,kind:'opening'}]);
Object.assign(values,{latticeSkirtingSqFt:25,tcPrivacySqFt:42});
near(line('lattice-skirting','main').quantity,woodLattice.quantity);
assert.equal(line('tc-aluminum-slat-privacy',undefined),undefined);
values.skirtingMaterial='kdat';
values.skirtingOpenings=JSON.stringify([{edgeIndex:1,offset:1,width:3,kind:'hinged-gate',heightFt:3}]);
assert.equal(line('lattice-skirting','main'),undefined);

// The stair sides use the same fascia-bounded physical profile as CAD, rather
// than treating the full rectangular stair run as a skirting wall.
values.stairCount=1;values.stairEdgeIndex=1;values.stairWidth=4;values.stairOffset=2;
values.skirtingStairsEnabled=true;
const withStairSkirting=line('pt-skirting','main').quantity;
values.skirtingStairsEnabled=false;
const withoutStairSkirting=line('pt-skirting','main').quantity;
assert.ok(withStairSkirting>withoutStairSkirting&&withStairSkirting<withoutStairSkirting+40);
values.stairCount=0;

Object.assign(values,{multiTierEnabled:true,lowerDeckHeight:2,
 lowerDeckShape:JSON.stringify([{x:16,y:0},{x:24,y:0},{x:24,y:6},{x:16,y:6}]),
 lowerManualRailingEdges:'[0,1,2]',lowerUseCustomSettings:true,
 lowerRailingType:'wood',lowerSkirtingEnabled:true,lowerSkirtingEdges:'[1]',
 lowerSkirtingMaterial:'kdat',lowerSkirtingGradeConfirmed:true});
assert.equal(line('railing-gate','lower'),undefined,'Main gate entries must not be duplicated on the lower tier');
assert.ok(scope().finishReview.some(item=>item.includes('lower deck railing selection conflicts')),
 'A lower-tier type without its own matching visual product must not receive a guessed finish SKU');
assert.ok(line('pt-skirting','lower').quantity>0);
Object.assign(values,{lowerSkirtingMaterial:'lattice-vinyl',lowerSkirtingStairsEnabled:false});
assert.ok(line('lattice-skirting','lower')?.quantity>0,'Lower-tier lattice uses its measured deck face');
assert.equal(line('pt-skirting','lower'),undefined);
Object.assign(values,{multiTierEnabled:false,lowerDeckShape:'[]'});

project.coverFamily='Moderno';
project.coverPrivacyWallGaps={front:2,left:2,right:2};
project.coverPrivacyMaterial={front:'aluminum',left:'wood-1x6',right:'tc-1x5'};
project.coverPrivacyWallExtents={front:{startPct:25,endPct:75,bottomFt:1,topFt:7},
 left:{startPct:0,endPct:100,bottomFt:0,topFt:7},right:{startPct:0,endPct:100,bottomFt:0,topFt:7}};
near(line('renaissance-tube-privacy',undefined).quantity,45.308);
near(line('pt-privacy',undefined).quantity,81.645);
const fullTc=line('tc-aluminum-slat-privacy',undefined);
assert.ok(fullTc?.quantity>0);
assert.equal(fullTc.unit,'sq ft');
project.coverPrivacyWallExtents.right={startPct:0,endPct:50,bottomFt:0,topFt:7};
near(line('tc-aluminum-slat-privacy',undefined).quantity,fullTc.quantity/2);
project.coverPrivacyWallGaps.front=4;
assert.equal(line('renaissance-tube-privacy',undefined),undefined);
assert.ok(scope().finishReview.some(item=>item.includes('spacing has no confirmed installed service')));
project.coverFamily='none';
assert.equal(line('pt-privacy',undefined),undefined,'Saved hidden cover options do not price without a cover');
console.log('PASS measured railing, gate, skirting, tier and privacy finish quantities');
