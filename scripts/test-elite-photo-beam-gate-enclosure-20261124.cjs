/* 2026-11-24 owner video + SD post drawing + built Elite sunroom photos.
 * Verify affected geometry/stock and remove regressions, not just UI strings. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function load(file){
 let full=path.resolve(root,file);if(!fs.existsSync(full))full+='.ts';
 if(full.endsWith('.json'))return JSON.parse(fs.readFileSync(full,'utf8'));
 if(cache.has(full))return cache.get(full).exports;
 const m={exports:{}};cache.set(full,m);
 const transpiled=ts.transpileModule(fs.readFileSync(full,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
 }).outputText;
 new Function('require','module','exports',transpiled)((n)=>
  n.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(full),n))):require(n),
  m,m.exports);
 return m.exports;
}
const {buildDeckModel}=load('src/lib/deckModel');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');
const {makeDefaultEliteWallSections,eliteSunroomTakeoff}=load('src/lib/eliteSunroomStudio');
const {inchToFoot}=load('src/lib/renaissanceManufacturer');
const {buildDeckSkirting}=load('src/lib/deckSkirting');
const modelProject=makeConsultationProject('photo-extrusions-beam-stop');
const model=buildDeckModel(modelProject.values);
const center=[(model.minX+model.maxX)/2,(model.minY+model.maxY)/2];
for(const variant of ['standard','hd','wide','wide-insert']){
 const project={...modelProject,kind:'covered-deck',coverFamily:'Moderno',
  coverFraming:variant,coverMount:'freestanding',coverScreenStyle:'elite-add-a-room'};
 const result=planRenaissanceCoverWalls(model,project,center,5);
 const front=result.measuredRuns.find(w=>w.id==='front');
 const rear=result.measuredRuns.find(w=>w.id==='rear');
 assert.ok(front&&rear,'Front/rear freestanding sunroom walls must exist');
 const frontBottom=result.plan.frontTopFt-inchToFoot(result.profile.headerHeightIn);
 const rearBottom=result.plan.backTopFt-inchToFoot(result.profile.headerHeightIn);
 assert.ok(front.topFrom<=frontBottom+1e-5&&front.topTo<=frontBottom+1e-5,
  'Front insulated window assembly must stop at header UNDERside');
 assert.ok(rear.topFrom<=rearBottom+1e-5&&rear.topTo<=rearBottom+1e-5,
  'Rear glass wall must stop at actual header UNDERside');
 assert.ok(front.topFrom<result.soffitRuns.find(w=>w.id==='front').topFrom,
  'Front glazing must remain below the uncapped panel soffit; raw wall layout now also stops at beam underside');
 const config=makeDefaultEliteWallSections(front);
 assert.equal(config.length,1);
 assert.ok(config[0].height<=front.topFrom-front.bottomY+.01,
  'Same beam-limited measured height must drive default Admin Sunrooms section');
 const takeoff=eliteSunroomTakeoff(project,[front]);
 assert.ok(takeoff.estimate.materials.some(m=>m.name.includes('Receiving channel')),
  'Structural header-limited sunroom needs actual 24ft Admin stock');
 assert.ok(!takeoff.estimate.materials.some(m=>/corner post/i.test(m.name)),
  'No unnecessary Elite corner posts over Renaissance cover columns');
}
const gateEdge=model.exposedSegments.find(e=>e.length>5);
assert.ok(gateEdge);
const gateWidth=2.5,gateOffset=.5,gateHeight=2.06;
const skirting=buildDeckSkirting(model.edgeSegments,model.exposedSegments,5,7.25,{
 ...modelProject.values,skirtingEnabled:true,skirtingMaterial:'kdat',
 skirtingOrientation:'horizontal',skirtingEdges:JSON.stringify([gateEdge.index]),
 skirtingGradeConfirmed:true,
 skirtingOpenings:JSON.stringify([{
  edgeIndex:gateEdge.index,offset:gateOffset,width:gateWidth,
  kind:'hinged-gate',heightFt:gateHeight,
 }]),
});
assert.ok(skirting.sides.length>0);
const side=skirting.sides[0],step=(skirting.options.faceIn+skirting.options.gapIn)/12;
const upper=Math.max(.3,Math.min(side.startHeightFt,side.endHeightFt)-.18)-gateHeight;
const partialRow=Math.floor(upper/step),expectedDepth=upper-partialRow*step;
assert.ok(expectedDepth>.03&&expectedDepth<skirting.options.faceIn/12-.025,
 'Fixture must intersect a board course partly, reproducing the missing header strip');
const lastCourse=side.courses.find(c=>c.row===partialRow&&
 c.start<=gateOffset+.0001&&c.end>=gateOffset+gateWidth-.0001);
assert.ok(lastCourse,'Gate header needs one CONTINUOUS full-span skirting course');
assert.ok(Math.abs(lastCourse.depthFt-skirting.options.faceIn/12)<.015,
 'Retain the full wall course face away from the gate notch');
assert.ok(!side.finishCuts.some(c=>c.location.includes('fixed upper infill above access gate')),
 'Do not order independent patch stock above horizontal access gate');
const gateRenderer=read('src/components/visual3d/DeckSkirting3D.tsx');
assert.ok(gateRenderer.includes('buildConstructionSkirting')&&gateRenderer.includes('assembly.parts.map'),
 'The renderer consumes the physical cut inventory, including the continuous ripped header');
const physicalHeader=side.physicalMembers.find(member=>member.cutId===side.finishCuts.find(cut=>
 cut.placement?.role==='horizontal-finish'&&cut.placement.row===partialRow&&
 cut.placement.startFt<=gateOffset+.0001&&cut.placement.endFt>=gateOffset+gateWidth-.0001)?.id);
assert.ok(physicalHeader,'The actual rendered profile retains the full-width header course');
const top=Math.max(...physicalHeader.profile.map(p=>p[1]));
const depthAt=x=>{
 const hits=[];const points=physicalHeader.profile;
 for(let i=0;i<points.length;i++){const [a,b]=[points[i],points[(i+1)%points.length]];
  if((a[0]<=x&&x<b[0])||(b[0]<=x&&x<a[0]))hits.push(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));}
 return top-Math.min(...hits);
};
assert.ok(Math.abs(depthAt(gateOffset+gateWidth/2)-expectedDepth)<.015,'Only above gate is the course locally notched');
assert.ok(Math.abs(depthAt(gateOffset+gateWidth+.1)-skirting.options.faceIn/12)<.015,'Adjacent wall retains full board face');
const select=read('src/components/ConsultationVisualPickers.tsx');
const cover3D=read('src/components/visual3d/RenaissanceCover3D.tsx');
assert.ok(!select.includes('<option value="lumino-sunroom">'));
assert.ok(!select.includes('Lumino window &amp; insulated knee-wall concept'));
assert.ok(!cover3D.includes('RenaissanceLuminoWall3D'));
assert.ok(cover3D.includes('EliteAddARoomWall3D'));
const deckRenderer=read('src/components/visual3d/ManufacturerDeck3D.tsx');
const {lightingScreenIntegrated}=load('src/lib/lightingAddons');
assert.ok(deckRenderer.includes('visibleEnclosureRailModel(model,project,deckHeight,lowerTier)')&&
 deckRenderer.includes('model={visibleRailModel}'),
 'Deck renderer must consume the shared level-rail enclosure authority');
for(const treatment of ['integrated-kick','integrated-picket','inside','outside','screens-only']){
 const coveredProject={...modelProject,kind:'covered-deck',coverFamily:'Moderno',coverScreenRailTreatment:treatment};
 const eliteEnclosure={...coveredProject,coverScreenStyle:'elite-add-a-room'};
 const dolceEnclosure={...coveredProject,coverScreenStyle:'dolce-standard'};
 assert.equal(lightingScreenIntegrated(eliteEnclosure),true,
  'Sunroom suppresses duplicate level rails even with a legacy independent Dolce treatment');
 assert.equal(lightingScreenIntegrated(dolceEnclosure),
  !['inside','outside'].includes(treatment),'Explicit independent Dolce level guards remain present');
 for(const enclosed of [eliteEnclosure,dolceEnclosure])
  assert.equal(lightingScreenIntegrated({...enclosed,coverFamily:'none'}),false,
   'Retained enclosure choices cannot suppress open-deck rails after removing the cover');
}
const sunroom=read('src/components/visual3d/EliteAddARoomWall3D.tsx');
for(const part of ['RectangularSashLite','separate-sash-stile','sash-bottom-track',
 'clear-insulated-glass-lite','double-track-sill-rail',
 'sash-interior-weatherseal-lip','vertical-slider-meeting-rail',
 'casement-hinge-stile','prime-clear-full-view-glazed-lite',
 'full-view-door-leaf-bottom-rail','keyed-entry-hardware-handle','deadbolt',
 'tempered-glass-black-edge-seal']){
 assert.ok(sunroom.includes(part),'Field-photo sash/Prime door feature missing '+part);
}
assert.ok(!sunroom.includes('size={[glassWidth+.02,glassHeight+.02,.031]}'),
 'Full-view door gasket must NEVER be rendered as an opaque glass-covering slab');
const post=read('src/components/visual3d/RenaissanceExtrusions.tsx');
assert.ok(post.includes('corner=inchToFoot(.25),recess=inchToFoot(.115)'),
 'SD outside 3-7/8 and flat span 3-3/8 imply actual quarter-inch corner rib');
assert.ok(post.includes('const innerCorners:Array<[number,number]>=corners.map'),
 'Wall gauge must be preserved around recessed post silhouette');
assert.ok(cover3D.includes('renaissance-tapered-post-base-skirt'));
const workflow=read('docs/DEVELOPMENT_WORKFLOW.md');
assert.ok(workflow.includes('Implement the authorized work, verify it, package it') &&
  workflow.includes("PowerShell run normal Git/GitHub CLI synchronization and Netlify deployment on the owner's computer"),
  'Persistent workflow must implement the work and deliver the owner-run source/build release');
assert.ok(workflow.includes('Netlify is the only automatic CI provider') &&
  workflow.includes('workflow_dispatch') && workflow.includes('one ready-to-copy PowerShell block'));
console.log('PASS photo-based sash/Prime/SD post; exact 4-frame beam-underside window+stock; continuous skirting gate header; no Lumino, no duplicate stair-entry rail and action-first workflow');
