import { useEffect,useState,useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCoverRoofFinish,getCoverCeilingFinish,getCoverCeilingPhoto,
  type CoverRoofColor,type CoverCeilingFinish,
} from '../../data/visualCatalog';

// Each finish loads only once even when a roof contains many panels. A failed
// image uses the sampled solid fallback; stale requests cannot recolor a new selection.
const grains=new Map<string,Promise<THREE.Texture>>();
function loadWoodPhoto(url:string){
 let promise=grains.get(url);
 if(!promise){
  promise=new THREE.TextureLoader().loadAsync(url).then(texture=>{
   texture.colorSpace=THREE.SRGBColorSpace;
   texture.wrapS=THREE.MirroredRepeatWrapping;texture.wrapT=THREE.MirroredRepeatWrapping;
   texture.repeat.set(1,2);texture.anisotropy=8;texture.needsUpdate=true;return texture;
  }).catch(error=>{grains.delete(url);throw error;});
  grains.set(url,promise);
 }
 return promise;
}
function useCeilingPhoto(finish:CoverCeilingFinish):THREE.Texture|null{
 const url=getCoverCeilingPhoto(finish);
 const invalidate=useThree(s=>s.invalidate);
 const [loaded,setLoaded]=useState<{url:string;texture:THREE.Texture}|null>(null);
 useEffect(()=>{let active=true;if(url)loadWoodPhoto(url).then(texture=>{if(active)setLoaded({url,texture});}).catch(()=>{});
 return ()=>{active=false;};},[url]);
 const map=loaded?.url===url?loaded?.texture??null:null;
 // Demand rendering must explicitly repaint after async texture arrival and finish switches.
 useLayoutEffect(()=>{invalidate();},[invalidate,map,finish]);
 return map;
}
/** BoxGeometry order: +X, -X, +Y, -Y, +Z, -Z. */
export function RenaissancePanelMaterials({roof,ceiling}:{
  roof:CoverRoofColor;ceiling:CoverCeilingFinish;
}){
  const ceilingMap=useCeilingPhoto(ceiling);
  const roofColor=getCoverRoofFinish(roof),ceilingColor=getCoverCeilingFinish(ceiling);
  return <>
    <meshStandardMaterial attach="material-0" color="#eef0ef" metalness={.23} roughness={.4}/>
    <meshStandardMaterial attach="material-1" color="#eef0ef" metalness={.23} roughness={.4}/>
    <meshStandardMaterial attach="material-2" color={roofColor} metalness={.22} roughness={.44}/>
    <meshStandardMaterial key={ceiling+String(!!ceilingMap)} attach="material-3" color={ceilingMap?'#ffffff':ceilingColor}
      map={ceilingMap} metalness={ceilingMap?0:.16} roughness={ceilingMap? .72 : .43}/>
    <meshStandardMaterial attach="material-4" color="#eef0ef" metalness={.23} roughness={.4}/>
    <meshStandardMaterial attach="material-5" color="#eef0ef" metalness={.23} roughness={.4}/>
  </>;
}
