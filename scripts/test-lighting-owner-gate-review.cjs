const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),THREE=require('three');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {lightingProducts}=load('src/data/lightingCatalog');
const {getLightingOptions,planLightingAddons,planLightingPreviewSources,lightingFinishColor}=load('src/lib/lightingAddons');
const {buildDeckModel}=load('src/lib/deckModel');
const {planConstructionStair}=load('src/lib/constructionStairs');
const {stairFlightFrame}=load('src/lib/stairRailVisualGeometry');
const {LightingAddons3D}=load('src/components/visual3d/LightingAddons3D');
const {FinishPhotoMaterial,EveningSurfaceContext}=load('src/components/visual3d/EveningSurfaceMaterial');
const {TRUCLOSE_GATE_HINGE,guardGateHardwareReference,planDeckGateHardware}=load('src/lib/deckGates');
const {getRenaissanceExtrusion}=load('src/lib/renaissanceManufacturer');
const near=(a,b)=>Math.abs(a-b)<1e-7;
const initial=makeConsultationProject('owner-lighting');
const base={...initial,kind:'deck',coverFamily:'none',values:{...initial.values,attachment:'freestanding',deckShape:JSON.stringify([{x:0,y:0},{x:12,y:0},{x:12,y:10},{x:0,y:10}]),deckHeight:3,manualRailingEdges:'[0,1,2,3]',stairCount:1,stairEdgeIndex:2,stairOffset:3,stairWidth:4,stairRailingLeft:true,stairRailingRight:true,railingVisualId:'tt-ire-modern',railingPostSize:'3x3',railingColor:'white',stairRiserStyle:'fascia',lightingPostFixture:'none',lightingPostCapFixture:'none',lightingStairFixture:'none',lightingDeckFixture:'none',patioFanCount:0,patioCanLightCount:0}};
const field={post:'lightingPostFixture','post-cap':'lightingPostCapFixture',stair:'lightingStairFixture',deck:'lightingDeckFixture'};
const patch=(values)=>({...base,values:{...base.values,...values}});
const markup=(component)=>{const err=console.error;try{console.error=()=>{};return renderToStaticMarkup(component);}finally{console.error=err;}};
assert.equal(lightingProducts.length,8);
for(const p of lightingProducts){
 const project=patch({[field[p.category]]:p.id,...(p.id==='tt-accent'?{railingVisualId:'tt-radiance'}:{})});
 assert.equal(getLightingOptions(project,p.category).find(o=>o.id===p.id)?.enabled,true,p.id+' compatible');
 const plan=planLightingAddons(project),fixtures=plan.fixtures;assert.ok(fixtures.length,p.id+' places at least one fixture: '+plan.issues.join('; '));
 assert.ok(fixtures.every(f=>f.productId===p.id));assert.equal(plan.materials.reduce((n,m)=>n+m.quantity,0),fixtures.length);
 const sources=planLightingPreviewSources(fixtures,1000);assert.deepEqual(sources.flatMap(s=>s.fixtureIds).sort(),fixtures.map(f=>f.id).sort());
 assert.ok(sources.every(s=>s.intensity>0&&s.distance>0&&s.position.every(Number.isFinite)));
 if(p.category==='post'||p.category==='stair')assert.ok(sources.every(s=>s.direction?.[1]<0),'downward walkway lighting');
 if(p.category==='deck')for(const f of fixtures)assert.ok(near(f.position[1]+f.sizeFt[1]/2,3+.002),'flush deck light');
 if(p.category==='stair'){
  const model=buildDeckModel(project.values);for(const f of fixtures){const placement=model.stairPlacements[f.flightIndex],frame=stairFlightFrame(model,placement,[0,0]),physical=planConstructionStair(model,placement,3,project.values);
  const cross=(f.position[0]-frame.originX)*Math.cos(frame.yaw)-(f.position[2]-frame.originZ)*Math.sin(frame.yaw);
  assert.ok(physical.stringerStations.every(s=>Math.abs(s-cross)>f.sizeFt[0]/2+physical.stringerThicknessFt/2),'riser avoids stringers');
  assert.ok(physical.risers.some(r=>r.step===f.riserIndex+1&&f.position[1]-f.sizeFt[1]/2>=r.bottomFt&&f.position[1]+f.sizeFt[1]/2<=r.topFt),'riser lens fits a physical face');
  }
 }
 const day=markup(React.createElement(LightingAddons3D,{project,center:[0,0],lightingPreview:false}));
 const evening=markup(React.createElement(LightingAddons3D,{project,center:[0,0],lightingPreview:true}));
 assert.equal((day.match(/emissive="#000000"/g)||[]).length,fixtures.length);
 assert.equal((evening.match(/emissive="#ffd78a"/g)||[]).length,fixtures.length);
 assert.doesNotMatch(day,/<(?:pointLight|spotLight)\b/);assert.match(evening,/<(?:pointLight|spotLight)\b/);
 console.log('PASS',p.id,fixtures.length,'fixtures; material quantity, physical placement and day/evening component states');
}
const photo=new THREE.Texture(),material=React.createElement(FinishPhotoMaterial,{map:photo});
assert.match(markup(material),/<meshBasicMaterial/);
assert.match(markup(React.createElement(EveningSurfaceContext.Provider,{value:true},material)),/<meshStandardMaterial/);
assert.equal(lightingFinishColor('white'),'#ffffff');
assert.equal(getLightingOptions(patch({stairRiserStyle:'open'}),'stair').find(o=>o.id==='tt-riser').enabled,false);
assert.equal(getLightingOptions(patch({deckingSurface:'subfloor'}),'deck').find(o=>o.id==='tt-in-deck').enabled,false);
assert.equal(getRenaissanceExtrusion('standard').headerDepthIn,2.75);assert.equal(getRenaissanceExtrusion('hd').headerDepthIn,2.75);
const g={id:'gate',label:'Gate',heightFt:4.5,widthFt:3,weightLb:55};
const wood={railingVisualId:'sns-wood-pickets'};
assert.equal(TRUCLOSE_GATE_HINGE.pack,2);assert.ok(guardGateHardwareReference(g,wood).selected);
for(const invalid of [{weightLb:67},{widthFt:3.1},{heightFt:5.1}])assert.equal(guardGateHardwareReference({...g,...invalid},wood).selected,false);
assert.equal(guardGateHardwareReference(g,{railingVisualId:'tt-ire-modern'}).selected,false);
const plan=planDeckGateHardware(JSON.stringify([g]),wood);assert.equal(plan.hinges,2);assert.equal(plan.caneBolts,1);assert.ok(plan.materials.some(m=>m.name.includes('50590')&&m.quantity===2));
assert.ok(planDeckGateHardware(JSON.stringify([{...g,weightLb:undefined}]),wood).issues.some(i=>i.includes('actual gate weight')));
console.log('PASS daylight textured material, night shaded material, unsupported fixtures, confirmed beam dimensions and TruClose pair selection');
