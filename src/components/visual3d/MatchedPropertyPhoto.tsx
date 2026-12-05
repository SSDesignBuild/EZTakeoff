import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useThree} from '@react-three/fiber';
import {CanvasTexture,SRGBColorSpace,Vector2,type ShaderMaterial} from 'three';
import {matchedPhotoCamera} from '../../lib/housePhotoCamera';
import {openingMask,type PhotoHouse} from '../../lib/photoHouseModel';
import {repairPhotoPixels} from '../../lib/housePhotoFacade';
import {localPhotoDigest} from '../../lib/consultationPhoto';
import type {DeckModel} from '../../lib/deckModel';

const vertex='varying vec2 texUv; uniform vec2 fit; void main(){texUv=uv;gl_Position=vec4(position.xy*fit,0.999999,1.0);}';
const fragment='varying vec2 texUv;uniform sampler2D photo;uniform float darkness;uniform float exposure;void main(){vec4 color=texture2D(photo,texUv);color.rgb*=mix(vec3(1.0),vec3(.58,.69,.88),darkness)*exposure;gl_FragColor=color;\n#include <colorspace_fragment>\n}';
export function MatchedPropertyPhoto({house,url,model,center,repairUrl,darkness=0,exposure=1,onReady}:{repairUrl:string|null;house:PhotoHouse;url:string;model:DeckModel;center:[number,number];darkness?:number;exposure?:number;onReady?:()=>void}){
 const {camera,size,invalidate}=useThree(),[texture,setTexture]=useState<CanvasTexture|null>(null),[foregroundTexture,setForegroundTexture]=useState<CanvasTexture|null>(null);
 const ready=useRef(onReady);ready.current=onReady;
 const shader=useRef<ShaderMaterial>(null),foregroundShader=useRef<ShaderMaterial>(null);
 const needsForeground=!!house.foregroundObjects?.length;
 const mat=useMemo(()=>matchedPhotoCamera(house,model,center,size.width/size.height),[house,model,center[0],center[1],size.width,size.height]);
 const uniforms=useMemo(()=>({fit:{value:new Vector2(mat?.fitX??1,mat?.fitY??1)},photo:{value:texture},darkness:{value:0},exposure:{value:1}}),[mat,texture]);
 const foregroundUniforms=useMemo(()=>({fit:{value:new Vector2(mat?.fitX??1,mat?.fitY??1)},photo:{value:foregroundTexture},darkness:{value:0},exposure:{value:1}}),[mat,foregroundTexture]);
 useLayoutEffect(()=>{
  for(const material of [shader.current,foregroundShader.current])if(material){
   material.uniforms.darkness.value=darkness;
   material.uniforms.exposure.value=exposure;
  }
  invalidate();
 },[darkness,exposure,texture,foregroundTexture,invalidate]);
 useLayoutEffect(()=>{
  if(texture&&(!needsForeground||foregroundTexture)){ready.current?.();invalidate();}
 },[texture,foregroundTexture,needsForeground,invalidate]);
 useLayoutEffect(()=>{
  if(!mat)return;
  const old={matrix:camera.matrix.clone(),world:camera.matrixWorld.clone(),projection:camera.projectionMatrix.clone(),
   update:camera.matrixAutoUpdate,updateWorld:camera.matrixWorldAutoUpdate};
  camera.matrixAutoUpdate=false;camera.matrixWorldAutoUpdate=false;
  camera.matrixWorldInverse.copy(mat.view);camera.matrixWorld.copy(mat.view).invert();camera.matrix.copy(camera.matrixWorld);
  camera.projectionMatrix.copy(mat.projection);camera.projectionMatrixInverse.copy(mat.projection).invert();invalidate();
  return ()=>{camera.matrixAutoUpdate=old.update;camera.matrixWorldAutoUpdate=old.updateWorld;camera.matrix.copy(old.matrix);
   camera.matrixWorld.copy(old.world);camera.matrixWorldInverse.copy(old.world).invert();
   camera.projectionMatrix.copy(old.projection);camera.projectionMatrixInverse.copy(old.projection).invert();invalidate();};
 },[camera,mat,invalidate]);
 useEffect(()=>{
  let active=true,t:CanvasTexture|undefined,foreground:CanvasTexture|undefined;setTexture(null);setForegroundTexture(null);
  const img=new Image();
  img.onload=()=>{
   if(!active)return;
   const c=document.createElement('canvas'),s=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
   c.width=Math.max(2,Math.round(img.naturalWidth*s));c.height=Math.max(2,Math.round(img.naturalHeight*s));
   const ctx=c.getContext('2d');if(!ctx)return;ctx.drawImage(img,0,0,c.width,c.height);
   const masks=[...house.exclusions,...house.openings.filter(o=>!o.keep).map(o=>openingMask(house,o.box))];
   if(!repairUrl&&masks.length){const pixels=ctx.getImageData(0,0,c.width,c.height);pixels.data.set(repairPhotoPixels(pixels.data,c.width,c.height,masks));ctx.putImageData(pixels,0,0);}
   t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;setTexture(t);invalidate();
  };
  const source=new Image();
  source.onload=()=>{
   if(!active)return;
   const c=document.createElement('canvas'),s=Math.min(1,2048/Math.max(source.naturalWidth,source.naturalHeight));
   c.width=Math.max(2,Math.round(source.naturalWidth*s));c.height=Math.max(2,Math.round(source.naturalHeight*s));
   const ctx=c.getContext('2d');if(!ctx)return;
   // Keep only traced objects in front. The original private photo is never sent to a server.
   ctx.beginPath();
   for(const object of house.foregroundObjects??[]){
    const points=object.outline??[{x:object.left,y:object.top},{x:object.right,y:object.top},{x:object.right,y:object.bottom},{x:object.left,y:object.bottom}];
    points.forEach((point,i)=>i?ctx.lineTo(point.x*c.width,point.y*c.height):ctx.moveTo(point.x*c.width,point.y*c.height));
    ctx.closePath();
   }
   ctx.clip();ctx.drawImage(source,0,0,c.width,c.height);
   foreground=new CanvasTexture(c);foreground.colorSpace=SRGBColorSpace;setForegroundTexture(foreground);invalidate();
  };
  if(url.startsWith('blob:')&&house.photoDigest)localPhotoDigest(url).then(hash=>{
   if(!active||hash!==house.photoDigest)return;
   img.src=repairUrl??url;
   if(needsForeground)source.src=url;
  }).catch(()=>{});
  return ()=>{active=false;t?.dispose();foreground?.dispose();};
 },[house,url,repairUrl,invalidate]);
 return texture&&mat?<>
  <mesh frustumCulled={false} renderOrder={-10000} name="photographed-property-context"><planeGeometry args={[2,2]}/>
   <shaderMaterial ref={shader} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} depthWrite={false} depthTest={false} toneMapped={false}/></mesh>
  {foregroundTexture&&<mesh frustumCulled={false} renderOrder={10000} name="retained-property-foreground"><planeGeometry args={[2,2]}/>
   <shaderMaterial ref={foregroundShader} uniforms={foregroundUniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} depthTest={false} toneMapped={false}/></mesh>}
 </>:null;
}
