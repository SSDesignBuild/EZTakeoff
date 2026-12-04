const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildLowerTierDeckModel}=load('src/lib/deckModel');
const {calculateEstimate}=load('src/lib/estimate');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {selectedLowerBoard,selectedLowerRail,lowerTierSelectionIssues}=load('src/lib/lowerTierSelection');
const {deckVisualProducts}=load('src/data/visualCatalog');

const base=makeConsultationProject('lower-finish-regression');
const lowerShape=JSON.stringify([{x:0,y:12},{x:12,y:12},{x:12,y:20},{x:0,y:20}]);
const values={...base.values,multiTierEnabled:true,lowerDeckShape:lowerShape,
 lowerDeckHeight:2.5,lowerUseCustomSettings:false,lowerStairEdgeIndex:-1};
assert.equal(selectedLowerBoard(values),values.deckingMaterial,
 'Historical lower tiers with the same family keep their saved main board');
assert.equal(selectedLowerRail(values).style.id,values.railingVisualId,
 'Historical lower tiers with the same type keep their saved main rail');
assert.deepEqual(lowerTierSelectionIssues(values),[]);

const different={...values,lowerUseCustomSettings:true,lowerDeckingType:'pressure-treated',
 lowerRailingType:'wood',lowerDeckingMaterial:'',lowerRailingVisualId:'',
 lowerRailingColor:'',lowerRailingInfill:''};
assert.equal(selectedLowerBoard(different),null);
assert.equal(selectedLowerRail(different),null);
assert.equal(lowerTierSelectionIssues(different).length,2);
assert.ok(createEstimateHandoff({...base,values:different}).blockers.some(s=>s.includes('Lower deck uses a different decking family')));
assert.ok(calculateEstimate('decks',different).validationIssues.some(s=>s.includes('Lower deck uses a different decking family')));

const selected={...different,lowerDeckingMaterial:'Pressure treated 5/4x6',
 lowerRailingVisualId:'sns-wood-pickets',lowerRailingColor:'pressure-treated',
 lowerRailingInfill:'wood-picket',lowerIntermediateLandingSqFt:12};
assert.deepEqual(lowerTierSelectionIssues(selected),[]);
const lower=buildLowerTierDeckModel(selected);
assert.ok(lower);
const handoff=createEstimateHandoff({...base,values:selected});
assert.equal(handoff.installedScope.tiers[1].board,'Pressure treated 5/4x6');
assert.equal(handoff.installedScope.tiers[1].guard.family,'wood');
assert.equal(handoff.installedScope.tiers[1].guard.style,'S&S · Pressure-treated wood pickets');
assert.ok(handoff.blockers.every(s=>!s.includes('Lower deck uses a different')));
const estimate=calculateEstimate('decks',selected);
assert.ok(estimate.materials.some(item=>item.name.includes('Pressure treated 5/4x6')),
 'Lower board must enter actual material cut/stock rows');
assert.ok(!estimate.materials.some(item=>item.name.includes('Unselected lower board')));

const actualComposite=deckVisualProducts.find(p=>p.label!==values.deckingMaterial);
assert.ok(actualComposite);
const switched={...selected,deckingType:'pressure-treated',deckingMaterial:'Pressure treated 5/4x6',
 lowerDeckingType:'composite',lowerDeckingMaterial:actualComposite.label};
assert.equal(selectedLowerBoard(switched),actualComposite.label);
assert.equal(createEstimateHandoff({...base,values:switched}).installedScope.tiers[1].board,actualComposite.label);
console.log('PASS lower-tier product/rail selection, historical inheritance, unresolved blockers, exact Estimator board and rail handoff');
