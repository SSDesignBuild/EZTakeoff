import {parcelChoices,type ParcelChoice,type SiteSource} from './propertySitePlan';
export type CountyParcelMetadata={id:string;name:string;reference:string;date:string;count:number};
type CountyParcelDataset=CountyParcelMetadata&{geo:{type:'FeatureCollection';features:unknown[]}};
const DB='sns-authorized-county-parcels',STORE='counties';
const MAX_BYTES=100*1024*1024,MAX_FEATURES=200000;
export function normalizeParcelAddress(raw:string){
 const abbr:Record<string,string>={street:'st',road:'rd',avenue:'ave',drive:'dr',lane:'ln',court:'ct',circle:'cir',boulevard:'blvd',highway:'hwy',place:'pl',terrace:'ter',square:'sq',parkway:'pkwy',north:'n',south:'s',east:'e',west:'w'};
 return raw.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).map(w=>abbr[w]??w).join(' ');
}
export function parcelAddressMatches(address:string,id:string,query:string){
 const a=normalizeParcelAddress(address),q=normalizeParcelAddress(query);if(!q)return false;
 if(normalizeParcelAddress(id)===q)return true;
 if(!a)return false;
 // Full word prefixes accommodate city/state/ZIP on either input, without matching 12 to 123.
 return a===q||a.startsWith(q+' ')||q.startsWith(a+' ');
}
export function makeCountyParcelDataset(input:unknown,source:Pick<SiteSource,'name'|'date'|'reference'>):CountyParcelDataset{
 const name=source.name.trim(),reference=source.reference.trim(),date=source.date;
 if(!name||name.length>180||!reference||reference.length>250||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('Enter county data provider, authorized download reference and data date before saving the library.');
 const d=input as {type?:string;features?:unknown[]};if(d?.type!=='FeatureCollection'||!Array.isArray(d.features)||d.features.length<1||d.features.length>MAX_FEATURES)throw Error('Use an authorized county GeoJSON FeatureCollection containing up to 200,000 features.');
 const features:unknown[]=[];for(const [index,f] of d.features.entries()){if(!f||typeof f!=='object')continue;const sourceFeature=f as {id?:string|number;properties?:Record<string,unknown>};const choices=parcelChoices({type:'FeatureCollection',features:[{...sourceFeature,id:sourceFeature.id??`record-${index+1}`}]});if(!choices.length)continue;const c=choices[0];const g=(f as {geometry?:{type:string;coordinates:unknown}}).geometry;if(!g||!c.id||!Array.isArray(g.coordinates))continue;
 // Deliberately discard assessor names, values, owner mailing addresses and all other attributes.
 features.push({type:'Feature',properties:{PARCELID:c.id,ADDRESS:c.address},geometry:{type:g.type,coordinates:g.coordinates}});
 }
 if(!features.length)throw Error('No parcel polygons found in this export.');const geo={type:'FeatureCollection' as const,features};if(new Blob([JSON.stringify(geo)]).size>MAX_BYTES)throw Error('Sanitized county export exceeds 100 MB; split it into smaller geographic areas.');
 return {id:JSON.stringify([name,reference]),name,reference,date,count:features.length,geo};
}
export function lookupCountyParcels(dataset:CountyParcelDataset,query:string):ParcelChoice[]{
 if(!query.trim())return [];const out:ParcelChoice[]=[];
 for(const f of dataset.geo.features){const c=parcelChoices({type:'FeatureCollection',features:[f]})[0];if(c&&parcelAddressMatches(c.address,c.id,query))out.push(c);if(out.length>=50)break;}
 return out;
}
const open=()=>new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{req.result.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error??Error('County library unavailable.'));});
async function tx<T>(mode:IDBTransactionMode,fn:(store:IDBObjectStore,done:(v:T)=>void)=>void):Promise<T>{const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction(STORE,mode);let result:T;t.oncomplete=()=>{db.close();resolve(result);};t.onabort=t.onerror=()=>{db.close();reject(t.error??Error('Parcel library operation failed.'));};try{fn(t.objectStore(STORE),v=>{result=v;});}catch(e){t.abort();reject(e);}});}
export function storeCountyDataset(dataset:CountyParcelDataset):Promise<void>{return tx('readwrite',(s,done)=>{s.put(dataset);done(undefined);});}
export function listCountyDatasets():Promise<CountyParcelMetadata[]>{return tx('readonly',(s,done)=>{const rows:CountyParcelMetadata[]=[];const q=s.openCursor();q.onsuccess=()=>{const c=q.result;if(!c){done(rows);return;}const {id,name,reference,date,count}=c.value as CountyParcelDataset;rows.push({id,name,reference,date,count});c.continue();};});}
export function loadCountyDataset(id:string):Promise<CountyParcelDataset|null>{return tx('readonly',(s,done)=>{const r=s.get(id);r.onsuccess=()=>done(r.result??null);});}
export function removeCountyDataset(id:string):Promise<void>{return tx('readwrite',(s,done)=>{s.delete(id);done(undefined);});}
export async function searchCountyLibrary(address:string){
 return tx<{choice:ParcelChoice;source:CountyParcelMetadata}[]>('readonly',(store,done)=>{
  const matches:{choice:ParcelChoice;source:CountyParcelMetadata}[]=[];
  const request=store.openCursor();
  request.onsuccess=()=>{
   const cursor=request.result;
   if(!cursor){done(matches);return;}
   const county=cursor.value as CountyParcelDataset;
   const {id,name,reference,date,count}=county;
   for(const choice of lookupCountyParcels(county,address)){
    matches.push({choice,source:{id,name,reference,date,count}});
    if(matches.length>=50){done(matches);return;}
   }
   cursor.continue();
  };
 });
}
