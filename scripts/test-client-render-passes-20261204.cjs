const assert=require('node:assert/strict');
const THREE=require('three');
const load=require('./load-project-ts.cjs');
const {captureConstructionRenderPasses}=load('src/lib/clientRenderPasses');

const frame={canvasWidthPx:4,canvasHeightPx:3,outputWidthPx:4,outputHeightPx:3,
 photoMatched:true,referenceImageFile:'EZTakeoff-design-1-day.png',footnoteBandPx:1};
const originalDocument=global.document;
const canvasPixels=[];
global.document={createElement(tag){assert.equal(tag,'canvas');return {
 width:0,height:0,getContext(kind){assert.equal(kind,'2d');return {
  createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),
  putImageData:image=>canvasPixels.push(image.data.slice())};},
 toBlob:callback=>callback(new Blob(['local-pass'],{type:'image/png'}))};}};
function fixture(throwOnDepth=false){
 const scene=new THREE.Scene(),content=new THREE.Group(),photo=new THREE.Mesh(),ground=new THREE.Mesh();
 scene.add(content,photo,ground);scene.background=new THREE.Color('#244466');
 const camera=new THREE.PerspectiveCamera(),oldTarget={id:'onscreen'};
 let target=oldTarget,clearColor=new THREE.Color('#887766'),clearAlpha=.4,draws=0;
 const gl={domElement:{width:4,height:3},toneMapping:THREE.ACESFilmicToneMapping,autoClear:false,
  getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
  getClearColor:color=>color.copy(clearColor),getClearAlpha:()=>clearAlpha,
  setClearColor:(value,alpha)=>{clearColor=new THREE.Color(value);clearAlpha=alpha;},
  clear:()=>{},render:()=>{
   draws++;
   assert.equal(content.visible,true);assert.equal(photo.visible,false);assert.equal(ground.visible,false);
   assert.equal(scene.background,null);assert.ok(scene.overrideMaterial);
   if(throwOnDepth&&draws===2)throw Error('GPU readback failed');
  },readRenderTargetPixels:(_target,_x,_y,_w,_h,pixels)=>pixels.fill(255)};
 return {gl,scene,camera,content,photo,ground,oldTarget,state:()=>({target,clearColor,clearAlpha,draws})};
}
(async()=>{
 try{
  const f=fixture();
  assert.equal(await captureConstructionRenderPasses(f.gl,f.scene,f.camera,f.content,
   {...frame,photoMatched:false}),null);
  assert.equal(f.state().draws,0);
  const passes=await captureConstructionRenderPasses(f.gl,f.scene,f.camera,f.content,frame);
  assert.equal(f.state().draws,2);
  assert.equal(passes.maskFile,'EZTakeoff-design-1-day-construction-mask.png');
  assert.equal(passes.depthFile,'EZTakeoff-design-1-day-construction-depth.png');
  assert.equal(passes.depthEncoding,'three-rgba-packed-camera-depth');
  assert.equal(passes.constructionMask.type,'image/png');
  assert.equal(canvasPixels.length,2);
  assert.deepEqual([...canvasPixels[0].slice(-4)],[0,0,0,255]);
  assert.equal(f.state().target,f.oldTarget);
  assert.equal(f.scene.overrideMaterial,null);
  assert.equal(f.scene.background.getHexString(),'244466');
  assert.equal(f.photo.visible,true);assert.equal(f.ground.visible,true);
  assert.equal(f.state().clearAlpha,.4);
  assert.equal(f.gl.toneMapping,THREE.ACESFilmicToneMapping);
  assert.equal(f.gl.autoClear,false);
  const failure=fixture(true);
  await assert.rejects(captureConstructionRenderPasses(failure.gl,failure.scene,
   failure.camera,failure.content,frame),/GPU readback failed/);
  assert.equal(failure.state().target,failure.oldTarget);
  assert.equal(failure.photo.visible,true);
  assert.equal(failure.scene.overrideMaterial,null);
  console.log('PASS local construction mask/depth capture uses one camera, hides photo and ground, aligns pixels, and restores WebGL state after success or failure');
 }finally{global.document=originalDocument;}
})().catch(error=>{console.error(error);process.exitCode=1;});
