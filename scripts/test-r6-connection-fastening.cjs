const assert=require('node:assert/strict'),React=require('react'),THREE=require('three');
const {load,renderedMeshes}=require('./lib/three-mesh-test.cjs');
const {buildDeckModel,buildLowerTierDeckModel}=load('src/lib/deckModel'),{buildConstructionAssembly}=load('src/lib/constructionAssembly'),{calculateEstimate}=load('src/lib/estimate');
const {planDeckStairSupport}=load('src/lib/deckStairSupport'),{planConstructionStair}=load('src/lib/constructionStairs');
const {planDirectFinishSupport}=load('src/lib/deckFinishSupportDirect');
const {planWoodRoof,woodScheduleKey}=load('src/lib/woodRoofModel'),{sheathingSupports,planSheathingPanelFasteners}=load('src/lib/woodSheathingFasteners');
const {buildWoodRoofReviewDrawings}=load('src/lib/woodRoofCad');
const {constructionDxf}=load('src/lib/constructionCadExport');
const {dimension}=load('src/lib/constructionCadScene');
const {DeckStairAssembly3D}=load('src/components/visual3d/DeckStairAssembly3D');
const {FINISH_SUPPORT_SCREW_NAME}=load('src/lib/deckFinishSupportCarriers');
const defaults=load('src/data/services').SERVICES.find(s=>s.slug==='decks').defaults;
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-6,`${label}: ${a} != ${b}`);
const rect=(w=16,d=12,x=0,y=0)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
const vals=(patch={})=>({...defaults,deckShape:JSON.stringify(rect()),attachment:'freestanding',deckHeight:5,stairCount:0,manualRailingEdges:'[]',pictureFrameCount:3,breakerBoardCount:3,pictureFrameHouseSide:true,...patch});
function onBoundary(p,poly){return poly.some((a,i)=>{const b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy);return t>=-1e-7&&t<=1+1e-7&&Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<1e-6;});}
const scheduled=vals({straightHangerModel:'QA straight connector',straightHangerReference:'QA reviewed detail A',straightHangerSize:'2x10',joistSizeChoice:'2x10',straightHangerHeaderNail:'10d x 1½ in test connector nail',straightHangerHeaderCount:4,straightHangerJoistNail:'Long test joist nail',straightHangerJoistCount:2,flatNailerScrewSpec:'QA selected screw 3 in',flatNailerDetailRef:'QA backing detail'});
const scheduledDeck=buildDeckModel(scheduled),scheduledOrder=calculateEstimate('decks',scheduled),scheduleCad=buildConstructionAssembly(scheduled);
assert.ok(scheduledDeck.joistHangers>0);
for(const [name,n] of [[scheduled.straightHangerHeaderNail,4],[scheduled.straightHangerJoistNail,2]]){
 assert.equal(scheduledOrder.materials.find(m=>m.name===name).quantity,scheduledDeck.joistHangers*n);
 assert.equal(scheduleCad.connections.flatMap(c=>c.hardware).filter(h=>h.name===name).reduce((a,h)=>a+h.quantity,0),scheduledDeck.joistHangers*n);
}
assert.ok(scheduledOrder.materials.find(m=>m.name===FINISH_SUPPORT_SCREW_NAME).stockRecommendation.includes(scheduled.flatNailerScrewSpec));
assert.ok(scheduleCad.connections.some(c=>c.hardware.some(h=>h.name===FINISH_SUPPORT_SCREW_NAME&&h.spec.includes('QA backing detail'))));
assert.equal(scheduledOrder.validationIssues.filter(i=>i.includes('Reviewed fastener schedule')).length,0);
for(const mutate of [{straightHangerReference:''},{straightHangerSize:'2x12'},{connectorFastenerChoice:'approved-screws'}]){
 const job=calculateEstimate('decks',{...scheduled,...mutate});assert.ok(!job.materials.some(m=>m.name===scheduled.straightHangerHeaderNail));
 if(!mutate.connectorFastenerChoice)assert.ok(job.validationIssues.some(i=>i.includes('Reviewed fastener schedule')));
}
const mixedTiers={...scheduled,joistSizeChoice:'auto',straightHangerSize:'2x8',boardRun:'width',multiTierEnabled:true,
 lowerDeckShape:JSON.stringify(rect(8,15,4,12)),lowerDeckHeight:3,lowerCustomBeamYs:'[0.5,14]'};
const mainTier=buildDeckModel(mixedTiers),lowerTier=buildLowerTierDeckModel(mixedTiers);
assert.equal(mainTier.joistSize,'2x8');assert.equal(lowerTier.joistSize,'2x10');
assert.ok(mainTier.joistHangers>0&&lowerTier.joistHangers>0);
const mixedOrder=calculateEstimate('decks',mixedTiers);
const hangerHolds=order=>order.validationIssues.filter(issue=>issue.includes('straight hangers carry'));
assert.deepEqual(hangerHolds(mixedOrder).map(issue=>issue.split(' straight')[0]),['Lower deck']);
assert.equal(mixedOrder.materials.find(row=>row.name===scheduled.straightHangerHeaderNail).quantity,mainTier.joistHangers*4);
const otherConnections=[mainTier,lowerTier].reduce((total,tier)=>total+tier.angledJoistHangers+tier.postBases+tier.lateralLoadBrackets+tier.rafterTies,0);
assert.ok(otherConnections+lowerTier.joistHangers>0);
assert.ok(!mixedOrder.materials.some(row=>/unscheduled.*connector|connector nails for other/i.test(row.name)));
assert.ok(mixedOrder.orderNotes.some(note=>note.includes('Installer purchase hold:')&&
 note.includes(`${lowerTier.joistHangers} straight hangers outside the verified LUS schedule`)));
const lowerReviewed=calculateEstimate('decks',{...mixedTiers,straightHangerSize:'2x10'});
assert.deepEqual(hangerHolds(lowerReviewed).map(issue=>issue.split(' straight')[0]),['Main deck']);
const sameSize=calculateEstimate('decks',{...mixedTiers,lowerCustomBeamYs:'[0.5,7,14]'});
assert.deepEqual(hangerHolds(sameSize),[]);
let contacts=0,headers=0,nails=0;
for(const boardRun of ['width','projection'])for(const points of [rect(),rect(26,24,5,7).reverse()])for(const count of [1,3]){
 const v=vals({boardRun,deckShape:JSON.stringify(points),pictureFrameCount:count,breakerBoardCount:count}),a=buildConstructionAssembly(v),m=a.tiers[0].deck,p=m.finishSupport;
 assert.equal(p.carriers.length,0);assert.equal(p.carrierStock.length,0);assert.ok(p.pieces.length);assert.deepEqual(p.issues,[]);
 const byId=new Map(a.parts.map(p=>[p.id,p]));const cs=a.connections.filter(c=>c.kind==='flat-nailer-direct');assert.equal(cs.length,p.connections.length);assert.equal(new Set(cs.map(c=>c.id)).size,cs.length);
 for(const c of cs){assert.equal(c.partIds.length,2);for(const id of c.partIds){const part=byId.get(id);assert.ok(part);assert.ok(onBoundary(c.point,part.footprint),id+' true shared edge');assert.ok(c.point.z>=part.zBottom-1e-7&&c.point.z<=part.zTop+1e-7);}assert.equal(c.holePattern,null);contacts++;}
 assert.equal(planDirectFinishSupport([p.pieces[0]],[]).connections.length,0);assert.ok(planDirectFinishSupport([p.pieces[0]],[]).issues.length);
 const order=calculateEstimate('decks',v);assert.ok(!order.materials.some(r=>r.name.includes('lowered finish-support carriers')));
 assert.ok(!order.materials.some(r=>r.name===FINISH_SUPPORT_SCREW_NAME),'Unreviewed flat-support fasteners fold into the selected frame box');
 assert.equal(order.materials.find(r=>r.name==='3 in exterior framing screws').quantity,
  Math.ceil((m.frameAssemblyFastenerAllowance+p.attachmentScrews)/365));
}
const multi=vals({multiTierEnabled:true,lowerDeckShape:JSON.stringify(rect(8,6,4,12)),lowerDeckHeight:3,lowerPictureFrameCount:2,lowerBreakerBoardCount:1,lowerStairCount:0});
const ma=buildConstructionAssembly(multi),me=calculateEstimate('decks',multi);assert.ok(ma.tiers.length===2);assert.ok(ma.connections.some(c=>c.kind==='flat-nailer-direct'&&c.tierId==='L'));
assert.ok(!me.materials.some(r=>r.name===FINISH_SUPPORT_SCREW_NAME));
assert.equal(me.materials.find(r=>r.name==='3 in exterior framing screws').quantity,
 Math.ceil(ma.tiers.reduce((sum,tier)=>sum+tier.deck.frameAssemblyFastenerAllowance+tier.deck.finishSupport.attachmentScrews,0)/365));
for(const height of [3,5,8]){
 const v=vals({deckHeight:height,stairCount:1,stairEdgeIndex:2,stairWidth:4,stairOffset:4}),a=buildConstructionAssembly(v),m=a.tiers[0].deck,p=m.stairPlacements[0],st=planConstructionStair(m,p,height,v),s=planDeckStairSupport(m,p,st,height);assert.equal(s.header.length,2);
 const h=a.parts.filter(p=>p.kind==='stair-header');assert.equal(h.length,2);headers+=h.length;h.forEach(p=>{near(p.dressed.widthIn,1.5,'header ply width');near((p.zTop-p.zBottom)*12,7.25,'header depth');near(p.cutLengthFt,4,'header cut');});
 assert.equal(s.stations.length,Math.ceil(st.runFt/6)-1);assert.ok([0,...s.stations,st.runFt].every((x,i,a)=>!i||x-a[i-1]<=6+1e-7));if(s.stations.length)assert.ok(s.issues.some(i=>i.includes('withheld')));
 const order=calculateEstimate('decks',v),rows=order.materials.filter(r=>r.name.includes('stair drop header'));assert.deepEqual(rows.flatMap(r=>r.cutPlan.boards.flatMap(b=>b.cuts.map(c=>c.id))).sort(),h.map(p=>p.id).sort());
 const meshes=renderedMeshes(React.createElement(DeckStairAssembly3D,{model:m,center:[0,0],height,values:v,texture:null,fasciaTexture:null,riserTexture:null}));const actual=meshes.filter(m=>m.name.includes('stair-drop-header'));assert.equal(actual.length,2);for(const x of actual){x.geometry.computeBoundingBox();const size=x.geometry.boundingBox.getSize(new THREE.Vector3());near(size.y,7.25/12,'mesh header depth');}meshes.forEach(m=>{m.geometry.dispose();m.material.dispose();});
}
const base={woodRoofEnabled:true,woodRoofMount:'freestanding',woodWidthFt:12,woodDepthFt:8,woodRakeFt:0,woodPitch:4,woodRoofCover:'metal',woodApprovedRef:'TEST ONLY synthetic',woodSpecies:'SPF',woodGrade:'No. 2',woodDesignLoads:'synthetic',woodJurisdiction:'test',woodApprovedRafterSpan:12,woodApprovedBeamSpan:12,woodApprovedRidgeSpan:12,woodSheathingNailSku:'Synthetic nail',woodSheathingNailEdgeIn:6,woodSheathingNailFieldIn:6};
for(const shape of ['lean-to','gable']){
 const v={...base,woodRoofShape:shape};v.woodScheduleKey=woodScheduleKey(v);const m=planWoodRoof(v);assert.ok(m.sheathingFasteners.length>0,m.issues.join('\n'));assert.equal(m.materials.find(r=>r.name==='Synthetic nail').quantity,m.sheathingFasteners.length);assert.equal(new Set(m.sheathingFasteners.map(n=>n.id)).size,m.sheathingFasteners.length);
 for(const face of m.faces){const supports=sheathingSupports(face,m.parts),ns=m.sheathingFasteners.filter(n=>n.faceId===face.id);for(const n of ns){assert.ok(n.supportIds.length);for(const id of n.supportIds){const p=supports.find(p=>p.id===id);assert.ok(p&&n.t>=p.t0-1e-7&&n.t<=p.t1+1e-7&&n.s>=p.s0-1e-7&&n.s<=p.s1+1e-7);}nails++;}
  for(const id of new Set(ns.map(n=>n.panelId))){const p=m.parts.find(x=>x.id===id);assert.ok(p&&p.kind==='sheathing');const [a,b,,e]=face.corners,u=b.map((x,i)=>(x-a[i])/face.lengthFt),w=e.map((x,i)=>(x-a[i])/face.slopeLengthFt);const t=p.vertices.map(q=>q.reduce((n,x,i)=>n+(x-a[i])*u[i],0));const s=p.vertices.slice(0,4).map(q=>q.reduce((n,x,i)=>n+(x-a[i])*w[i],0));for(const n of ns.filter(n=>n.panelId===id)){assert.ok(n.t>=Math.min(...t)+.03125-1e-7&&n.t<=Math.max(...t)-.03125+1e-7);assert.ok(n.s>=Math.min(...s)+.03125-1e-7&&n.s<=Math.max(...s)-.03125+1e-7);}}
 }
 const d=buildWoodRoofReviewDrawings(v,m),sh=d.sheets.find(s=>s.id==='W-SH2');assert.ok(sh);assert.equal(sh.entities.filter(e=>e.type==='circle'&&e.sourceConnectionId).length,m.sheathingFasteners.length);assert.ok(m.sheathingFasteners.every(n=>d.assemblyConnectionIds.includes(n.id)));
 const framing=d.sheets.find(sheet=>sheet.id==='W-01');
 assert.deepEqual(framing.entities.filter(e=>e.graphicRole==='connection-location').map(e=>e.sourceConnectionId).sort(),
   m.contacts.filter(c=>['rafter-bearing','beam-post','post-base'].includes(c.kind)).map(c=>c.id).sort());
 assert.equal(planWoodRoof({...v,woodPitch:5}).sheathingFasteners.length,0,'Stale schedule');const rake={...v,woodRakeFt:1};rake.woodScheduleKey=woodScheduleKey(rake);assert.equal(planWoodRoof(rake).sheathingFasteners.length,0,'Unresolved rake');
}
assert.equal(planSheathingPanelFasteners({t0:0,t1:8,s0:0,s1:4},[],6,6).points.length,0);assert.ok(planSheathingPanelFasteners({t0:0,t1:8,s0:0,s1:4},[],6,6).issue);
const dimSheet={id:'QA-ANGLES',title:'Synthetic live dimensions',scale:12,width:1224,height:792,entities:[]};
for(const [a,b] of [[{x:100,y:100},{x:200,y:100}],[{x:300,y:100},{x:300,y:200}],[{x:400,y:100},{x:460,y:180}],[{x:600,y:200},{x:540,y:120}]])dimension(dimSheet,a,b,20);
const dimDxf=constructionDxf({title:'QA',revision:'test',sheets:[dimSheet],blocks:[],issues:[],warnings:[],assemblyPartIds:[],assemblyConnectionIds:[],modelFacts:[]});
const tokens=dimDxf.split('\n');let dimRecords=[];for(let i=0;i<tokens.length-1;i+=2){if(tokens[i]==='0'&&tokens[i+1]==='DIMENSION'){let r={};for(let j=i+2;j<tokens.length-1&&tokens[j]!=='0';j+=2)r[tokens[j]]=tokens[j+1];dimRecords.push(r);}}
assert.equal(dimRecords.length,4);for(const r of dimRecords){const ang=Number(r[50])*Math.PI/180;assert.equal(Number(r[70]),32);assert.ok(r[1].includes('<>'));near(Math.abs((Number(r[14])-Number(r[13]))*Math.cos(ang)+(Number(r[24])-Number(r[23]))*Math.sin(ang)),Number(r[42]),'Actual native rotated dimension');}
if(process.env.R6_CAD_EVIDENCE){const fs=require('fs');fs.mkdirSync(process.env.R6_CAD_EVIDENCE,{recursive:true});fs.writeFileSync(process.env.R6_CAD_EVIDENCE+'/native-angle-fixture.dxf',dimDxf);}
console.log(`PASS direct nailer contact, main/lower order parity, ${contacts} contact stations, ${headers} header plies and ${nails} supported sheathing nails + CAD/stale schedule rejection`);
