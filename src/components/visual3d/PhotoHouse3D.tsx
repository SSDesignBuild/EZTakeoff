import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {facadeRelief} from '../../lib/houseFacadeRelief';
import type {HouseDepth} from '../../lib/houseDepth';
import { photoHomography,rectifyFacade } from '../../lib/housePhotoFacade';
import { localPhotoDigest } from '../../lib/consultationPhoto';
import { openingMask, retainedOpenings, retainedSections, roofHeight, visibleSide, type PhotoHouse } from '../../lib/photoHouseModel';

function useFacadeTexture(h:PhotoHouse,url:string|null,repairUrl:string|null,face:'front'|'upper'|'side'='front'){
 const [photo,setPhoto]=useState<{key:string;texture:THREE.CanvasTexture}|null>(null);
 const upper=face==='upper',side=face==='side'?visibleSide(h):null;
 const key=JSON.stringify([url,repairUrl,h.photoDigest,h.quad,h.width,h.height,h.siding,h.exclusions,h.openings.filter(o=>!o.keep),upper&&[h.roof,h.rise],side]);
 useEffect(()=>{
  if(!url||(face==='side'&&!side)||(upper&&(!h.rise||h.roof==='flat')))return;
  let active=true,texture:THREE.CanvasTexture|undefined;
  const img=new Image();
  img.onload=()=>{
   if(!active)return;
   const tile=document.createElement('canvas');tile.width=tile.height=32;
   const ctx=tile.getContext('2d');if(!ctx)return;
   ctx.fillStyle=upper&&h.roof==='ridge-parallel'?'#535657':h.siding;ctx.fillRect(0,0,32,32);ctx.fillStyle='rgba(0,0,0,.09)';ctx.fillRect(0,31,32,1);
   try{
    const project=photoHomography(h.quad);
    const quad=side?.quad??(upper?[project(0,-h.rise/h.height),project(1,-h.rise/h.height),h.quad[1],h.quad[0]]:h.quad);
    const canvas=rectifyFacade(img,{version:1,edgeIndex:h.edge,quad,wallLengthFt:side?.depth??h.width,wallHeightFt:upper?h.rise:h.height,
     exclusions:repairUrl?[]:[...h.exclusions,...h.openings.filter(o=>!o.keep).map(o=>openingMask(h,o.box))]}, {canvas:tile,widthFt:1,heightFt:.6},true);
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;setPhoto({key,texture});
   }catch{setPhoto(null);}
  };
  if(h.photoDigest)localPhotoDigest(url).then(hash=>{if(active&&hash===h.photoDigest)img.src=repairUrl??url;}).catch(()=>{});
  return ()=>{active=false;texture?.dispose();};
 },[key]);
 return photo?.key===key?photo.texture:null;
}
type Vertex=[number,number,number];
function facadeOpening(h:PhotoHouse,b:PhotoHouse['openings'][number]['box']){
 return {left:b.left*h.width,right:b.right*h.width,bottom:(1-b.bottom)*h.height,top:(1-b.top)*h.height};
}
// Subdivide only continuous retained patches. Each vertex samples its original rectified UV.
function reliefPatch(positions:number[],uv:number[],u0:number,u1:number,v0:number,v1:number,point:(u:number,v:number)=>Vertex){
 const cols=Math.max(1,Math.ceil(Math.abs(u1-u0)*72)),rows=Math.max(1,Math.ceil(Math.abs(v1-v0)*56));
 let previous:Vertex[]=[];
 for(let j=0;j<=rows;j++){
  const v=v0+(v1-v0)*j/rows,lastV=v0+(v1-v0)*(j-1)/rows;
  const current:Vertex[]=[];
  for(let i=0;i<=cols;i++){
   const u=u0+(u1-u0)*i/cols,lastU=u0+(u1-u0)*(i-1)/cols;
   current.push(point(u,v));
   if(i&&j){
    positions.push(...previous[i-1],...previous[i],...current[i],...previous[i-1],...current[i],...current[i-1]);
    uv.push(lastU,1-lastV,u,1-lastV,u,1-v,lastU,1-lastV,u,1-v,lastU,1-v);
   }
  }
  previous=current;
 }
}
export function houseMeshes(h:PhotoHouse,depthSign:number,field?:HouseDepth|null){
 const frontRelief=field&&facadeRelief(h,field,'front'),sideRelief=field&&facadeRelief(h,field,'side');
 const front:number[]=[],uv:number[]=[],upper:number[]=[],upperUV:number[]=[],walls:number[]=[],roof:number[]=[];
 const sideWall:number[]=[],sideUV:number[]=[],side=visibleSide(h);
 const face=(out:number[],a:Vertex,b:Vertex,c:Vertex,d:Vertex)=>out.push(...a,...b,...c,...a,...c,...d);
 function endWall(w:number,z:number,y:number){
  if(side&&w===(side.end==='left'?0:h.width)){
   const near=side.end==='left'?1:0,far=1-near;
   if(sideRelief){
    reliefPatch(sideWall,sideUV,near,far,1,0,(u,v)=>[w+(near?-1:1)*sideRelief(u,v),(1-v)*y,z*(near?1-u:u)]);
    return;
   }
   face(sideWall,[w,0,0],[w,0,z],[w,y,z],[w,y,0]);
   sideUV.push(near,0,far,0,far,1,near,0,far,1,near,1);
  }else{
   face(walls,[w,0,0],[w,0,z],[w,y,z],[w,y,0]);
  }
 }
 const openings=retainedOpenings(h);
 for(const {from,to,depthFt=h.depth} of retainedSections(h)){
  const z=depthFt*depthSign;
  const x=from*h.width,end=to*h.width;
  const cutouts=openings.filter(o=>o.box.right>from&&o.box.left<to)
   .map(o=>facadeOpening(h,{...o.box,left:Math.max(from,o.box.left),right:Math.min(to,o.box.right)}));
  // Divide the wall at opening jambs, leaving the entire aperture clear even for a door at grade.
  const stations=[...new Set([x,end,...cutouts.flatMap(b=>[b.left,b.right])])].sort((a,b)=>a-b);
  for(let i=1;i<stations.length;i++){
   const left=stations[i-1],right=stations[i];
   const apertures=cutouts.filter(b=>left<b.right&&right>b.left).sort((a,b)=>a.bottom-b.bottom);
   const strip=(bottom:number,top:number)=>{
    if(top<=bottom)return;
    if(frontRelief){
     reliefPatch(front,uv,left/h.width,right/h.width,1-bottom/h.height,1-top/h.height,(u,v)=>[u*h.width,(1-v)*h.height,-depthSign*frontRelief(u,v)]);
     return;
    }
    face(front,[left,bottom,0],[right,bottom,0],[right,top,0],[left,top,0]);
    for(const [u,v] of [[left,bottom],[right,bottom],[right,top],[left,bottom],[right,top],[left,top]])uv.push(u/h.width,v/h.height);
   };
   let base=0;
   for(const b of apertures){strip(base,b.bottom);base=Math.max(base,b.top);}
   strip(base,h.height);
  }
  if(h.roof==='ridge-parallel'){
   const ridge=z*h.peak,top=h.height+h.rise;
   face(upper,[x,h.height,0],[end,h.height,0],[end,top,ridge],[x,top,ridge]);
   upperUV.push(from,0,to,0,to,1,from,0,to,1,from,1);
   face(roof,[x,top,ridge],[end,top,ridge],[end,h.height,z],[x,h.height,z]);
   face(walls,[x,0,z],[end,0,z],[end,h.height,z],[x,h.height,z]);
   for(const w of [x,end]){
    endWall(w,z,h.height);
    walls.push(w,h.height,0,w,top,ridge,w,h.height,z);
   }
   continue;
  }
  const cuts=from<h.peak&&h.peak<to?[from,h.peak,to]:[from,to];
  for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],w=a*h.width,v=b*h.width,ya=roofHeight(h,a),yb=roofHeight(h,b);
   face(roof,[w,ya,0],[v,yb,0],[v,yb,z],[w,ya,z]);
   face(walls,[w,0,z],[v,0,z],[v,yb,z],[w,ya,z]);
   if(h.roof==='gable-end'&&h.rise>0){
    face(upper,[w,h.height,0],[v,h.height,0],[v,yb,0],[w,ya,0]);
    upperUV.push(a,0,b,0,b,(yb-h.height)/h.rise,a,0,b,(yb-h.height)/h.rise,a,(ya-h.height)/h.rise);
   }
  }
  for(const u of [from,to]){
   endWall(u*h.width,z,roofHeight(h,u));
  }
 }
 function geometry(positions:number[],tex?:number[]){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(tex)g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.computeVertexNormals();return g;
 }
 return {front:geometry(front,uv),upper:geometry(upper,upperUV),side:geometry(sideWall,sideUV),walls:geometry(walls),roof:geometry(roof)};
}
export function PhotoHouse3D({house,photoUrl,depthSign=-1,depth,repairUrl=null}:{repairUrl?:string|null;house:PhotoHouse;photoUrl:string|null;depthSign?:number;depth?:HouseDepth|null}){
 const texture=useFacadeTexture(house,photoUrl,repairUrl);
 const upper=useFacadeTexture(house,photoUrl,repairUrl,'upper');
 const side=useFacadeTexture(house,photoUrl,repairUrl,'side');
 const field=photoUrl?.startsWith('blob:')&&depth?.digest===house.photoDigest?depth:null;
 const meshes=useMemo(()=>houseMeshes(house,depthSign,field),[house,depthSign,field]);
 useEffect(()=>()=>{for(const g of Object.values(meshes))g.dispose();},[meshes]);
 return <group name="photo-derived-house">
  <mesh name="calibrated-front-wall" geometry={meshes.front} castShadow receiveShadow><meshStandardMaterial key={texture?'textured':'plain'} side={THREE.DoubleSide} color={texture?'white':house.siding} map={texture} roughness={.93}/></mesh>
  <mesh geometry={meshes.walls} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} color={house.siding} roughness={.95}/></mesh>
  {meshes.side.getAttribute('position').count>0&&<mesh name="calibrated-side-wall" geometry={meshes.side} castShadow receiveShadow><meshStandardMaterial key={side?'textured':'plain'} side={THREE.DoubleSide} color={side?'white':house.siding} map={side} roughness={.95}/></mesh>}
  <mesh geometry={meshes.upper} castShadow receiveShadow><meshStandardMaterial key={upper?'textured':'plain'} side={THREE.DoubleSide} color={upper?'white':house.roof==='ridge-parallel'?'#535657':house.siding} map={upper} roughness={.94}/></mesh>
  <mesh geometry={meshes.roof} castShadow><meshStandardMaterial side={THREE.DoubleSide} color="#535657" roughness={.94}/></mesh>
  {retainedOpenings(house).map((o,i)=>{
   const b=o.box,w=(b.right-b.left)*house.width,h=(b.bottom-b.top)*house.height;
   return <group name={'photo-'+o.kind+'-'+i} key={i} position={[(b.left+b.right)*house.width/2,(1-(b.top+b.bottom)/2)*house.height,0]}>
    <mesh position={[0,0,depthSign*.105]} castShadow receiveShadow>
     <planeGeometry args={[w,h]}>
      <bufferAttribute attach="attributes-uv" args={[new Float32Array([b.left,1-b.top,b.right,1-b.top,b.left,1-b.bottom,b.right,1-b.bottom]),2]}/>
     </planeGeometry>
     <meshStandardMaterial key={texture?'textured':'plain'} side={THREE.DoubleSide} map={texture} color={texture?'white':o.kind==='door'?'#59564e':'#597184'} roughness={o.kind==='door'?.72:.24} metalness={o.kind==='window'?.15:0}/>
    </mesh>
    {[-1,1].map(d=><group key={d}><mesh castShadow position={[d*w/2,0,0]}><boxGeometry args={[.10,h,.27]}/><meshStandardMaterial color="#ddded6"/></mesh>
     <mesh castShadow position={[0,d*h/2,0]}><boxGeometry args={[w+.10,.10,d<0?.38:.27]}/><meshStandardMaterial color="#ddded6"/></mesh></group>)}
   </group>;
  })}
 </group>;
}
