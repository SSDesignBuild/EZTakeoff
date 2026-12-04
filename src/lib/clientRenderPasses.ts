import * as THREE from 'three';
import type {ClientRenderFrame} from './clientRenderManifest';

export interface ClientRenderPassArtifacts {
  constructionMask:Blob;
  constructionDepth:Blob;
  maskFile:string;
  depthFile:string;
  /** RGBADepthPacking stores camera Z in four channels, not measured site depth. */
  depthEncoding:'three-rgba-packed-camera-depth';
}
export type ClientRenderPassCapture=(frame:ClientRenderFrame)=>Promise<ClientRenderPassArtifacts|null>;

/** WebGL readback starts at the bottom-left. The visible PNG export applies a
 * center photo-aspect crop and bottom caption band; aligned passes do both. */
export function alignedRenderPassPixels(raw:Uint8Array,width:number,height:number,
    outputWidth:number,outputHeight:number,footnoteBand:number):Uint8ClampedArray{
  if(![width,height,outputWidth,outputHeight,footnoteBand].every(Number.isInteger)||
    width<1||height<1||outputWidth<1||outputHeight<1||
    outputWidth>width||outputHeight>height||footnoteBand<0||footnoteBand>outputHeight||
    raw.length!==width*height*4)throw Error('Invalid aligned render-pass dimensions.');
  const left=Math.floor((width-outputWidth)/2),top=Math.floor((height-outputHeight)/2);
  const pixels=new Uint8ClampedArray(outputWidth*outputHeight*4);
  for(let y=0;y<outputHeight-footnoteBand;y++){
    const sourceY=height-1-(top+y);
    const sourceStart=4*(sourceY*width+left),targetStart=4*y*outputWidth;
    pixels.set(raw.subarray(sourceStart,sourceStart+outputWidth*4),targetStart);
  }
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  return pixels;
}

const png=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>
  canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Render pass PNG encoding failed.')),'image/png'));
function passCanvas(raw:Uint8Array,frame:ClientRenderFrame){
  const pixels=alignedRenderPassPixels(raw,frame.canvasWidthPx,frame.canvasHeightPx,
    frame.outputWidthPx,frame.outputHeightPx,frame.footnoteBandPx);
  const canvas=document.createElement('canvas');canvas.width=frame.outputWidthPx;canvas.height=frame.outputHeightPx;
  const context=canvas.getContext('2d');if(!context)throw Error('Render pass canvas is unavailable.');
  const image=context.createImageData(canvas.width,canvas.height);image.data.set(pixels);
  context.putImageData(image,0,0);
  return canvas;
}

/** Offscreen construction-only passes use the exact live matched camera.
 * Photo, retained foreground, sky and ground are siblings of content and are
 * hidden for both passes. Normal frame buffers/materials are restored first. */
export async function captureConstructionRenderPasses(gl:THREE.WebGLRenderer,scene:THREE.Scene,
    camera:THREE.Camera,content:THREE.Group,frame:ClientRenderFrame):Promise<ClientRenderPassArtifacts|null>{
  if(!frame.photoMatched||!content.parent||frame.canvasWidthPx!==gl.domElement.width||
    frame.canvasHeightPx!==gl.domElement.height)return null;
  const target=new THREE.WebGLRenderTarget(frame.canvasWidthPx,frame.canvasHeightPx,{
    minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
    format:THREE.RGBAFormat,type:THREE.UnsignedByteType,depthBuffer:true,stencilBuffer:false});
  target.texture.colorSpace=THREE.NoColorSpace;
  const maskMaterial=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,toneMapped:false});
  const depthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  depthMaterial.toneMapped=false;
  const oldTarget=gl.getRenderTarget(),oldBackground=scene.background,oldOverride=scene.overrideMaterial;
  const oldColor=gl.getClearColor(new THREE.Color()).clone(),oldAlpha=gl.getClearAlpha();
  const oldToneMapping=gl.toneMapping,oldAutoClear=gl.autoClear;
  const siblings=scene.children.filter(child=>child!==content).map(child=>({child,visible:child.visible}));
  const draw=(material:THREE.Material)=>{
    scene.overrideMaterial=material;gl.setRenderTarget(target);gl.clear(true,true,true);gl.render(scene,camera);
    const pixels=new Uint8Array(frame.canvasWidthPx*frame.canvasHeightPx*4);
    gl.readRenderTargetPixels(target,0,0,frame.canvasWidthPx,frame.canvasHeightPx,pixels);
    return pixels;
  };
  let mask:Uint8Array,depth:Uint8Array;
  try{
    siblings.forEach(({child})=>{child.visible=false;});
    scene.background=null;gl.setClearColor(0x000000,1);gl.toneMapping=THREE.NoToneMapping;gl.autoClear=true;
    mask=draw(maskMaterial);depth=draw(depthMaterial);
  }finally{
    scene.overrideMaterial=oldOverride;scene.background=oldBackground;
    siblings.forEach(({child,visible})=>{child.visible=visible;});
    gl.setRenderTarget(oldTarget);gl.setClearColor(oldColor,oldAlpha);
    gl.toneMapping=oldToneMapping;gl.autoClear=oldAutoClear;
    target.dispose();maskMaterial.dispose();depthMaterial.dispose();
  }
  const [constructionMask,constructionDepth]=await Promise.all([
    png(passCanvas(mask!,frame)),png(passCanvas(depth!,frame))]);
  const stem=frame.referenceImageFile.replace(/\.png$/i,'');
  return {constructionMask,constructionDepth,maskFile:stem+'-construction-mask.png',
    depthFile:stem+'-construction-depth.png',depthEncoding:'three-rgba-packed-camera-depth'};
}
