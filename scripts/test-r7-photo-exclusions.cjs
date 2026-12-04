const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {makePhotoExclusion,validatePhotoExclusions,isExcludedPhotoPoint,photoHomography,readFacadeCalibration,rectifiedFallbackUV,rectifyFacade}=load('src/lib/housePhotoFacade');
const {makeConsultationProject}=load('src/lib/consultationProject'),{createEstimateHandoff}=load('src/lib/estimatingBridge');
const wall={edgeIndex:1,lengthFt:20,heightFt:10};const quad=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];const base={version:1,edgeIndex:1,quad,wallLengthFt:20,wallHeightFt:10};
const e=makePhotoExclusion({x:.75,y:.8},{x:.25,y:.5},'Existing deck');assert.deepEqual(e,{kind:'Existing deck',left:.25,right:.75,top:.5,bottom:.8});
assert.equal(isExcludedPhotoPoint({x:.5,y:.6},[e]),true);assert.equal(isExcludedPhotoPoint({x:.5,y:.4},[e]),false);
assert.deepEqual(readFacadeCalibration(JSON.stringify({...base,exclusions:[e]}),wall).exclusions,[e]);assert.ok(readFacadeCalibration(base,wall));assert.equal(readFacadeCalibration({...base,exclusions:[{...e,kind:'Unknown'}]},wall),null);assert.equal(readFacadeCalibration({...base,exclusions:[{...e,left:-.1}]},wall),null);assert.throws(()=>validatePhotoExclusions(Array(25).fill(e)));assert.throws(()=>makePhotoExclusion({x:.4,y:.4},{x:.4,y:.8},'Stairs'));assert.equal(readFacadeCalibration({...base,exclusions:[e]},{...wall,lengthFt:21}),null);
const uv=rectifiedFallbackUV(.53,.6,20,10,4,4);assert.ok(uv.x>=0&&uv.x<1&&uv.y>0&&uv.y<=1);assert.ok(Math.abs(uv.x-.65)<1e-10);
// A minimal pixel-buffer test double for the browser Canvas API.  No WebGL is claimed.
function canvas(w=0,h=0){let pixels;return {width:w,height:h,getContext(){const self=this;return {drawImage(img){pixels=new Uint8ClampedArray(self.width*self.height*4);for(let i=0;i<pixels.length;i+=4)pixels.set(img.color,i);},getImageData(){return {data:pixels??new Uint8ClampedArray(self.width*self.height*4)};},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},putImageData(data){pixels=data.data;}};}};}
const old=global.document;global.document={createElement:()=>canvas()};try{const src={naturalWidth:2,naturalHeight:2,color:[7,11,13,255]},tile=canvas(2,2);tile.getContext('2d').drawImage({color:[180,185,190,255]});const result=rectifyFacade(src,{...base,exclusions:[e]},{canvas:tile,widthFt:4,heightFt:4});const data=result.getContext('2d').getImageData().data;const px=(u,v)=>Array.from(data.subarray((Math.round(v*(result.height-1))*result.width+Math.round(u*(result.width-1)))*4,(Math.round(v*(result.height-1))*result.width+Math.round(u*(result.width-1)))*4+4));assert.deepEqual(px(.5,.65),[180,185,190,255]);assert.deepEqual(px(.5,.2),src.color);assert.throws(()=>rectifyFacade(src,{...base,exclusions:[e]}));const restored=rectifyFacade(src,base);assert.deepEqual(Array.from(restored.getContext('2d').getImageData().data.slice(0,4)),src.color);assert.deepEqual(src.color,[7,11,13,255]);}finally{global.document=old;}
const p=makeConsultationProject('synthetic-no-order-change'),changed={...p,values:{...p.values,housePhotoFacade:JSON.stringify({...base,exclusions:[e]})}};assert.deepEqual(createEstimateHandoff(p).materials,createEstimateHandoff(changed).materials);console.log('PASS existing-item mask bounds, perspective coordinates, preserved original pixels, fallback fill, restoration, stale calibration rejection and unchanged material order. Browser QA remains required.');
const {readExistingSiteItems,existingDemolitionScope}=load('src/lib/existingSiteItems');const items=[{id:'old-deck',kind:'Existing deck',action:'remove',quantity:192,unit:'sq ft',note:'Measured existing deck'},{id:'plant',kind:'Vegetation',action:'retain',quantity:null,unit:'ea',note:'Protect landscaping'}];assert.equal(readExistingSiteItems(JSON.stringify(items)).length,2);assert.equal(existingDemolitionScope(items).length,1);assert.equal(readExistingSiteItems([{...items[0],quantity:-4}]).length,0);const scoped={...changed,values:{...changed.values,existingSiteItems:JSON.stringify(items)}};const h=createEstimateHandoff(scoped);assert.equal(JSON.parse(h.selections.demolitionScope)[0].quantity,192);assert.equal(h.selections.housePhotoFacade,undefined);assert.deepEqual(h.materials,createEstimateHandoff(p).materials);const pending={...p,values:{...p.values,existingSiteItems:JSON.stringify([{...items[0],quantity:null}])}};assert.ok(createEstimateHandoff(pending).blockers.some(b=>b.includes('demolition scope')));console.log('PASS retained/demolished scope separation, explicit measurements, privacy-safe handoff and unchanged new construction BOM.');
const photoHouse=load('src/lib/photoHouseModel');
const {outlineExclusion}=load('src/lib/housePhotoFacade');
const image={width:240,height:180,data:new Uint8ClampedArray(240*180*4)};
for(let y=0;y<180;y++)for(let x=0;x<240;x++){
 let color=[90,150,200];
 if(x>=20&&x<=220&&y>=12+Math.abs(x-120)*.4&&y<53)color=[55,50,46];
 if(x>=20&&x<=220&&y>=53&&y<=155)color=[220,210,180];
 if(x>55&&x<88&&y>70&&y<120)color=[35,40,45];
 image.data.set([...color,255],4*(y*240+x));
}
const generated=photoHouse.photoHouseFromPixels(image,0,20);
assert.ok(generated);assert.equal(generated.roof,'gable-end');assert.ok(generated.rise>3);assert.ok(generated.openings.length);
assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(generated)),generated);
const roofFixture=(hip,metal,stone)=>{
 const width=360,height=240,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let rgb=[205,215,228];
  const roofTop=hip==='one-end'?130-45*Math.min(1,Math.max(0,(330-x)/90)):
   hip?130-45*Math.min(1,Math.max(0,(x-30)/90),Math.max(0,(330-x)/90)):85;
  if(x>=30&&x<=330&&y>=roofTop&&y<130)rgb=metal?(x%14<2?[100,111,128]:[70,80,95]):[135,135,135];
  if(x>=30&&x<=330&&y>=130&&y<200)rgb=metal?[215,220,225]:[160,160,160];
  if(stone&&x>=30&&x<=330&&y>=200&&y<222)rgb=[125+x%17,106+x%13,80+x%11];
  if(metal&&x>=170&&x<195&&y>=145&&y<193)rgb=[65,70,74];
  data.set([...rgb,255],(y*width+x)*4);
 }
 const corners=[{x:30/width,y:130/height},{x:330/width,y:130/height},
  {x:330/width,y:200/height},{x:30/width,y:200/height}];
 return photoHouse.photoHouseFromPixels({width,height,data},0,20,corners);
};
const metalHip=roofFixture(true,true,true),partialHip=roofFixture('one-end',true,true),
 metalGable=roofFixture(false,true,true),shingleGable=roofFixture(false,false,false);
assert.equal(metalHip.roof,'hip');assert.equal(metalHip.roofMaterial,'metal');assert.equal(metalHip.stonePlinthFt,1.5);
assert.equal(partialHip.roof,'hip','A visible hip end may suffice when a connected roof obscures the other');
assert.equal(metalGable.roof,'ridge-parallel','Standing-seam material alone does not create a hip');
assert.equal(shingleGable.roof,'ridge-parallel');assert.equal(shingleGable.roofMaterial,'shingle');assert.equal(shingleGable.stonePlinthFt,0);
console.log('PASS continuous roof silhouette, standing-seam cue and warm stone band produce conservative editable photo defaults.');
const part=photoHouse.splitHouseSection(generated,.60);part.sections[1].keep=false;
assert.deepEqual(photoHouse.retainedSections(part),[{from:0,to:.6}]);
const triangle=outlineExclusion([{x:.2,y:.2},{x:.7,y:.2},{x:.2,y:.7}],'Vegetation');
assert.ok(isExcludedPhotoPoint({x:.25,y:.25},[triangle]));assert.ok(!isExcludedPhotoPoint({x:.65,y:.65},[triangle]));
const acForeground=outlineExclusion([{x:.73,y:.58},{x:.92,y:.58},{x:.92,y:.87},{x:.73,y:.87}],'AC unit');
const foregroundHouse={...generated,foregroundObjects:[acForeground]};
assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(foregroundHouse)),foregroundHouse);
assert.equal(photoHouse.readPhotoHouse({...generated,foregroundObjects:[{...acForeground,kind:'Protected area'}]}),null);
assert.equal(photoHouse.readPhotoHouse({...generated,foregroundObjects:Array(13).fill(acForeground)}),null);
const foregroundMask=load('src/lib/housePhotoFacade').photoRemovalMask(100,100,[acForeground]);
assert.equal(foregroundMask[70*100+80],1);assert.equal(foregroundMask[20*100+80],0);
const cut=photoHouse.openingMask(generated,generated.openings[0].box);
assert.equal(photoHouse.retainedOpenings({...generated,exclusions:[cut]}).length,generated.openings.length-1);
assert.throws(()=>photoHouse.splitHouseSection(part,.601));
const {buildDeckModel:makeModel}=load('src/lib/deckModel');const placed=photoHouse.housePlacement(part,makeModel(p.values));assert.equal(placed.footprints.length,1);
const footprint=placed.footprints[0];assert.ok(Math.abs(Math.hypot(footprint[0].x-footprint[1].x,footprint[0].y-footprint[1].y)-12)<.001);
const photoValues={...p.values,housePhotoModel:JSON.stringify(part)};
const priced=createEstimateHandoff({...p,values:photoValues});assert.deepEqual(priced.materials,createEstimateHandoff(p).materials);assert.equal(priced.selections.housePhotoModel,undefined);
assert.equal(photoHouse.readPhotoHouse({...part,sections:[{end:.4,keep:true}]}),null);
console.log('PASS photo-derived gable, facade openings, exterior footprint, selective geometry removal, polygon masks, private handoff and unchanged material quantities.');

const {houseMeshes,roofTrimSegments,gutterSegments,downspoutSegments}=load('src/components/visual3d/PhotoHouse3D');
const front=[{x:.25,y:.2},{x:.75,y:.2},{x:.75,y:.8},{x:.25,y:.8}];
const model={...generated,quad:front,sections:[{end:.5,keep:true},{end:1,keep:true}]};
{
 const inset={...model,roof:'hip',roofMaterial:'metal',rise:3,openings:[],gutters:true,downspouts:[.2,.8],eaveOverhangFt:1.2,trimColor:'#e6e4de',sections:[{end:.5,keep:true},{end:1,keep:true,frontOffsetFt:3.5,depthFt:18}]};
 assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(inset)),inset);
 const placed=photoHouse.housePlacement(inset,makeModel(p.values));
 assert.ok(Math.hypot(placed.footprints[1][0].x-placed.point(.5,3.5).x,placed.footprints[1][0].y-placed.point(.5,3.5).y)<1e-8);
 assert.ok(Math.hypot(placed.footprints[1][2].x-placed.point(1,21.5).x,placed.footprints[1][2].y-placed.point(1,21.5).y)<1e-8);
 const selected={...inset,attachmentStation:.75},aligned=photoHouse.housePlacement(selected,makeModel(p.values)),deckEdge=makeModel(p.values).edgeSegments.find(e=>e.index===inset.edge);
 const contact=aligned.point(.75,3.5);
 assert.ok(Math.hypot(contact.x-(deckEdge.start.x+deckEdge.end.x)/2,contact.y-(deckEdge.start.y+deckEdge.end.y)/2)<1e-8,
  'The selected recessed facade, not its hidden reference plane, must touch the deck attachment edge');
 assert.equal(photoHouse.retainedOpenings({...inset,openings:[{kind:'window',keep:true,box:{left:.45,right:.55,top:.2,bottom:.6}}]}).length,0,
  'An opening cannot cross two facade planes with different setbacks');
 for(const sign of [-1,1]){
  const mesh=houseMeshes(inset,sign),fronts=mesh.front.getAttribute('position'),roofs=mesh.roof.getAttribute('position');
  for(let i=0;i<fronts.count;i++){
   const x=fronts.getX(i),z=fronts.getZ(i)*sign;
   assert.ok(Math.abs(z)<1e-5||Math.abs(z-3.5)<1e-5);
   if(x<inset.width*.5-1e-5)assert.ok(Math.abs(z)<1e-5);
   if(x>inset.width*.5+1e-5)assert.ok(Math.abs(z-3.5)<1e-5);
  }
  const leftRoof=[],rightRoof=[];
  for(let i=0;i<roofs.count;i++)(roofs.getX(i)<inset.width*.5-1e-5?leftRoof:rightRoof).push(roofs.getZ(i)*sign);
  assert.ok(Math.min(...leftRoof)<-1&&Math.max(...leftRoof)>inset.depth+1,
   'Overhead roof covers the original front-to-back section');
  assert.ok(Math.min(...rightRoof)<3.5&&Math.max(...rightRoof)>21.5,
   'Overhead roof covers the recessed front and measured rear of the second section');
  const sideWalls=mesh.walls.getAttribute('position'),rightEnd=[];
  for(let i=0;i<sideWalls.count;i++)if(Math.abs(sideWalls.getX(i)-inset.width)<1e-5)rightEnd.push(sideWalls.getZ(i)*sign);
  assert.ok(rightEnd.some(z=>Math.abs(z-3.5)<1e-5)&&rightEnd.some(z=>Math.abs(z-21.5)<1e-5),
   'Right elevation spans the recessed front to the measured back wall');
  assert.ok(mesh.soffit.getAttribute('position').count>=12,'Real soffits must span both retained eaves');
  const gutters=gutterSegments(inset,sign),pipes=downspoutSegments(inset,sign);
  assert.equal(gutters.length,2);assert.equal(pipes.length,4);
  assert.ok(Math.abs(gutters[1][0][2]-sign*(3.5-1.2))<1e-6);
  assert.ok(pipes.every(([a,b])=>a.every(Number.isFinite)&&b.every(Number.isFinite)));
  assert.ok(roofTrimSegments(inset,sign).some(([a])=>a[2]*sign>20));
  Object.values(mesh).forEach(geometry=>geometry.dispose());
 }
 assert.equal(gutterSegments({...inset,roof:'gable-end'},-1).length,0,'A front gable rake is not a gutter eave');
 for(const invalid of [{sections:[{end:1,keep:true,frontOffsetFt:-1}]},{sections:[{end:1,keep:true,frontOffsetFt:41}]},{downspouts:[-0.1]},{eaveOverhangFt:5},{trimColor:'white'}])
  assert.equal(photoHouse.readPhotoHouse({...inset,...invalid}),null);
 console.log('PASS measured inset sections change 3D shell, soffit, drainage, plan footprint and opening eligibility on both house orientations.');
}
for(const end of ['left','right']){
 const farX=end==='left'?.08:.92;
 const side={end,farEave:{x:farX,y:.28},farBase:{x:farX,y:.73}};
 const calibrated=photoHouse.setMeasuredSide(model,side,19);
 assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(calibrated)),calibrated);
 const visible=photoHouse.visibleSide(calibrated),project=photoHomography(visible.quad);
 const nearU=end==='left'?1:0,nearPoint=project(nearU,0),farPoint=project(1-nearU,1);
 assert.ok(Math.abs(nearPoint.x-front[nearU?0:1].x)<1e-9);
 assert.ok(Math.abs(farPoint.x-side.farBase.x)<1e-9&&Math.abs(farPoint.y-side.farBase.y)<1e-9);
 for(const sign of [-1,1])for(const roof of ['flat','gable-end','ridge-parallel','hip']){
  const geometry=houseMeshes({...calibrated,roof},sign);
  const verts=geometry.side.getAttribute('position'),uv=geometry.side.getAttribute('uv');
  assert.equal(verts.count,6);
  for(let i=0;i<verts.count;i++){
   assert.equal(verts.getX(i),end==='left'?0:model.width);
   assert.ok(verts.getZ(i)===0||verts.getZ(i)===19*sign);
   assert.equal(uv.getX(i),verts.getZ(i)===0?nearU:1-nearU);
   assert.equal(uv.getY(i),verts.getY(i)===0?0:1);
  }
  Object.values(geometry).forEach(mesh=>mesh.dispose());
 }
 const omitted={...calibrated,sections:calibrated.sections.map((s,i)=>({...s,keep:i!==(end==='left'?0:1)}))};
 assert.equal(photoHouse.visibleSide(omitted),null);
 assert.throws(()=>photoHouse.setMeasuredSide(omitted,side,19));
 assert.throws(()=>photoHouse.setMeasuredSide(model,side,0));
 assert.equal(photoHouse.readPhotoHouse({...model,sidePhoto:{...side,farBase:side.farEave}}),null);
 const estimate=createEstimateHandoff({...p,values:{...p.values,housePhotoModel:JSON.stringify(calibrated)}});
 assert.equal(estimate.selections.housePhotoModel,undefined);
 assert.deepEqual(estimate.materials,createEstimateHandoff(p).materials);
}
console.log('PASS oblique side-wall calibration, measured exterior mesh, UV orientation on both ends, four roof profiles, both drawing windings, save/reopen, hidden sections and estimate privacy.');

for(const sign of [-1,1])for(const roof of ['flat','gable-end','ridge-parallel','hip']){
 const h={...model,roof,sidingStyle:'brick',roofColor:'#47484a',rise:3,depth:12};
 assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(h)),h);
 const geo=houseMeshes(h,sign),roofPosition=geo.roof.getAttribute('position'),roofUV=geo.roof.getAttribute('uv');
 const wallPosition=geo.walls.getAttribute('position'),wallUV=geo.walls.getAttribute('uv');
 assert.equal(roofPosition.count,roofUV.count,'every roof vertex has a material coordinate');
 assert.equal(wallPosition.count,wallUV.count,'every unseen wall vertex has a material coordinate');
 assert.ok(roofPosition.count>=6&&wallPosition.count>=6);
 const z=Array.from({length:roofPosition.count},(_,i)=>roofPosition.getZ(i)*sign);
 assert.ok(Math.min(...z)<-.1&&Math.max(...z)>h.depth+.1,'roof overhang extends in front and back of the measured walls');
 assert.ok(Array.from({length:roofUV.count},(_,i)=>roofUV.getX(i)).some(u=>Math.abs(u)>.2),'roof texture spans the real roof width');
 if(roof==='ridge-parallel'||roof==='hip')assert.equal(geo.upper.getAttribute('position').count,0,
  'A roof slope must not project sky and trees from above the calibrated facade');
 const fascia=roofTrimSegments(h,sign);assert.ok(fascia.length>=4);
 assert.ok(fascia.every(([a,b])=>a.every(Number.isFinite)&&b.every(Number.isFinite)));
 Object.values(geo).forEach(mesh=>mesh.dispose());
}
assert.equal(photoHouse.readPhotoHouse({...model,roofColor:'bad'}),null);
assert.equal(photoHouse.readPhotoHouse({...model,sidingStyle:'unknown'}),null);
const {metalSeamSegments}=load('src/components/visual3d/PhotoHouse3D');
for(const sign of [-1,1]){
 const h={...model,roof:'hip',roofMaterial:'metal',stonePlinthFt:1.5,entrySteps:3,depth:28,rise:5};
 assert.deepEqual(photoHouse.readPhotoHouse(JSON.stringify(h)),h);
 const geo=houseMeshes(h,sign),stone=geo.stone.getAttribute('position'),roof=geo.roof.getAttribute('position');
 assert.ok(stone.count>0,'A measured stone base needs its own mesh');
 assert.equal(stone.count,geo.stone.getAttribute('uv').count);
 assert.ok(roof.count>=18,'A hip roof needs front, rear, and two end planes');
 assert.equal(geo.upper.getAttribute('position').count,0);
 const roofUv=geo.roof.getAttribute('uv');
 for(let i=12;i<18;i++)assert.ok(Math.abs(roofUv.getX(i)-roof.getZ(i)/4)<1e-5,
  'Hip end metal texture runs across the end eave, so panel lines climb its slope');
 const stoneUv=geo.stone.getAttribute('uv');
 assert.ok(Array.from({length:stoneUv.count},(_,i)=>stoneUv.getY(i)).some(v=>Math.abs(v-1)<1e-6),
  'Stone veneer uses one vertical course over its modeled height');
 assert.ok(metalSeamSegments(h,sign).length>10,'Metal roof ribs follow the actual slopes');
 for(const [a,b] of metalSeamSegments(h,sign))assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite));
 assert.ok(metalSeamSegments(h,sign).some(([a,b])=>Math.abs(a[0]-b[0])>.2&&Math.abs(a[2]-b[2])<1e-6),
  'Hip end receives standing seams perpendicular to its eave');
 Object.values(geo).forEach(mesh=>mesh.dispose());
}
assert.equal(photoHouse.readPhotoHouse({...model,roofMaterial:'unknown'}),null);
assert.equal(photoHouse.readPhotoHouse({...model,stonePlinthFt:5}),null);
assert.equal(photoHouse.readPhotoHouse({...model,entrySteps:7}),null);
console.log('PASS textured roof and unseen walls have finite UVs, hip and metal slope geometry, stone base, no sky-photo roof slab, both windings, and saved material validation.');

const {houseDepthSurface,PHOTO_CAMERA_DISTANCE}=load('src/lib/houseDepthSurface');
const depthField={width:5,height:3,aspect:1.8,digest:'a'.repeat(64),depth:new Uint8Array([0,10,15,210,214,5,12,25,209,220,9,18,28,202,219])};
for(const viewAspect of [.65,1,2.5]){
 const mesh=houseDepthSurface(depthField,viewAspect),positions=mesh.getAttribute('position'),uv=mesh.getAttribute('uv');
 const at=i=>{const scale=PHOTO_CAMERA_DISTANCE/(PHOTO_CAMERA_DISTANCE-positions.getZ(i));return [positions.getX(i)*scale,positions.getY(i)*scale];};
 const [left,top]=at(0),[right,bottom]=at(14);
 assert.ok(left<0&&top>0&&right>0&&bottom<0);
 assert.ok(Math.abs((right-left)/(top-bottom)-depthField.aspect)<1e-6);
 for(let i=0;i<15;i++){
  const [x,y]=at(i);
  assert.ok(Math.abs((x-left)/(right-left)-uv.getX(i))<1e-6);
  assert.ok(Math.abs((y-bottom)/(top-bottom)-uv.getY(i))<1e-6);
 }
 const indices=mesh.index.array;assert.ok(indices.length>0&&indices.length<48);
 for(let i=0;i<indices.length;i+=3){
  const depths=[...indices.slice(i,i+3)].map(v=>depthField.depth[v]);
  assert.ok(Math.max(...depths)-Math.min(...depths)<=42,'Triangles stop at the foreground silhouette');
 }
 mesh.dispose();
}
assert.throws(()=>houseDepthSurface({...depthField,depth:new Uint8Array(3)},1));
console.log('PASS projected photo-depth surface preserves source framing, aspect, orientation and UVs in three viewport shapes and removes triangles across occlusion edges.');

const {facadeRelief}=load('src/lib/houseFacadeRelief');
const calibratedHouse=photoHouse.setMeasuredSide({...model,photoDigest:depthField.digest,roof:'flat',
 openings:[{kind:'window',keep:true,box:{left:.15,right:.25,top:.25,bottom:.5}}],
 exclusions:[{kind:'Vegetation',left:.51,right:.57,top:.44,bottom:.52}]},
 {end:'right',farEave:{x:.95,y:.3},farBase:{x:.94,y:.74}},18);
const width=96,height=80,field={width,height,aspect:1.2,digest:depthField.digest,
 depth:Uint8Array.from({length:width*height},(_,i)=>{
  const x=(i%width)/(width-1),y=Math.floor(i/width)/(height-1),mound=(cx,cy)=>Math.exp(-((x-cx)**2+(y-cy)**2)/.003);
  return Math.round(65+27*x+15*y+53*mound(.41,.56)+52*mound(.85,.53));
 })};
const onlySlope={...field,depth:Uint8Array.from({length:width*height},(_,i)=>Math.round(50+70*(i%width)/(width-1)+30*Math.floor(i/width)/(height-1)))};
assert.ok(Math.abs(facadeRelief(calibratedHouse,onlySlope,'front')(.32,.63))<.025,'oblique planar inverse-depth trend stays flat');
for(const sign of [-1,1]){
 const relief=houseMeshes(calibratedHouse,sign,field),plain=houseMeshes(calibratedHouse,sign);
 const stale=houseMeshes(calibratedHouse,sign,{...field,digest:'b'.repeat(64)});
 const pos=relief.front.getAttribute('position'),sidePos=relief.side.getAttribute('position'),suv=relief.side.getAttribute('uv'),uv=relief.front.getAttribute('uv');
 assert.deepEqual(stale.front.attributes.position.array,plain.front.attributes.position.array);
 assert.deepEqual(relief.roof.attributes.position.array,plain.roof.attributes.position.array);
 assert.deepEqual(relief.walls.attributes.position.array,plain.walls.attributes.position.array);
 assert.ok(pos.count>10000&&sidePos.count>10000);
 let maxFront=0,maxSide=0,masked=0,edges=0;
 const project=photoHomography(calibratedHouse.quad),b=calibratedHouse.openings[0].box;
 for(let i=0;i<pos.count;i++){
  const u=uv.getX(i),v=1-uv.getY(i),z=pos.getZ(i);
  assert.ok(Number.isFinite(z)&&Math.abs(z)<=1.251);
  if(Math.min(u,1-u,v,1-v,Math.abs(u-.5))<1e-7){assert.ok(Math.abs(z)<1e-5);edges++;}
  if(isExcludedPhotoPoint(project(u,v),calibratedHouse.exclusions)){assert.ok(Math.abs(z)<1e-5);masked++;}
  assert.ok(!(u>b.left+1e-6&&u<b.right-1e-6&&v>b.top+1e-6&&v<b.bottom-1e-6),'no wall faces in window aperture');
  maxFront=Math.max(maxFront,-sign*z);
 }
 for(let i=0;i<sidePos.count;i++){
  const u=suv.getX(i),v=1-suv.getY(i),x=sidePos.getX(i)-calibratedHouse.width;
  assert.ok(Math.abs(sidePos.getZ(i)-u*18*sign)<2e-6,'right traced side keeps photo orientation');
  if(Math.min(u,1-u,v,1-v)<1e-7)assert.ok(Math.abs(x)<1e-5);
  maxSide=Math.max(maxSide,x);
 }
 assert.ok(maxFront>.35&&maxSide>.35&&masked>0&&edges>0);
 for(const geometries of [relief,plain,stale])Object.values(geometries).forEach(g=>g.dispose());
}
console.log('PASS calibrated private depth deplanes perspective and displaces measured front and side facades. Digest mismatch stays flat; section ends, opening jambs, masks, roof, back walls, and drawing coordinates stay fixed.');

const {scalePhotoDraft}=load('src/lib/housePhotoScale');
const {visibleEntrySteps}=load('src/lib/housePhotoScale');
{
 const width=240,height=180,door={left:.45,right:.55,top:.2,bottom:.8};
 const q=[{x:.1,y:.2},{x:.9,y:.2},{x:.9,y:.7},{x:.1,y:.7}];
 const entry={...generated,quad:q};
 const scene=(steps)=>{const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   let color=[74,119,63];
   if(y<113)color=[214,217,211];
   if(x>=90&&x<=150&&y>=113&&y<=171&&steps)color=[188,187,181];
   if(x>=90&&x<=150&&steps&&[134,145,158].some(edge=>y>=edge&&y<edge+3))color=[126,125,120];
   data.set([...color,255],4*(y*width+x));
  }
  return {width,height,data};
 };
 assert.equal(visibleEntrySteps(scene(true),entry,door),3,'Visible neutral landing and tread edges propose three steps');
 assert.equal(visibleEntrySteps(scene(false),entry,door),0,'Grass below a door does not invent entry steps');
}
function cueImage(draw){
 const width=360,height=192,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...draw(x,y),255],4*(y*width+x));
 return {width,height,data};
}
const raw={...generated,quad,width:20,height:10.7,rise:2,openings:[],edge:0,photoAspect:360/192};
const brick=cueImage((x,y)=>y%5===0||(x+Math.floor(y/5)%2*8)%15===0?[202,188,170]:[128,76,60]);
const scaleBrick=scalePhotoDraft(brick,raw);assert.equal(scaleBrick.scaleSource,'brick');assert.ok(Math.abs(scaleBrick.height-192/5*(8/3)/12)<.4);
const siding=cueImage((x,y)=>y%5===0?[202,188,170]:[128,76,60]);assert.equal(scalePhotoDraft(siding,raw).scaleSource,'drawing');
const glass=cueImage((x,y)=>x>160&&x<212&&y>55&&y<172||x>27&&x<85&&y>56&&y<124||x>276&&x<334&&y>56&&y<124?[30,47,57]:[205,198,185]);
const doorScale=scalePhotoDraft(glass,raw);assert.equal(doorScale.scaleSource,'door');assert.ok(doorScale.attachmentStation>.4&&doorScale.attachmentStation<.65);
const twins=cueImage((x,y)=>(x>39&&x<98||x>231&&x<290)&&y>51&&y<116?[35,45,57]:[198,200,190]);
assert.equal(scalePhotoDraft(twins,raw).scaleSource,'windows');
const {repairPhotoPixels}=load('src/lib/housePhotoFacade');
const removal=makePhotoExclusion({x:.22,y:.22},{x:.78,y:.82},'Patio cover'),protect=outlineExclusion([{x:.34,y:.6},{x:.67,y:.6},{x:.67,y:.91},{x:.34,y:.91}],'Protected area');
const painted=cueImage((x,y)=>[x%256,y%256,(x+y)%255]),original=painted.data.slice();
const cleaned=repairPhotoPixels(original,painted.width,painted.height,[removal,protect]);
let replaced=0,held=0;
for(let y=0;y<painted.height;y++)for(let x=0;x<painted.width;x++){
 const pos={x:x/(painted.width-1),y:y/(painted.height-1)},i=(y*painted.width+x)*4;
 if(isExcludedPhotoPoint(pos,[removal,protect])){
  if(cleaned[i]!==original[i])replaced++;
 }else{assert.deepEqual(cleaned.slice(i,i+4),original.slice(i,i+4));held++;}
}
assert.ok(replaced>500&&held>40000);assert.deepEqual(painted.data,original);
const {matchedPhotoCamera}=load('src/lib/housePhotoCamera'),{Vector3,Matrix4}=require('three');
const scene=makeModel(p.values),edge=scene.edgeSegments[0];
for(const viewAspect of [.65,1,2.3]){
 const home={...raw,quad:front,attachmentStation:.32,edge:edge.index};
 const center=[8,-6],pose=matchedPhotoCamera(home,scene,center,viewAspect),placement=photoHouse.housePlacement(home,scene);
 const anchor=placement.point(.32,0);assert.ok(Math.abs(anchor.x-(edge.start.x+edge.end.x)/2)<1e-9&&Math.abs(anchor.y-(edge.start.y+edge.end.y)/2)<1e-9);
 const camera=new Matrix4().multiplyMatrices(pose.projection,pose.view);
 for(const [i,u,v] of [[0,0,0],[1,1,0],[2,1,1],[3,0,1]]){
  const pt=placement.point(u,0),clip=new Vector3(pt.x-center[0],(1-v)*home.height,pt.y-center[1]).applyMatrix4(camera);
  assert.ok(Math.abs(clip.x-(front[i].x*2-1)*pose.fitX)<1e-6&&Math.abs(clip.y-(1-front[i].y*2)*pose.fitY)<1e-6);
 }
}
console.log('PASS modular brick with alternating head joints, door and matching-window estimates, siding ambiguity, protected source pixels, localized object repair, door-centered deck placement and source-camera corner registration.');

// The model can fill only the explicitly excluded pixels. Test aspect-preserving coordinate
// mapping, protected overlap, alpha and all untouched RGB bytes with a known synthetic prediction.
{
 const {prepareHouseRepair,compositeHouseRepair,REPAIR_SIZE}=load('src/lib/houseRepairPixels');
 const source=Uint8ClampedArray.from({length:97*61*4},(_,i)=>(i*47+31)%255);
 const removed={kind:'Patio cover',left:.1,top:.1,right:.85,bottom:.87};
 const keep={kind:'Protected area',left:.4,top:.33,right:.6,bottom:.7};
 const plan=prepareHouseRepair(source,97,61,[removed,keep]);assert.ok(plan);
 const prediction=new Float32Array(REPAIR_SIZE*REPAIR_SIZE*3).fill(.4);
 const edited=compositeHouseRepair(source,97,plan,prediction);
 let retained=0,changed=0;
 for(let i=0;i<97*61;i++){
  assert.equal(source[i*4+3],edited[i*4+3]);
  if(!plan.selected[i]){for(let c=0;c<3;c++)assert.equal(edited[i*4+c],source[i*4+c]);retained++;}
  else{for(let c=0;c<3;c++)assert.equal(edited[i*4+c],102);changed++;}
 }
 assert.ok(retained>100&&changed>100);assert.equal(plan.selected[30*97+48],0);
 assert.equal(prepareHouseRepair(source,97,61,[keep]),null);
 assert.throws(()=>compositeHouseRepair(source,97,plan,new Float32Array(3)));
 console.log('PASS local inpainting crop and explicit mask compositing preserve the exact source and alpha everywhere outside the selected pixels, including protected overlaps.');
}
