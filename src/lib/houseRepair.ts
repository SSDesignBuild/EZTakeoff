import {accountStorageKey} from './workspaceAccount';
import {cachePhotoRepair,localPhotoDigest,photoHash,readPhotoDepthState,readPhotoRepair} from './consultationPhoto';
import {openingMask,type PhotoHouse} from './photoHouseModel';
import type {PhotoExclusion} from './housePhotoFacade';

export function houseRepairMasks(house:PhotoHouse){
 return [...house.exclusions,...house.openings.filter(o=>!o.keep).map(o=>openingMask(house,o.box))];
}
export function houseRepairKey(house:PhotoHouse){
 const masks=houseRepairMasks(house);
 return house.photoDigest&&masks.some(m=>m.kind!=='Protected area')?JSON.stringify(['lama-512-v1',house.photoDigest,masks]):null;
}
export async function readHouseRepair(projectId:string,photoUrl:string,house:PhotoHouse){
 const key=houseRepairKey(house);
 return key&&photoUrl.startsWith('blob:')&&await localPhotoDigest(photoUrl)===house.photoDigest?readPhotoRepair(projectId,key):null;
}
function infer(pixels:ImageData,masks:PhotoExclusion[],signal:AbortSignal,onProgress:(status:string)=>void):Promise<Uint8ClampedArray<ArrayBuffer>>{
 signal.throwIfAborted();
 const worker=new Worker(new URL('./houseRepair.worker.ts',import.meta.url),{type:'module'});
 return new Promise((resolve,reject)=>{
  const stop=()=>{worker.terminate();clearTimeout(timer);signal.removeEventListener('abort',abort);};
  const fail=(error:Error)=>{stop();reject(error);};
  const abort=()=>fail(new DOMException('Cancelled','AbortError'));
  const timer=window.setTimeout(()=>fail(Error('Object removal timed out on this device.')),180000);
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=()=>fail(Error('This browser could not start object removal.'));
  worker.onmessage=({data})=>{
   if(data.status){onProgress(data.status);return;}
   if(data.error){fail(Error(data.error));return;}
   if(!(data.result instanceof Uint8ClampedArray)||data.result.length!==pixels.width*pixels.height*4){fail(Error('Invalid object-removal result.'));return;}
   stop();resolve(data.result);
  };
  try{worker.postMessage({pixels,masks},[pixels.data.buffer]);}catch(e){fail(e instanceof Error?e:Error('Unable to start object removal.'));}
 });
}
export async function generateHouseRepair(projectId:string,photoUrl:string,house:PhotoHouse,signal:AbortSignal,onProgress:(status:string)=>void){
 const key=houseRepairKey(house),workspace=accountStorageKey('sns-consultation-media');
 if(!key)return null;
 const cached=await readHouseRepair(projectId,photoUrl,house);
 if(cached)return cached;
 if(!photoUrl.startsWith('blob:')||await localPhotoDigest(photoUrl)!==house.photoDigest)throw Error('The source photograph changed.');
 const source=await readPhotoDepthState(projectId);
 if(!source.photo||await photoHash(source.photo)!==house.photoDigest)throw Error('Reopen the current property photo.');
 signal.throwIfAborted();
 const bitmap=await createImageBitmap(source.photo);
 // The upload flow bounds stored photos at 2,400 px. Keep every stored source pixel at its native resolution.
 if(bitmap.width*bitmap.height>10000000){bitmap.close();throw Error('Resize this older photo before removing objects.');}
 const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx){bitmap.close();throw Error('Unable to process this photo.');}
 try{ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);}finally{bitmap.close();}
 const result=await infer(ctx.getImageData(0,0,canvas.width,canvas.height),houseRepairMasks(house),signal,onProgress);
 signal.throwIfAborted();
 ctx.putImageData(new ImageData(result,canvas.width,canvas.height),0,0);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not save the edited photo.')),'image/png'));
 signal.throwIfAborted();
 if(accountStorageKey('sns-consultation-media')!==workspace)throw Error('The signed-in workspace changed.');
 if(!await cachePhotoRepair(projectId,source.version,key,blob))throw Error('The photo changed before the edit could be saved.');
 return blob;
}
