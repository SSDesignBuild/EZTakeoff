const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const load=require('./load-project-ts.cjs');
const {longitudinalBoardUV,grainCropPhase}=load('src/lib/boardGrain');
const {buildDeckModel}=load('src/lib/deckModel');
const {planHouseWalls,readHouseOpeningMap}=load('src/lib/houseContext');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {getDeckVisualProduct,getRailVisualProduct,selectableRailProducts}=load('src/data/visualCatalog');
const {getLightingOptions,planLightingAddons}=load('src/lib/lightingAddons');
const {studioFanBeamLayout}=load('src/lib/studioOverheadLayout');
const {buildProjectConstructionDrawingSet}=load('src/lib/constructionProjectCad');
const {constructionDxf}=load('src/lib/constructionCadExport');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const angle of [0,.4,Math.PI/2,-1.1]){
 const xy=(u,v)=>[3+u*Math.cos(angle)-v*Math.sin(angle),4+u*Math.sin(angle)+v*Math.cos(angle)];
 const c=[xy(0,0),xy(16,0),xy(15,.45),xy(1,.45)];const start=longitudinalBoardUV(c[0],c),end=longitudinalBoardUV(c[1],c),inset=longitudinalBoardUV(c[3],c);
 approx(start[0],0);approx(end[0],.8);approx(end[1],0);approx(inset[1],1);
}
assert.equal(new Set(Array.from({length:20},(_,i)=>grainCropPhase(i))).size,20);
const names=['Naturals - Foggy Wharf','Naturals - Rocky Harbor','Naturals - Toasted Sand','Naturals - Honey Grove','Naturals - Cinnamon Cove','Naturals - Golden Hour','Basics - Saddle','Basics - Clam Shell','Basics - Tide Pool','Basics - Pebble Beach'];
for(const n of names){const p=getDeckVisualProduct('Trex Enhance '+n);assert.ok(p,n);assert.equal(p.isVerifiedVisual,false);assert.deepEqual(p.stockFt,[16,20]);}
for(const id of ['tt-statement','tt-pinnacle','tt-premier','tt-trademark']){assert.ok(!selectableRailProducts.some(x=>x.id===id));assert.equal(getRailVisualProduct(id).id,id);}
const p=makeConsultationProject('studio-upgrade-regression');const values={...p.values,deckShape:JSON.stringify([{x:0,y:0},{x:20,y:0},{x:20,y:16},{x:0,y:16}]),deckHeight:4,attachment:'siding',houseEdgeIndices:'[0,3]',houseContextEnabled:true,houseWallHeightFt:14,houseOpenings:JSON.stringify({0:[{kind:'door',stationFt:8,widthFt:3,bottomFt:4,heightFt:6.5},{kind:'window',stationFt:8,widthFt:2,bottomFt:5,heightFt:3},{kind:'window',stationFt:15,widthFt:4,bottomFt:7,heightFt:3}],3:[{kind:'window',stationFt:7,widthFt:3,bottomFt:6,heightFt:3}]})};
const t=performance.now(),m=buildDeckModel(values),cold=performance.now()-t;const t2=performance.now();for(let i=0;i<20;i++)assert.strictEqual(buildDeckModel({...values}),m);const cached=(performance.now()-t2)/20;assert.notStrictEqual(buildDeckModel({...values,deckHeight:4.5}),m);console.log('Geometry calculation benchmark: cold '+cold.toFixed(2)+'ms; identical input reuse mean '+cached.toFixed(3)+'ms (20 iterations; local, not browser FPS).');
const walls=planHouseWalls(m,values);assert.equal(walls.length,2);assert.equal(walls[0].openings.length,2);assert.equal(walls[0].rejected,1);assert.equal(walls[1].openings.length,1);assert.deepEqual(walls[0].outward,[0,-1]);assert.equal(walls[1].outward[0],-1);assert.deepEqual(planHouseWalls(m,{...values,houseContextEnabled:false}),[]);assert.deepEqual(readHouseOpeningMap({houseOpenings:'{"0":[null,3],"oops":[] }'}),{'0':[]});
const trex={...p,values:{...values,deckingMaterial:'Trex Enhance Naturals - Foggy Wharf'}};assert.equal(getLightingOptions(trex,'deck').find(x=>x.id==='tt-in-deck').enabled,false);
const layout=studioFanBeamLayout(20,2);assert.equal(layout.supported,true);approx(layout.roof.modules.reduce((s,x)=>s+x.widthFt,0),20);assert.ok(layout.slots.length>=2);assert.ok(layout.slots.every(x=>[24,48].includes(layout.pieces[x.pieceIndex].widthIn)));const inchWidth=studioFanBeamLayout(19.75,2);assert.equal(inchWidth.supported,true);approx(inchWidth.roof.modules.reduce((s,x)=>s+x.widthFt,0),19.75);assert.equal(studioFanBeamLayout(19.755,2).supported,false);
const q={...p,kind:'covered-deck',coverFamily:'Moderno',coverScreenStyle:'dolce-standard',coverMount:'freestanding',coverWidthFt:20,coverProjectionFt:16,coverHeightFt:10,values:{...values,attachment:'freestanding',houseEdgeIndices:'[]',patioFanCount:1,patioCanLightCount:1,patioCanLightCustom0:true,patioCanLightAcross0:20,patioCanLightAlong0:20}};
const lights=planLightingAddons(q);assert.equal(lights.placedCounts.fan,1);assert.equal(lights.placedCounts['can-light'],1);assert.equal(lights.materials.filter(x=>x.category==='Roof system - fan-beam allowance').reduce((n,x)=>n+x.quantity,0),1);
const moved=planLightingAddons({...q,values:{...q.values,patioCanLightAcross0:80}});assert.equal(moved.placedCounts['can-light'],1);assert.notDeepEqual(moved.fixtures.find(f=>f.category==='can-light').position,lights.fixtures.find(f=>f.category==='can-light').position);
const items=createEstimateHandoff(q).materials,set=buildProjectConstructionDrawingSet(q.values,items,{mode:'detail',project:q,computedItems:items});for(const id of ['E102','E103','N101'])assert.ok(set.sheets.some(x=>x.id===id),id);assert.ok(set.sheets.some(x=>x.id.startsWith('E-S')));assert.ok(!/NaN|Infinity/.test(constructionDxf(set)));assert.ok(set.sheets.find(x=>x.id==='N101').entities.some(e=>e.type==='dimension'&&Math.abs(e.measuredIn-3)<1e-7));
console.log('PASS longitudinal UV, Trex catalog, retired rail compatibility, cache invalidation, measured house openings, fan-beam materials, independent can placement and CAD sections.');
