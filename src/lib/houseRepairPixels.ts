import {photoRemovalMask,type PhotoExclusion} from './housePhotoFacade';

export const REPAIR_SIZE=512;
const limit=(n:number,max:number)=>Math.max(0,Math.min(max,n));
/** Use a square crop and reflect its padding. This keeps roof lines and deck boards in proportion. */
export function prepareHouseRepair(source:Uint8ClampedArray,w:number,h:number,masks:readonly PhotoExclusion[]){
 const selected=photoRemovalMask(w,h,masks);
 let l=w,r=-1,t=h,b=-1;
 for(let i=0;i<selected.length;i++)if(selected[i]){
  const x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 if(r<l)return null;
 const span=Math.min(Math.max(w,h),Math.max(96,Math.ceil(Math.max(r-l+1,b-t+1)*1.7)));
 const start=(a:number,z:number,len:number)=>span>len?(len-span)/2:limit(Math.floor((a+z+1-span)/2),len-span);
 const left=start(l,r,w),top=start(t,b,h),size=REPAIR_SIZE,plane=size*size,input=new Float32Array(4*plane);
 const reflect=(v:number,max:number)=>{const n=(v%(2*max)+2*max)%(2*max);return Math.min(max-1,n<max?n:2*max-1-n);};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const sx=reflect(Math.floor(left+(x+.5)*span/size),w),sy=reflect(Math.floor(top+(y+.5)*span/size),h),p=sy*w+sx,k=y*size+x;
  if(selected[p]){input[3*plane+k]=1;continue;}
  for(let channel=0;channel<3;channel++)input[channel*plane+k]=source[p*4+channel]/255;
 }
 // Hide a narrow halo from the model so anti-aliased outlines do not seed a second roof edge.
 // The original high-resolution mask still controls exactly which finished pixels can change.
 const mask=input.slice(plane*3);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x;
  if(mask[i])continue;
  let near=false;
  for(let dy=-2;dy<=2&&!near;dy++)for(let dx=-2;dx<=2;dx++){
   if(mask[limit(y+dy,size-1)*size+limit(x+dx,size-1)]){near=true;break;}
  }
  if(near){input[i]=input[plane+i]=input[2*plane+i]=0;input[3*plane+i]=1;}
 }
 return {input,selected,span,left,top};
}

/** The generated region can approximate hidden surfaces. Protected and unselected pixels always come from the immutable input. */
export function compositeHouseRepair(source:Uint8ClampedArray,w:number,plan:NonNullable<ReturnType<typeof prepareHouseRepair>>,prediction:Float32Array){
 const size=REPAIR_SIZE,plane=size*size;
 if(prediction.length!==3*plane)throw Error('Unexpected object-removal result.');
 const result=new Uint8ClampedArray(source);
 for(let i=0;i<plan.selected.length;i++)if(plan.selected[i]){
  const sx=limit(((i%w+.5-plan.left)/plan.span)*size-.5,size-1);
  const sy=limit(((Math.floor(i/w)+.5-plan.top)/plan.span)*size-.5,size-1);
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(size-1,x0+1),y1=Math.min(size-1,y0+1),u=sx-x0,v=sy-y0;
  for(let c=0;c<3;c++){
   const row=c*plane,p=(x:number,y:number)=>prediction[row+y*size+x];
   const value=(1-v)*((1-u)*p(x0,y0)+u*p(x1,y0))+v*((1-u)*p(x0,y1)+u*p(x1,y1));
   if(!Number.isFinite(value))throw Error('Incomplete object-removal result.');
   result[i*4+c]=value*255;
  }
 }
 return result;
}
