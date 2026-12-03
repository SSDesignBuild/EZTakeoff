const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs'),THREE=require('three');
const {planWoodRoof}=load('src/lib/woodRoofModel');
const {woodPartTriangles}=load('src/lib/woodRoofMesh');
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
  else near(b.hi[1]-b.lo[1],.75/12);
 }
 if(plane==='sloped')assert.ok(m.issues.some(i=>i.includes('Sloped attachment/backing')));
}
const k=woodKStyleProfile(6,.032);near(k.widthFt,.5);near(k.backHeightFt,5/12);near(k.bottomWidthFt,3.85/12);assert.ok(k.section.flat().every(Number.isFinite));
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
assert.deepEqual(sanitizeConstructionPreferences({woodStock2x6:'20,8,8,12',woodPostSize:'8x8',approval:'approved',woodBeamPlies:4,footingDepthIn:18}),{woodPostSize:'8x8',footingDepthIn:18,woodStock2x6:'8,12,20'});assert.equal(projectConstructionPreferences().woodCeilingPlane,'sloped');
console.log(`PASS R7: ${solidCount} closed ceiling solids, two roof families, three pitches, preserved flat option, K-style nominal envelope, construction preference validation.`);
