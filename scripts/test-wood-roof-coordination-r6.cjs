const assert=require('node:assert/strict'),fs=require('node:fs'),load=require('./load-project-ts.cjs'),THREE=require('three');
const {planWoodRoof,woodScheduleKey}=load('src/lib/woodRoofModel'),{woodPartTriangles}=load('src/lib/woodRoofMesh');
const {woodRunEntry,measuredWoodWallRuns}=load('src/lib/woodRoofCoordination');
const {buildWoodRoofReviewDrawings}=load('src/lib/woodRoofCad'),{constructionVectorPdf,constructionDxf}=load('src/lib/constructionCadExport');
const {screenEndReceivers}=load('src/lib/screenWallScope');
const base={woodRoofEnabled:true,woodRoofShape:'gable',woodWidthFt:16,woodDepthFt:12,woodClearHeightFt:10,woodPitch:4,woodRakeFt:0,woodPostBays:2,woodRoofMount:'freestanding',woodRoofCover:'metal',woodCeiling:'tongue-groove',woodPostWrap:'cedar',woodBeamWrap:'pvc',woodFans:2,woodLights:4,woodOutlets:2};
let solids=0,frames=0;const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);function checkSolid(p){solids++;const vs=p.vertices.map(v=>new THREE.Vector3(...v)),ts=woodPartTriangles(p),edges=new Map();let volume=0;assert.ok(p.vertices.flat().every(Number.isFinite),p.id);for(const [a,b,c] of ts){volume+=vs[a].dot(new THREE.Vector3().crossVectors(vs[b],vs[c]))/6;for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=[x,y].sort((a,b)=>a-b).join(',');edges.set(k,(edges.get(k)||0)+1);}}assert.ok(volume>1e-9,p.id+' volume '+volume);assert.ok([...edges.values()].every(n=>n===2),p.id+' non-manifold');}
for(const pitch of [1,3,6,12])for(const gable of ['none','king-post','braced-kingpost','tied-kingpost','queen-king-post'])for(const wrap of ['none','cedar']){const m=planWoodRoof({...base,woodGableEnd:gable,woodPitch:pitch,woodPostWrap:wrap,woodCeiling:'none',woodFans:0,woodLights:0,woodOutlets:0});frames++;const features=m.parts.filter(p=>p.kind==='gable-detail');assert.equal(m.parts.filter(p=>p.kind==='post').length,9);assert.equal(m.parts.filter(p=>p.kind==='ridge').length,2);{assert.equal(features.filter(p=>p.description.includes('crossbeam')).length,4);if(gable==='none'||gable==='king-post')assert.equal(features.length,4);else if(pitch>=3)assert.ok(features.length>4,gable+' '+pitch);}for(const p of features)checkSolid(p);assert.equal(new Set(m.parts.map(p=>p.id)).size,m.parts.length);}
for(const shape of ['lean-to','gable'])for(const ceiling of ['none','tongue-groove'])for(const enclosure of ['screen','sunroom']){const v={...base,woodRoofShape:shape,woodCeiling:ceiling,woodEnclosure:enclosure,woodEnclosureDoorBay:'front:bay-1',woodEnclosureDoorPercent:50,woodFans:0,woodLights:0,woodOutlets:0};const m=planWoodRoof(v),q=m.coordination;frames++;assert.ok(q.runs.length>=6,shape+' '+ceiling+' '+enclosure+' '+q.issues.join(';'));assert.equal(new Set(q.runs.map(r=>r.id)).size,q.runs.length);for(const r of q.runs){near(r.widthFt,Math.hypot(r.to[0]-r.from[0],r.to[1]-r.from[1]));assert.ok(r.topFrom>r.bottomY&&r.topTo>r.bottomY);assert.equal(screenEndReceivers(r,r.bottomY).length,2);if(ceiling!=='none')assert.ok(Math.max(r.topFrom,r.topTo)<m.config.clearHeight+.000001);}
 const r=q.runs.find(r=>r.id==='front:bay-1'),entry=woodRunEntry(r,q);assert.ok(entry,shape+' '+ceiling+' '+enclosure);near(entry.end-entry.start,3);near((entry.start+entry.end)/2,r.widthFt/2);assert.ok(q.materials.length>0);const bad=planWoodRoof({...v,woodEnclosureDoorPercent:0});assert.ok(!woodRunEntry(bad.coordination.runs.find(b=>b.id===r.id),bad.coordination));assert.ok(bad.issues.some(s=>s.includes('entry')||s.includes('PCA')));
 const drawings=buildWoodRoofReviewDrawings(v,m);if(enclosure==='sunroom'){const bay=drawings.sheets.find(s=>s.id==='W-E01'),door=bay.entities.find(e=>e.sourcePartId?.endsWith('-DOOR'));assert.ok(door);const xs=door.points.map(p=>p.x),ys=door.points.map(p=>p.y);for(const e of bay.entities.filter(e=>e.type==='line'&&e.layer==='RIMS'&&Math.abs(e.a.y-e.b.y)<1e-8&&e.a.y>Math.min(...ys)+1e-7&&e.a.y<Math.max(...ys)-1e-7))assert.ok(Math.max(e.a.x,e.b.x)<=Math.min(...xs)+1e-7||Math.min(e.a.x,e.b.x)>=Math.max(...xs)-1e-7,'Horizontal rail crossing clear door opening');}assert.equal(drawings.sheets.filter(s=>/^W-E/.test(s.id)).length,q.runs.length);for(const s of drawings.sheets.filter(s=>/^W-E/.test(s.id)))assert.ok(s.entities.some(e=>e.sourcePartId?.startsWith('WE-')));}
for(const style of ['none','tied-kingpost','queen-king-post']){
 const v={...base,woodGableEnd:style,woodFrontGableInfill:'fixed-glazing',woodRearGableInfill:'siding',woodClosureSiding:'board-and-batten',woodEnclosure:'screen'};
 const m=planWoodRoof(v),panels=m.parts.filter(p=>p.kind==='gable-infill');assert.ok(panels.length>=4);panels.forEach(checkSolid);
 const wraps=m.coordination.parts.filter(p=>p.kind==='beam-wrap'||p.kind==='post-wrap');assert.ok(wraps.some(p=>p.description.endsWith('crossbeam underside wrap')));wraps.forEach(checkSolid);
 for(const panel of panels){assert.ok(panel.areaSqFt>0);assert.ok(m.coordination.materials.some(r=>r.notes.startsWith(panel.id+';')&&Math.abs(r.quantity-panel.areaSqFt)<1e-6));}
 assert.ok(panels.filter(p=>p.id.includes('REAR')).every(p=>p.description.includes('board-and-batten')));assert.ok(panels.filter(p=>p.id.includes('FRONT')).every(p=>p.section==='fixed-glazing'));
 assert.ok(m.coordination.runs.some(r=>r.id.startsWith('front:')));assert.equal(panels.length,buildWoodRoofReviewDrawings(v,m).assemblyPartIds.filter(id=>id.startsWith('WI-')).length);
}
const sideClosures=planWoodRoof({...base,woodRoofShape:'lean-to',woodCeilingPlane:'flat',woodLeftUpperClosure:'siding',woodClosureSiding:'vinyl',woodRightUpperClosure:'coil'});
const upper=sideClosures.parts.filter(p=>p.kind==='gable-infill');assert.ok(upper.some(p=>p.description.includes('left:')&&p.description.includes('vinyl')));assert.ok(upper.some(p=>p.description.includes('right:')&&p.description.includes('coil')));upper.forEach(checkSolid);
const mixedGable={...base,woodGableEnd:'queen-king-post',woodCeilingPlane:'sloped',woodEnclosure:'sunroom',
 woodGableOpeningFinishes:JSON.stringify({'front:left:1':'screen','front:left:2':'fixed-glazing','rear:right:2':'cedar','rear:right:1':'open'})};
const mixedRoof=planWoodRoof(mixedGable),mixedDrawings=buildWoodRoofReviewDrawings(mixedGable,mixedRoof);
assert.equal(mixedRoof.coordination.gableOpenings.filter(p=>p.end==='front').length,4);
assert.equal(mixedRoof.coordination.gableOpenings.filter(p=>p.end==='rear').length,4);
for(const [id,finish,sheet] of [['WI-FRONT-LEFT-1','screen','W-UF'],['WI-FRONT-LEFT-2','fixed-glazing','W-UF'],['WI-REAR-RIGHT-2','cedar','W-UB']]){
 const panel=mixedRoof.parts.find(part=>part.id===id);
 assert.equal(panel.section,finish);checkSolid(panel);
 assert.equal(mixedRoof.materials.find(row=>row.notes?.startsWith(id+';')).quantity,panel.areaSqFt);
 assert.ok(mixedDrawings.sheets.find(s=>s.id===sheet).entities.some(entity=>entity.sourcePartId===id));
}
assert.ok(!mixedRoof.parts.some(part=>part.id==='WI-REAR-RIGHT-1'));
assert.ok(!mixedDrawings.sheets.find(s=>s.id==='W-UF').entities.some(entity=>entity.sourcePartId?.startsWith('WI-REAR')));
const leanTo={...base,woodRoofShape:'lean-to',woodCeilingPlane:'sloped',woodEnclosure:'screen'};
const connected=planWoodRoof(leanTo),bayId=connected.coordination.gableOpenings.find(p=>p.end==='left').id;
const split=planWoodRoof({...leanTo,woodGableOpeningFinishes:JSON.stringify({[bayId]:'screen'})});
assert.equal(connected.coordination.gableOpenings.find(p=>p.id===bayId).infill,'follow-wall');
const wall=split.coordination.runs.find(r=>r.id===bayId),infill=split.parts.find(p=>p.id==='WI-'+bayId.toUpperCase().replace(/:/g,'-'));
near(Math.min(...infill.vertices.map(p=>p[1])),Math.max(wall.topFrom,wall.topTo));checkSolid(infill);
const deckRoom={...base,woodRoofShape:'lean-to',woodRoofMount:'wall',woodBase:'deck',woodBaseY:5,woodEnclosure:'screen',deckShape:JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}]),stairEdgeIndex:2,stairCount:1,stairWidth:4,stairOffset:10};
const deck=load('src/lib/deckModel').buildDeckModel(deckRoom);
const stairX=(deck.stairPlacement.start.x+deck.stairPlacement.end.x)/2;
for(const woodEnclosure of ['screen','sunroom']){
 const q=planWoodRoof({...deckRoom,woodEnclosure}).coordination;
 const bay=q.runs.find(r=>r.stairCentersFt?.length);
 assert.ok(bay&&bay.id.startsWith('front:'));
 assert.equal(bay.receiverSurfaces.bottomAttach,'wood');
 const entry=woodRunEntry(bay,q);assert.ok(entry,woodEnclosure+' must open at the deck stair');
 near(bay.from[0]+(entry.start+entry.end)/2,stairX,.001);
}
const pad=planWoodRoof({...deckRoom,woodBase:'concrete',attachment:'brick'}).coordination;
assert.equal(pad.runs.find(r=>r.id==='left:bay-1').receiverSurfaces.leftAttach,'concrete');
assert.ok(pad.materials.some(p=>p.name==='Concrete screws'&&p.notes.includes('bottom')));
assert.ok(pad.materials.some(p=>p.name==='Wood screws'&&p.notes.includes('head')));
const ground=planWoodRoof({...deckRoom,woodBase:'ground'}).coordination;
assert.ok(!ground.materials.some(p=>p.name==='Concrete screws'));
assert.ok(ground.issues.some(i=>i.includes('confirm receiver substrate')));
const screenStyleValues={...base,woodEnclosure:'screen',woodEnclosureColor:'Bronze',
 woodScreenWallOptions:JSON.stringify({'front:bay-1':{treatment:'integrated-picket'},'front:bay-2':{treatment:'integrated-kick'}})};
const screenStyleModel=planWoodRoof(screenStyleValues);
const screenStyleDrawings=buildWoodRoofReviewDrawings(screenStyleValues,screenStyleModel);
const screenStyleEntities=screenStyleDrawings.sheets.flatMap(sheet=>sheet.entities);
const picketCount=screenStyleEntities.filter(entity=>entity.sourcePartId?.startsWith('WE-FRONT:BAY-1-')&&entity.sourcePartId.includes('-PICKET-')).length;
const picketRows=screenStyleModel.coordination.materials.filter(row=>row.name==='Dolce integrated pickets');
assert.ok(picketCount>0);
assert.equal(picketRows.reduce((sum,row)=>sum+row.quantity,0),picketCount);
assert.ok(picketRows.every(row=>row.color==='Bronze'));
const kickRun=screenStyleModel.coordination.screenRuns.find(run=>run.id==='front:bay-2');
assert.ok(screenStyleEntities.some(entity=>entity.sourcePartId?.startsWith('WE-FRONT:BAY-2-')&&entity.sourcePartId.endsWith('-KICK')));
const kickRows=screenStyleModel.coordination.materials.filter(row=>row.name==='Aluminum kick panel (net modeled area)');
near(kickRows.reduce((sum,row)=>sum+row.quantity,0),Math.round(kickRun.widthFt*200)/100,.01);
const ledger=planWoodRoof({...base,woodRoofShape:'lean-to',woodRoofMount:'wall',woodEnclosure:'screen'});assert.ok(ledger.coordination.runs.length);assert.ok(!ledger.coordination.runs.some(r=>r.id.startsWith('rear:')));for(const mount of ['fascia','roofline','wall']){const p=planWoodRoof({...base,woodRoofMount:mount,woodEnclosure:'sunroom'});assert.equal(p.parts.length,0);assert.equal(p.materials.length,0);assert.equal(p.coordination.runs.length,0);assert.equal(p.coordination.fixtures.length,0);assert.ok(p.issues.some(s=>s.includes('attachment')));}
const q=planWoodRoof({...base,woodEnclosure:'sunroom',woodGableEnd:'queen-king-post'}).coordination;assert.equal(q.fixtures.length,6,q.issues.join(';'));assert.equal(q.outlets.length,2);for(const f of q.fixtures){const [x,y,z]=f.position;assert.ok(x>=0&&x<=16&&z>=0&&z<=12);assert.ok(y>7);for(const g of q.fixtures)if(g.id!==f.id)assert.ok(Math.hypot(x-g.position[0],z-g.position[2])+1e-7>=(f.sizeFt[0]+g.sizeFt[0])/2,f.id+' overlaps '+g.id);}
const bad=planWoodRoof({...base,woodAccessoryPositions:JSON.stringify([{id:'wood-fan-1',x:-4,z:0}])});assert.ok(!bad.coordination.fixtures.some(f=>f.id==='wood-fan-1'));assert.ok(bad.issues.some(i=>i.includes('wood-fan-1')));assert.notEqual(woodScheduleKey(base),woodScheduleKey({...base,woodEnclosure:'screen'}));assert.notEqual(woodScheduleKey(base),woodScheduleKey({...base,woodAccessoryPositions:JSON.stringify([{id:'wood-fan-1',x:4,z:5}])}));
const exposed=planWoodRoof({...base,woodCeiling:'none',woodFans:2,woodLights:1});assert.ok(exposed.coordination.fixtures.some(f=>f.category==='fan'),exposed.issues.join(';'));assert.ok(!exposed.coordination.fixtures.some(f=>f.category==='can-light'));for(const f of exposed.coordination.fixtures){const [x,y,z]=f.position;assert.ok(exposed.parts.filter(p=>['beam','ridge','rafter'].includes(p.kind)).some(p=>{const lo=i=>Math.min(...p.vertices.map(v=>v[i])),hi=i=>Math.max(...p.vertices.map(v=>v[i]));return x>=lo(0)&&x<=hi(0)&&z>=lo(2)&&z<=hi(2)&&y>=lo(1)-1e-6&&y<=hi(1)+1e-6;}),f.id+' must land on a measured member');}
const v={...base,woodEnclosure:'sunroom',woodGableEnd:'queen-king-post',woodEnclosureDoorBay:'front:bay-1'},m=planWoodRoof(v);const drawings=buildWoodRoofReviewDrawings(v,m);assert.ok(drawings.sheets.some(s=>s.id==='W-L1'));for(const f of m.coordination.fixtures)assert.ok(drawings.assemblyPartIds.includes(f.id));for(const o of m.coordination.outlets)assert.ok(drawings.assemblyPartIds.includes(o.id));for(const p of m.coordination.parts)assert.ok(drawings.assemblyPartIds.includes(p.id));assert.ok(m.issues.some(i=>i.includes('circuit plan')));assert.ok(!m.materials.some(p=>p.category==='Wood roof / approved fasteners'));
const setbacks={woodRoomLeftInsetFt:2,woodRoomRightInsetFt:4,woodRoomFrontInsetFt:3};
for(const enclosure of ['screen','sunroom']){
 const full={...base,woodEnclosure:enclosure},fullPlan=planWoodRoof(full);
 const values={...full,...setbacks},model=planWoodRoof(values),room=model.coordination;
 assert.deepEqual(model.parts.filter(p=>['rafter','post','ridge','beam'].includes(p.kind)),fullPlan.parts.filter(p=>['rafter','post','ridge','beam'].includes(p.kind)));
 assert.deepEqual(planWoodRoof({...full,woodRoomFrontInsetFt:0}).coordination.runs,fullPlan.coordination.runs);
 assert.equal(woodScheduleKey(full),woodScheduleKey({...full,woodRoomLeftInsetFt:0}));
 assert.notEqual(woodScheduleKey(full),woodScheduleKey(values));
 assert.equal(room.runs.length,5);
 const expected=enclosure==='screen'?8:4;assert.equal(room.corners.length,expected);
 const rows=room.materials.filter(r=>r.name.includes('corner framing')||r.name.includes('corner post 60601'));
 assert.equal(rows.reduce((n,r)=>n+r.quantity,0),expected);
 const right=room.runs.find(r=>r.id==='right:bay-1'),front=room.runs.find(r=>r.id==='front:bay-1');
 near(right.from[0],16-5.5/24-4);near(front.from[1],12-5.5/24-3);
 assert.equal(right.receiverSurfaces.leftAttach,'metal');assert.equal(front.receiverSurfaces.rightAttach,'metal');
 const rear=room.runs.filter(r=>r.id.startsWith('rear'));
 near(rear[1].from[0]-rear[0].to[0],(5.5+2*.75)/12);
 assert.equal(rear[0].receiverSurfaces.rightAttach,'wood');assert.equal(rear[1].receiverSurfaces.leftAttach,'wood');
 const plan=buildWoodRoofReviewDrawings(values,model);
 const sheet=plan.sheets.find(s=>s.id==='W-RM');assert.ok(sheet);
 for(const c of room.corners)assert.ok(sheet.entities.some(e=>e.sourcePartId===c.id)&&plan.assemblyPartIds.includes(c.id));
 for(const r of room.runs)assert.ok(sheet.entities.some(e=>e.sourcePartId==='WE-'+r.id.toUpperCase()));
 const oneSide=planWoodRoof({...values,woodEnclosureSides:'front'}).coordination;
 assert.equal(oneSide.corners.length,0);assert.ok(oneSide.runs.every(r=>r.id.startsWith('front')));
 const tooWide=planWoodRoof({...values,woodRoomRightInsetFt:15}).coordination;assert.equal(tooWide.runs.length,0);
 assert.equal(tooWide.corners.length,0);assert.ok(tooWide.issues.some(i=>i.includes('setbacks')));
 const attached=planWoodRoof({...values,woodRoofShape:'lean-to',woodRoofMount:'wall',attachment:'brick'}).coordination;
 assert.equal(attached.corners.length,enclosure==='screen'?4:2);assert.ok(attached.runs.every(r=>!r.id.startsWith('rear')));
 assert.equal(attached.runs.find(r=>r.id.startsWith('left')).receiverSurfaces.leftAttach,'concrete');
 if(enclosure==='sunroom'){
  assert.ok(room.corners.every(c=>c.sku==='60601-7/9'&&c.widthFt===4.25/12));
  const saved=planWoodRoof({...values,woodEliteSettings:JSON.stringify({roomSystem:'2-nonthermal'})}).coordination;
  assert.ok(saved.corners.every(c=>c.sku==='60601-19/20/21'&&c.depthFt===3/12));
 }
}
const courtyard=planWoodRoof({...base,...setbacks,woodEnclosure:'screen',woodBase:'deck',
 deckShape:JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:9,y:12},{x:9,y:6},{x:7,y:6},{x:7,y:12},{x:0,y:12}])}).coordination;
assert.ok(courtyard.issues.some(i=>i.includes('front room wall crosses')));assert.ok(!courtyard.runs.some(r=>r.id.startsWith('front')));
const vaulted=planWoodRoof({...base,...setbacks,woodEnclosure:'screen',woodCeiling:'none'}).coordination;
const frontGable=vaulted.runs.filter(r=>r.id.startsWith('front'));assert.equal(frontGable.length,2);
near(frontGable[0].to[0],8);near(frontGable[0].topTo,frontGable[1].topFrom);
assert.ok(frontGable[0].topTo>frontGable[0].topFrom);
if(process.env.R6_CAD_EVIDENCE){const out=process.env.R6_CAD_EVIDENCE;fs.mkdirSync(out,{recursive:true});for(const [name,c] of [['gable-elite-electrical',v],['wall-screen',{...base,woodRoofShape:'lean-to',woodRoofMount:'wall',woodEnclosure:'screen',woodEnclosureDoorBay:'front:bay-1'}]]){const ds=buildWoodRoofReviewDrawings(c);fs.writeFileSync(out+'/'+name+'.pdf',constructionVectorPdf(ds));fs.writeFileSync(out+'/'+name+'.dxf',constructionDxf(ds));fs.writeFileSync(out+'/'+name+'.json',JSON.stringify(ds.sheets.map(s=>({id:s.id,title:s.title})),null,2));}}
console.log(`PASS wood coordination: ${frames} configurations; ${solids} closed decorative solids; measured screen/Elite clear bays and entries, inset floors and vaulted returns, post and factory profile clearance, supported accessory stations, conflicts, attachment withholding, CAD IDs and stale schedule protection.`);
