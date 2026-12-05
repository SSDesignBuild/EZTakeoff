import {cachePhotoDepth,localPhotoDigest,photoHash,readPhotoDepthState} from './consultationPhoto';
import {modelInputSize} from './houseDepthPixels';

export type HouseDepth={width:number;height:number;aspect:number;depth:Uint8Array;digest:string};
function matches(value:unknown,digest:string):value is HouseDepth{
 const d=value as HouseDepth|undefined;
 return !!d&&d.digest===digest&&Number.isInteger(d.width)&&Number.isInteger(d.height)&&d.width>=2&&d.height>=2&&
  d.width<=192&&d.height<=192&&Number.isFinite(d.aspect)&&d.aspect>0&&d.depth instanceof Uint8Array&&d.depth.length===d.width*d.height;
}
export async function readHouseDepth(projectId:string,photoUrl:string){
 const [source,digest]=await Promise.all([readPhotoDepthState(projectId),localPhotoDigest(photoUrl)]);
 return source.photo&&matches(source.depth,digest)?source.depth:null;
}
export async function generateHouseDepth(projectId:string,photoUrl:string,signal:AbortSignal,onProgress:(message:string)=>void):Promise<HouseDepth>{
 const [source,digest]=await Promise.all([readPhotoDepthState(projectId),localPhotoDigest(photoUrl)]);
 if(!source.photo||await photoHash(source.photo)!==digest)throw Error('The project photo changed. Reopen it and try again.');
 if(matches(source.depth,digest))return source.depth;
 signal.throwIfAborted();
 const bitmap=await createImageBitmap(source.photo);
 let pixels:ImageData;
 const aspect=bitmap.width/bitmap.height;
 try{
  const {width,height}=modelInputSize(bitmap.width,bitmap.height),canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('This browser could not read the photo.');
  ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,width,height);pixels=ctx.getImageData(0,0,width,height);
 }finally{bitmap.close();}
 signal.throwIfAborted();
 const worker=new Worker(new URL('./houseDepth.worker.ts',import.meta.url),{type:'module'});
 let timer=0;
 let abort=()=>{};
 try{
  const depth=await new Promise<HouseDepth>((resolve,reject)=>{
   abort=()=>reject(new DOMException('Cancelled','AbortError'));
   signal.addEventListener('abort',abort,{once:true});
   timer=window.setTimeout(()=>reject(Error('The depth preview timed out on this device.')),180000);
   worker.onerror=()=>reject(Error('This browser could not start the local depth model.'));
   worker.onmessage=({data})=>{
    if(data.status){onProgress(data.status);return;}
    if(data.error){reject(Error(data.error));return;}
    const result={...data.result,digest,aspect};
    matches(result,digest)?resolve(result):reject(Error('Invalid depth preview.'));
   };
   worker.postMessage(pixels,[pixels.data.buffer]);
  });
  signal.throwIfAborted();
  if(!await cachePhotoDepth(projectId,source.version,depth))throw Error('The photo changed before the preview was saved.');
  return depth;
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate();}
}
