/* Physical perimeter, cut/order and bearing setout checks for R5. */
const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {SERVICES}=load('src/data/services');
const {buildDeckModel}=load('src/lib/deckModel');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {planRenaissanceCoverWalls,visibleEnclosureRailModel}=load('src/lib/renaissanceCoverWallLayout');
const {planEnclosureCornerFrames,wallSystem,wallBaseId}=load('src/lib/enclosurePerimeter');
const {screenRunPieces,screenWallMaterials,screenDoorWallId}=load('src/lib/screenWallScope');
const {buildConstructionAssembly}=load('src/lib/constructionAssembly');
const {oneSidedPostFootprints,VERSALOK_ORDER_NAME,postPrismProjection}=load('src/lib/postBearing');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {buildProjectConstructionDrawingSet}=load('src/lib/constructionProjectCad');
const defaults=SERVICES.find(s=>s.slug==='decks').defaults;
const L=[{x:0,y:0},{x:18,y:0},{x:18,y:8},{x:10,y:8},{x:10,y:14},{x:0,y:14}];
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const polygonArea=p=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2);
for(const points of [L,[...L].reverse()]){
 const values={...defaults,deckShape:JSON.stringify(points),deckAttachment:'freestanding',deckHeight:5,stairCount:0,manualRailingEdges:JSON.stringify([0,1,2,3,4,5]),railCoverage:JSON.stringify(points.map((p,i)=>({edgeIndex:i,start:0,end:Math.hypot(p.x-points[(i+1)%points.length].x,p.y-points[(i+1)%points.length].y)})))};
 const project={...makeConsultationProject('synthetic R5'),kind:'covered-deck',coverFamily:'Moderno',coverMount:'freestanding',coverScreenStyle:'dolce-standard',coverDoorEnabled:false,values};
 const deck=buildDeckModel(values),p=planRenaissanceCoverWalls(deck,project,[0,0],5);
 assert.equal(p.rawRuns.length,6,'Every real polygon edge represented');assert.equal(new Set(p.screenRuns.map(r=>wallBaseId(r.id))).size,6);assert.ok(p.screenRuns.length>6,"Actual interior posts create clear bays");
 assert.ok(p.corners.length>=2&&p.corners.length%2===0,'Actual unposted corners get pairs');
 for(const c of p.corners)near(polygonArea(c.footprint),2*2.875/144);
 const cornersWithoutColumns=planEnclosureCornerFrames(p.rawRuns,project,[],.16,5).corners;
 assert.equal(cornersWithoutColumns.length,12,'Two framing pieces at each of six corners absent cover posts');
 const seated=planEnclosureCornerFrames(p.rawRuns,project,[p.rawRuns[0].from],.16,5).corners;
 assert.equal(seated.length,10,'An actual column replaces BOTH corner pieces');
 const materials=screenWallMaterials(project,p.screenRuns,p.corners,5).materials;
 assert.equal(materials.filter(m=>m.name==='2x2 7/8 corner framing').reduce((n,m)=>n+m.quantity,0),p.corners.length,'Actual physical corner pieces are ordered');
 // No rectangle bridge across missing deck area. Every wall stays parallel to its real edge.
 for(const run of p.rawRuns){const e=deck.edgeSegments[run.edgeIndex],dx=e.end.x-e.start.x,dy=e.end.y-e.start.y;near((run.to[0]-run.from[0])*dy-(run.to[1]-run.from[1])*dx,0,.3);}
 const id=p.rawRuns[1].id,other=p.rawRuns[2].id;
 const mixed={...project,coverWallSections:{[id]:{system:'open'},[other]:{system:'sunroom'}}};
 const q=planRenaissanceCoverWalls(deck,mixed,[0,0],5);
 assert.equal(new Set(q.screenRuns.map(r=>wallBaseId(r.id))).size,4);assert.equal(q.eliteRuns.length,1);assert.equal(q.eliteRuns[0].id,other);
 assert.ok(!q.screenRuns.some(r=>wallBaseId(r.id)===id));assert.ok(visibleEnclosureRailModel(deck,mixed,5).railCoverage.some(r=>r.edgeIndex===p.rawRuns[1].edgeIndex),'Retain open edge guard');
 const privacy={...project,coverPrivacyWallGaps:{[other]:2}};assert.equal(wallSystem(privacy,other),'open');assert.ok(!planRenaissanceCoverWalls(deck,privacy,[0,0],5).screenRuns.some(r=>wallBaseId(r.id)===other));
 const doors={...project,coverDoorEnabled:true,coverDoorSide:id};assert.equal(screenDoorWallId(doors,p.screenRuns),id);
 assert.equal(screenDoorWallId({...doors,coverDoorSide:'edge-99'},p.screenRuns),undefined,'Stale edge cannot relocate a saved entry');
 const run=p.screenRuns.find(r=>r.id===id),layout=screenRunPieces(run,5,false,3,50);assert.ok(layout.opening);assert.equal(layout.jambs.length,2);assert.equal(layout.pieces.reduce((n,r)=>n+r.uprights,0),3);
 const handoff=createEstimateHandoff(project);assert.equal(handoff.materials.filter(m=>m.name==='2x2 7/8 corner framing').reduce((n,m)=>n+m.quantity,0),p.corners.length);
 const assembly=buildConstructionAssembly(values,{project:mixed});
 for(const post of assembly.parts.filter(p=>p.kind==='post')){
  const width=post.dressed.widthIn/12,shape=oneSidedPostFootprints(deck.postLocations.find(p=>post.id.endsWith('P-'+p.reference)),width);
  near(polygonArea(shape.base.map(p=>[p.x,p.y])),width**2);near(polygonArea(shape.seat.map(p=>[p.x,p.y])),width*.25);near(polygonArea(shape.shoulder.map(p=>[p.x,p.y])),width*(width-.25));
  assert.ok(post.postNotch&&post.postNotch.seatZ<post.zTop);assert.ok(postPrismProjection(post.postNotch.upperFootprint,post.postNotch.seatZ,post.zTop,p=>p.y).length===4);
 }
 assert.ok(assembly.connections.some(c=>c.kind==='post-to-beam'&&c.hardware.some(h=>h.name===VERSALOK_ORDER_NAME)&&c.holePattern===null));
 const drawing=buildProjectConstructionDrawingSet(values,handoff.materials,{project});
 assert.ok(drawing.sheets.some(s=>s.entities.some(e=>e.type==='polyline'&&e.sourcePartId?.startsWith('EC-'))),'Corner geometry exported to project plans');
}
console.log('PASS R5: both polygon windings, actual corner pairs, measured wall and door cuts, mixed sections/open-edge guards, matching material counts, full one-sided bearing and CAD.');
// Full-seat check for the previous R5 rotated-deck failure. Do not silently
// reinterpret crossing beam packs as valid joinery or delete supports.
const {bearingIntersectionArea,reviewPostBearing}=load('src/lib/postBearing');
const {memberFootprint}=load('src/lib/constructionFraming');
for(const nominal of ['6x6','8x8'])for(const angle of [.3,-.37]){
 const points=[{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}].map(p=>({x:p.x*Math.cos(angle)-p.y*Math.sin(angle)+2,y:p.x*Math.sin(angle)+p.y*Math.cos(angle)-3}));
 const v={...defaults,deckShape:JSON.stringify(points),attachment:'freestanding',postSizeChoice:nominal,deckHeight:5,stairCount:0};
 const deck=buildDeckModel(v),width=(nominal==='8x8'?7.5:5.5)/12;
 for(const post of deck.postLocations.filter(p=>p.beamIndex===null)){
  const group=Number(post.reference.match(/^A(\d+)/)[1])-1,line=deck.angledBeamLines.find(l=>l.edgeIndex===group);
  const seat=oneSidedPostFootprints(post,width).seat,shoulder=oneSidedPostFootprints(post,width).shoulder,pack=memberFootprint(line.start,line.end,.25);
  near(bearingIntersectionArea(seat,pack),width*.25);near(bearingIntersectionArea(shoulder,pack),0);
 }
 assert.ok(deck.postLayoutIssues.some(i=>i.includes('Beam packs')&&i.includes('overlap')),'Same-elevation crossing packs explicitly blocked');
 assert.ok(!deck.postLayoutIssues.some(i=>/^A\d+-P\d+: full/.test(i)),'Auto angled posts have exact full seat');
 const a=buildConstructionAssembly(v);
 for(const c of a.connections.filter(c=>c.kind==='post-to-beam'&&/-BEARING-A\d+/.test(c.id))){
  const group=c.id.match(/BEARING-(A\d+)/)[1];
  assert.equal(c.partIds.filter(id=>id.startsWith('M-B'+group+'-P')).length,2);
  assert.equal(c.partIds.length,3,'Do not attach unrelated crossing pack to this post');
 }
 const project={...makeConsultationProject('rotated bearing QA'),values:v};
 const h=createEstimateHandoff(project);
 assert.ok(h.blockers.some(i=>i.includes('Beam packs')&&i.includes('overlap')),'Estimating handoff retains the unresolved beam warning');
 const drawing=buildProjectConstructionDrawingSet(v,h.materials,{project});
 assert.ok(drawing.issues.some(i=>i.includes('Beam packs')&&i.includes('overlap')),'CAD export is blocked for unresolved crossing packs');
}
// Independent negative controls: one centered end post, a crossing run, and
// two coincident foundations. Full bearing failure must not disappear into
// the nominal centerline tolerance.
const {oneSidedPostSetout}=load('src/lib/postBearing');
const run={id:'BA1',group:'A1',from:{x:0,y:0},to:{x:8,y:0}};
const post={...oneSidedPostSetout({x:0,y:0},{x:1,y:0},5.5/12,L),reference:'A1-P1'};
assert.ok(reviewPostBearing([run],[post],5.5/12,1.5).some(i=>i.includes('full 3-in beam seat')));
assert.ok(reviewPostBearing([run,{id:'B1-S1',group:'B1',from:{x:4,y:-2},to:{x:4,y:2}}],[],5.5/12,1.5).some(i=>i.includes('overlap')));
assert.ok(reviewPostBearing([run],[post,{...post,reference:'A1-P2'}],5.5/12,1.5).some(i=>i.includes('isolated footing footprints overlap')));
console.log('PASS R5 bearing audit: exact angled end seats, both 6x6/8x8 widths, opposite rotations, owned plies only, crossing pack/footing rejection and CAD blocker.');
