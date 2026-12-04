import {useEffect,useLayoutEffect,useMemo,useState} from 'react';
import {useThree} from '@react-three/fiber';
import {CanvasTexture,SRGBColorSpace,Vector2} from 'three';
import {matchedPhotoCamera} from '../../lib/housePhotoCamera';
import {openingMask,type PhotoHouse} from '../../lib/photoHouseModel';
import {repairPhotoPixels} from '../../lib/housePhotoFacade';
import {localPhotoDigest} from '../../lib/consultationPhoto';
import type {DeckModel} from '../../lib/deckModel';

const vertex='varying vec2 texUv; uniform vec2 fit; void main(){texUv=uv;gl_Position=vec4(position.xy*fit,0.999999,1.0);}';
const fragment='varying vec2 texUv;uniform sampler2D photo;void main(){gl_FragColor=texture2D(photo,texUv);\n#include <colorspace_fragment>\n}';
export function MatchedPropertyPhoto({house,url,model,center,repairUrl}:{repairUrl:string|null;house:PhotoHouse;url:string;model:DeckModel;center:[number,number]}){
 const {camera,size,invalidate}=useThree(),[texture,setTexture]=useState<CanvasTexture|null>(null);
 const mat=useMemo(()=>matchedPhotoCamera(house,model,center,size.width/size.height),[house,model,center[0],center[1],size.width,size.height]);
 const uniforms=useMemo(()=>({fit:{value:new Vector2(mat?.fitX??1,mat?.fitY??1)},photo:{value:texture}}),[mat,texture]);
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
  let active=true,t:CanvasTexture|undefined;setTexture(null);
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
  if(url.startsWith('blob:')&&house.photoDigest)localPhotoDigest(url).then(hash=>{if(active&&hash===house.photoDigest)img.src=repairUrl??url;}).catch(()=>{});
  return ()=>{active=false;t?.dispose();};
 },[house,url,repairUrl,invalidate]);
 return texture&&mat?<mesh frustumCulled={false} renderOrder={-10000} name="photographed-property-context"><planeGeometry args={[2,2]}/>
  <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} depthWrite={false} depthTest={false} toneMapped={false}/></mesh>:null;
}
