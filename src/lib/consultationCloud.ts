import type { ConsultationClient, ConsultationProject } from './consultationProject';
import {createEstimateHandoff,parseEstimateResponse,type EstimateHandoffV1} from './estimatingBridge';
import { estimatorContacts } from './estimatorContact';

/**
 * S&S Estimator Supabase Auth + RLS design store.
 * Publishable keys are public by definition; service role is NEVER exposed.
 * The server's design revision trigger and row policies remain authoritative.
 * Customer house photos stay in local IndexedDB until a private upload is explicitly selected.
 */
const URL_ROOT=String(import.meta.env.VITE_SUPABASE_URL??'').replace(/\/$/,'');
const PUBLISHABLE=String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY??'');
let hostOrigin='';
export const currentEstimatorHost=()=>hostOrigin;
let hostedSession:AuthSession|null=null;
const SESSION_KEY='sns-estimator-cloud-session-v1';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Keep in sync with the Estimator's src/app/permissions.js VALID_ROLES.
const approvedRoles=new Set(['admin','manager','sales_rep','installer','subcontractor','marketing','office_staff']);
const approvalMessage='Your account is waiting for admin approval. An admin must approve your account and assign a role before you can sign in.';
type AuthSession={
 access_token:string;refresh_token:string;expires_at:number;
 user:{id:string;email?:string};
};
export type CloudDesignRecord={
 id:string;quote_id:string|null;owner_id:string;current_revision:number;
 accepted_revision:number|null;design_json:ConsultationProject & {estimateHandoff?:EstimateHandoffV1};
 updated_at:string;
};
export const cloudConfigured=()=>Boolean(URL_ROOT&&PUBLISHABLE);
const storage=()=>{
 try{return window.sessionStorage;}catch{return null;}
};
const store=(s:AuthSession|null)=>{
 const target=storage();if(!target)return;
  const previous=read()?.user.id;
 if(!s)target.removeItem(SESSION_KEY);
 else target.setItem(SESSION_KEY,JSON.stringify(s));
  if(previous!==s?.user.id)window.dispatchEvent(new Event('estimator-session-changed'));
};
const read=():AuthSession|null=>{
 if(hostedSession)return hostedSession;
 try{
  const s=storage()?.getItem(SESSION_KEY);
  if(!s)return null;
  const data=JSON.parse(s) as AuthSession;
  return data?.access_token&&data?.refresh_token&&uuid.test(data?.user?.id??'')?data:null;
 }catch{return null;}
};
const decode=async (response:Response)=>{
 const payload=await response.json().catch(()=>null) as Record<string,unknown>|null;
 if(!response.ok){
  const message=String(payload?.msg??payload?.error_description??payload?.message??payload?.error??'Request failed');
  throw new Error(message.slice(0,360));
 }
 return payload;
};
const authPost=async(path:string,body:Record<string,string>)=>{
 if(!cloudConfigured())throw new Error('Cloud connection is not configured.');
 const response=await fetch(URL_ROOT+'/auth/v1/'+path,{
  method:'POST',headers:{apikey:PUBLISHABLE,'Content-Type':'application/json'},
  body:JSON.stringify(body),
 });
 return decode(response);
};
const parseSession=(data:Record<string,unknown>|null):AuthSession=>{
 const u=data?.user as Record<string,unknown>|undefined;
 if(typeof data?.access_token!=='string'||typeof data?.refresh_token!=='string'||
   typeof u?.id!=='string'||!uuid.test(u.id))throw new Error('Invalid Estimator login response.');
 return {
  access_token:data.access_token,
  refresh_token:data.refresh_token,
  expires_at:Date.now()+Math.max(60,Number(data.expires_in??3600))*1000,
  user:{id:u.id,email:typeof u.email==='string'?u.email:undefined},
 };
};
async function verifiedUser(token:string){
 const result=await decode(await fetch(URL_ROOT+'/auth/v1/user',{headers:{apikey:PUBLISHABLE,Authorization:'Bearer '+token},cache:'no-store'}));
 if(typeof result?.id!=='string'||!uuid.test(result.id))throw Error('Your Estimator session is unavailable.');
 return {id:result.id,email:typeof result.email==='string'?result.email:undefined};
}
async function requireApprovedRole(token:string,userId:string){
 const params=new URLSearchParams({select:'id,role',id:'eq.'+userId,limit:'1'});
 const result=await decode(await fetch(URL_ROOT+'/rest/v1/profiles?'+params,{
  headers:{apikey:PUBLISHABLE,Authorization:'Bearer '+token},cache:'no-store',
 }));
 if(!Array.isArray(result))throw Error('Estimator account approval could not be verified.');
 const profile=result.find(row=>row?.id===userId);
 if(!approvedRoles.has(profile?.role))throw Error(approvalMessage);
}
export async function estimatorHostSession(token:string,origin:string,stillCurrent:()=>boolean){
 const user=await verifiedUser(token);
 if(!stillCurrent())throw Error('Session changed.');
 await requireApprovedRole(token,user.id);
 if(!stillCurrent())throw Error('Session changed.');
 const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
 const expires=Number(payload.exp)*1000;
 if(!Number.isFinite(expires)||expires<=Date.now())throw Error('Your Estimator session expired.');
 hostOrigin=origin;
 hostedSession={access_token:token,refresh_token:'',expires_at:expires,user};
 return user;
}
export function clearEstimatorHost(){hostOrigin='';hostedSession=null;}
export function estimatorHostExpiry(){return hostedSession?.expires_at??0;}
export async function validateWorkspaceUser(){
 const saved=await session();
 const user=await verifiedUser(saved.access_token);
 if(user.id!==saved.user.id)throw Error('Your Estimator session changed. Sign in again.');
 return user;
}
export const currentCloudUser=()=>read()?.user??null;
/** A short-lived JWT for the Estimator's read-only pricing iframe. The EZ
 * origin alone retains the rotating refresh token. */
export async function estimatorPricingAccessToken(expectedUserId:string){
 const current=await session();
 if(current.user.id!==expectedUserId||current.expires_at<=Date.now()+5000)
  throw Error('Your Estimator account changed. Sign in again before pricing.');
 return current.access_token;
}
type ContactQuote={id:string;status:string;created_at:string;updated_at:string;cash_price:number|null;financing_price:number|null};
export class EstimatorLeadAccessError extends Error {}
export interface EstimatorQuoteStart {
 id:string;client:ConsultationClient;ghlContactId:string;sold:boolean;
 designs:{id:string;current_revision:number}[];
}
export async function readEstimatorQuoteStart(id:string):Promise<EstimatorQuoteStart>{
 if(!uuid.test(id))throw Error('Invalid Estimator quote link.');
 const owned=await rest('rpc/sns_my_quote_ids_v404','POST',{});
 if(!Array.isArray(owned)||!owned.includes(id))throw Error('This quote is unavailable to this Estimator account.');
 const quoteQuery=new URLSearchParams({id:'eq.'+id,limit:'1',select:'id,customer_name,customer_phone,customer_email,address:quote_data->customer->>address,ghl_contact_id,status,sold_at'});
 const designQuery=new URLSearchParams({quote_id:'eq.'+id,select:'id,current_revision',order:'updated_at.desc'});
 const [quotes,designs]=await Promise.all([rest('quotes?'+quoteQuery),rest('quote_designs?'+designQuery)]);
 if(!Array.isArray(quotes)||quotes.length!==1||quotes[0].id!==id||!Array.isArray(designs))throw Error('This quote is unavailable to this Estimator account.');
 const row=quotes[0];
 const field=(value:unknown)=>typeof value==='string'?value:'';
 return {id,ghlContactId:field(row.ghl_contact_id),sold:!!row.sold_at||['sold','won','closed won','completed'].includes(field(row.status).toLowerCase()),
  client:{name:field(row.customer_name),address:field(row.address),email:field(row.customer_email),phone:field(row.customer_phone)},
  designs:designs.filter(d=>uuid.test(d.id)&&Number.isInteger(d.current_revision))};
}
export async function listContactQuotes(contactId:string,id?:string):Promise<ContactQuote[]>{
 let result:unknown;
 try {
  result=await rest('rpc/sns_contact_quote_choices_v440','POST',{p_contact_id:contactId,p_quote_id:id??null});
 }catch(error){
  // Earlier Estimator installations can still list quotes visible to this rep.
  if(!/schema cache|could not find the function/i.test(error instanceof Error?error.message:''))throw error;
  const visible=await rest('rpc/sns_my_quote_ids_v404','POST',{});
  if(!Array.isArray(visible))throw Error('Estimator quote access could not be verified.');
  const params=new URLSearchParams({select:'id,status,created_at,updated_at,cash_price,financing_price',ghl_contact_id:'eq.'+contactId,
   sold_at:'is.null',order:'created_at.desc',limit:'50'});
  if(id)params.set('id','eq.'+id);
  const rows=await rest('quotes?'+params);
  if(!Array.isArray(rows))throw Error('Estimator returned an invalid quote list.');
  result=rows.filter(row=>visible.includes(row.id));
 }
 if(!Array.isArray(result))throw Error('Estimator returned an invalid quote list.');
 return result;
}
export async function findEstimatorContacts(term:string,signal:AbortSignal){
 const s=await session();
 const response=await fetch(URL_ROOT+'/rest/v1/rpc/sns_ghl_customer_quickfill_v404',{
  method:'POST',signal,cache:'no-store',
  headers:{apikey:PUBLISHABLE,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({p_search:term.trim(),p_limit:12}),
 });
 if(signal.aborted)throw signal.reason;
 if(response.status===401){
  if(read()?.access_token===s.access_token)store(null);
  throw new EstimatorLeadAccessError('Sign in to Estimator again to load leads.');
 }
 if(response.status===403)throw new EstimatorLeadAccessError('This Estimator account does not have access to the lead directory.');
 return estimatorContacts(await decode(response));
}
export async function signInEstimator(email:string,password:string){
 if(!email.trim()||!password)throw new Error('Email and password required.');
 const data=await authPost('token?grant_type=password',{email:email.trim(),password});
 const session=parseSession(data);
 await requireApprovedRole(session.access_token,session.user.id);
 store(session);return session.user;
}
let refreshing:{token:string;request:Promise<AuthSession>}|undefined;
async function session(){
 const saved=read();if(!saved)throw new Error('Sign in using your Estimator account.');
 if(saved===hostedSession){
  if(saved.expires_at<=Date.now())throw Error('Your Estimator session expired.');
  await requireApprovedRole(saved.access_token,saved.user.id);
  return saved;
 }
 if(saved.expires_at>=Date.now()+60000){
  await requireApprovedRole(saved.access_token,saved.user.id);
  return saved;
 }
 if(refreshing?.token===saved.refresh_token)return refreshing.request;
 const request=authPost('token?grant_type=refresh_token',{refresh_token:saved.refresh_token}).then(async data=>{
  if(read()?.refresh_token!==saved.refresh_token)throw Error('Estimator sign-in changed. Try again.');
  const next=parseSession(data);
  await requireApprovedRole(next.access_token,next.user.id);
  if(read()?.refresh_token!==saved.refresh_token)throw Error('Estimator sign-in changed. Try again.');
  store(next);return next;
 }).catch(error=>{
  if(read()?.refresh_token===saved.refresh_token)store(null);
  throw error;
 }).finally(()=>{if(refreshing?.request===request)refreshing=undefined;});
 refreshing={token:saved.refresh_token,request};
 return request;
}
async function rest(path:string,method='GET',body?:unknown){
 const s=await session();
 const headers:Record<string,string>={
  apikey:PUBLISHABLE,Authorization:'Bearer '+s.access_token,
  Accept:'application/json',
 };
 if(body!==undefined)headers['Content-Type']='application/json';
 if(method!=='GET')headers.Prefer='return=representation';
 const result=await fetch(URL_ROOT+'/rest/v1/'+path,{
  method,headers,body:body===undefined?undefined:JSON.stringify(body),
 });
 return decode(result);
}
export async function mayRecoverUnassignedDrafts(){
 const role:unknown=await rest('rpc/current_user_role','POST',{});
 return role==='admin';
}
export async function signOutEstimator(){
 const current=read();
 store(null);
 if(!current||!cloudConfigured())return;
 try{await fetch(URL_ROOT+'/auth/v1/logout',{method:'POST',headers:{
  apikey:PUBLISHABLE,Authorization:'Bearer '+current.access_token,
 }});}catch{/* Local token already cleared; remote request may be offline. */}
}
export async function listEstimatorDesigns(designId?:string):Promise<CloudDesignRecord[]>{
 const params=new URLSearchParams({select:'id,quote_id,owner_id,current_revision,accepted_revision,design_json,updated_at',order:'updated_at.desc',limit:designId?'1':'100'});
 if(designId){
  if(!uuid.test(designId))throw Error('Invalid Estimator design link.');
  params.set('id','eq.'+designId);
 }
 const result=await rest('quote_designs?'+params);
 if(!Array.isArray(result))throw Error('Estimator returned an invalid design list.');
 const rows=result as CloudDesignRecord[];
 return designId?rows.filter(row=>row.id===designId&&row.design_json?.id===designId):rows;
}
export function publicDesignSnapshot(project:ConsultationProject):CloudDesignRecord['design_json']{
 const {pendingEstimatorQuoteId:_localQuote,...saved}=project;
 const design={...saved,estimatingResponse:null,photoPresent:false};
 const snapshot={...design,estimateHandoff:{...createEstimateHandoff(project),exportedAt:project.updatedAt}};
 // The existing server enforces 1 MiB on jsonb::text. Preserve the original
 // save path for large legacy designs. Review & export still has their full scope.
 const bytes=new TextEncoder().encode(JSON.stringify(snapshot,null,1)).length;
 return bytes<=1048576?snapshot:design;
}
function comparableSnapshot(value:unknown):string{
 return JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)
  ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
}
const pendingSoldImageRepairs=new Set<string>();

async function repairSoldDesignImageOnOpen(record:CloudDesignRecord){
 const account=currentCloudUser()?.id;
 const {id,quote_id:quote,current_revision:revision}=record;
 if(!account||!quote)return;
 const key=[account,id,revision].join('/');
 if(pendingSoldImageRepairs.has(key))return;
 pendingSoldImageRepairs.add(key);
 try{
  const allowed:unknown=await rest('rpc/sns_sold_job_image_repair_v1','POST',{p_design:id,p_revision:revision});
  if(allowed!==true||currentCloudUser()?.id!==account)return;
  const [saved]=await listEstimatorDesigns(id);
  if(!saved||saved.quote_id!==quote||saved.current_revision!==revision||
     saved.design_json.schemaVersion!==1||currentCloudUser()?.id!==account)return;
  await prepareEstimatorDesignImage(saved,account);
 }catch{
  // The staff action Prepare job image remains available after interruption.
 }finally{pendingSoldImageRepairs.delete(key);}
}

export async function openPricedEstimatorDesign(record:CloudDesignRecord){
 const {estimateHandoff:_savedScope,...design}=record.design_json;
 const project={...design,pendingEstimatorQuoteId:record.quote_id??undefined,photoPresent:false,estimatingResponse:null};
 if(!record.quote_id)return {project,priceUnavailable:false};
 void repairSoldDesignImageOnOpen(record);
 try{
  const result=await rest('rpc/sns_read_design_price_v1','POST',{p_design:record.id,p_revision:record.current_revision});
  if(!result)return {project,priceUnavailable:false};
  const pricing=parseEstimateResponse(JSON.stringify(result),project,'authenticated-rpc');
  if(pricing.externalEstimateId!==record.quote_id)throw Error('Mismatched quote.');
  return {project:{...project,estimatingResponse:pricing},priceUnavailable:false};
 }catch{return {project,priceUnavailable:true};}
}
export async function saveEstimatorDesign(project:ConsultationProject,
 cloudRevision:number|null,quoteId:string|null):Promise<CloudDesignRecord>{
 if(!uuid.test(project.id))throw new Error('A valid design ID is required.');
 if(quoteId!==null&&!uuid.test(quoteId))throw new Error('Quote ID must be a valid UUID.');
 if(project.ghlContactId&&quoteId&&!(await listContactQuotes(project.ghlContactId,quoteId)).length)
  throw Error('Choose an open quote for this lead under your Estimator account.');
 const payload=publicDesignSnapshot(project);
 let result:unknown;
 if(cloudRevision===null){
  const s=await session();
  result=await rest('quote_designs','POST',{
   id:project.id,owner_id:s.user.id,quote_id:quoteId,
   current_revision:1,design_json:payload,
  });
 }else{
  if(!Number.isInteger(cloudRevision)||cloudRevision<1)throw new Error('Invalid cloud revision.');
  const [current]=await listEstimatorDesigns(project.id);
  if(current?.current_revision!==cloudRevision)throw Error('Cloud save conflict. Load the latest saved design before editing.');
  const changed=comparableSnapshot(current.design_json)!==comparableSnapshot(payload);
  if(!changed&&(!quoteId||quoteId===current.quote_id))return current;
  const identifier=encodeURIComponent(project.id);
  const match='quote_designs?id=eq.'+identifier+'&current_revision=eq.'+cloudRevision;
  const update:Record<string,unknown>={
   current_revision:changed?cloudRevision+1:cloudRevision,design_json:payload,
  };
  if(quoteId)update.quote_id=quoteId;
  result=await rest(match,'PATCH',update);
 }
 const rows=Array.isArray(result)?result as CloudDesignRecord[]:[];
 if(rows.length!==1)throw new Error('Cloud save conflict or access denied. Refresh the design before editing again.');
 return rows[0];
}
export const isValidQuoteId=(value:string)=>uuid.test(value);

const PHOTO_BUCKET='sns-design-private';
/** The Estimator backend opt-in confirms its immutable revision image policies are installed. */
export async function prepareEstimatorDesignImage(record:CloudDesignRecord,expectedUser:string){
 if(!uuid.test(record.id)||record.id!==record.design_json.id||
    !Number.isSafeInteger(record.current_revision)||record.current_revision<1)throw Error('Invalid saved design revision.');
 const revision=record.current_revision;
 const imageState=():Promise<unknown>=>rest('rpc/sns_design_image_state_v1','POST',{p_design:record.id,p_revision:revision});
 const state=await imageState();
 if(state==='ready')return;
 if(state!=='pending')throw Error('The saved revision is unavailable for a job image.');
 const {renderQuoteDesign}=await import('../components/renderQuoteDesign');
 const image=await renderQuoteDesign(record.design_json);
 const s=await session();
 if(s.user.id!==expectedUser)throw Error('The Estimator account changed while preparing the design image.');
 if(image.type!=='image/png'||image.size>10*1024*1024)throw Error('The rendered design exceeds the job image limit.');
 const path=URL_ROOT+'/storage/v1/object/'+PHOTO_BUCKET+'/'+record.id+'/revision-'+revision+'.png';
 const response=await fetch(path,{method:'POST',headers:{apikey:PUBLISHABLE,Authorization:'Bearer '+s.access_token,
  'Content-Type':'image/png','x-upsert':'false'},body:image});
 if(!response.ok && await imageState()!=='ready')
  throw Error('The revision image could not be saved to private Estimator storage.');
}
const PHOTO_NAME='house-photo';
const allowedImages=new Set(['image/jpeg','image/png','image/webp']);
/** Explicit opt-in: cloud photo transfer never occurs as part of a design JSON save. */
export async function uploadEstimatorHousePhoto(designId:string,photo:Blob):Promise<void>{
 if(!uuid.test(designId))throw new Error('Invalid design identifier.');
 if(!allowedImages.has(photo.type)||photo.size>10*1024*1024||photo.size<1)
  throw new Error('Cloud images must be JPG, PNG or WebP and no larger than 10 MB.');
 const s=await session();
 const path=URL_ROOT+'/storage/v1/object/'+PHOTO_BUCKET+'/'+designId+'/'+PHOTO_NAME;
 const response=await fetch(path,{method:'POST',headers:{
  apikey:PUBLISHABLE,Authorization:'Bearer '+s.access_token,
  'Content-Type':photo.type,'x-upsert':'true',
 },body:photo});
 if(!response.ok){
  const data=await response.json().catch(()=>null) as Record<string,unknown>|null;
  throw new Error(String(data?.message??data?.error??'Private photo upload failed').slice(0,240));
 }
}
/** Object is always private and only retrievable with a user JWT and RLS. */
export async function downloadEstimatorHousePhoto(designId:string):Promise<Blob|null>{
 if(!uuid.test(designId))throw new Error('Invalid design identifier.');
 const s=await session();
 const path=URL_ROOT+'/storage/v1/object/authenticated/'+PHOTO_BUCKET+'/'+designId+'/'+PHOTO_NAME;
 const response=await fetch(path,{headers:{apikey:PUBLISHABLE,Authorization:'Bearer '+s.access_token}});
 if(response.status===404)return null;
 if(!response.ok)throw new Error('Private cloud photo could not be accessed with this account.');
 const photo=await response.blob();
 if(!allowedImages.has(photo.type)||photo.size>10*1024*1024)throw new Error('Invalid cloud photograph.');
 return photo;
}

// Owner-only review RPCs use the same authenticated Estimator session. Guest
// access uses a random capability in POST bodies, not an Estimator session.
export async function ownerReviewRpc<T>(name:'sns_review_create'|'sns_review_list'|'sns_review_revoke'|'sns_review_accept'|'sns_review_accept_priced_v1'|'sns_review_preview_snapshot_v1',body:Record<string,unknown>):Promise<T>{return await rest('rpc/'+name,'POST',body) as T;}
export async function guestReviewRpc<T>(name:'sns_review_open'|'sns_review_check'|'sns_review_view'|'sns_review_visit_v1'|'sns_review_submit',body:Record<string,unknown>):Promise<T>{
 if(!cloudConfigured())throw new Error('Client review is not configured.');
 const response=await fetch(URL_ROOT+'/rest/v1/rpc/'+name,{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',headers:{apikey:PUBLISHABLE,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw new Error('This review link is invalid, expired, revoked or unavailable.');
 return await response.json() as T;
}
