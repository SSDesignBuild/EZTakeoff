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
const part=photoHouse.splitHouseSection(generated,.60);part.sections[1].keep=false;
assert.deepEqual(photoHouse.retainedSections(part),[{from:0,to:.6}]);
const triangle=outlineExclusion([{x:.2,y:.2},{x:.7,y:.2},{x:.2,y:.7}],'Vegetation');
assert.ok(isExcludedPhotoPoint({x:.25,y:.25},[triangle]));assert.ok(!isExcludedPhotoPoint({x:.65,y:.65},[triangle]));
const cut=photoHouse.openingMask(generated,generated.openings[0].box);
assert.equal(photoHouse.retainedOpenings({...generated,exclusions:[cut]}).length,generated.openings.length-1);
assert.throws(()=>photoHouse.splitHouseSection(part,.601));
const {buildDeckModel:makeModel}=load('src/lib/deckModel');const placed=photoHouse.housePlacement(part,makeModel(p.values));assert.equal(placed.footprints.length,1);
const footprint=placed.footprints[0];assert.ok(Math.abs(Math.hypot(footprint[0].x-footprint[1].x,footprint[0].y-footprint[1].y)-12)<.001);
const photoValues={...p.values,housePhotoModel:JSON.stringify(part)};
const priced=createEstimateHandoff({...p,values:photoValues});assert.deepEqual(priced.materials,createEstimateHandoff(p).materials);assert.equal(priced.selections.housePhotoModel,undefined);
assert.equal(photoHouse.readPhotoHouse({...part,sections:[{end:.4,keep:true}]}),null);
console.log('PASS photo-derived gable, facade openings, exterior footprint, selective geometry removal, polygon masks, private handoff and unchanged material quantities.');
