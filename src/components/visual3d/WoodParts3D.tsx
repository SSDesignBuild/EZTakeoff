import {useMemo,useEffect} from 'react';
import {DataTexture,RGBAFormat,UnsignedByteType,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from 'three';
import type {WoodSolid} from '../../lib/woodRoofModel';
import {woodSolidBatches} from '../../lib/woodRoofMesh';
/** One mesh per material group for opaque members. Transparent sheets remain
 * individually sorted; all part IDs remain in the shared solid model. */
/** Data texture avoids a DOM dependency and preserves directional grain in headless mesh QA. */
function timberGrain(){const width=512,height=128,data=new Uint8Array(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const t=y+1.7*Math.sin(x/73)+.9*Math.sin(x/19),v=Math.round(231+10*Math.sin(t*.36)+6*Math.sin(t*2.1+x*.01)+3*Math.sin(x*79+y*31)),k=(y*width+x)*4;data[k]=data[k+1]=data[k+2]=Math.max(194,Math.min(255,v));data[k+3]=255;}const t=new DataTexture(data,width,height,RGBAFormat,UnsignedByteType);t.wrapS=t.wrapT=RepeatWrapping;t.colorSpace=SRGBColorSpace;t.anisotropy=4;t.generateMipmaps=true;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;t.needsUpdate=true;return t;}
export function WoodParts3D({parts}:{parts:WoodSolid[]}){
 const texture=useMemo(()=>timberGrain(),[]);
 useEffect(()=>()=>texture?.dispose(),[texture]);
 const batches=useMemo(()=>woodSolidBatches(parts),[parts]);
 useEffect(()=>()=>batches.forEach(b=>b.geometry.dispose()),[batches]);
 return <>{batches.map(b=><mesh key={b.key} name={b.key} userData={{partIds:b.partIds}} geometry={b.geometry} castShadow={!b.transparent} receiveShadow><meshStandardMaterial color={b.color} map={b.grain?texture:null} metalness={b.metal?.35:0} roughness={b.metal?.45:.84} transparent={b.transparent} opacity={b.transparent?.58:1} depthWrite={!b.transparent}/></mesh>)}</>;
}
