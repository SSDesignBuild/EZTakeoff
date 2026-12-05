import type {HouseWall} from './houseContext';
export type PhotoPoint={x:number;y:number};
export const PHOTO_EXCLUSION_KINDS=['Existing deck','Stairs','Railing','Patio cover','Furniture','AC unit','Vegetation','Other obstruction'] as const;
export type PhotoExclusionKind=typeof PHOTO_EXCLUSION_KINDS[number]|'Protected area';
export type PhotoExclusion={kind:PhotoExclusionKind;left:number;top:number;right:number;bottom:number;outline?:PhotoPoint[]};
export type FacadeCalibration={version:1;edgeIndex:number;quad:PhotoPoint[];wallLengthFt:number;wallHeightFt:number;exclusions?:PhotoExclusion[]};
/** Selection coordinates are normalized against the original unaltered photo. */
export function makePhotoExclusion(a:PhotoPoint,b:PhotoPoint,kind:PhotoExclusionKind):PhotoExclusion{
 const e={kind,left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)};
 return validatePhotoExclusions([e])[0];
}
export function validatePhotoExclusions(raw:unknown):PhotoExclusion[]{
 if(raw===undefined)return [];if(!Array.isArray(raw)||raw.length>24)throw Error('At most 24 photo exclusions are supported.');
 return raw.map(e=>{if(!e||(e.kind!=='Protected area'&&!PHOTO_EXCLUSION_KINDS.includes(e.kind))||![e.left,e.top,e.right,e.bottom].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)||e.right-e.left<.005||e.bottom-e.top<.005)throw Error('Mark a valid area of the photograph.');
  if(e.outline!==undefined){
   if(!Array.isArray(e.outline)||e.outline.length<3||e.outline.length>48||!e.outline.every((p:PhotoPoint)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=e.left&&p.x<=e.right&&p.y>=e.top&&p.y<=e.bottom))throw Error('Invalid exclusion outline.');
   const area=e.outline.reduce((sum:number,p:PhotoPoint,i:number)=>{const q=e.outline[(i+1)%e.outline.length];return sum+p.x*q.y-q.x*p.y;},0);
   if(Math.abs(area)<.0001)throw Error('Trace a larger area around the object.');
  }
  return {kind:e.kind,left:e.left,top:e.top,right:e.right,bottom:e.bottom,...(e.outline?{outline:e.outline}:{})};});
}
export function outlineExclusion(points:PhotoPoint[],kind:PhotoExclusionKind):PhotoExclusion{
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 return validatePhotoExclusions([{kind,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys),outline:points}])[0];
}
function contains(p:PhotoPoint,e:PhotoExclusion):boolean{
 if(p.x<e.left||p.x>e.right||p.y<e.top||p.y>e.bottom)return false;
 if(!e.outline)return true;
 let inside=false;
 for(let i=0,j=e.outline.length-1;i<e.outline.length;j=i++){
  const a=e.outline[i],b=e.outline[j];
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
export function isExcludedPhotoPoint(p:PhotoPoint,exclusions:readonly PhotoExclusion[]):boolean{
 let removed=false;
 for(const e of exclusions)if(contains(p,e)){if(e.kind==='Protected area')return false;removed=true;}
 return removed;
}
export function rectifiedFallbackUV(u:number,v:number,wallLengthFt:number,wallHeightFt:number,tileWidthFt:number,tileHeightFt:number){const wrap=(n:number)=>n-Math.floor(n);return {x:wrap(u*wallLengthFt/tileWidthFt),y:1-wrap((1-v)*wallHeightFt/tileHeightFt)};}

const cross=(a:PhotoPoint,b:PhotoPoint,c:PhotoPoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
/** Ordered clockwise: top left, top right, bottom right, bottom left in image coordinates. */
export function validatePhotoQuad(raw:unknown):PhotoPoint[]{
 if(!Array.isArray(raw)||raw.length!==4)throw Error('Select all four facade corners.');
 const p=raw.map(v=>{if(!v||typeof v.x!=='number'||typeof v.y!=='number'||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<0||v.x>1||v.y<0||v.y>1)throw Error('Corner must be inside the photograph.');return {x:v.x,y:v.y};});
 if(!p.every((a,i)=>cross(a,p[(i+1)%4],p[(i+2)%4])>1e-5))throw Error('Select a convex facade in top-left, top-right, bottom-right, bottom-left order.');
 if(p[0].y+p[1].y>=p[2].y+p[3].y||p[0].x+p[3].x>=p[1].x+p[2].x)throw Error('Facade orientation is reversed.');return p;
}
/** Map a rectified wall point to the source photograph, using the four-point projective transform. */
export function photoHomography(raw:unknown){const [a,b,c,d]=validatePhotoQuad(raw);const dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x,dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;let g=0,h=0;if(Math.abs(dx3)+Math.abs(dy3)>1e-10){const det=dx1*dy2-dx2*dy1;if(Math.abs(det)<1e-10)throw Error('Facade perspective is degenerate.');g=(dx3*dy2-dx2*dy3)/det;h=(dx1*dy3-dx3*dy1)/det;}if(Math.min(1,1+g,1+h,1+g+h)<1e-5)throw Error('Facade is too oblique to rectify.');return (u:number,v:number)=>{const w=1+g*u+h*v;return {x:((b.x-a.x+g*b.x)*u+(d.x-a.x+h*d.x)*v+a.x)/w,y:((b.y-a.y+g*b.y)*u+(d.y-a.y+h*d.y)*v+a.y)/w};};}
export function readFacadeCalibration(raw:unknown,wall:HouseWall):FacadeCalibration|null{try{const c=typeof raw==='string'?JSON.parse(raw):raw as any;if(c?.version!==1||c.edgeIndex!==wall.edgeIndex||!Number.isFinite(c.wallLengthFt)||!Number.isFinite(c.wallHeightFt)||Math.abs(c.wallLengthFt-wall.lengthFt)>.01||Math.abs(c.wallHeightFt-wall.heightFt)>.01)return null;const quad=validatePhotoQuad(c.quad);photoHomography(quad);const exclusions=validatePhotoExclusions(c.exclusions);return {version:1,edgeIndex:wall.edgeIndex,quad,wallLengthFt:wall.lengthFt,wallHeightFt:wall.heightFt,...(exclusions.length?{exclusions}:{})};}catch{return null;}}
/** CPU rectification at a bounded resolution. Source stays local; no image encoded in project JSON. */
export function rectifyFacade(image:HTMLImageElement,c:FacadeCalibration,fallback?:{canvas:HTMLCanvasElement;widthFt:number;heightFt:number},nearby=false){
 const source=document.createElement('canvas'),scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));source.width=Math.max(2,Math.round(image.naturalWidth*scale));source.height=Math.max(2,Math.round(image.naturalHeight*scale));const ctx=source.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Photo processing is unavailable.');ctx.drawImage(image,0,0,source.width,source.height);const sourcePixels=ctx.getImageData(0,0,source.width,source.height).data;
 const pixels=nearby?repairPhotoPixels(sourcePixels,source.width,source.height,c.exclusions??[]):sourcePixels;
 const exclusions=validatePhotoExclusions(c.exclusions);const tile=fallback?.canvas;const tileContext=tile?.getContext('2d',{willReadFrequently:true});const tilePixels=tile&&tileContext?tileContext.getImageData(0,0,tile.width,tile.height).data:null;if(exclusions.length&&(!fallback||!tilePixels||fallback.widthFt<=0||fallback.heightFt<=0))throw Error('An explicit siding approximation is required for excluded photo regions.');
 const canvas=document.createElement('canvas'),unit=1024/Math.max(c.wallLengthFt,c.wallHeightFt);canvas.width=Math.max(32,Math.round(c.wallLengthFt*unit));canvas.height=Math.max(32,Math.round(c.wallHeightFt*unit));const out=canvas.getContext('2d');if(!out)throw Error('Photo processing is unavailable.');const data=out.createImageData(canvas.width,canvas.height),sample=photoHomography(c.quad);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const u=x/(canvas.width-1),v=y/(canvas.height-1),p=sample(u,v),idx=(y*canvas.width+x)*4;
 // Never invent hidden architectural geometry: replace selected pixels with the chosen procedural siding only.
 if(!nearby&&isExcludedPhotoPoint(p,exclusions)&&fallback&&tile&&tilePixels){const uv=rectifiedFallbackUV(u,v,c.wallLengthFt,c.wallHeightFt,fallback.widthFt,fallback.heightFt),sx=Math.min(tile.width-1,Math.floor(uv.x*tile.width)),sy=Math.min(tile.height-1,Math.floor(uv.y*tile.height)),k=(sy*tile.width+sx)*4;data.data.set(tilePixels.subarray(k,k+4),idx);continue;}
 const sx=Math.min(source.width-1,Math.max(0,p.x*(source.width-1))),sy=Math.min(source.height-1,Math.max(0,p.y*(source.height-1))),x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(x0+1,source.width-1),y1=Math.min(y0+1,source.height-1),dx=sx-x0,dy=sy-y0;for(let k=0;k<4;k++)data.data[idx+k]=pixels[(y0*source.width+x0)*4+k]*(1-dx)*(1-dy)+pixels[(y0*source.width+x1)*4+k]*dx*(1-dy)+pixels[(y1*source.width+x0)*4+k]*(1-dx)*dy+pixels[(y1*source.width+x1)*4+k]*dx*dy;}
 out.putImageData(data,0,0);return canvas;
}


export function photoRemovalMask(w:number,h:number,masks:readonly PhotoExclusion[]){
 const selected=new Uint8Array(w*h);
 const protectedAreas=masks.filter(e=>e.kind==='Protected area');
 for(const m of masks){
  if(m.kind==='Protected area')continue;
  for(let y=Math.max(0,Math.floor(m.top*(h-1)));y<=Math.min(h-1,Math.ceil(m.bottom*(h-1)));y++){
   for(let x=Math.max(0,Math.floor(m.left*(w-1)));x<=Math.min(w-1,Math.ceil(m.right*(w-1)));x++)
    {
     const q={x:x/(w-1),y:y/(h-1)};
     if(contains(q,m)&&!protectedAreas.some(area=>contains(q,area)))selected[y*w+x]=1;
    }
  }
 }
 return selected;
}
/** Refill only outlined source pixels. Prefer siding from the same image row, with the
 * nearest clean column kept vertically aligned so horizontal courses stay in register. */
export function repairPhotoPixels(source:Uint8ClampedArray,w:number,h:number,masks:readonly PhotoExclusion[]){
 const out=new Uint8ClampedArray(source);
 if(!masks.length)return out;
 const selected=photoRemovalMask(w,h,masks);
 for(let y=0;y<h;y++)for(let x=0;x<w;){
  if(!selected[y*w+x]){x++;continue;}
  const first=x;
  while(x<w&&selected[y*w+x])x++;
  const left=first-1,right=x;
  for(let i=first;i<right;i++){
   const dLeft=left>=0?i-left:Infinity,dRight=right<w?right-i:Infinity;
   const sourceAt=(edge:number,offset:number,dir:number)=>{
    let col=edge+dir*((offset-1)%Math.max(1,Math.round(w*.045)));
    if(col<0||col>=w||selected[y*w+col])col=edge;
    return 4*(y*w+col);
   };
   const a=left>=0?sourceAt(left,dLeft,-1):-1,b=right<w?sourceAt(right,dRight,1):-1;
   const dst=4*(y*w+i);
   if(a>=0||b>=0){
    const blend=a<0?1:b<0?0:Math.max(0,Math.min(1,.5+(dLeft-dRight)/Math.max(4,w*.035)));
    for(let c=0;c<3;c++)out[dst+c]=(a>=0?source[a+c]:0)*(1-blend)+(b>=0?source[b+c]:0)*blend;
   }else{
    let off=1;
    while(off<h&&!(y-off>=0&&!selected[(y-off)*w+i])&&!(y+off<h&&!selected[(y+off)*w+i]))off++;
    const row=y-off>=0&&!selected[(y-off)*w+i]?y-off:y+off;
    if(row<h)for(let c=0;c<3;c++)out[dst+c]=source[4*(row*w+i)+c];
   }
  }
 }
 return out;
}
