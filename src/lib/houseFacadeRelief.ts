import {createContext} from 'react';
import type {HouseDepth} from './houseDepth';
import {isExcludedPhotoPoint,photoHomography,type PhotoPoint} from './housePhotoFacade';
import {openingMask,retainedOpenings,retainedSections,visibleSide,type PhotoHouse} from './photoHouseModel';

/** Available only inside the on-device Studio tree. A renderer must also receive the same explicit blob URL. */
export const PrivateDepthContext=createContext<{url:string;field:HouseDepth}|null>(null);

export function facadeRelief(h:PhotoHouse,field:HouseDepth,face:'front'|'side'){
 if(!h.photoDigest||h.photoDigest!==field.digest)return null;
 const side=face==='side'?visibleSide(h):null;
 if(face==='side'&&!side)return null;
 const project=photoHomography(side?.quad??h.quad),width=side?.depth??h.width,height=h.height;
 const sections=side?[{from:0,to:1}]:retainedSections(h);
 const openings=side?[]:retainedOpenings(h).map(o=>o.box);
 const masks=[...h.exclusions,...h.openings.filter(o=>!o.keep).map(o=>openingMask(h,o.box))];
 const pixel=(x:number,y:number)=>field.depth[y*field.width+x];
 function sample(p:PhotoPoint){
  const x=Math.max(0,Math.min(1,p.x))*(field.width-1),y=Math.max(0,Math.min(1,p.y))*(field.height-1);
  const ix=Math.floor(x),iy=Math.floor(y);
  const jx=Math.min(ix+1,field.width-1),jy=Math.min(iy+1,field.height-1),dx=x-ix,dy=y-iy;
  const a=pixel(ix,iy),b=pixel(jx,iy),c=pixel(ix,jy),d=pixel(jx,jy);
  return {z:(a*(1-dx)+b*dx)*(1-dy)+(c*(1-dx)+d*dx)*dy,jump:Math.max(a,b,c,d)-Math.min(a,b,c,d)};
 }
 function margin(u:number,v:number){
  const section=sections.find(s=>u>=s.from&&u<=s.to);
  if(!section)return 0;
  let distance=Math.min((u-section.from)*width,(section.to-u)*width,v*height,(1-v)*height);
  for(const box of openings){
   const dx=Math.max(box.left-u,0,u-box.right)*width,dy=Math.max(box.top-v,0,v-box.bottom)*height;
   distance=Math.min(distance,Math.hypot(dx,dy));
  }
  return Math.max(0,Math.min(1,distance/.4));
 }
 const samples:{x:number;y:number;z:number}[]=[];
 for(let row=0;row<14;row++)for(let col=0;col<20;col++){
  const u=(col+.5)/20,v=(row+.5)/14,p=project(u,v);
  if(!margin(u,v)||isExcludedPhotoPoint(p,masks))continue;
  const {z,jump}=sample(p);
  if(jump<=42)samples.push({...p,z});
 }
 if(samples.length<5)return null;
 // Inverse depth on a real plane is affine in image coordinates. Remove the trend of the calibrated wall
 // so its oblique angle isn't interpreted again as relief. Fit a second time without foreground outliers.
 function fit(points:typeof samples){
  const count=points.length,mx=points.reduce((s,p)=>s+p.x,0)/count,my=points.reduce((s,p)=>s+p.y,0)/count,mz=points.reduce((s,p)=>s+p.z,0)/count;
  let xx=0,yy=0,xy=0,xz=0,yz=0;
  for(const p of points){const x=p.x-mx,y=p.y-my,z=p.z-mz;xx+=x*x;yy+=y*y;xy+=x*y;xz+=x*z;yz+=y*z;}
  const det=xx*yy-xy*xy;
  const a=det>1e-12?(xz*yy-yz*xy)/det:0,b=det>1e-12?(yz*xx-xz*xy)/det:0;
  return (p:PhotoPoint)=>mz+a*(p.x-mx)+b*(p.y-my);
 }
 const first=fit(samples),errors=samples.map(p=>Math.abs(p.z-first(p))).sort((a,b)=>a-b);
 const core=samples.filter(p=>Math.abs(p.z-first(p))<=Math.max(3,3*errors[Math.floor(errors.length/2)]));
 const plane=core.length>=5?fit(core):first;
 const amplitude=Math.min(1.25,width*.06,height*.12);
 return (u:number,v:number)=>{
  const edge=margin(u,v);
  if(edge===0)return 0;
  const p=project(u,v);
  if(isExcludedPhotoPoint(p,masks))return 0;
  const {z,jump}=sample(p);
  const stability=Math.max(0,Math.min(1,(42-jump)/16));
  return amplitude*edge*stability*Math.max(-1,Math.min(1,(z-plane(p))/40));
 };
}
