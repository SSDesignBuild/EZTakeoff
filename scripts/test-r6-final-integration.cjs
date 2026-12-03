const assert=require('node:assert/strict'),fs=require('node:fs'),load=require('./load-project-ts.cjs'),THREE=require('three');
const {planWoodRoof,woodScheduleKey}=load('src/lib/woodRoofModel'),{woodPartTriangles}=load('src/lib/woodRoofMesh'),{buildWoodRoofReviewDrawings}=load('src/lib/woodRoofCad'),{constructionVectorPdf,constructionDxf}=load('src/lib/constructionCadExport');
const pKind=(m,k)=>m.parts.filter(p=>p.kind===k),base={woodRoofEnabled:true,woodWidthFt:16,woodDepthFt:12,woodRakeFt:0,woodPitch:3,woodPostBays:2,woodRoofMount:'freestanding',woodRoofCover:'metal',woodGutter:true,woodGutterDiaIn:6,woodKneeBraces:true,woodBraceDepthIn:3,woodGutterDownspouts:'both',woodGutterGrade:.0625,woodOutletInsetIn:6,woodDischargeRunFt:2,woodDownspoutElbowRadiusIn:4,woodCeiling:'tongue-groove',woodCeilingDropIn:6,woodCeilingBacking:true};
let solids=0,triangles=0;const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);function closed(p){solids++;assert.ok(p.vertices.flat().every(Number.isFinite),p.id);const vs=p.vertices.map(v=>new THREE.Vector3(...v)),ts=woodPartTriangles(p),edges=new Map();let volume=0;for(const [a,b,c] of ts){triangles++;volume+=vs[a].dot(new THREE.Vector3().crossVectors(vs[b],vs[c]))/6;for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=[x,y].sort((a,b)=>a-b).join(',');edges.set(k,(edges.get(k)||0)+1);}}assert.ok(volume>1e-10,p.id+' positive volume '+volume);assert.ok([...edges.values()].every(n=>n===2),p.id+' closed mesh');}
for(const shape of ['lean-to','gable'])for(const rake of [0,1])for(const pitch of [3,6]){const v={...base,woodRoofShape:shape,woodRakeFt:rake,woodPitch:pitch,woodRakeBacking:!!rake};const m=planWoodRoof(v);assert.ok(pKind(m,'brace').length, m.issues.join('\n'));assert.ok(pKind(m,'ceiling-backing').length);if(rake)assert.ok(pKind(m,'rake-backing').length);assert.equal(m.drainage.length,shape==='gable'?4:2);assert.equal(pKind(m,'downspout').length,m.drainage.length*7);for(const p of m.parts.filter(p=>['brace','ceiling-backing','rake-backing','downspout','gutter'].includes(p.kind)))closed(p);for(const d of m.drainage){near(d.discharge[1],0);near(d.extensionFt,2);assert.ok(d.verticalFt>0);assert.equal(d.elbowCount,3);assert.ok(d.upperOffsetFt>0);assert.ok(m.parts.some(p=>p.id===d.supportPostId&&p.kind==='post'));}assert.equal(new Set(m.parts.map(p=>p.id)).size,m.parts.length);}
for(const shape of ['lean-to','gable'])for(const mount of ['fascia','roofline','wall']){if(shape==='lean-to'&&mount==='wall')continue;const v={...base,woodRoofShape:shape,woodRoofMount:mount,woodKneeBraces:false,woodGutter:false,woodAttachmentSurveyRef:'test surveyed bearing',woodReceiverSeatDepthIn:3,woodReceiverDepthIn:8,woodReceiverSeatWidthIn:5.5,woodRooflineOffsetFt:0};const f=planWoodRoof({...v,woodRoofMount:'freestanding'}),ps=5.5/12,bw=3/12,half=ps/2,bd=9.25/12,H=8,p=.25,roofBottom=u=>H+bd-p*bw/2+(shape==='gable'?p*Math.min(u-half,16-half-u):p*(12-half-u)),beamTopAt=u=>Math.max(roofBottom(u-bw/2),roofBottom(u+bw/2),roofBottom(u));Object.assign(v,{woodReceiverLeanSeatY:roofBottom(0),woodReceiverLeftSeatY:beamTopAt(half)-bd,woodReceiverRidgeSeatY:beamTopAt(8)-bd,woodReceiverRightSeatY:beamTopAt(16-half)-bd});const m=planWoodRoof(v);if(shape==='gable'){const rear=planWoodRoof({...v,woodRearGableInfill:'coil'}).parts.filter(p=>p.kind==='gable-infill'&&p.id.includes('REAR'));assert.equal(rear.length,2);rear.forEach(closed);}assert.ok(m.parts.length,m.issues.join('\n'));assert.equal(pKind(m,'existing-bearing').length,shape==='gable'?3:1);assert.equal(pKind(f,'post').length-pKind(m,'post').length,3);assert.ok(!m.materials.some(x=>x.name.includes('Surveyed')));for(const p of m.parts.filter(p=>['existing-bearing','rafter','beam','ridge','post'].includes(p.kind)))closed(p);assert.equal(planWoodRoof({...v,woodAttachmentSurveyRef:''}).parts.length,0);assert.equal(planWoodRoof({...v,woodReceiverDepthIn:0}).parts.length,0);assert.notEqual(woodScheduleKey(v),woodScheduleKey({...v,woodReceiverSeatDepthIn:4}));}
for(const shape of ['lean-to','gable'])for(const route of ['center','center-and-left','center-and-right']){
 const v={...base,woodRoofShape:shape,woodGutterDownspouts:route,woodGutterHangerSpacingIn:24,woodGutterHangerScrews:2,woodDownspoutStrapSpacingIn:36,woodDownspoutStrapScrews:2};
 const m=planWoodRoof(v),along=shape==='gable'?2:0,eaves=shape==='gable'?2:1,L=shape==='gable'?12:16;
 assert.equal(m.drainage.length,eaves*(route==='center'?1:2),shape+'/'+route+' '+m.issues.join(' | '));
 assert.equal(m.drainage.filter(r=>Math.abs(r.outlet[along]-L/2)<1e-6).length,eaves);
 if(route!=='center')assert.equal(m.drainage.filter(r=>Math.abs(r.outlet[along]-(route.endsWith('left')?.5:L-.5))<1e-6).length,eaves);
 const caps=pKind(m,'gutter-cap');assert.equal(caps.length,eaves*2);caps.forEach(closed);
 const sum=prefix=>m.materials.filter(r=>r.name.startsWith(prefix)).reduce((n,r)=>n+r.quantity,0);
 assert.equal(sum('Gutter hangers'),eaves*(Math.ceil(L/2)+1));assert.equal(sum('Gutter hanger screws'),2*sum('Gutter hangers'));
 assert.equal(sum('Downspout strap screws'),2*sum('Downspout straps'));assert.ok(!m.issues.some(i=>/^Set (gutter hanger|downspout strap|screws per)/.test(i)));
 assert.ok(planWoodRoof({...v,woodGutterHangerSpacingIn:0}).issues.some(i=>i.startsWith('Set gutter hanger spacing')));
}
const {recordWoodMemberSchedule,resolveWoodMemberSchedule,woodAttachmentTargets}=load('src/lib/woodRoofModel');
const transfer={...base,woodRoofShape:'gable',woodClearFrontGable:true,woodPostBearing:'top',woodTransferRef:'QA transfer and bearing detail',woodApprovedRef:'QA documented roof schedule',woodSpecies:'test species',woodGrade:'test grade',woodDesignLoads:'test load case',woodJurisdiction:'test review',woodTransferProduct:'QA selected member',woodTransferSpanFt:16,woodTransferPlies:2,woodApprovedRafterSpan:10,woodApprovedBeamSpan:10,woodApprovedRidgeSpan:10};
for(const section of ['2x10','2x12','LVL']){
 const v=recordWoodMemberSchedule({...transfer,woodTransferSection:section,woodTransferPlyWidthIn:1.75,woodTransferDepthIn:14});
 const m=planWoodRoof(v),members=pKind(m,'transfer-beam'),kings=pKind(m,'king-post'),cx=8,front=12-5.5/24;
 assert.equal(members.length,2);assert.equal(kings.length,1);[...members,...kings].forEach(closed);
 const bounds=p=>[0,1,2].map(i=>[Math.min(...p.vertices.map(v=>v[i])),Math.max(...p.vertices.map(v=>v[i]))]);
 assert.ok(!pKind(m,'post').some(p=>{const q=bounds(p);return q[0][0]<cx&&q[0][1]>cx&&q[2][0]<front&&q[2][1]>front;}));
 const t=bounds(members[0]),k=bounds(kings[0]);near(t[1][1],k[1][0]);
 const ends=pKind(m,'post').filter(p=>{const q=bounds(p);return q[2][0]<front&&q[2][1]>front;});assert.equal(ends.length,2);for(const e of ends)near(bounds(e)[1][1],t[1][0]);
 assert.equal(m.contacts.filter(c=>c.kind==='transfer-bearing').length,6);assert.ok(members.every(m=>buildWoodRoofReviewDrawings(v).assemblyPartIds.includes(m.id)));
 assert.equal(planWoodRoof({...v,woodPitch:5}).parts.filter(p=>p.kind==='transfer-beam').length,0);
 assert.equal(planWoodRoof(recordWoodMemberSchedule({...v,woodTransferSpanFt:12})).parts.filter(p=>p.kind==='transfer-beam').length,0);
 assert.equal(planWoodRoof(recordWoodMemberSchedule({...v,woodApprovedRidgeSpan:1})).parts.filter(p=>p.kind==='transfer-beam').length,0);
 const automatic=resolveWoodMemberSchedule({...v,woodAutomaticMembers:true,woodRafterSize:'2x12'});assert.equal(automatic.matched,true);
 assert.equal(resolveWoodMemberSchedule({...v,woodAutomaticMembers:true,woodWidthFt:17}).matched,false);
 assert.equal(woodAttachmentTargets(m.config).seats.length,3);
}
const enclosed=planWoodRoof({...base,woodEnclosure:'screen'});assert.equal(pKind(enclosed,'brace').length,0);assert.ok(enclosed.issues.some(i=>i.includes('enclosure head clearance')));
const bad=planWoodRoof({...base,woodGutterDiaIn:4,woodDownspoutDiameterIn:5});assert.equal(bad.drainage.length,0);assert.ok(bad.issues.some(x=>x.includes('exceeds gutter width')));
const {planStudioWoodRoof}=load('src/lib/studioWoodRoof');
const {woodRunEntry}=load('src/lib/woodRoofCoordination');
const {buildDeckModel}=load('src/lib/deckModel');
const {planConstructionRailing}=load('src/lib/constructionRailing');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {makeConsultationProject}=load('src/lib/consultationProject');
const deck={...base,woodKneeBraces:false,woodRoofShape:'lean-to',woodBase:'deck',woodGutterDownspouts:'center',woodDischargeRunFt:2,
 woodDownspoutStrapSpacingIn:36,woodDownspoutStrapScrews:2,deckHeight:5,stairCount:0,
 deckShape:JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}])};
for(const woodEnclosure of ['screen','sunroom']){
 const entrance={...deck,...transfer,woodBase:'deck',woodClearHeightFt:10,woodEnclosure,woodEnclosureSides:'front',
  manualRailingEdges:'[1,2,3]',stairCount:1,stairEdgeIndex:2,stairWidth:4,stairOffset:6,stairRailingLeft:true,stairRailingRight:true};
 const unreviewed=planStudioWoodRoof({coverFamily:'none',values:entrance});
 assert.ok(unreviewed.issues.some(issue=>issue.includes('occupies the stair opening')));
 const approved=recordWoodMemberSchedule(unreviewed.values),project={...makeConsultationProject('wood-entrance-qa'),coverFamily:'none',values:approved};
 const roof=planStudioWoodRoof(project).model;
 assert.equal(roof.parts.filter(part=>part.kind==='transfer-beam').length,2);
 const matching=roof.coordination.runs.find(run=>run.stairCentersFt?.length);
 const entry=woodRunEntry(matching,roof.coordination);
 near(matching.from[0]+(entry.start+entry.end)/2,8,.001);
 assert.ok(roof.materials.some(row=>row.name.includes('Front gable transfer beam ply')));
 assert.ok(!planStudioWoodRoof(project).issues.some(issue=>issue.includes('occupies the stair opening')));
 const raw=buildDeckModel(entrance);
 const keep=planConstructionRailing(raw,entrance,5,{project});
 const hideProject={...project,values:{...approved,woodRoomDeckRailing:'hide'}};
 const hide=planConstructionRailing(raw,entrance,5,{project:hideProject});
 assert.ok(keep.levels.some(run=>run.edgeIndex===2));
 assert.ok(!hide.levels.some(run=>run.edgeIndex===2));
 assert.ok(hide.levels.some(run=>run.edgeIndex!==2));
 assert.equal(hide.stairs.length,keep.stairs.length);
 assert.ok(planStudioWoodRoof(hideProject).issues.some(issue=>issue.includes('Verify the guard requirement')));
 const keepOrder=createEstimateHandoff(project),hideOrder=createEstimateHandoff(hideProject);
 const railStock=(order,type)=>order.materials.filter(row=>row.category==='Railing'&&row.name.includes(type+' railing sections')).reduce((total,row)=>total+row.quantity,0);
 assert.equal(railStock(keepOrder,'level'),keep.levelBays.length);
 assert.equal(railStock(hideOrder,'level'),hide.levelBays.length);
 assert.ok(railStock(hideOrder,'level')<railStock(keepOrder,'level'));
 assert.equal(railStock(hideOrder,'angled'),railStock(keepOrder,'angled'));
}
for(const skirtingEnabled of [false,true]){
 const {values,model:m}=planStudioWoodRoof({coverFamily:'none',values:{...deck,skirtingEnabled}});
 assert.equal(m.drainage.length,1,m.issues.join(' | '));
 const route=m.drainage[0];
 assert.ok(route.discharge[1]<.2&&route.discharge[2]>12,'Grade discharge is outside the deck, below its five-foot surface');
 assert.ok(route.verticalFt>9&&route.elbowCount>=3&&route.extensionFt===2);
 const leaders=pKind(m,'downspout'),straps=pKind(m,'downspout-strap');
 for(const part of [...leaders,...straps])closed(part);
 assert.ok(leaders.every(p=>p.section.startsWith('2 x 3 in rectangular')));
 assert.ok(straps.some(p=>p.vertices.some(v=>v[1]<5))&&straps.some(p=>p.vertices.some(v=>v[1]>5)));
 const strapQuantity=m.materials.filter(r=>r.name==='Downspout straps').reduce((sum,r)=>sum+r.quantity,0);
 assert.equal(strapQuantity,straps.length);
 const cad=buildWoodRoofReviewDrawings(values,m);
 assert.ok(cad.sheets.find(s=>s.id==='W-D2').entities.some(e=>e.sourcePartId===straps[0].id),'Wood CAD projects the installed strap locations');
}
const drawings=buildWoodRoofReviewDrawings({...base,woodRoofShape:'gable',woodRakeFt:1,woodRakeBacking:true});assert.ok(drawings.sheets.some(s=>s.id.startsWith('W-D')));for(const s of drawings.sheets){assert.ok(!s.entities.some(e=>e.type==='text'&&/NOT FOR CONSTRUCTION|engineering approval/i.test(e.text)));for(const d of s.entities.filter(e=>e.type==='dimension'))near(d.measuredIn,Math.hypot(d.b.x-d.a.x,d.b.y-d.a.y)*s.scale/72);}
if(process.env.R6_CAD_EVIDENCE){const out=process.env.R6_CAD_EVIDENCE;fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/roof-services.pdf',constructionVectorPdf(drawings));fs.writeFileSync(out+'/roof-services.dxf',constructionDxf(drawings));}
console.log(`PASS R6 final integration: ${solids} closed solids, ${triangles} triangles; surveyed mounts, braces, rake/ceiling backing, drainage and independent drawing schedule.`);
