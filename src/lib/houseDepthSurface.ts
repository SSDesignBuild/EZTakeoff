import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { HouseDepth } from './houseDepth';

export const PHOTO_CAMERA_DISTANCE=3;
export const PHOTO_CAMERA_FOV=40;

/** Place each sample on its original camera ray so a front view preserves the photograph. */
export function houseDepthSurface(field:HouseDepth,viewAspect:number){
 const {width,height,depth,aspect}=field;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>192||height>192||
    depth.length!==width*height||!Number.isFinite(aspect)||aspect<=0||!Number.isFinite(viewAspect)||viewAspect<=0){
  throw Error('Invalid photo-depth grid.');
 }
 const halfHeight=PHOTO_CAMERA_DISTANCE*Math.tan(PHOTO_CAMERA_FOV*Math.PI/360)*.95*Math.min(1,viewAspect/aspect);
 const halfWidth=halfHeight*aspect;
 const positions=new Float32Array(width*height*3),uv=new Float32Array(width*height*2);
 const triangles:number[]=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,u=x/(width-1),v=1-y/(height-1);
  const z=(depth[i]/255-.5)*.95;
  const scale=(PHOTO_CAMERA_DISTANCE-z)/PHOTO_CAMERA_DISTANCE;
  positions.set([(2*u-1)*halfWidth*scale,(2*v-1)*halfHeight*scale,z],3*i);
  uv.set([u,v],2*i);
 }
 function triangle(a:number,b:number,c:number){
  // Separate abrupt occlusion edges, where connecting a nearby eave to the sky creates long false surfaces.
  if(Math.max(depth[a],depth[b],depth[c])-Math.min(depth[a],depth[b],depth[c])<=42)triangles.push(a,b,c);
 }
 for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){
  const a=y*width+x,b=a+1,c=a+width,d=c+1;
  if(Math.abs(depth[a]-depth[d])<Math.abs(depth[b]-depth[c])){
   triangle(a,c,d);triangle(a,d,b);
  }else{
   triangle(a,c,b);triangle(c,d,b);
  }
 }
 const mesh=new BufferGeometry();
 mesh.setAttribute('position',new Float32BufferAttribute(positions,3));
 mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
 mesh.setIndex(triangles);
 return mesh;
}
