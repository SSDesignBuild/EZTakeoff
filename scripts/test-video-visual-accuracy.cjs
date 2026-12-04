/* Video-reported EZTakeoff visual regressions: geometry + renderer contracts. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){
  let full=path.resolve(root,file);
  if(!fs.existsSync(full))full+='.ts';
  if(full.endsWith('.json'))return JSON.parse(fs.readFileSync(full,'utf8'));
  if(cache.has(full))return cache.get(full).exports;
  const m={exports:{}};cache.set(full,m);
  const js=ts.transpileModule(fs.readFileSync(full,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
  }).outputText;
  new Function('require','module','exports',js)((name)=>name.startsWith('.')?
    load(path.relative(root,path.resolve(path.dirname(full),name))):require(name),m,m.exports);
  return m.exports;
}
const {buildDeckModel}=load('src/lib/deckModel');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {planMiteredPictureFrames}=load('src/lib/deckMiterGeometry');
const {seatCanopyPost,postInsideDeck}=load('src/lib/coverDeckPlacement');
const {subtractRailingOpenings}=load('src/lib/salesRailOpenings');
const {planStraightStairFascia}=load('src/lib/stairFasciaGeometry');
const {planPcaDoorOnWall,pcaPetCompatibility,PCA_3068,PCA_PET_OPENINGS}=
  load('src/lib/pcaScreenDoorGeometry');
const {screenDoorPercentForRun,screenDoorPrivacyConflictWalls,screenDoorSelectionForRun,screenWallMaterials}=
  load('src/lib/screenWallScope');
const {wallScreenFabric,wallScreenFrameColor,wallKickPanelColor,wallOpenView}=load('src/lib/enclosurePerimeter');
const {offsetPrivacyWallRun}=load('src/lib/renaissancePrivacyWallGeometry');
const {buildDeckSkirting}=load('src/lib/deckSkirting');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const poly=[[0,0],[16,0],[16,12],[0,12]].map(([x,y])=>({x,y}));
const edges=poly.map((start,i)=>{
  const end=poly[(i+1)%poly.length];
  return {index:i,start,end,length:Math.hypot(end.x-start.x,end.y-start.y),
    orientation:start.y===end.y?'horizontal':'vertical'};
});
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const miters=planMiteredPictureFrames(poly,edges,3);
assert.equal(miters.length,12,'All 4 perimeter edges require 3 independent courses');
for(let course=0;course<3;course++)for(let i=0;i<4;i++){
  const thisEdge=miters.find(m=>m.edgeIndex===i&&m.course===course);
  const next=miters.find(m=>m.edgeIndex===(i+1)%4&&m.course===course);
  assert.ok(distance(thisEdge.corners[1],next.corners[0])<.00001,
    'Picture frame outside miter tips must meet at same corner');
  assert.ok(distance(thisEdge.corners[2],next.corners[3])<.00001,
    'Picture frame inside miter tips must meet at same corner');
}
const anti=[...poly].reverse();
const antiEdges=anti.map((start,i)=>{
  const end=anti[(i+1)%anti.length];
  return {index:i,start,end,length:Math.hypot(end.x-start.x,end.y-start.y),
    orientation:start.y===end.y?'horizontal':'vertical'};
});
assert.equal(planMiteredPictureFrames(anti,antiEdges,2).length,8,
  'Clockwise decks must still have proper miters');
const house=planMiteredPictureFrames(poly,edges.filter(e=>e.index!==0),1);
assert.equal(house.length,3,'House-side omission preserves square termination');
const fitted=seatCanopyPost([16.4,12.1],poly,3.875/12+.15);
assert.ok(fitted&&postInsideDeck(fitted,poly,(3.875/12+.15)/2+.1),
  'Support base plate may NEVER hang off deck edge');
assert.ok(distance(fitted,[16.4,12.1])>.1);
assert.deepEqual(seatCanopyPost([3,3],poly,3.875/12),[3,3]);
assert.equal(seatCanopyPost([0,0],[],3.875/12),null);
const runs=[{edgeIndex:2,start:0,end:16,kind:'level'}];
const split=subtractRailingOpenings(runs,[{edgeIndex:2,startFt:6,endFt:10}],.1);
assert.equal(split.length,2,'Stairs and gates must physically divide railing');
assert.ok(split[0].end<=5.95&&split[1].start>=10.05);
assert.ok(split.every(r=>r.kind==='level'));
assert.deepEqual(subtractRailingOpenings(runs,[],0),runs);
const fascia=planStraightStairFascia({
  treadDepthFt:11/12,treads:7,riseFt:5/8,heightFt:5,
});
assert.equal(fascia.length,4);
for(let i=1;i<=7;i++){
  const t=i/7;
  const top=fascia[0].riseFt+(fascia[1].riseFt-fascia[0].riseFt)*t;
  const nosing=5-i*(5/8);
  assert.ok(top>=nosing-1e-8,
    'Straight fascia reaches every actual finished tread front corner without cosmetic elevation offsets');
}
assert.equal(PCA_3068.widthFt,3);
assert.equal(PCA_3068.heightFt,80/12);
assert.deepEqual(PCA_PET_OPENINGS.small,{widthIn:6,heightIn:8});
assert.deepEqual(PCA_PET_OPENINGS.medium,{widthIn:11,heightIn:13});
assert.deepEqual(PCA_PET_OPENINGS.large,{widthIn:13,heightIn:20});
assert.ok(pcaPetCompatibility('A-100','large'));
assert.ok(!pcaPetCompatibility('A-500','medium'));
const opening=planPcaDoorOnWall(14,50);
assert.ok(opening&&Math.abs(opening.startFt-5.5)<.001);
assert.ok(!planPcaDoorOnWall(2,50),'Too-short wall cannot receive a 3068 door');
const project=makeConsultationProject('recorded-video');
assert.equal(project.coverDoorModel,'A-100');
assert.equal(project.coverScreenRailTreatment,'integrated-kick');
const handoff=createEstimateHandoff({...project,kind:'covered-deck',
  coverFamily:'Fresco',coverScreenStyle:'dolce-open-view',
  coverScreenRailTreatment:'inside',
  coverDoorEnabled:true,coverDoorSide:'right',coverDoorPet:'large'});
assert.equal(handoff.selections.coverDoorSide,'right');
assert.equal(handoff.selections.coverDoorPet,'large');
assert.ok(handoff.blockers.some(issue=>issue.includes('PCA 3068')));
assert.ok(handoff.blockers.some(issue=>issue.includes('deck guardrail opening')),
  'Independent screen access must preserve the guardrail safety warning');
const doorRuns=[
  {id:'front',from:[0,0],to:[16,0],widthFt:16,topFrom:9,topTo:9,stairCentersFt:[]},
  {id:'right',from:[16,0],to:[16,12],widthFt:12,topFrom:9,topTo:9,stairCentersFt:[]},
];
const perWallDoors={...project,coverFamily:'Fresco',coverScreenStyle:'dolce-open-view',coverDoorEnabled:true,
  coverWallDoors:{front:{enabled:true,positionInches:72,model:'A-100',hinge:'right',swing:'in',pet:'small'},
    right:{enabled:true,positionInches:48,model:'A-500',finish:'Bronze',hinge:'left',swing:'out',pet:'none'}}};
assert.equal(screenDoorPercentForRun(perWallDoors,doorRuns[0],doorRuns),37.5,
  'Front PCA entry station is measured independently from that wall start');
assert.ok(Math.abs(screenDoorPercentForRun(perWallDoors,doorRuns[1],doorRuns)-100/3)<1e-8,
  'Right PCA entry station is measured independently from that wall start');
assert.equal(screenDoorSelectionForRun(perWallDoors,doorRuns[0],doorRuns).hinge,'right');
assert.equal(screenDoorSelectionForRun(perWallDoors,doorRuns[1],doorRuns).model,'A-500');
const perWallMaterials=screenWallMaterials(perWallDoors,doorRuns,[],0);
const selectedWall={...perWallDoors,coverScreenStyle:'dolce-standard',coverWallSections:{
 front:{fabric:'suntex-90',frameColor:'Black',kickColor:'Bronze',openView:true},
 right:{fabric:'tuff',frameColor:'White',kickColor:'White',openView:false},
}};
assert.equal(wallScreenFabric(selectedWall,'front'),'suntex-90');
assert.equal(wallScreenFabric(selectedWall,'right'),'tuff');
assert.equal(wallScreenFrameColor(selectedWall,'front'),'Black');
assert.equal(wallKickPanelColor(selectedWall,'front'),'Bronze');
assert.equal(wallOpenView(selectedWall,'front'),true);
assert.equal(wallOpenView(selectedWall,'right'),false);
assert.ok(screenWallMaterials(selectedWall,doorRuns,[],0).materials.some(item=>
 item.name==='Screen mesh (net modeled area)'&&item.color==='SunTex 90'),
 'Selected-wall SunTex fabric remains distinct in supplier-facing takeoff');
const doorItems=perWallMaterials.materials.filter(item=>item.name.includes('PCA 3068'));
assert.equal(doorItems.length,2,'Independent active wall entries each appear in the measured screen BOM');
assert.ok(doorItems.some(item=>item.name.includes('A-100')&&item.notes.includes('hinge right; in swing')));
assert.ok(doorItems.some(item=>item.name.includes('A-500')&&item.notes.includes('hinge left; out swing')));
assert.equal(doorItems.find(item=>item.name.includes('A-500')).color,'Bronze',
  'Per-wall PCA finish is retained in the supplier-facing material row');
const stairRun={...doorRuns[1],stairCentersFt:[3]};
const stairDoorProject={...perWallDoors,coverWallDoors:{...perWallDoors.coverWallDoors,
  right:{...perWallDoors.coverWallDoors.right,positionInches:60}}};
assert.equal(screenDoorPercentForRun(stairDoorProject,stairRun,[doorRuns[0],stairRun]),25,
  'A measured stair on the selected wall controls the PCA entry station');
const privacyDoorProject={...perWallDoors,coverPrivacyWallGaps:{front:2,left:0,right:0,rear:0},
  coverPrivacyMount:{front:'outside',left:'center',right:'center',rear:'center'}};
assert.equal(screenDoorPercentForRun(privacyDoorProject,doorRuns[0],doorRuns),null,
  'Privacy wall replacement suppresses the same-side screen entry');
assert.deepEqual(screenDoorPrivacyConflictWalls(privacyDoorProject,doorRuns),['front'],
  'Dormant saved screen entries on privacy-replacement walls remain visible as conflicts');
const privacyHandoff=createEstimateHandoff({...privacyDoorProject,kind:'covered-deck'});
assert.ok(privacyHandoff.blockers.some(issue=>issue.includes('Saved PCA screen entry on front')),
  'Handoff must hold a saved door that is dormant behind a privacy replacement');
assert.equal(privacyHandoff.selections.coverPrivacyMountJson,JSON.stringify(privacyDoorProject.coverPrivacyMount),
  'Privacy mounting choice is included in the versioned estimating handoff');
const browserFixtureProject={...privacyDoorProject,coverFamily:'Moderno',coverScreenStyle:'dolce-standard',
  coverWidthFt:18,coverProjectionFt:12,coverHeightFt:9,coverPostCount:0};
browserFixtureProject.values={...project.values,deckShape:JSON.stringify([{x:0,y:0},{x:18,y:0},{x:18,y:12},{x:0,y:12}]),deckHeight:5,stairCount:0};
const browserFixtureDeck=buildDeckModel(browserFixtureProject.values);
const browserFixtureWalls=planRenaissanceCoverWalls(browserFixtureDeck,browserFixtureProject,[9,6],5);
assert.ok(browserFixtureWalls.screenRuns.some(run=>run.id==='right'||run.id.startsWith('right:bay-')),
  'The exact rectangular privacy and per-wall-door browser fixture retains a selectable right screen run');
const privacyRun={id:'front',edgeIndex:0,from:[0,0],to:[16,0],topFrom:9,topTo:9};
const mountedInside=offsetPrivacyWallRun(privacyRun,[8,6],'inside',{points:poly,edgeSegments:edges});
const mountedOutside=offsetPrivacyWallRun(privacyRun,[8,6],'outside',{points:poly,edgeSegments:edges});
assert.ok(Math.abs(mountedInside.from[1]-3.375/12)<1e-8&&Math.abs(mountedOutside.from[1]+3.375/12)<1e-8,
  'Inside/outside privacy mounting offsets follow the true polygon interior normal');
const reversePrivacyRun={...privacyRun,id:'edge-2',edgeIndex:2,from:[16,0],to:[0,0]};
const reverseMounted=offsetPrivacyWallRun(reversePrivacyRun,[8,6],'inside',{points:anti,edgeSegments:antiEdges});
assert.ok(Math.abs(reverseMounted.from[1]-3.375/12)<1e-8,
  'Inside privacy offset preserves the actual interior when polygon winding reverses');
assert.deepEqual(offsetPrivacyWallRun(privacyRun,[8,6],'center',{points:poly,edgeSegments:edges}),privacyRun,
  'Centered privacy mount preserves the original measured wall line');
const deck=buildDeckModel(project.values);
const edge=deck.exposedSegments[0];
assert.ok(edge,'Need an exposed perimeter for skirting gate geometry QA');
const skirt=buildDeckSkirting(deck.edgeSegments,deck.exposedSegments,5,7.25,{
  ...project.values,skirtingEnabled:true,skirtingMaterial:'kdat',
  skirtingEdges:JSON.stringify([edge.index]),skirtingGradeConfirmed:true,
  skirtingOpenings:JSON.stringify([{edgeIndex:edge.index,offset:.5,width:2.5,kind:'hinged-gate'}]),
});
assert.ok(skirt.sides.length>=1);
assert.ok(skirt.sides[0].openings.some(o=>o.kind==='hinged-gate'));
assert.ok(skirt.materials.some(m=>m.name.includes('Skirting access gate exterior hinges')));
assert.ok(skirt.materials.some(m=>m.name.includes('Skirting access gate latch')));
assert.ok(skirt.cuts.some(c=>c.location.includes('hinged access leaf')));
const read=(p)=>fs.readFileSync(path.resolve(root,p),'utf8');
const render=read('src/components/visual3d/RenaissanceCover3D.tsx');
const door=read('src/components/visual3d/PcaScreenDoor3D.tsx');
const board=read('src/components/visual3d/ManufacturerDeck3D.tsx');
const stair=read('src/components/visual3d/DeckStairAssembly3D.tsx');
const skirt3d=read('src/components/visual3d/DeckSkirting3D.tsx');
const rails=read('src/components/visual3d/ManufacturerRailing3D.tsx');
const screenEditor=read('src/components/StudioScreenRoomEditor.tsx');
const studio=read('src/components/ConsultationStudio.tsx')+read('src/components/ConsultationDetailsPanel.tsx');
const designer=read('src/components/DeckDesigner.tsx');
const downspout=read('src/components/visual3d/RenaissanceExtrusions.tsx');
const finishes=load('src/data/visualCatalog');
assert.ok(render.includes('DolceScreenWall')&&render.includes('PcaScreenDoor3D'));
assert.ok(render.includes('integrated-Dolce-aluminum-kick-panel'));
assert.ok(render.includes('integrated-Dolce-guard-picket-panel'));
assert.ok(door.includes('PCA-Magnador-'));
assert.ok(rails.includes('omitLevel:screenIntegrated')&&read('src/lib/constructionRailing.ts').includes('options.omitLevel?[]'));
assert.ok(rails.includes('{wooden&&<Beam'),
  'Unrelated S&S standard wood railing top-profile must be preserved');
assert.ok(render.includes('dolceScreenStyleSetout(Math.hypot(dx,dz),openView,treatment,chairRail,kickHeightFt)') &&
  render.includes('integrated-Dolce-guard-picket-panel'),
  'No redundant standard mid-rail in integrated Dolce picket screen');
const coverWalls=read('src/lib/renaissanceCoverWallLayout.ts');
assert.ok(render.includes('PCA-door-side-upright-') &&
  render.includes('const coverWallRuns=wallAnchors.wallRuns') &&
  coverWalls.includes('topFrom:screenRearSoffit') &&
  coverWalls.includes('sideSoffitAt(roomRight,roomFront):screenFrontSoffit'),
  'PCA door opening must preserve independent jamb uprights and share measured pitched roof wall geometry');
assert.ok(render.includes('headerLeft')&&render.includes('headerRight')&&
  render.includes('frontHeaderSpans.map')&&
  render.includes('start={[span.startFt,frameFront]}')&&
  render.includes('planSideConnectedHeader'),
  'Headers must reach the roof edge in segments clipped to sides of continuous posts');
assert.ok(render.includes('outsideFaceZ=trussEndFit.decorativeStartZFt') &&
  render.includes("product.family==='solid-truss-ends'&&trussEndFit.hasExposedTail") &&
  render.includes('frontZ={outsideFaceZ}') &&
  render.includes('fresco-front-polycarbonate-end-cap-'),
  'Contempo tails stay outside beam, Fresco panels receive front end closure');
assert.ok(downspout.includes('buildRenaissanceTrussCutMesh') &&
  downspout.includes('makeContinuousFormedTrussGeometry(length,width,height,rise,endStyle,availableTailFt)'),
  'Full trusses and decorative ends must use the same constant-section ogee-cut geometry');
assert.ok(stair.includes('makeStairFinishGeometry(cut.outline,thickness,slope,faceFt)') &&
  stair.includes('g.rotateY(-Math.PI/2)') &&
  stair.includes('position={[x,0,0]} castShadow receiveShadow'),
  'Selected fascia geometry must be correctly centered to stringer');
assert.equal(finishes.getCoverFinish('Sandstone'),finishes.getCoverRoofFinish('Sandstone'));
assert.equal(finishes.getCoverFinish('Sandstone'),finishes.getCoverCeilingFinish('Sandstone'));
const railLayout=read('src/lib/railingLayout.ts');
assert.ok(railLayout.includes('[...stairCuts,...extraOpenings]') &&
  !rails.includes('screenDoorOpenings') && !rails.includes('doorEdge=screenDoorSide'),
  'PCA screen entry MUST NOT automatically leave an unguarded deck edge');
assert.ok(screenEditor.includes('Keep required deck guards at screen doors'),
  'Consultation UI must communicate independent door vs required guardrail access');
assert.ok(railLayout.includes('subtractRailingOpenings')&&!railLayout.includes('screenDoorOpenings'),
  'Screen access never independently erases an existing deck guardrail');
assert.ok(board.includes('planMiteredPictureFrames'));
assert.ok(stair.includes('planConstructionStair')&&stair.includes('riserTexture')&&
 read('src/lib/stairSkirtingPhysical.ts').includes('stairSkirtRoof'));
assert.ok(skirt3d.includes('buildConstructionSkirting')&&skirt3d.includes('assembly.parts.map')&&
 read('src/lib/constructionSkirting.ts').includes('side.physicalMembers'));
assert.ok(skirt3d.includes('placed-hinged-skirting-access-gate'));
assert.ok(skirt3d.includes('rotation={[0,yaw,0]}'),
  'Perimeter skirting must follow angled deck edge vectors, not arbitrary X/Z axes');
assert.ok(downspout.includes('routedDownspoutSections')&&
  downspout.includes('QuadraticBezierCurve3')&&
  downspout.includes('layout.elbows.flatMap')&&
  !downspout.includes('CatmullRomCurve3'),
  'Authentic A/B elbows must be hollow swept transitions between cut straight pipe');
assert.ok(studio.includes('viewportHeight={viewportHeight}'));
assert.ok(studio.includes('Stair fascia edge'));
assert.ok(screenEditor.includes('PCA single-leaf door model')&&
  screenEditor.includes('Add another entry')&&screenEditor.includes('French pair'),
  'Per-wall sales editor exposes the verified single-leaf PCA 3068 choices');
assert.ok(designer.includes('railingFeedback')&&designer.includes('NO RAIL'));

// November 23 video regression: short skirting access gates, Fresco roof,
// individual treads, photo alpha and physically clipped picture frame courses.
const {planDolceScreenProfile}=load('src/lib/renaissanceDetailGeometry');
const open18=planDolceScreenProfile({
  from:[0,0],to:[18,0],bottomFt:.12,topFromFt:9,topToFt:9,openView:true,
  interiorUprights:7,
});
assert.ok(open18);
assert.equal(open18.bayCount,1,'Even 18ft open-view has no intermediate mullion');
assert.equal(open18.mullions.length,2,'Only end boundary stations in open view');
const standard18=planDolceScreenProfile({
  from:[0,0],to:[18,0],bottomFt:.12,topFromFt:9,topToFt:9,openView:false,
  interiorUprights:4,
});
assert.equal(standard18.bayCount,5);
assert.equal(standard18.mullions.length,6);
assert.equal(standard18.mullions[1].alongFt,3.6);
const shortGate=buildDeckSkirting(deck.edgeSegments,deck.exposedSegments,5,7.25,{
  ...project.values,skirtingEnabled:true,skirtingMaterial:'kdat',
  skirtingEdges:JSON.stringify([edge.index]),skirtingGradeConfirmed:true,
  skirtingOpenings:JSON.stringify([{edgeIndex:edge.index,offset:.5,width:2.5,
    kind:'hinged-gate',heightFt:2.5}]),
});
const gateStile=shortGate.cuts.find(c=>c.location==='hinged access leaf left stile');
assert.ok(gateStile,'Adjustable gate must have independently cut stiles');
assert.equal(gateStile.lengthFt,2.5-2*(1.5/12),'Gate stiles fit between the actual top and bottom frame rails');
assert.ok(shortGate.cuts.some(c=>c.location.includes('upper continuous-wall aligned vertical skirting'))||
  shortGate.sides[0].courses.some(c=>c.row===0&&c.start<=.5&&c.end>=3),
  'Short gate upper infill must follow existing wall-wide finish stations, never re-center a patch');
assert.ok(shortGate.sides[0].openings[0].heightFt===2.5);
const tallLegacyGate=buildDeckSkirting(deck.edgeSegments,deck.exposedSegments,7,7.25,{
  ...project.values,skirtingEnabled:true,skirtingMaterial:'kdat',
  skirtingEdges:JSON.stringify([edge.index]),skirtingGradeConfirmed:true,
  skirtingOpenings:JSON.stringify([{edgeIndex:edge.index,offset:.5,width:2.5,
    kind:'hinged-gate'}]),
});
assert.equal(tallLegacyGate.materials.find(m=>m.name==='Skirting access gate exterior hinges')?.quantity,3,
  'Legacy full-height hinged gate above 4 ft requires three hinges');
assert.equal(tallLegacyGate.materials.find(m=>m.name==='Skirting access gate cane bolt')?.quantity,1);
const invalidHeightGate=buildDeckSkirting(deck.edgeSegments,deck.exposedSegments,5,7.25,{
  ...project.values,skirtingEnabled:true,skirtingMaterial:'kdat',
  skirtingEdges:JSON.stringify([edge.index]),skirtingGradeConfirmed:true,
  skirtingOpenings:JSON.stringify([{edgeIndex:edge.index,offset:.5,width:2.5,
    kind:'hinged-gate',heightFt:12}]),
});
assert.ok(invalidHeightGate.issues.some(x=>x.includes('skirting gate height')),
  'Gate higher than measured under-rim grade must be blocked for order review');
// Recorded visual QA: access panels must use the same individual board
// reveals as the adjacent skirting, with a shared material/3D layout.
const {planSkirtingGateFace}=load('src/lib/skirtingGateFace');
for(const orientation of ['vertical','horizontal']){
  const width=2.42,height=2.5,gap=.25/12;
  const gateBoards=planSkirtingGateFace(width,height,orientation,4.5,.25);
  assert.ok(gateBoards.length>=2);
  const span=orientation==='vertical'?width:height;
  const footprint=gateBoards.reduce((sum,b)=>sum+b.faceFt,0)+
    (gateBoards.length-1)*gap;
  assert.ok(Math.abs(span-footprint)<1e-6,'Gate finish must fill width/height without a slit');
  assert.ok(Math.abs(gateBoards[0].faceFt-gateBoards.at(-1).faceFt)<1e-6,
    'First/last gate boards must be symmetrically ripped');
  assert.ok(gateBoards.every(b=>Math.abs(b.cutLengthFt-
    (orientation==='vertical'?height:width))<1e-6));
}
const actualLeaf=shortGate.sides[0].openings.find(o=>o.kind==='hinged-gate');
assert.ok(actualLeaf);
const exactLeafWidth=Math.max(.2,actualLeaf.width-.08);
const expectedLeafCount=planSkirtingGateFace(exactLeafWidth,2.5,
  shortGate.options.orientation,shortGate.options.faceIn,shortGate.options.gapIn).length;
const actualLeafCuts=shortGate.cuts.filter(c=>c.location.includes('hinged access gate finish board')).length;
assert.equal(actualLeafCuts,expectedLeafCount,
  'Skirting gate material cut count must match individual boards in the 3D model');
const maxGateHeight=Math.max(.3,
  Math.min(shortGate.sides[0].startHeightFt,shortGate.sides[0].endHeightFt)-.18);
const upperCuts=shortGate.cuts.filter(c=>
  c.location.includes('upper continuous-wall aligned vertical skirting')).length;
if(shortGate.options.orientation==='vertical'){
  const pitch=(shortGate.options.faceIn+shortGate.options.gapIn)/12;
  const expectedUpperCount=Array.from({length:Math.ceil(shortGate.sides[0].lengthFt/pitch)},(_,i)=>{
    const a=i*pitch,b=a+shortGate.options.faceIn/12;
    return Math.max(0,Math.min(3,b)-Math.max(.5,a))>.001;
  }).filter(Boolean).length;
  assert.equal(upperCuts,expectedUpperCount,
    'Upper vertical gates follow the original wall-wide board station grid');
}else{
  assert.equal(upperCuts,0,
    'Horizontal upper courses must be continuous through the gate, with no patch stock');
  assert.ok(shortGate.sides[0].courses.some(c=>c.row===0&&c.start<.5&&c.end>3));
}
assert.deepEqual(planSkirtingGateFace(2,2,'vertical',0,.25),[]);
assert.deepEqual(planSkirtingGateFace(2,2,'vertical',4.5,-1),[]);
const gateVisualSource=read('src/components/visual3d/DeckSkirting3D.tsx');
const gatePhysicalSource=read('src/lib/skirtingPhysicalLayout.ts');
assert.ok(gateVisualSource.includes('buildConstructionSkirting')&&
  gateVisualSource.includes('part.vertices')&&
  gatePhysicalSource.includes('planSkirtingGateFace')&&
  gatePhysicalSource.includes('opening.offset+opening.width-.04')&&
  gatePhysicalSource.includes('gradeSlope'),
  '3D gate boards, clearances and grade must match the material takeoff');
const stairRiserSource=read('src/components/visual3d/DeckStairAssembly3D.tsx');
assert.ok(stairRiserSource.includes('physical?.risers')&&
  stairRiserSource.includes('riser.stationFt+riser.thicknessFt/2'),
  'Stair riser must cover stringer plumb cuts without covering tread nosing');
const visualGeometry=read('src/lib/visualGeometry.ts')+read('src/lib/deckSurfaceLayout.ts');
assert.ok(visualGeometry.includes('subtractDeckFace(poly,frame.corners,margin)')&&
  visualGeometry.includes('mergeDeckFaces(pieces)')&&
  visualGeometry.includes('planMiteredPictureFrames'),
  'Field decking must be physically clipped around the actual mitered border');
assert.ok(!visualGeometry.includes("'full-trusses','translucent'].includes(cover.family)"),
  'Fresco does not use the Renaissance architectural wrap gutters');
assert.ok(render.includes('isSolid&&<group name="renaissance-left-front-right-wrapped-architectural-gutter"'),
  'Only supported solid-roof systems receive gutters');
const multipleScope = require('./load-project-ts.cjs')('src/lib/screenWallScope');
const splitScreen = multipleScope.screenRunPieces({id:'left',from:[0,0],to:[21,0],topFrom:9,topTo:9},0,false,4,[{kind:'french',positionPercent:28},{kind:'single',positionPercent:80}]);
assert.equal(splitScreen.entries.length,2);
assert.deepEqual(splitScreen.entries.map(e=>e.widthFt),[6,3]);
assert.equal(splitScreen.jambs.length,4);
assert.equal(splitScreen.pieces.reduce((sum,p)=>sum+p.uprights,0),4);
assert.ok(splitScreen.pieces.every(p=>p.to[0]>p.from[0]),
  'Standard screen uprights must be apportioned around the PCA door opening');
assert.ok(render.includes('profile.mullions.slice(1,-1)'),
  'Even open-view end columns must not have duplicate screen posts');
const viewer=read('src/components/Consultation3D.tsx');
assert.ok(viewer.includes('alpha:true')&&viewer.includes("gl.setClearColor('#000000',0)"),
  'Photo overlay must keep WebGL transparent even after toggling photo mode');
assert.ok(stair.includes('individual-deck-tread-board')&&
  stair.includes('physical?.treadBoards')&&read('src/lib/constructionStairs.ts').includes('resolveBoardDimensions')&&
  skirt3d.includes('assembly.parts.map')&&read('src/lib/stairSkirtingPhysical.ts').includes('clipSkirtProfile'),
  'Stairs use selected actual board dimensions and the shared clipped skirting parts');
assert.ok(gatePhysicalSource.includes('opening.heightFt')&&gatePhysicalSource.includes("case 'upper-finish'"));
const skirtUI=read('src/components/ConsultationSkirtingOptions.tsx');
assert.ok(skirtUI.includes('Gate height (ft)')&&!skirtUI.includes("addAccess('removable')"),
  'Sales skirting shows only open or adjustable hinged access');
console.log('PASS video-report geometry miters, post inset, stair fascia and skirting, PCA 3068 and pet openings, rail and access gate gaps, responsive viewer controls');
