import {accountStorageKey} from './workspaceAccount';
/** House photographs remain local in IndexedDB until a secure project-media backend is configured. */
const DB_NAME='sns-consultation-media';
const STORE='home-photos';
const MAX_INPUT_BYTES=18*1024*1024;
const SUPPORTED=new Set(['image/jpeg','image/png','image/webp']);
let lastDigest:{url:string;value:Promise<string>}|undefined;
export const photoHash=async(blob:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
export function localPhotoDigest(url:string){
 if(!url.startsWith('blob:'))throw Error('A local property photograph is required.');
 if(lastDigest?.url===url)return lastDigest.value;
 const value=fetch(url).then(response=>response.blob()).then(photoHash);
 lastDigest={url,value};return value;
}
const openDb=(name=accountStorageKey(DB_NAME))=>new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{
    const db=req.result;
    if(!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error??new Error('Cannot open photo storage.'));
});
const transact=async <T>(mode:IDBTransactionMode,action:(store:IDBObjectStore,done:(value:T)=>void)=>void):Promise<T>=>{
  const db=await openDb();
  return new Promise<T>((resolve,reject)=>{
    let result:T;
    const tx=db.transaction(STORE,mode);
    tx.oncomplete=()=>{db.close();resolve(result);};
    tx.onerror=()=>{db.close();reject(tx.error??new Error('Photo storage failed.'));};
    tx.onabort=()=>{db.close();reject(tx.error??new Error('Photo storage aborted.'));};
    action(tx.objectStore(STORE),(value)=>{result=value;});
  });
};
export const readHousePhoto=(projectId:string):Promise<Blob|null>=>transact('readonly',(store,done)=>{
  const req=store.get(projectId);
  req.onsuccess=()=>done(req.result instanceof Blob?req.result:null);
  req.onerror=()=>{throw req.error;};
});
export const deleteHousePhoto=(projectId:string):Promise<void>=>transact('readwrite',(store,done)=>{
  store.delete(projectId);store.delete([projectId,'depth']);store.delete([projectId,'repairs']);store.delete([projectId,'photoVersion']);done(undefined);
});
export function readPhotoDepthState(projectId:string){
 return transact<{photo?:Blob;version?:string;depth:unknown}>('readonly',(store,done)=>{
  const source=store.get(projectId),version=store.get([projectId,'photoVersion']),depth=store.get([projectId,'depth']);
  depth.onsuccess=()=>done({photo:source.result,version:version.result,depth:depth.result});
 });
}
export function cachePhotoDepth(projectId:string,version:string|undefined,depth:unknown){
 return transact<boolean>('readwrite',(store,done)=>{
  const photo=store.getKey(projectId),generation=store.get([projectId,'photoVersion']);
  generation.onsuccess=()=>{
   if(photo.result===undefined||generation.result!==version){done(false);return;}
   store.put(depth,[projectId,'depth']);done(true);
  };
 });
}
type RepairRecord={key:string;blob:Blob};
export const readPhotoRepair=(projectId:string,key:string)=>transact<Blob|null>('readonly',(store,done)=>{
 const request=store.get([projectId,'repairs']);
 request.onsuccess=()=>done((request.result as RepairRecord[]|undefined)?.find(r=>r.key===key&&r.blob instanceof Blob)?.blob??null);
});
export const cachePhotoRepair=(projectId:string,version:string|undefined,key:string,blob:Blob)=>transact<boolean>('readwrite',(store,done)=>{
 const source=store.getKey(projectId),generation=store.get([projectId,'photoVersion']),existing=store.get([projectId,'repairs']);
 existing.onsuccess=()=>{
  if(source.result===undefined||generation.result!==version){done(false);return;}
  const prior=Array.isArray(existing.result)?(existing.result as RepairRecord[]).filter(r=>r.key!==key).slice(-2):[];
  store.put([...prior,{key,blob}],[projectId,'repairs']);done(true);
 };
});
export const saveHousePhoto=async (projectId:string,file:File):Promise<{bytes:number;type:string}>=>{
  const account=accountStorageKey(DB_NAME);
  if(!SUPPORTED.has(file.type))throw new Error('Use a JPG, PNG or WebP photograph.');
  if(file.size>MAX_INPUT_BYTES)throw new Error('Photo exceeds 18 MB. Choose a smaller file.');
  let blob:Blob=file;
  // Resize oversized phone photos before saving. Do not store base64 in
  // localStorage, because that would silently destroy deck project state.
  if(typeof createImageBitmap==='function'){
    const bitmap=await createImageBitmap(file);
    try{
      const maxSide=2400;
      const ratio=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
      if(ratio<1 || file.size>3*1024*1024){
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
        canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
        const ctx=canvas.getContext('2d');
        if(!ctx)throw new Error('Unable to resize this photograph.');
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        blob=await new Promise<Blob>((resolve,reject)=>
          canvas.toBlob((result)=>result?resolve(result):reject(new Error('Photo conversion failed.')),'image/jpeg',0.88));
      }
    }finally{bitmap.close();}
  }
  if(accountStorageKey(DB_NAME)!==account)throw Error('Your workspace changed. Select the photo again in the correct design.');
  await transact<void>('readwrite',(store,done)=>{
   store.put(blob,projectId);store.put(crypto.randomUUID(),[projectId,'photoVersion']);store.delete([projectId,'depth']);store.delete([projectId,'repairs']);done(undefined);
  });
  return {bytes:blob.size,type:blob.type};
};

// Copy the source and its versioned depth cache as one unit after the cloud
// has confirmed this account can access the matching design.
export async function recoverLegacyPhoto(id:string,account:string){
 const name=accountStorageKey(DB_NAME);
 if(name!==DB_NAME+':'+account)return;
 const db=await openDb(DB_NAME);
 const keys:IDBValidKey[]=[id,[id,'photoVersion'],[id,'depth'],[id,'repairs']];
 const data=await new Promise<unknown[]>((resolve,reject)=>{
  const tx=db.transaction(STORE),requests=keys.map(k=>tx.objectStore(STORE).get(k));
  tx.oncomplete=()=>{db.close();resolve(requests.map(r=>r.result));};
  tx.onabort=tx.onerror=()=>{db.close();reject(tx.error);};
 });
 if(!(data[0] instanceof Blob)||accountStorageKey(DB_NAME)!==name)return;
 await transact<void>('readwrite',(store,done)=>{
  const existing=store.getKey(id);
  existing.onsuccess=()=>{if(existing.result===undefined)keys.forEach((key,i)=>{if(data[i]!==undefined)store.put(data[i],key);});done(undefined);};
 });
}
