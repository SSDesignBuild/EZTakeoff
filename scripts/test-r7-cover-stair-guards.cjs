require('./test-r7-patio-panel-layout-20261202.cjs');
const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildDeckModel}=load('src/lib/deckModel');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');
const {planRenaissanceGableTrusses}=load('src/lib/renaissanceGableGeometry');
const {planWrapAroundGutter}=load('src/lib/renaissanceGutterGeometry');
const {planDolceGableInfill}=load('src/lib/renaissanceRoofGeometry');
const {planConstructionRailing,constructionRailPostCount}=load('src/lib/constructionRailing');
const {buildConstructionAssembly}=load('src/lib/constructionAssembly');
const {buildTimberTechIRE}=load('src/lib/deckRailing');
const {IRE_PANEL_LENGTH_FT,railingBayLimit}=load('src/lib/railingLayout');
const {buildStairProposalSheets}=load('src/lib/stairProposalCad');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {skirtGateHingeStations}=load('src/lib/skirtingGateHardware');
const {planConstructionStair}=load('src/lib/constructionStairs');
const {planIntermediateStairProposal}=load('src/lib/stairIntermediateProposal');
const {SKIRT_FRAME_DEPTH_FT}=load('src/lib/skirtingPhysicalLayout');
const {RENAISSANCE_TRUSS,RENAISSANCE_INSULATED_ROOF,RENAISSANCE_ARCHITECTURAL_GUTTER,roofTrussStations}=load('src/lib/renaissanceManufacturer');
const {buildPatioPanelLayout}=load('src/lib/patioLayout');
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const p0=makeConsultationProject('synthetic-r7-cover');
function project(w,d,variant='standard',mount='freestanding'){
 return {...p0,coverFamily:'Classico',coverFraming:variant,coverMount:mount,coverRoofStyle:'gable',coverPostCount:3,values:{...p0.values,deckShape:JSON.stringify([{x:0,y:0},{x:w,y:0},{x:w,y:d},{x:0,y:d}]),attachment:'freestanding',deckHeight:5,stairCount:0,stairRailSideCount:0,railingType:'aluminum',railingSystem:'timbertech-ire',railingVisualId:'tt-ire-classic',railingTopProfile:'classic',railCoverage:JSON.stringify([0,1,2,3].map(edgeIndex=>({edgeIndex,start:0,end:edgeIndex%2?d:w}))),manualRailingEdges:'[0,1,2,3]'}};
}
let gables=0,guards=0;
const trussInsetFt=(RENAISSANCE_ARCHITECTURAL_GUTTER.outsideWidthIn+RENAISSANCE_TRUSS.outsideWidthIn/2+.5)/12;
for(const w of [12,18,24])for(const d of [8,12])for(const mount of ['wall-attached','freestanding'])for(const variant of ['standard','hd','wide']){
 const p=project(w,d,variant,mount),m=buildDeckModel(p.values),c=planRenaissanceCoverWalls(m,p,[0,0],5),r=c.plan;
 const roofRear=(m.minY+m.maxY)/2-r.frameProjectionFt/2-r.rearOverhangFt;
 const trusses=planRenaissanceGableTrusses(r,c.profile,c.xMid,roofRear,c.frameLeft,c.frameRight);
 assert.equal(trusses.length,2*r.gableTrussStationsFt.length);assert.ok(trusses.length>=4);
 const slope=(r.ridgeTopFt-r.backTopFt)/(r.roofWidthFt/2),drop=RENAISSANCE_INSULATED_ROOF.defaultThicknessIn/24*Math.hypot(1,slope);
 near(c.frontHeaderCrownFt,r.frontTopFt-drop);
 const gableStations=r.gableTrussStationsFt;
 near(gableStations[0],r.roofProjectionFt-gableStations[gableStations.length-1]);
 for(let i=0;i<gableStations.length;i++){
  const z=gableStations[i];assert.ok(z>=trussInsetFt-1e-8&&z<=r.roofProjectionFt-trussInsetFt+1e-8,
   'Truss clears the architectural gutter at both roof edges');
  if(i)near(z-gableStations[i-1],RENAISSANCE_TRUSS.spacingFt);
 }
 const seams=buildPatioPanelLayout(r.roofProjectionFt,4,0).pieces.slice(0,-1).map(piece=>(piece.positionIn+piece.widthIn)/12);
 for(const station of gableStations)for(const seam of seams)
  assert.ok(Math.abs(station-seam)>.5,'Truss center clears the actual roof panel seam');
 for(const t of trusses){near(t.rear[2],t.nose[2]);assert.ok(Math.abs(t.rear[0]-c.xMid)<Math.abs(t.nose[0]-c.xMid));near(t.rear[1]-t.nose[1],Math.abs(t.nose[0]-t.rear[0])*slope);near(t.lengthFt,Math.hypot(t.nose[0]-t.rear[0],t.nose[1]-t.rear[1]));}
 const gutter=planWrapAroundGutter({leftFt:0,rightFt:r.roofWidthFt,rearFt:0,frontFt:r.roofProjectionFt,rearTopFt:r.frontTopFt,frontTopFt:r.frontTopFt,ridgeTopFt:r.ridgeTopFt});
 assert.equal(gutter.length,4);for(let j=1;j<4;j++){assert.deepEqual(gutter[j-1].end,gutter[j].start);near(gutter[j-1].endTopFt,gutter[j].startTopFt);}
 const infill=planDolceGableInfill({frameWidthFt:r.frameWidthFt,roofWidthFt:r.roofWidthFt,ridgeRiseFt:r.ridgeTopFt-r.backTopFt,roofPanelThicknessFt:RENAISSANCE_INSULATED_ROOF.defaultThicknessIn/12,headerDropFt:drop});near(infill.peakRiseFt,r.ridgeTopFt-r.backTopFt);gables++;
 const guard=planConstructionRailing(m,p.values,5,{project:p}),used=new Set(guard.levels.flatMap(l=>(l.supports??[]).flatMap(s=>s?[s.id]:[])));
 const ire=buildTimberTechIRE(guard.visibleModel,p.values),a=buildConstructionAssembly(p.values,{project:p});
 assert.equal(ire.posts.length,constructionRailPostCount(guard));assert.equal(a.parts.filter(x=>x.kind==='rail-post'&&!x.existingCoverSupport).length,ire.posts.length);assert.equal(a.parts.filter(x=>x.existingCoverSupport).length,used.size);
 if(used.size){assert.ok(ire.issues.some(x=>x.includes('cover-column')));assert.ok(!a.connections.some(c=>c.kind==='rail-post-mount'&&a.parts.some(p=>p.existingCoverSupport&&c.partIds.includes(p.id))));guards++;}
 for(const b of guard.levelBays){assert.ok(b.lengthFt<=railingBayLimit(p.values,true)+1e-6);assert.ok(b.clearLengthFt>0&&b.clearLengthFt<=IRE_PANEL_LENGTH_FT[8]+.01);for(let j=0;j<2;j++){const s=b.supports[j];if(!s)continue;near(b.posts[j][0],s.x);near(b.posts[j][2],s.y);const clear=j?b.clearTo:b.clearFrom;near(Math.max(Math.abs(clear[0]-s.x),Math.abs(clear[2]-s.y)),s.widthFt/2);}}
 const no=planConstructionRailing(m,{...p.values,coverGuardReuse:false},5,{project:{...p,values:{...p.values,coverGuardReuse:false}}});assert.ok(!no.levels.some(x=>x.supports?.some(Boolean)));
}
for(const width of [8,10,12,14,18,24]){
 const stations=roofTrussStations(width,12,false).projectionTrussStationsFt.map(station=>station+width/2);
 assert.ok(stations.length>=2);
 near(stations[0],width-stations[stations.length-1]);
 stations.forEach((station,index)=>{
  assert.ok(station>=trussInsetFt-1e-8&&station<=width-trussInsetFt+1e-8);
  if(index)near(station-stations[index-1],RENAISSANCE_TRUSS.spacingFt);
 });
 const seams=buildPatioPanelLayout(width,4,0).pieces.slice(0,-1).map(piece=>(piece.positionIn+piece.widthIn)/12);
 for(const station of stations)for(const seam of seams)assert.ok(Math.abs(station-seam)>.5);
}
assert.ok(guards>20);
const p=project(18,12),h=createEstimateHandoff(p);assert.ok(h.blockers.some(x=>x.includes('cover-column')));assert.equal(h.materials.find(x=>/aluminum posts\/kits/.test(x.name)).quantity,constructionRailPostCount(planConstructionRailing(buildDeckModel(p.values),p.values,5,{project:p})));
const standard={...p,values:{...p.values,railingSystem:'standard'}};
const standardPlan=planConstructionRailing(buildDeckModel(standard.values),standard.values,5,{project:standard});
assert.ok(standardPlan.levelBays.some(b=>b.supports.some(Boolean)),'A legacy standard aluminum deck reuses measured cover posts');
assert.ok(createEstimateHandoff(standard).blockers.some(x=>x.includes('cover-column')));
for(const max of [6,8]){
 const railValues={...p.values,railingMaxPanelFt:String(max),deckHeight:8,stairCount:1,stairEdgeIndex:2,
  stairOffset:3,stairWidth:5,stairRailingLeft:true,stairRailingRight:true,stairRailSideCount:2};
 const model=buildDeckModel(railValues),plan=buildTimberTechIRE(model,railValues);
 const order=createEstimateHandoff({...p,coverFamily:'none',values:railValues});
 const cad=buildConstructionAssembly(railValues);
 assert.ok(plan.panels.some(panel=>panel.kind==='stair')&&plan.panels.some(panel=>panel.kind==='level'));
 assert.equal(plan.panels.some(panel=>panel.stockFt===8),max===8);
 assert.ok(plan.panels.every(panel=>panel.stockFt<=max&&panel.lengthFt<=IRE_PANEL_LENGTH_FT[panel.stockFt]+1e-7));
 for(const panel of plan.panels)near(cad.parts.find(part=>part.id===`M-${panel.label}-TOP`).cutLengthFt,panel.lengthFt);
 const kits=order.materials.filter(row=>row.name.includes('Universal')&&row.name.includes('panel'));
 assert.equal(kits.reduce((sum,row)=>sum+row.quantity,0),plan.panels.length);
 for(const length of [6,8]){
  const bought=kits.filter(row=>new RegExp('AZTIX(?:36|42)UN[LS]P'+length+'(?:BR|B|W)\\b').test(row.stockRecommendation));
  assert.equal(bought.reduce((sum,row)=>sum+row.quantity,0),plan.panels.filter(panel=>panel.stockFt===length&&!panel.angleIssue).length);
 }
}
for(const count of [2,3])for(const height of [1,3,5]){const a=skirtGateHingeStations(.2,.2+height,count);assert.equal(a.length,count);near(a[0]-.2,Math.min(.5,height/4));near(.2+height-a[count-1],Math.min(.5,height/4));if(count===3)near(a[1],.2+height/2);}
const vals={...p.values,deckHeight:7,stairCount:1,stairRailSideCount:2,stairRailingLeft:true,stairRailingRight:true,stairEdgeIndex:2,stairWidth:6,stairOffset:4},deck=buildDeckModel(vals),placement=deck.stairPlacements[0],physical=planConstructionStair(deck,placement,7,vals);
const separate=planConstructionRailing(deck,vals,7,{project:{...p,values:vals}});
assert.ok(separate.levels.some(l=>l.edgeIndex!==2&&l.supports?.some(Boolean)),'Unaffected full guard edges retain compatible cover columns');
const divided=separate.levels.filter(l=>l.edgeIndex===2);
assert.equal(divided.length,2,'Stairs split the level guard into separate runs');
for(const run of divided){
 const shared=run.posts.filter((_,i)=>run.supports?.[i]);
 assert.equal(shared.length,1,'The outside corner uses the actual cover column');
 assert.ok(run.posts.some((p,i)=>!run.supports?.[i]&&separate.stairs.some(s=>s.posts[0].every((v,j)=>Math.abs(v-p[j])<1e-7))),'Opening terminal retains the actual stair post');
 for(const point of shared){
  const touching=separate.levels.filter(other=>other.posts.some(p=>p.every((v,j)=>Math.abs(v-point[j])<1e-7)));
  assert.equal(touching.length,2,'Both guard returns terminate at the same column');
 }
}
const none=planIntermediateStairProposal(deck,placement,physical,7,vals);assert.ok(none.parts.some(p=>p.role==='post'),none.issues.join(' | '));
for(const tier of [false,true])for(const material of ['kdat','composite']){
 const pref=k=>tier?'lower'+k[0].toUpperCase()+k.slice(1):k;
 const v={...vals,[pref('skirtingEnabled')]:true,[pref('skirtingStairsEnabled')]:true,[pref('skirtingMaterial')]:material};
 const proposal=planIntermediateStairProposal(deck,placement,physical,7,v,tier),posts=proposal.parts.filter(p=>p.role==='post');assert.ok(posts.length,proposal.issues.join(' | '));
 const inset=SKIRT_FRAME_DEPTH_FT+(material==='kdat'?.75:1)/12+.125/12;
 const beams=proposal.parts.filter(p=>p.role==='beam-ply');
 assert.equal(beams.length,2*proposal.stations.length);
 for(const p of [...posts,...beams])near(Math.max(...p.vertices.map(v=>Math.abs(v[0]))),physical.widthFt/2-inset);
 for(const beam of beams)near(beam.lengthFt,physical.widthFt-2*inset);
 assert.ok(proposal.issues.some(issue=>issue.includes('outer stringers')));
 assert.ok(proposal.parts.filter(p=>p.role==='saddle').every(p=>p.vertices.every(v=>Math.abs(v[0])<=physical.widthFt/2-inset+1e-7)));
 if(!tier){
  const cad=buildStairProposalSheets(v);
  assert.ok(cad.partIds.includes('M-ST1-'+beams[0].id));
  assert.ok(cad.issues.some(issue=>issue.includes('outer stringers')));
 }
 const disabled=planIntermediateStairProposal(deck,placement,physical,7,{...v,[pref('skirtingStairsEnabled')]:false},tier);assert.deepEqual(disabled.parts,none.parts);
}
console.log(`PASS R7 ${gables} gable plans, ${guards} cover-column reuse configurations, guard face trims, CAD/BOM parity, hardware placement and main/lower stair skirt clearance`);

// The roof, enclosure, ground posts and cut list use the same measured setout.
{
 const source={...project(16,12),coverRoofStyle:'studio',coverMount:'wall-attached',coverScreenStyle:'dolce-standard'};
 const model=buildDeckModel(source.values);
 const room={...source,roomRightInsetFt:5,coverExtendRightFt:3,coverExtendFrontFt:2,
  coverLeftOverhangFt:0,coverRightOverhangFt:1,coverFrontOverhangFt:0,coverFlushFront:true};
 const layout=planRenaissanceCoverWalls(model,room,[0,0],5);
 const front=layout.rawRuns.find(w=>w.id==='front'),right=layout.rawRuns.find(w=>w.id==='right');
 const cap= Math.max(layout.profile.postCapOutsideIn,layout.profile.postOutsideIn)/24;
 near(layout.xMid-layout.plan.roofWidthFt/2,layout.frameLeft-cap);
 near(layout.theoreticalFront,layout.frameFront+Math.max(cap,layout.profile.headerDepthIn/24));
 assert.ok(layout.xMid+layout.plan.roofWidthFt/2>model.maxX+3);
 assert.ok(right.from[0]<model.maxX-4.9&&front.to[0]===right.to[0]);
 assert.ok(layout.groundPosts.length&&layout.corners.some(c=>c.kind==='screen'));
 const takeoff=createEstimateHandoff(room);
 assert.equal(takeoff.materials.find(m=>m.name==='Independent cover post footings').quantity,layout.groundPosts.length);
 const sun={...room,coverScreenStyle:'elite-add-a-room'};
 const elite=planRenaissanceCoverWalls(model,sun,[0,0],5);
 assert.ok(elite.corners.some(c=>c.sku==='60601-7/9'));
 assert.equal(createEstimateHandoff(sun).materials.filter(m=>m.name.includes('60601-7/9')).reduce((n,m)=>n+m.quantity,0),elite.corners.filter(c=>c.sku).length);
 console.log('PASS asymmetric roof, zero face overhang, off-deck supports, partial screens and factory Elite corner takeoff.');
}
