/* Installed geometry / purchasing / actual Three meshes, not source-token tests. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),React=require('react');
const {load,renderedMeshes}=require('./lib/three-mesh-test.cjs');
const {buildDeckModel}=load('src/lib/deckModel');
const {buildConstructionAssembly}=load('src/lib/constructionAssembly');
const {planRimPlies,planJoistCuts,framingDepthFt}=load('src/lib/constructionFraming');
const {framingDrawingCodes}=load('src/lib/framingDrawingCodes');
const {planDeckFinishSupport}=load('src/lib/deckFinishSupport');
const {FINISH_SUPPORT_SCREW_NAME}=load('src/lib/deckFinishSupportCarriers');
const {planPhysicalDeckBoards}=load('src/lib/deckPhysicalFinish');
const {deriveDeckingLabelPlan,deckingLabelForLength}=load('src/lib/deckingLabels');
const {triangulateDeckFace}=load('src/lib/deckSurfaceClipping');
const {calculateEstimate}=load('src/lib/estimate');
const {DeckStructure3D}=load('src/components/visual3d/DeckStructure3D');
const defaults=load('src/data/services').SERVICES.find(s=>s.slug==='decks').defaults;
const near=(a,b,label,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,`${label}: ${a} vs ${b}`);
const rect=(w=16,d=12,x=0,y=0)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
const values=(patch={})=>({...defaults,deckShape:JSON.stringify(rect()),attachment:'freestanding',deckHeight:5,stairCount:0,
  manualRailingEdges:'[]',pictureFrameCount:1,breakerBoardCount:0,finishSupportMethod:'lowered-carriers',pictureFrameHouseSide:true,deckingMaterial:'TimberTech Legacy - Ashwood',...patch});
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y;},0)/2);
const triangles=p=>triangulateDeckFace(p.map(q=>[q.x,q.y])).map(t=>t.map(q=>({x:q[0],y:q[1]})));
function intersection(a,b){
 let out=a;const signed=b.reduce((s,p,i)=>{const q=b[(i+1)%b.length];return s+p.x*q.y-q.x*p.y;},0);if(signed<0)b=[...b].reverse();
 for(let i=0;i<b.length&&out.length;i++){
  const p=b[i],q=b[(i+1)%b.length],d=r=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x),next=[];
  for(let j=0;j<out.length;j++){const x=out[j],y=out[(j+1)%out.length],u=d(x),v=d(y);if(u>=-1e-10)next.push(x);
   if((u>0&&v<0)||(u<0&&v>0)){const t=u/(u-v);next.push({x:x.x+t*(y.x-x.x),y:x.y+t*(y.y-x.y)});}}
  out=next;
 }return out;
}
const intersections=(a,b)=>triangles(a).flatMap(x=>triangles(b).map(y=>intersection(x,y))).filter(p=>p.length>=3&&area(p)>1e-10);
const overlap=(a,b)=>intersections(a,b).reduce((s,p)=>s+area(p),0);
function inside(p,poly){let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy,t=l2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l2)):0;
  if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<2e-7)return true;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
 }return hit;
}
function verifyRim(deck,square=false){
 const rims=planRimPlies(deck.points,deck.edgeSegments),joists=planJoistCuts(deck.points,deck.edgeSegments,deck.joistDirection,deck.joistPositions,rims);
 for(const [i,rim]of rims.entries())for(const other of rims.slice(i+1))near(overlap(rim.footprint,other.footprint),0,'Distinct full-depth rim plies do not overlap');
 for(const rim of rims)for(const joist of joists)near(overlap(rim.footprint,joist.footprint),0,'Joists terminate at real rim faces');
 if(square){
  near(rims.reduce((n,r)=>n+area(r.footprint),0),deck.width*deck.depth-(deck.width-.5)*(deck.depth-.5),'Staggering preserves the full double-band ring');
  for(const edge of deck.edgeSegments){
   const cuts=rims.filter(r=>r.edgeIndex===edge.index).sort((a,b)=>a.ply-b.ply);assert.equal(cuts.length,2);
   near(Math.abs(cuts[0].lengthFt-cuts[1].lengthFt),3/12,'Two corner end offsets make inner member3in shorter overall');
   for(const cut of cuts)near(area(cut.footprint),cut.lengthFt*1.5/12,'Each square rim remains a full dressed rectangular member');
   const sorted=cut=>cut.footprint.map(p=>edge.orientation==='horizontal'?p.x:p.y).sort((a,b)=>a-b);
   const outer=sorted(cuts[0]),inner=sorted(cuts[1]);near(inner[0]-outer[0],1.5/12,'One dressed-ply corner seam offset');
   near(outer.at(-1)-inner.at(-1),1.5/12,'Opposite corner seam offset');
  }
 }
 return {rims,joists};
}
let cases=0,meshesChecked=0,connectionsChecked=0;
function verify(v,{square=false,mesh=false,name}={}){
 const assembly=buildConstructionAssembly(v),deck=assembly.tiers[0].deck,p=deck.finishSupport,{rims,joists}=verifyRim(deck,square);
 assert.deepEqual(p.issues,[]);assert.ok(p.pieces.length&&p.carriers.length);
 assert.equal(new Set(assembly.parts.map(p=>p.id)).size,assembly.parts.length);
 assert.equal(new Set(assembly.connections.map(c=>c.id)).size,assembly.connections.length);
 assert.deepEqual(p.stock.flatMap(s=>s.cutIds).sort(),p.pieces.map(x=>x.id).sort(),'Every flat cut purchased once');
 assert.deepEqual(p.carrierStock.flatMap(s=>s.cutIds).sort(),p.carriers.map(x=>x.id).sort(),'Every carrier cut purchased once');
 const upright=[...rims,...joists].map(c=>c.footprint),joistDepth=framingDepthFt(deck.joistSize);
 for(const [i,flat]of p.pieces.entries()){
  near(flat.thicknessFt,1.5/12,'Nailer wide face is horizontal');assert.ok(flat.widthFt<=flat.stockWidthFt+1e-7);
  for(const face of upright)near(overlap(flat.corners,face),0,'No upright framing hidden inside nailer');
  for(const other of p.pieces.slice(i+1))near(overlap(flat.corners,other.corners),0,'No duplicated flat backing');
  const dx=flat.to.x-flat.from.x,dy=flat.to.y-flat.from.y,l=Math.hypot(dx,dy),project=q=>(q.x-flat.from.x)*dx/l+(q.y-flat.from.y)*dy/l;
  const bearing=p.carriers.flatMap(c=>intersections(flat.corners,c.corners).map(face=>({lo:Math.min(...face.map(project)),hi:Math.max(...face.map(project))})));
  assert.ok(bearing.length,`${flat.id} has actual carrier bearing`);
  const sorted=bearing.sort((a,b)=>a.lo-b.lo);let end=0;
  assert.ok(sorted[0].lo<1.5/12+1e-6,`${flat.id} leading cut end supported`);
  for(const interval of sorted){assert.ok(interval.lo-end<=1+1e-6,`${flat.id} unsupported interval exceeds12in`);end=Math.max(end,interval.hi);}
  assert.ok(l-end<1.5/12+1e-6,`${flat.id} trailing/spliced end supported`);
 }
 for(const [i,carrier]of p.carriers.entries()){
  near(carrier.widthFt,1.5/12,'Carrier is a full dressed member, not a thin residual strip');
  near(carrier.topOffsetFt,-1.5/12,'Carrier top meets flat support underside');
  assert.ok(-carrier.topOffsetFt+carrier.depthFt<=joistDepth+1e-8,'Carrier stays above beam plane for selected joists');
  for(const face of upright)near(overlap(carrier.corners,face),0,'Carrier ends meet upright framing without volume overlap');
  for(const other of p.carriers.slice(i+1))near(overlap(carrier.corners,other.corners),0,'Distinct carriers do not occupy the same volume');
  const ends=p.connections.filter(c=>c.kind==='support-carrier-end'&&c.partIds.includes(carrier.id));assert.ok(ends.length>=2,`${carrier.id} attaches at real end faces`);
 }
 const byId=new Map(assembly.parts.map(p=>[p.id,p]));
 for(const c of assembly.connections.filter(c=>['flat-support-bearing','support-carrier-end'].includes(c.kind))){
  assert.equal(c.holePattern,null);assert.equal(c.hardware.length,1);assert.equal(c.hardware[0].name,'3 in exterior framing screws');assert.equal(c.hardware[0].quantity,2);
  for(const id of c.partIds){const part=byId.get(id);assert.ok(part,`${c.id} links a physical part`);assert.ok(inside(c.point,part.footprint),`${c.id} point lies on ${id}`);
   assert.ok(c.point.z>=part.zBottom-1e-7&&c.point.z<=part.zTop+1e-7,`${c.id} actualZ contact with ${id}`);}
  if(c.kind==='flat-support-bearing'){const [flat,carrier]=c.partIds.map(id=>byId.get(id));near(flat.zBottom,carrier.zTop,'Actual vertical seating');}
  connectionsChecked++;
 }
 const ties=assembly.connections.filter(c=>c.kind==='joist-to-beam');assert.equal(ties.length,deck.rafterTies);
 for(const c of ties){
  assert.equal(c.hardware[0].quantity,1,'One actual tie allowance per joist/beam support');
  assert.ok(c.partIds.some(id=>byId.get(id).kind==='beam'));
  for(const id of c.partIds){const part=byId.get(id);assert.ok(inside(c.point,part.footprint),`${c.id} anchor only references a real touched ply`);
   assert.ok(c.point.z>=part.zBottom-1e-7&&c.point.z<=part.zTop+1e-7,`${c.id} actual beam-ply elevation`);}
 }
 if(square&&deck.pictureFrameCount<=2){
  const pf=p.pieces.filter(x=>x.kind==='picture-frame');assert.ok(pf.every(x=>x.nominalSize===deck.joistSize&&Math.abs(x.widthFt-x.stockWidthFt)<1e-7),'Parallel picture-frame backing fits matching full dressed stock in the first bay');
 }
 // Parallel frame faces inside the rim footprint are fully backed, including
 // every course and its mitered corners. Intentional outside overhang is excluded.
 const supportFaces=[...upright,...p.pieces.map(f=>f.corners)];
 for(const board of planPhysicalDeckBoards(deck).filter(b=>square||b.kind!=='field-board')){
  const dx=board.to.x-board.from.x,dy=board.to.y-board.from.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
  const stations=board.footprint.map(q=>q.x*ux+q.y*uy),mid=(Math.min(...stations)+Math.max(...stations))/2;
  for(let i=0;i<board.footprint.length;i++){
   const a=board.footprint[i],b=board.footprint[(i+1)%board.footprint.length],ex=b.x-a.x,ey=b.y-a.y,edgeLength=Math.hypot(ex,ey);
   if(edgeLength<1e-7||Math.abs(ex*uy-ey*ux)/edgeLength<.1)continue;
   const sign=((a.x+b.x)/2*ux+(a.y+b.y)/2*uy)<mid?1:-1;
   const shift=q=>({x:q.x+sign*ux*1.5/12,y:q.y+sign*uy*1.5/12});
   const end=intersections(board.footprint,[a,b,shift(b),shift(a)]).flatMap(face=>intersections(face,deck.points));
   const required=end.reduce((n,f)=>n+area(f),0),bearing=supportFaces.reduce((n,face)=>n+end.reduce((k,f)=>k+overlap(f,face),0),0);
   near(bearing,required,`${board.id} complete1.5-in end/miter bearing strip`,2e-6);
  }
 }
 for(const board of planPhysicalDeckBoards(deck).filter(b=>b.kind==='picture-frame')){
  const dx=board.to.x-board.from.x,dy=board.to.y-board.from.y;
  const parallel=deck.joistDirection==='vertical'?Math.abs(dx)<1e-7:Math.abs(dy)<1e-7;
  if(!parallel)continue;
  const within=intersections(board.footprint,deck.points),insideArea=within.reduce((n,f)=>n+area(f),0);
  const bearingArea=supportFaces.reduce((n,face)=>n+within.reduce((k,f)=>k+overlap(f,face),0),0);
  near(bearingArea,insideArea,`${board.id} every inside-deck parallel PF face/miter supported`,2e-6);
 }
 if(mesh){
  const center=[(deck.minX+deck.maxX)/2,(deck.minY+deck.maxY)/2],height=Number(v.deckHeight);
  const meshes=renderedMeshes(React.createElement(DeckStructure3D,{model:deck,center,height}));
  const partMeshes=meshes.filter(m=>/^installed-framing-(?:R-|J|FC-)|^flat-finish-support-/.test(m.name));
  const rendered=new Map(partMeshes.map(m=>['M-'+m.name.replace(/^installed-framing-|^flat-finish-support-/,''),m]));
  const parts=assembly.parts.filter(p=>['rim','joist','flat-nailer','support-carrier'].includes(p.kind));
  assert.equal(partMeshes.length,parts.length,'Renderer has exactly the shared installed framing parts');
  for(const part of parts){
   const m=rendered.get(part.id);assert.ok(m,`Actual Three mesh for ${part.id}`);const vertices=m.geometry.getAttribute('position');
   for(let i=0;i<vertices.count;i++)assert.ok(part.footprint.some(q=>Math.abs(q.x-center[0]-vertices.getX(i))<2e-5&&Math.abs(q.y-center[1]-vertices.getZ(i))<2e-5)&&
    [part.zBottom,part.zTop].some(z=>Math.abs(z-vertices.getY(i))<2e-5),`${part.id} actual world vertex agrees with CAD/stock solid`);
   meshesChecked++;
  }
  if(process.env.CAD_QA_DIR&&name){
   fs.mkdirSync(process.env.CAD_QA_DIR,{recursive:true});
   fs.writeFileSync(path.join(process.env.CAD_QA_DIR,`r4-${name}-assembly.json`),JSON.stringify(assembly));
   fs.writeFileSync(path.join(process.env.CAD_QA_DIR,`r4-${name}-meshes.json`),JSON.stringify({units:'ft',coordinateSystem:'Three x=planX,y=elevation,z=planY',values:v,
    meshes:partMeshes.map(m=>{const g=(m.geometry.index?m.geometry.toNonIndexed():m.geometry).clone();g.translate(center[0],0,center[1]);return {name:m.name,color:m.userData.material.color,
     positions:Array.from(g.getAttribute('position').array)};})}));
  }
  meshes.forEach(m=>{m.geometry.dispose();m.material.dispose();});
 }
 cases++;return {assembly,deck};
}
for(const run of ['width','projection'])for(const count of [1,2,3]){
 verify(values({boardRun:run,pictureFrameCount:count,breakerBoardCount:count}),{square:true,mesh:true,name:`${run}-${count}`});
}
const angled=[{x:2,y:3},{x:18,y:3},{x:22,y:15},{x:6,y:15}],concave=[{x:0,y:0},{x:16,y:0},{x:16,y:7},{x:10,y:7},{x:10,y:12},{x:0,y:12}];
for(const shape of [rect(16,12,5,7).reverse(),concave,angled])for(const run of ['width','projection'])
 verify(values({deckShape:JSON.stringify(shape),boardRun:run,pictureFrameCount:3,breakerBoardCount:3}),{mesh:true,name:shape===angled?`angled-${run}`:undefined});
const rotated=rect().map(p=>({x:4+p.x*Math.cos(Math.PI/6)-p.y*Math.sin(Math.PI/6),y:3+p.x*Math.sin(Math.PI/6)+p.y*Math.cos(Math.PI/6)}));
for(const run of ['width','projection'])verify(values({deckShape:JSON.stringify(rotated),boardRun:run,pictureFrameCount:3,breakerBoardCount:2}),{mesh:true,name:`rotated-${run}`});
const long=verify(values({deckShape:JSON.stringify(rect(26,24,5,7)),pictureFrameCount:3,breakerBoardCount:3}),{square:true,mesh:true,name:'stock-splice'});
assert.ok([...new Set(long.deck.finishSupport.pieces.map(p=>p.bayId))].some(bay=>{
 const pieces=long.deck.finishSupport.pieces.filter(p=>p.bayId===bay);
 return pieces.length>1&&pieces.reduce((n,p)=>n+p.lengthFt,0)>20&&pieces.every(p=>p.lengthFt<20-.375/12);
}),'Long supports split into supported physical pieces that fit stock with kerf/trim');
// Depth fitting is independent of current UI choices, including a shallow2x6.
for(const [joistSize,carrierSize,depth]of [['2x6','2x4',3.5],['2x8','2x6',5.5],['2x12','2x6',5.5]]){
 const model=buildDeckModel(values()),p=planDeckFinishSupport({...model,joistSize,finishSupportMethod:'lowered-carriers'});assert.deepEqual(p.issues,[]);
 assert.ok(p.carriers.length&&p.carriers.every(c=>c.nominalSize===carrierSize));
 for(const c of p.carriers){near(c.depthFt*12,depth,'Cavity-fit carrier section');assert.ok(c.depthFt-c.topOffsetFt<=framingDepthFt(joistSize));}
}
assert.ok(planDeckFinishSupport({...buildDeckModel(values()),joistSize:'2x4',finishSupportMethod:'lowered-carriers'}).issues.some(s=>s.includes('insufficient room')),'Never extend an unfittable carrier into the beam');
const multiValues=values({pictureFrameCount:3,breakerBoardCount:2,multiTierEnabled:true,lowerDeckShape:JSON.stringify(rect(8,6,4,12)),lowerDeckHeight:3,
 lowerPictureFrameCount:2,lowerBreakerBoardCount:1,lowerStairCount:0});
const multi=buildConstructionAssembly(multiValues),estimate=calculateEstimate('decks',multiValues);
for(const tier of multi.tiers){
 const labels=deriveDeckingLabelPlan(tier.deck),frames=planPhysicalDeckBoards(tier.deck).filter(p=>p.kind==='picture-frame');
 const byEdge=new Map();
 for(const frame of frames){const label=deckingLabelForLength(labels,'picture-frame',frame.course,frame.lengthFt,frame.edgeIndex);
  assert.ok(label,`${tier.id}-${frame.id} has a drawing/stock cut label`);
  const edge=frame.edgeIndex;const set=byEdge.get(edge)??new Set();set.add(label);byEdge.set(edge,set);
 }
 for(const [edge,labelsOnEdge] of byEdge)for(const [other,labelsOnOther] of byEdge)
  if(edge!==other)assert.ok([...labelsOnEdge].every(label=>!labelsOnOther.has(label)),
   `${tier.id} opposite picture-frame sides retain distinct drawing letters`);
}
const drawingRefs=new Map(multi.tiers.flatMap(tier=>[...framingDrawingCodes(tier.deck,tier.id).byCutId]
 .map(([cutId,code])=>[tier.id+'-'+cutId,code])));
const framingCuts=estimate.materials.filter(r=>r.category==='Framing'&&r.cutPlan)
 .flatMap(r=>r.cutPlan.boards.flatMap(b=>b.cuts));
assert.deepEqual(framingCuts.map(c=>c.id).sort(),multi.parts.filter(p=>['rim','joist','beam'].includes(p.kind)).map(p=>p.id).sort(),
 'Every physical framing member has exactly one matching stock cut ID');
for(const cut of framingCuts)assert.ok(cut.location.includes('Drawing cut '+drawingRefs.get(cut.id)),
 `${cut.id} plan A/B/C mark matches its stock cut location`);
assert.ok(estimate.materials.some(r=>r.category==='Framing'&&/M-[JBR]-[A-Z]+/.test(r.cutPlan?.label??'')),
 'Framing purchase rows display their plan cut codes');
const lowerRims=multi.parts.filter(p=>p.tierId==='L'&&p.kind==='rim');
const lowerNailers=multi.parts.filter(p=>p.tierId==='L'&&p.kind==='flat-nailer');
assert.ok(lowerNailers.length,'Fixture installs lower-tier flat picture-frame nailers');
for(const nailer of lowerNailers)for(const rim of lowerRims)
 near(overlap(nailer.footprint,rim.footprint),0,`${nailer.id} remains snug inside ${rim.id}`,2e-6);
const stockRows=estimate.materials.filter(r=>/flat finish support nailers|lowered finish-support carriers/.test(r.name));
const cutIds=stockRows.flatMap(r=>r.cutPlan.boards.flatMap(b=>b.cuts.map(c=>c.id)));
assert.deepEqual(cutIds.sort(),multi.parts.filter(p=>['flat-nailer','support-carrier'].includes(p.kind)).map(p=>p.id).sort(),'Main/lower physical inventory matches combined cut purchases exactly once');
for(const row of stockRows)for(const board of row.cutPlan.boards){
 near(board.stockLengthFt*12,board.cuts.reduce((n,c)=>n+c.lengthFt*12+row.cutPlan.kerfIn,0)+row.cutPlan.trimIn+board.remainderIn,'Cut/kerf/trim/offcut conservation');
}
assert.ok(!estimate.materials.some(r=>r.name===FINISH_SUPPORT_SCREW_NAME));
const ordered=estimate.materials.find(r=>r.name==='3 in exterior framing screws').quantity;
near(ordered,Math.ceil(multi.tiers.reduce((n,t)=>
 n+t.deck.frameAssemblyFastenerAllowance+t.deck.finishSupport.attachmentScrews,0)/365),
 'Actual main/lower flat-support attachments included in selected framing-screw boxes once');
assert.ok(!estimate.materials.some(r=>/gap cover|closure board|phantom/i.test(r.name)));
console.log(`PASS ${cases} framing cases; staggered full-depth corner plies, full-bay PF/breaker backing, end/splice carriers, cavity clearance, ${connectionsChecked} physical contacts, ${meshesChecked} actual Three meshes and main/lower stock/screw parity`);
