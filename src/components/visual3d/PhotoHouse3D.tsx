import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {facadeRelief} from '../../lib/houseFacadeRelief';
import type {HouseDepth} from '../../lib/houseDepth';
import { photoHomography,rectifyFacade } from '../../lib/housePhotoFacade';
import { localPhotoDigest } from '../../lib/consultationPhoto';
import {houseSurfaceTexture} from '../../lib/houseSurfaceTexture';
import { frontOffsetAt, openingMask, retainedOpenings, retainedSections, roofHeight, visibleSide, type PhotoHouse } from '../../lib/photoHouseModel';

function useFacadeTexture(h:PhotoHouse,url:string|null,repairUrl:string|null,face:'front'|'upper'|'side'='front'){
 const [photo,setPhoto]=useState<{key:string;texture:THREE.CanvasTexture}|null>(null);
 const upper=face==='upper',side=face==='side'?visibleSide(h):null;
 const key=JSON.stringify([url,repairUrl,h.photoDigest,h.quad,h.width,h.height,h.siding,h.exclusions,h.foregroundObjects,h.openings.filter(o=>!o.keep),upper&&[h.roof,h.rise],side]);
 useEffect(()=>{
  if(!url||(face==='side'&&!side)||(upper&&(!h.rise||h.roof!=='gable-end')))return;
  let active=true,texture:THREE.CanvasTexture|undefined;
  const img=new Image();
  img.onload=()=>{
   if(!active)return;
   const tile=document.createElement('canvas');tile.width=tile.height=32;
   const ctx=tile.getContext('2d');if(!ctx)return;
   ctx.fillStyle=h.siding;ctx.fillRect(0,0,32,32);ctx.fillStyle='rgba(0,0,0,.09)';ctx.fillRect(0,31,32,1);
   try{
    const project=photoHomography(h.quad);
    const quad=side?.quad??(upper?[project(0,-h.rise/h.height),project(1,-h.rise/h.height),h.quad[1],h.quad[0]]:h.quad);
    const canvas=rectifyFacade(img,{version:1,edgeIndex:h.edge,quad,wallLengthFt:side?.depth??h.width,wallHeightFt:upper?h.rise:h.height,
     exclusions:[...(repairUrl?[]:[...h.exclusions,...h.openings.filter(o=>!o.keep).map(o=>openingMask(h,o.box))]),...(h.foregroundObjects??[])]}, {canvas:tile,widthFt:1,heightFt:.6},true);
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;setPhoto({key,texture});
   }catch{setPhoto(null);}
  };
  if(h.photoDigest)localPhotoDigest(url).then(hash=>{if(active&&hash===h.photoDigest)img.src=repairUrl??url;}).catch(()=>{});
  return ()=>{active=false;texture?.dispose();};
 },[key]);
 return photo?.key===key?photo.texture:null;
}
function useStoneTexture(h:PhotoHouse,url:string|null){
 const [photo,setPhoto]=useState<{key:string;texture:THREE.CanvasTexture}|null>(null);
 const key=JSON.stringify([url,h.photoDigest,h.quad,h.stonePlinthFt]);
 useEffect(()=>{
  if(!url||!h.photoDigest||!h.stonePlinthFt)return;
  let active=true,texture:THREE.CanvasTexture|undefined;
  const img=new Image();
  img.onload=()=>{
   if(!active)return;
   try{
    // A facade trace commonly ends at the siding/veneer boundary. Extrapolate
    // its homography by the selected veneer height, then choose a masonry
    // patch on a flank away from the door, landing and stairs. Reject lawn.
    const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
    const source=document.createElement('canvas');source.width=Math.round(img.naturalWidth*scale);source.height=Math.round(img.naturalHeight*scale);
    const sourceContext=source.getContext('2d',{willReadFrequently:true});if(!sourceContext)return;
    sourceContext.drawImage(img,0,0,source.width,source.height);
    const pixels=sourceContext.getImageData(0,0,source.width,source.height).data,project=photoHomography(h.quad);
    const patchWidth=.16,stoneBand=Math.min(.15,(h.stonePlinthFt??1.5)/h.height*.75);
    const sample=(u:number,v:number)=>{
     const p=project(u,v),x=Math.round(p.x*(source.width-1)),y=Math.round(p.y*(source.height-1));
     if(x<0||x>=source.width||y<0||y>=source.height)return null;
     const i=(y*source.width+x)*4;return [pixels[i],pixels[i+1],pixels[i+2]];
    };
    let best:{u:number;score:number}|null=null;
    for(const u of [.06,.18,.66,.78]){
     if(retainedOpenings(h).some(o=>o.kind==='door'&&u<o.box.right+.10&&u+patchWidth>o.box.left-.10))continue;
     let n=0,rs=0,gs=0,bs=0,l=0,l2=0,bright=0,brightStripes=0;
     for(let x=0;x<36;x++){let columnBright=0;
      for(let y=0;y<16;y++){
       const color=sample(u+patchWidth*x/35,1.012+stoneBand*y/15);
       if(!color)continue;
       const [r,g,b]=color,v=(r+g+b)/3;rs+=r;gs+=g;bs+=b;l+=v;l2+=v*v;if(v>205){bright++;columnBright++;}n++;
      }
      if(columnBright>11)brightStripes++;
     }
     if(n<480)continue;
     const r=rs/n,g=gs/n,b=bs/n,mean=l/n,variation=Math.sqrt(Math.max(0,l2/n-mean*mean));
     const score=variation-Math.abs(mean-128)*.2-(bright/n)*35-brightStripes*6-
      Math.max(0,g-r)*2-Math.max(0,b-g)*2-(u>.5?5:0);
     if(r>70&&r<195&&r-g>2&&g-b>2&&variation>11&&(!best||score>best.score))best={u,score};
    }
    if(!best)return;
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const patch=ctx.createImageData(canvas.width,canvas.height);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
     const color=sample(best.u+patchWidth*x/(canvas.width-1),1.012+stoneBand*y/(canvas.height-1));
     const i=(y*canvas.width+x)*4;patch.data.set(color??[168,160,144],i);patch.data[i+3]=255;
    }
    ctx.putImageData(patch,0,0);
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;
    setPhoto({key,texture});
   }catch{setPhoto(null);}
  };
  localPhotoDigest(url).then(hash=>{if(active&&hash===h.photoDigest)img.src=url;}).catch(()=>{});
  return ()=>{active=false;texture?.dispose();};
 },[key]);
 return photo?.key===key?photo.texture:null;
}
type Vertex=[number,number,number];
const roofOverhang=(h:PhotoHouse,depthFt:number)=>h.eaveOverhangFt??Math.min(.55,depthFt*.15);
/** Physical eave and rake lines of the measured roof; adjoining equal-depth sections share one edge. */
export function roofTrimSegments(h:PhotoHouse,depthSign:number):[Vertex,Vertex][]{
 const spans:{from:number;to:number;depthFt:number;frontOffsetFt:number}[]=[];
 for(const s of retainedSections(h)){
  const depthFt=s.depthFt??h.depth,frontOffsetFt=s.frontOffsetFt??0,last=spans[spans.length-1];
  if(last&&Math.abs(last.to-s.from)<1e-8&&Math.abs(last.depthFt-depthFt)<1e-8&&Math.abs(last.frontOffsetFt-frontOffsetFt)<1e-8)last.to=s.to;
  else spans.push({from:s.from,to:s.to,depthFt,frontOffsetFt});
 }
 const lines:[Vertex,Vertex][]=[];
 for(const s of spans){
  const x=s.from*h.width,end=s.to*h.width,z=depthSign*(s.frontOffsetFt+s.depthFt),o=roofOverhang(h,s.depthFt);
  const front=depthSign*(s.frontOffsetFt-o),back=z+depthSign*o;
  if(h.roof==='hip'){
   const front=-depthSign*o,back=z+depthSign*o;
   const eave=h.height-h.rise*o/Math.max(.1,s.depthFt/2);
   lines.push([[x-o,eave,front],[end+o,eave,front]],[[x-o,eave,back],[end+o,eave,back]],
    [[x-o,eave,front],[x-o,eave,back]],[[end+o,eave,front],[end+o,eave,back]]);
  }else if(h.roof==='ridge-parallel'){
   const ridge=depthSign*(s.frontOffsetFt+s.depthFt*h.peak),top=h.height+h.rise;
   const fy=Math.max(0,h.height-h.rise*o/Math.max(.1,s.depthFt*h.peak));
   const by=Math.max(0,h.height-h.rise*o/Math.max(.1,s.depthFt*(1-h.peak)));
   lines.push([[x,fy,front],[end,fy,front]],[[x,by,back],[end,by,back]]);
   for(const w of [x,end])lines.push([[w,fy,front],[w,top,ridge]],[[w,top,ridge],[w,by,back]]);
  }else{
   const cuts=s.from<h.peak&&h.peak<s.to?[s.from,h.peak,s.to]:[s.from,s.to];
   for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1]*h.width,b=cuts[i]*h.width,ay=roofHeight(h,cuts[i-1]),by=roofHeight(h,cuts[i]);
    lines.push([[a,ay,front],[b,by,front]],[[a,ay,back],[b,by,back]]);
   }
   lines.push([[x,roofHeight(h,s.from),front],[x,roofHeight(h,s.from),back]],
    [[end,roofHeight(h,s.to),front],[end,roofHeight(h,s.to),back]]);
  }
 }
 return lines;
}
function RoofTrim({from,to,color='#e8e6df',name='house-roof-fascia',thickness=.16}:{from:Vertex;to:Vertex;color?:string;name?:string;thickness?:number}){
 const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),vector=b.clone().sub(a),length=vector.length();
 if(length<.01)return null;
 const center=a.add(b).multiplyScalar(.5),rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),vector.normalize());
 return <mesh name={name} position={center.toArray()} quaternion={rotation} castShadow receiveShadow>
  <boxGeometry args={[length,thickness,thickness]}/><meshStandardMaterial color={color} roughness={.78}/>
 </mesh>;
}
function frontEaveY(h:PhotoHouse,depthFt:number,u:number){
 const o=roofOverhang(h,depthFt);
 if(h.roof==='hip')return h.height-h.rise*o/Math.max(.1,depthFt/2);
 if(h.roof==='ridge-parallel')return h.height-h.rise*o/Math.max(.1,depthFt*h.peak);
 return roofHeight(h,u);
}
export function gutterSegments(h:PhotoHouse,depthSign:number):[Vertex,Vertex][]{
 if(!h.gutters||h.roof==='gable-end')return [];
 return retainedSections(h).map(({from,to,depthFt=h.depth,frontOffsetFt=0})=>{
  const z=depthSign*(frontOffsetFt-roofOverhang(h,depthFt)),y=frontEaveY(h,depthFt,(from+to)/2)-.13;
  return [[from*h.width,y,z],[to*h.width,y,z]];
 });
}
export function downspoutSegments(h:PhotoHouse,depthSign:number):[Vertex,Vertex][]{
 if(!h.gutters)return [];
 const segments:[Vertex,Vertex][]=[];
 for(const u of h.downspouts??[]){
  const section=retainedSections(h).find(s=>u>=s.from&&u<=s.to);
  if(!section)continue;
  const depthFt=section.depthFt??h.depth,frontOffsetFt=section.frontOffsetFt??0;
  const x=u*h.width,wall=depthSign*(frontOffsetFt-.16),gutter=depthSign*(frontOffsetFt-roofOverhang(h,depthFt));
  const top=frontEaveY(h,depthFt,u)-.13,elbow=Math.min(top-.16,h.height-.45);
  if(elbow<.35)continue;
  segments.push([[x,top,gutter],[x,elbow,wall]],[[x,elbow,wall],[x,.18,wall]]);
 }
 return segments;
}
export function metalSeamSegments(h:PhotoHouse,depthSign:number):[Vertex,Vertex][]{
 if(h.roof!=='ridge-parallel'&&h.roof!=='hip')return [];
 const seams:[Vertex,Vertex][]=[];
 for(const {from,to,depthFt=h.depth,frontOffsetFt=0} of retainedSections(h)){
  const left=from*h.width,right=to*h.width,frontWall=frontOffsetFt*depthSign,z=(frontOffsetFt+depthFt)*depthSign,o=roofOverhang(h,depthFt);
  const front=frontWall-depthSign*o,back=z+depthSign*o,ridge=frontWall+depthFt*depthSign*(h.roof==='hip'?.5:h.peak);
  const run=h.roof==='hip'?Math.max(0,Math.min((right-left)/2-.05,depthFt/2)):0;
  const frontY=h.height-h.rise*o/Math.max(.1,depthFt*(h.roof==='hip'?.5:h.peak));
  const backY=h.height-h.rise*o/Math.max(.1,depthFt*(h.roof==='hip'?.5:1-h.peak));
  for(let x=Math.ceil((left+.2)/1.5)*1.5;x<right-.2;x+=1.5){
   const fraction=run?Math.max(0,Math.min(1,(x-left+o)/(run+o),(right+o-x)/(run+o))):1;
   const atop=h.height+h.rise;
   const a:[number,number,number]=[x,frontY+.045,front],b:[number,number,number]=[x,frontY+(atop-frontY)*fraction+.045,front+(ridge-front)*fraction];
   const c:[number,number,number]=[x,backY+.045,back],d:[number,number,number]=[x,backY+(atop-backY)*fraction+.045,back+(ridge-back)*fraction];
   if(Math.hypot(b[1]-a[1],b[2]-a[2])>.2)seams.push([a,b]);
   if(Math.hypot(d[1]-c[1],d[2]-c[2])>.2)seams.push([c,d]);
  }
  if(h.roof==='hip')for(let side=0;side<2;side++){
   const eaveX=side?right+o:left-o,ridgeX=side?right-run:left+run;
   for(let along=1.5;along<depthFt+o*2-.2;along+=1.5){
    const zAt=front+(back-front)*along/(depthFt+o*2);
    const fraction=Math.max(0,1-Math.abs((zAt-ridge)/(back-front)*2));
    if(fraction<.08)continue;
    const eaveY=(frontY+backY)/2;
    const a:Vertex=[eaveX,eaveY+.045,zAt];
    // Both hip ends have a planar rise from their eave to the ridge. Metal
    // panels run up that plane, perpendicular to the end eave.
    const b:Vertex=[eaveX+(ridgeX-eaveX)*fraction,a[1]+(h.height+h.rise-eaveY)*fraction,zAt];
    if(Math.abs(b[0]-a[0])>.2)seams.push([a,b]);
   }
  }
 }
 return seams;
}
function MetalSeam({from,to,color}:{from:Vertex;to:Vertex;color:string}){
 const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),vector=b.clone().sub(a),length=vector.length();
 const center=a.add(b).multiplyScalar(.5),rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),vector.normalize());
 return <mesh name="standing-seam-metal-rib" position={center.toArray()} quaternion={rotation} castShadow>
  <boxGeometry args={[length,.045,.06]}/><meshStandardMaterial color={color} metalness={.12} roughness={.62}/>
 </mesh>;
}
function EntrySteps({house,depthSign,stoneMap}:{house:PhotoHouse;depthSign:number;stoneMap:THREE.Texture}){
 const door=retainedOpenings(house).find(o=>o.kind==='door'),count=house.entrySteps??0;
 if(!door||count<1)return null;
 const opening=facadeOpening(house,door.box),x=(opening.left+opening.right)/2;
 const top=Math.max(.5,opening.bottom),doorWidth=opening.right-opening.left;
 const width=Math.min(12,Math.max(7,doorWidth*2.2)),stairWidth=Math.min(5,Math.max(3,doorWidth+.8));
 const projection=Math.min(5,Math.max(3.5,top*2.1)),tread=.95,outward=-depthSign,front=depthSign*frontOffsetAt(house,(door.box.left+door.box.right)/2);
 return <group name="measured-photo-entry-steps">
  <mesh name="entry-landing-stone-base" position={[x,top/2,front+outward*projection/2]} castShadow receiveShadow>
   <boxGeometry args={[width,top,projection]}/><meshStandardMaterial map={stoneMap} roughness={.96}/>
  </mesh>
  <mesh name="entry-concrete-landing" position={[x,top-.08,front+outward*projection/2]} castShadow receiveShadow>
   <boxGeometry args={[width+.08,.16,projection+.08]}/><meshStandardMaterial color="#c6c2b8" roughness={.9}/>
  </mesh>
  {Array.from({length:count},(_,i)=>{
   const height=top*(count-i)/(count+1);
   return <mesh key={i} name="entry-concrete-step" position={[x,height/2,front+outward*(projection+(i+.5)*tread)]} castShadow receiveShadow>
    <boxGeometry args={[stairWidth,height,tread+.04]}/><meshStandardMaterial color="#c7c5bd" roughness={.91}/>
   </mesh>;
  })}
 </group>;
}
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
 const front:number[]=[],uv:number[]=[],upper:number[]=[],upperUV:number[]=[],walls:number[]=[],wallsUV:number[]=[],roof:number[]=[],roofUV:number[]=[],soffit:number[]=[];
 const stone:number[]=[],stoneUV:number[]=[],plinth=Math.min(h.height-.1,h.stonePlinthFt??0);
 const sideWall:number[]=[],sideUV:number[]=[],side=visibleSide(h);
 const face=(out:number[],a:Vertex,b:Vertex,c:Vertex,d:Vertex)=>out.push(...a,...b,...c,...a,...c,...d);
 const tiled=(tex:number[],points:Vertex[],axis:'x'|'z')=>{for(const p of points)tex.push((axis==='x'?p[0]:p[2])/4,p[1]/4);};
 const sidingFace=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,axis:'x'|'z')=>{face(walls,a,b,c,d);tiled(wallsUV,[a,b,c,a,c,d],axis);};
 const stoneFace=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,axis:'x'|'z')=>{face(stone,a,b,c,d);for(const p of [a,b,c,a,c,d])stoneUV.push((axis==='x'?p[0]:p[2])/Math.max(3,h.width*.16),p[1]/Math.max(.1,plinth));};
 const cladFace=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,axis:'x'|'z')=>{
  if(!plinth){sidingFace(a,b,c,d,axis);return;}
  const lowerA:[number,number,number]=[a[0],plinth,a[2]],lowerB:[number,number,number]=[b[0],plinth,b[2]];
  stoneFace(a,b,lowerB,lowerA,axis);sidingFace(lowerA,lowerB,c,d,axis);
 };
 const roofFace=(a:Vertex,b:Vertex,c:Vertex,d:Vertex)=>{face(roof,a,b,c,d);for(const p of [a,b,c,a,c,d])roofUV.push(p[0]/4,p[2]/4);};
 const wallTriangle=(a:Vertex,b:Vertex,c:Vertex)=>{walls.push(...a,...b,...c);tiled(wallsUV,[a,b,c],'z');};
 function endWall(w:number,frontZ:number,backZ:number,y:number){
  if(side&&w===(side.end==='left'?0:h.width)){
   const near=side.end==='left'?1:0,far=1-near;
   if(sideRelief){
    reliefPatch(sideWall,sideUV,near,far,1,0,(u,v)=>[w+(near?-1:1)*sideRelief(u,v),(1-v)*y,frontZ+(backZ-frontZ)*(near?1-u:u)]);
    return;
   }
   face(sideWall,[w,0,frontZ],[w,0,backZ],[w,y,backZ],[w,y,frontZ]);
   sideUV.push(near,0,far,0,far,1,near,0,far,1,near,1);
  }else cladFace([w,0,frontZ],[w,0,backZ],[w,y,backZ],[w,y,frontZ],'z');
 }
 const openings=retainedOpenings(h);
 for(const {from,to,depthFt=h.depth,frontOffsetFt=0} of retainedSections(h)){
  const frontZ=frontOffsetFt*depthSign,z=(frontOffsetFt+depthFt)*depthSign;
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
    if(plinth&&bottom<plinth){
     const upperY=Math.min(top,plinth);
     stoneFace([left,bottom,frontZ],[right,bottom,frontZ],[right,upperY,frontZ],[left,upperY,frontZ],'x');
     bottom=upperY;if(top<=bottom)return;
    }
    if(frontRelief){
     reliefPatch(front,uv,left/h.width,right/h.width,1-bottom/h.height,1-top/h.height,(u,v)=>[u*h.width,(1-v)*h.height,frontZ-depthSign*frontRelief(u,v)]);
     return;
    }
    face(front,[left,bottom,frontZ],[right,bottom,frontZ],[right,top,frontZ],[left,top,frontZ]);
    for(const [u,v] of [[left,bottom],[right,bottom],[right,top],[left,bottom],[right,top],[left,top]])uv.push(u/h.width,v/h.height);
   };
   let base=0;
   for(const b of apertures){strip(base,b.bottom);base=Math.max(base,b.top);}
   strip(base,h.height);
  }
  if(h.roof==='ridge-parallel'){
   const ridge=frontZ+depthFt*depthSign*h.peak,top=h.height+h.rise;
   const overhang=roofOverhang(h,depthFt),front=frontZ-depthSign*overhang,back=z+depthSign*overhang;
   const frontHeight=Math.max(0,h.height-h.rise*overhang/Math.max(.1,depthFt*h.peak));
   const backHeight=Math.max(0,h.height-h.rise*overhang/Math.max(.1,depthFt*(1-h.peak)));
   // The roof is an actual sloped plane. Projecting the photo above the
   // calibrated eave onto an "upper wall" reproduced sky and trees as a slab.
   roofFace([x,frontHeight,front],[end,frontHeight,front],[end,top,ridge],[x,top,ridge]);
   roofFace([x,top,ridge],[end,top,ridge],[end,backHeight,back],[x,backHeight,back]);
   face(soffit,[x,frontHeight-.12,frontZ],[end,frontHeight-.12,frontZ],[end,frontHeight-.12,front],[x,frontHeight-.12,front]);
   cladFace([x,0,z],[end,0,z],[end,h.height,z],[x,h.height,z],'x');
   for(const w of [x,end]){
    endWall(w,frontZ,z,h.height);
    wallTriangle([w,h.height,frontZ],[w,top,ridge],[w,h.height,z]);
   }
   continue;
  }
  if(h.roof==='hip'){
   const o=roofOverhang(h,depthFt),front=frontZ-depthSign*o,back=z+depthSign*o,ridge=frontZ+depthFt*depthSign*.5;
   const run=Math.max(0,Math.min((end-x)/2-.05,depthFt/2)),top=h.height+h.rise;
   const eave=h.height-h.rise*o/Math.max(.1,depthFt/2);
   roofFace([x-o,eave,front],[end+o,eave,front],[end-run,top,ridge],[x+run,top,ridge]);
   roofFace([x+run,top,ridge],[end-run,top,ridge],[end+o,eave,back],[x-o,eave,back]);
   const roofTriangle=(a:Vertex,b:Vertex,c:Vertex)=>{roof.push(...a,...b,...c);for(const p of [a,b,c])roofUV.push(p[2]/4,p[0]/4);};
   roofTriangle([x-o,eave,front],[x+run,top,ridge],[x-o,eave,back]);
   roofTriangle([end+o,eave,back],[end-run,top,ridge],[end+o,eave,front]);
   face(soffit,[x,eave-.12,frontZ],[end,eave-.12,frontZ],[end,eave-.12,front],[x,eave-.12,front]);
   cladFace([x,0,z],[end,0,z],[end,h.height,z],[x,h.height,z],'x');
   endWall(x,frontZ,z,h.height);endWall(end,frontZ,z,h.height);
   continue;
  }
  const cuts=from<h.peak&&h.peak<to?[from,h.peak,to]:[from,to];
  for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],w=a*h.width,v=b*h.width,ya=roofHeight(h,a),yb=roofHeight(h,b);
   const overhang=roofOverhang(h,depthFt),eave=frontZ-depthSign*overhang;
   roofFace([w,ya,eave],[v,yb,eave],[v,yb,z+depthSign*overhang],[w,ya,z+depthSign*overhang]);
   face(soffit,[w,ya-.12,frontZ],[v,yb-.12,frontZ],[v,yb-.12,eave],[w,ya-.12,eave]);
   cladFace([w,0,z],[v,0,z],[v,yb,z],[w,ya,z],'x');
   if(h.roof==='gable-end'&&h.rise>0){
    face(upper,[w,h.height,frontZ],[v,h.height,frontZ],[v,yb,frontZ],[w,ya,frontZ]);
    upperUV.push(a,0,b,0,b,(yb-h.height)/h.rise,a,0,b,(yb-h.height)/h.rise,a,(ya-h.height)/h.rise);
   }
  }
  for(const u of [from,to]){
   endWall(u*h.width,frontZ,z,roofHeight(h,u));
  }
 }
 function geometry(positions:number[],tex?:number[]){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(tex)g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.computeVertexNormals();return g;
 }
 return {front:geometry(front,uv),upper:geometry(upper,upperUV),side:geometry(sideWall,sideUV),walls:geometry(walls,wallsUV),stone:geometry(stone,stoneUV),roof:geometry(roof,roofUV),soffit:geometry(soffit)};
}
export function PhotoHouse3D({house,photoUrl,depthSign=-1,depth,repairUrl=null}:{repairUrl?:string|null;house:PhotoHouse;photoUrl:string|null;depthSign?:number;depth?:HouseDepth|null}){
 const texture=useFacadeTexture(house,photoUrl,repairUrl);
 const upper=useFacadeTexture(house,photoUrl,repairUrl,'upper');
 const side=useFacadeTexture(house,photoUrl,repairUrl,'side');
 const photographedStone=useStoneTexture(house,photoUrl);
 const wallMap=useMemo(()=>houseSurfaceTexture(house.sidingStyle??'lap-fiber-cement',house.siding),[house.sidingStyle,house.siding]);
 const roofMap=useMemo(()=>houseSurfaceTexture(house.roofMaterial==='metal'?'metal':'shingle',house.roofColor??'#535657'),[house.roofMaterial,house.roofColor]);
 const stoneMap=useMemo(()=>houseSurfaceTexture('stone','#a8a090'),[]);
 const frontFallback=useMemo(()=>{const map=wallMap.clone();map.repeat.set(Math.max(1,house.width/4),Math.max(1,house.height/4));map.needsUpdate=true;return map;},[wallMap,house.width,house.height]);
 const sideFallback=useMemo(()=>{const map=wallMap.clone();map.repeat.set(Math.max(1,(visibleSide(house)?.depth??house.depth)/4),Math.max(1,house.height/4));map.needsUpdate=true;return map;},[wallMap,house]);
 const upperFallback=useMemo(()=>{const map=wallMap.clone();map.repeat.set(Math.max(1,house.width/4),Math.max(1,house.rise/4));map.needsUpdate=true;return map;},[wallMap,house]);
 useEffect(()=>()=>wallMap.dispose(),[wallMap]);
 useEffect(()=>()=>roofMap.dispose(),[roofMap]);
 useEffect(()=>()=>stoneMap.dispose(),[stoneMap]);
 useEffect(()=>()=>frontFallback.dispose(),[frontFallback]);
 useEffect(()=>()=>sideFallback.dispose(),[sideFallback]);
 useEffect(()=>()=>upperFallback.dispose(),[upperFallback]);
 const field=photoUrl?.startsWith('blob:')&&depth?.digest===house.photoDigest?depth:null;
 const meshes=useMemo(()=>houseMeshes(house,depthSign,field),[house,depthSign,field]);
 const trims=useMemo(()=>roofTrimSegments(house,depthSign),[house,depthSign]);
 const seams=useMemo(()=>house.roofMaterial==='metal'?metalSeamSegments(house,depthSign):[],[house,depthSign]);
 const gutters=useMemo(()=>gutterSegments(house,depthSign),[house,depthSign]);
 const downspouts=useMemo(()=>downspoutSegments(house,depthSign),[house,depthSign]);
 const trimColor=house.trimColor??'#e8e6df';
 useEffect(()=>()=>{for(const g of Object.values(meshes))g.dispose();},[meshes]);
 return <group name="photo-derived-house">
  <mesh name="calibrated-front-wall" geometry={meshes.front} castShadow receiveShadow><meshStandardMaterial key={texture?'textured':'procedural'} side={THREE.DoubleSide} map={texture??frontFallback} roughness={.93}/></mesh>
  <mesh name="material-sided-house-walls" geometry={meshes.walls} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} map={wallMap} roughness={.95}/></mesh>
  {meshes.stone.getAttribute('position').count>0&&<mesh name="stone-house-plinth" geometry={meshes.stone} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} map={photographedStone??stoneMap} roughness={.97}/></mesh>}
  {meshes.side.getAttribute('position').count>0&&<mesh name="calibrated-side-wall" geometry={meshes.side} castShadow receiveShadow><meshStandardMaterial key={side?'textured':'procedural'} side={THREE.DoubleSide} map={side??sideFallback} roughness={.95}/></mesh>}
  <mesh name="photo-house-upper" geometry={meshes.upper} castShadow receiveShadow><meshStandardMaterial key={upper?'textured':'procedural'} side={THREE.DoubleSide} map={upper??upperFallback} roughness={.94}/></mesh>
  <mesh name="textured-house-roof" geometry={meshes.roof} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} map={roofMap} roughness={house.roofMaterial==='metal'?.72:.94} metalness={house.roofMaterial==='metal'?.08:0}/></mesh>
  <mesh name="house-soffit-under-eaves" geometry={meshes.soffit} castShadow receiveShadow><meshStandardMaterial color={trimColor} side={THREE.DoubleSide} roughness={.82}/></mesh>
  {trims.map(([from,to],i)=><RoofTrim key={i} from={from} to={to} color={trimColor}/>)}
  {gutters.map(([from,to],i)=><RoofTrim key={'gutter'+i} from={from} to={to} color={trimColor} name="house-eave-gutter" thickness={.22}/>)}
  {downspouts.map(([from,to],i)=><RoofTrim key={'downspout'+i} from={from} to={to} color={trimColor} name="house-downspout" thickness={.17}/>)}
  {seams.map(([from,to],i)=><MetalSeam key={i} from={from} to={to} color={house.roofColor??'#535657'}/>)}
  <EntrySteps house={house} depthSign={depthSign} stoneMap={photographedStone??stoneMap}/>
  {retainedOpenings(house).map((o,i)=>{
   const b=o.box,w=(b.right-b.left)*house.width,h=(b.bottom-b.top)*house.height;
   return <group name={'photo-'+o.kind+'-'+i} key={i} position={[(b.left+b.right)*house.width/2,(1-(b.top+b.bottom)/2)*house.height,depthSign*frontOffsetAt(house,(b.left+b.right)/2)]}>
    <mesh name="recessed-opening-photo" position={[0,0,depthSign*.24]} castShadow receiveShadow>
     <planeGeometry args={[w,h]}>
      <bufferAttribute attach="attributes-uv" args={[new Float32Array([b.left,1-b.top,b.right,1-b.top,b.left,1-b.bottom,b.right,1-b.bottom]),2]}/>
     </planeGeometry>
     <meshStandardMaterial key={texture?'textured':'plain'} side={THREE.DoubleSide} map={texture} color={texture?'white':o.kind==='door'?'#59564e':'#597184'} roughness={o.kind==='door'?.72:.24} metalness={o.kind==='window'?.15:0}/>
    </mesh>
    {[-1,1].map(d=><group key={'reveal'+d}>
     <mesh name="opening-side-reveal" position={[d*w/2,0,depthSign*.12]} castShadow receiveShadow><boxGeometry args={[.075,h,.24]}/><meshStandardMaterial color={trimColor} roughness={.88}/></mesh>
     <mesh name="opening-head-sill-reveal" position={[0,d*h/2,depthSign*.12]} castShadow receiveShadow><boxGeometry args={[w,.075,.24]}/><meshStandardMaterial color={trimColor} roughness={.88}/></mesh>
    </group>)}
    {[-1,1].map(d=><group key={d}><mesh castShadow position={[d*w/2,0,0]}><boxGeometry args={[.10,h,.27]}/><meshStandardMaterial color={trimColor}/></mesh>
     <mesh castShadow position={[0,d*h/2,0]}><boxGeometry args={[w+.10,.10,d<0?.38:.27]}/><meshStandardMaterial color={trimColor}/></mesh></group>)}
    {o.kind==='window'&&<group position={[0,0,depthSign*.22]}>
     <mesh name="window-vertical-mullion" castShadow><boxGeometry args={[.055,h,.055]}/><meshStandardMaterial color={trimColor} roughness={.7}/></mesh>
     <mesh name="window-horizontal-mullion" castShadow><boxGeometry args={[w,.055,.055]}/><meshStandardMaterial color={trimColor} roughness={.7}/></mesh>
    </group>}
    {o.kind==='door'&&<mesh name="door-handle" position={[w*.34,-h*.03,depthSign*.175]} castShadow><sphereGeometry args={[.07,10,8]}/><meshStandardMaterial color="#bcaa75" metalness={.72} roughness={.3}/></mesh>}
   </group>;
  })}
 </group>;
}
