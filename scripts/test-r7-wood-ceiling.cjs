const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs'),THREE=require('three');
const {planWoodRoof}=load('src/lib/woodRoofModel');
const {woodGrainTexture,woodPartTriangles,woodSolidBatches}=load('src/lib/woodRoofMesh');
const {woodKStyleProfile}=load('src/lib/woodKStyleProfile');
const {sanitizeConstructionPreferences,projectConstructionPreferences}=load('src/lib/constructionPreferences');
const base={woodRoofEnabled:true,woodWidthFt:16,woodDepthFt:12,woodClearHeightFt:10,woodPitch:4,woodRakeFt:0,woodPostBays:2,woodRoofMount:'freestanding',woodRoofCover:'metal',woodCeiling:'tongue-groove',woodPostWrap:'cedar',woodBeamWrap:'pvc',woodGutter:true,woodGutterDiaIn:6,woodFans:0,woodLights:0,woodOutlets:0};
let solidCount=0;const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const bounds=p=>({lo:[0,1,2].map(i=>Math.min(...p.vertices.map(v=>v[i]))),hi:[0,1,2].map(i=>Math.max(...p.vertices.map(v=>v[i])))});
for(const shape of ['lean-to','gable'])for(const pitch of [1,4,8])for(const plane of ['flat','sloped']){
 const m=planWoodRoof({...base,woodRoofShape:shape,woodPitch:pitch,woodCeilingPlane:plane});
 const panels=m.parts.filter(p=>p.kind==='ceiling'); assert.ok(panels.length>0,shape+' '+plane+' '+m.issues.join(';'));
 const axis=shape==='gable'?0:2;
 for(const p of panels){solidCount++;assert.ok(p.vertices.flat().every(Number.isFinite));const vertices=p.vertices.map(v=>new THREE.Vector3(...v));const triangles=woodPartTriangles(p),edges=new Map();let volume=0;
  for(const [a,b,c] of triangles){volume+=vertices[a].dot(new THREE.Vector3().crossVectors(vertices[b],vertices[c]))/6;for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=[x,y].sort((a,b)=>a-b).join(',');edges.set(k,(edges.get(k)||0)+1);}}
  assert.ok(volume>1e-9,p.id+' invalid volume');assert.ok([...edges.values()].every(n=>n===2),p.id+' open mesh');const b=bounds(p);
  if(plane==='sloped'){const top=p.vertices.length===12?[0,1,6,7].map(i=>p.vertices[i]):p.vertices.slice(p.vertices.length/2);const l=top.reduce((a,b)=>a[axis]<b[axis]?a:b),r=top.reduce((a,b)=>a[axis]>b[axis]?a:b);if(Math.abs(l[axis]-r[axis])>1e-7)near(Math.abs((r[1]-l[1])/(r[axis]-l[axis])),pitch/12);}
  else {
   near(b.hi[1]-b.lo[1],.75/12);
   const finishedLowBeam=Math.min(...m.parts.filter(part=>part.kind==='beam-wrap'&&part.description.endsWith('beam underside')).map(part=>bounds(part).lo[1]));
   near(b.lo[1],finishedLowBeam);
  }
 }
 if(plane==='sloped')assert.ok(m.issues.some(i=>i.includes('Sloped attachment/backing')));
}
const k=woodKStyleProfile(6,.032);near(k.widthFt,.5);near(k.backHeightFt,5/12);near(k.bottomWidthFt,3.85/12);assert.ok(k.section.flat().every(Number.isFinite));
const legacy=planWoodRoof({...base,woodCeilingPlane:'flat',woodCeilingDropIn:2,woodBeamWrap:'none'});
const beamBottom=Math.min(...legacy.parts.filter(p=>p.kind==='beam').map(p=>bounds(p).lo[1]));
near(bounds(legacy.parts.find(p=>p.kind==='ceiling')).lo[1],beamBottom-2/12);
for(const direction of ['up-slope','cross-slope'])for(const thickness of [.5,.75]){
 const model=planWoodRoof({...base,woodRoofShape:'lean-to',woodRafterSize:'2x6',woodBeamSize:'2x12',woodCeilingPlane:'sloped',woodCeilingDirection:direction,woodCeilingThicknessIn:thickness});
 const [a,,,b]=model.faces[0].corners;
 const slope=(b[1]-a[1])/(b[2]-a[2]),factor=Math.hypot(1,slope);
 const boards=model.parts.filter(part=>part.kind==='ceiling');
 assert.ok(boards.length);
 for(const board of boards){
  assert.equal(board.vertices.length,12);
  const top=[0,1,6,7].map(i=>board.vertices[i]),bottom=[3,4,9,10].map(i=>board.vertices[i]),shoulders=[2,5,8,11].map(i=>board.vertices[i]);
  const box=bounds(board);
  const face=direction==='up-slope'?box.hi[0]-box.lo[0]:(box.hi[2]-box.lo[2])*factor;
  assert.ok(face>0&&face<=5.5/12+1e-7);
  for(const vertex of top)near(vertex[1],a[1]+(vertex[2]-a[2])*slope-5.5/12*factor);
  for(const vertex of bottom)near(vertex[1],a[1]+(vertex[2]-a[2])*slope-(5.5+thickness)/12*factor);
  for(const vertex of shoulders)near(vertex[1],a[1]+(vertex[2]-a[2])*slope-(5.5+thickness)/12*factor+.0625/12);
 }
}
for(const shape of ['gable','lean-to'])for(const plane of ['sloped','flat'])for(const direction of ['up-slope','cross-slope']){
 const model=planWoodRoof({...base,woodRoofShape:shape,woodCeilingPlane:plane,woodCeilingDirection:direction});
 const boards=model.parts.filter(part=>part.kind==='ceiling');
 const slopeAxis=shape==='gable'?0:2;
 const widthAxis=direction==='cross-slope'?slopeAxis:2-slopeAxis;
 const [batch,...other]=woodSolidBatches(boards);
 assert.equal(other.length,0);assert.ok(batch.boardFace&&batch.grain);
 const {position:vertices,uv,color}=batch.geometry.attributes;
 assert.equal(color.count,vertices.count);
 assert.ok(new Set(color.array).size>1,'neighboring boards should show natural tone variation');
 let index=0;
 for(const board of boards){
  const {lo,hi}=bounds(board);
  for(const i of woodPartTriangles(board).flat()){
   const point=board.vertices[i];
   near(vertices.getX(index),point[0],1e-5);
   near(vertices.getY(index),point[1],1e-5);
   near(vertices.getZ(index),point[2],1e-5);
   near(uv.getY(index),(point[widthAxis]-lo[widthAxis])/(hi[widthAxis]-lo[widthAxis]),1e-6);
   index++;
  }
 }
 assert.equal(index,vertices.count);
 batch.geometry.dispose();
}
const ceilingGrain=woodGrainTexture(true),{data,width,height}=ceilingGrain.image;
const mean=y=>data.subarray(y*width*4,(y+1)*width*4).filter((_,i)=>i%4===0).reduce((sum,v)=>sum+v,0)/width;
assert.equal(ceilingGrain.wrapT,THREE.ClampToEdgeWrapping);
assert.ok(mean(height/2)-Math.max(mean(0),mean(height-1))>70,'both measured board reveals must remain distinct');
ceilingGrain.dispose();
assert.deepEqual(sanitizeConstructionPreferences({woodStock2x6:'20,8,8,12',woodPostSize:'8x8',approval:'approved',woodBeamPlies:4,footingDepthIn:18}),{woodPostSize:'8x8',footingDepthIn:18,woodStock2x6:'8,12,20'});assert.equal(projectConstructionPreferences().woodCeilingPlane,'sloped');
console.log(`PASS R7: ${solidCount} closed ceiling solids, flat/sloped board-width grain and reveals, two roof families, three pitches, K-style nominal envelope, construction preference validation.`);
