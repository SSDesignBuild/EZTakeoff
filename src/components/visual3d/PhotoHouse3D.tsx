import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { photoHomography,rectifyFacade } from '../../lib/housePhotoFacade';
import { localPhotoDigest } from '../../lib/consultationPhoto';
import { openingMask, retainedOpenings, retainedSections, roofHeight, type PhotoHouse } from '../../lib/photoHouseModel';

function useFacadeTexture(h:PhotoHouse,url:string|null,upper=false){
 const [photo,setPhoto]=useState<{key:string;texture:THREE.CanvasTexture}|null>(null);
 const key=JSON.stringify([url,h.photoDigest,h.quad,h.width,h.height,h.siding,h.exclusions,h.openings.filter(o=>!o.keep),upper&&[h.roof,h.rise]]);
 useEffect(()=>{
  if(!url||(upper&&(!h.rise||h.roof==='flat')))return;
  let active=true,texture:THREE.CanvasTexture|undefined;
  const img=new Image();
  img.onload=()=>{
   if(!active)return;
   const tile=document.createElement('canvas');tile.width=tile.height=32;
   const ctx=tile.getContext('2d');if(!ctx)return;
   ctx.fillStyle=upper&&h.roof==='ridge-parallel'?'#535657':h.siding;ctx.fillRect(0,0,32,32);ctx.fillStyle='rgba(0,0,0,.09)';ctx.fillRect(0,31,32,1);
   try{
    const project=photoHomography(h.quad);
    const quad=upper?[project(0,-h.rise/h.height),project(1,-h.rise/h.height),h.quad[1],h.quad[0]]:h.quad;
    const canvas=rectifyFacade(img,{version:1,edgeIndex:h.edge,quad,wallLengthFt:h.width,wallHeightFt:upper?h.rise:h.height,
     exclusions:[...h.exclusions,...h.openings.filter(o=>!o.keep).map(o=>openingMask(h,o.box))]}, {canvas:tile,widthFt:1,heightFt:.6});
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;setPhoto({key,texture});
   }catch{setPhoto(null);}
  };
  if(h.photoDigest)localPhotoDigest(url).then(hash=>{if(active&&hash===h.photoDigest)img.src=url;}).catch(()=>{});
  return ()=>{active=false;texture?.dispose();};
 },[key]);
 return photo?.key===key?photo.texture:null;
}
type Vertex=[number,number,number];
function houseMeshes(h:PhotoHouse,depthSign:number){
 const front:number[]=[],uv:number[]=[],upper:number[]=[],upperUV:number[]=[],walls:number[]=[],roof:number[]=[];
 const face=(out:number[],a:Vertex,b:Vertex,c:Vertex,d:Vertex)=>out.push(...a,...b,...c,...a,...c,...d);
 const z=h.depth*depthSign;
 for(const {from,to} of retainedSections(h)){
  const x=from*h.width,end=to*h.width;
  face(front,[x,0,0],[end,0,0],[end,h.height,0],[x,h.height,0]);
  uv.push(from,0,to,0,to,1,from,0,to,1,from,1);
  if(h.roof==='ridge-parallel'){
   const ridge=z*h.peak,top=h.height+h.rise;
   face(upper,[x,h.height,0],[end,h.height,0],[end,top,ridge],[x,top,ridge]);
   upperUV.push(from,0,to,0,to,1,from,0,to,1,from,1);
   face(roof,[x,top,ridge],[end,top,ridge],[end,h.height,z],[x,h.height,z]);
   face(walls,[x,0,z],[end,0,z],[end,h.height,z],[x,h.height,z]);
   for(const w of [x,end]){
    face(walls,[w,0,0],[w,0,z],[w,h.height,z],[w,h.height,0]);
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
   const w=u*h.width,y=roofHeight(h,u);face(walls,[w,0,0],[w,0,z],[w,y,z],[w,y,0]);
  }
 }
 function geometry(positions:number[],tex?:number[]){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(tex)g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.computeVertexNormals();return g;
 }
 return {front:geometry(front,uv),upper:geometry(upper,upperUV),walls:geometry(walls),roof:geometry(roof)};
}
export function PhotoHouse3D({house,photoUrl,depthSign=-1}:{house:PhotoHouse;photoUrl:string|null;depthSign?:number}){
 const texture=useFacadeTexture(house,photoUrl);
 const upper=useFacadeTexture(house,photoUrl,true);
 const meshes=useMemo(()=>houseMeshes(house,depthSign),[house,depthSign]);
 useEffect(()=>()=>{for(const g of Object.values(meshes))g.dispose();},[meshes]);
 return <group name="photo-derived-house">
  <mesh geometry={meshes.front} castShadow receiveShadow><meshStandardMaterial key={texture?'textured':'plain'} side={THREE.DoubleSide} color={texture?'white':house.siding} map={texture} roughness={.93}/></mesh>
  <mesh geometry={meshes.walls} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} color={house.siding} roughness={.95}/></mesh>
  <mesh geometry={meshes.upper} castShadow receiveShadow><meshStandardMaterial key={upper?'textured':'plain'} side={THREE.DoubleSide} color={upper?'white':house.roof==='ridge-parallel'?'#535657':house.siding} map={upper} roughness={.94}/></mesh>
  <mesh geometry={meshes.roof} castShadow><meshStandardMaterial side={THREE.DoubleSide} color="#535657" roughness={.94}/></mesh>
  {retainedOpenings(house).map((o,i)=>{
   const b=o.box,w=(b.right-b.left)*house.width,h=(b.bottom-b.top)*house.height;
   return <group name={'photo-'+o.kind+'-'+i} key={i} position={[(b.left+b.right)*house.width/2,(1-(b.top+b.bottom)/2)*house.height,-depthSign*.045]}>
    {!texture&&<mesh><boxGeometry args={[w,h,.06]}/><meshStandardMaterial color={o.kind==='door'?'#59564e':'#597184'}/></mesh>}
    {[-1,1].map(d=><group key={d}><mesh position={[d*w/2,0,0]}><boxGeometry args={[.065,h,.08]}/><meshStandardMaterial color="#ddded6"/></mesh>
     <mesh position={[0,d*h/2,0]}><boxGeometry args={[w,.065,.08]}/><meshStandardMaterial color="#ddded6"/></mesh></group>)}
   </group>;
  })}
 </group>;
}
