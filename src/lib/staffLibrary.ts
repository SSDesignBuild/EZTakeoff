import { createClient } from '@supabase/supabase-js';
import type { ConsultationProject } from './consultationProject';
import type { SubPayRate, SubPayResult, SubPaySchedule } from './subPay';

const url = import.meta.env.VITE_EZTAKEOFF_SUPABASE_URL;
const key = import.meta.env.VITE_EZTAKEOFF_SUPABASE_PUBLISHABLE_KEY;
export const staffClient = url && key ? createClient(url, key, {
  auth: { storageKey: 'ez-staff-session-v1', storage: window.sessionStorage, detectSessionInUrl: false },
}) : null;

export interface StaffDesign {
  id: string;
  owner_id: string;
  current_revision: number;
  design_json: ConsultationProject;
}
function client() {
  if (!staffClient) throw Error('Staff library is unavailable.');
  return staffClient;
}
export async function listStaffDesigns() {
  const {data,error} = await client().from('ez_projects')
    .select('id,owner_id,current_revision,design_json').order('updated_at', {ascending:false});
  if (error) throw error;
  return data as StaffDesign[];
}
export async function saveStaffDesign(design:ConsultationProject, expected:number) {
  const {data,error} = await client().rpc('ez_save_project', {
    p_id:design.id, p_expected:expected, p_design:{...design, photoPresent:false, estimatingResponse:null},
  }).single<StaffDesign>();
  if (error) throw error;
  return data;
}
export async function staffRevisions(id:string) {
  const {data,error} = await client().from('ez_project_revisions').select('revision,saved_at')
    .eq('project_id',id).order('revision',{ascending:false});
  if (error) throw error;
  return data as {revision:number;saved_at:string}[];
}
export function staffPhotos() { return client().storage.from('ez-property-photos'); }

/**
 * Store an immutable, staff-only subcontractor-pay snapshot for a design
 * revision. The database RPC re-validates the schedule revision, quantities,
 * line totals and staff role before accepting it; this client never writes to
 * a public/client-review table.
 */
export async function saveSubPaySnapshot(designId:string, revision:number, snapshot:SubPayResult) {
  const {data,error}=await client().rpc('ez_save_sub_pay_snapshot',{
    p_design_id:designId,p_revision:revision,p_snapshot:snapshot,
  });
  if(error)throw error;
  return data as SubPayResult;
}

export async function getSubPaySchedule():Promise<SubPaySchedule> {
  const {data,error}=await client().rpc('ez_sub_pay_schedule');
  if(error)throw error;
  if(!data||typeof data!=='object'||!Number.isInteger(Number((data as {revision?:unknown}).revision))||!Array.isArray((data as {rates?:unknown}).rates))
    throw Error('Could not read the private sub-pay schedule.');
  return {
    revision:Number((data as {revision:number}).revision),
    rates:(data as {rates:SubPayRate[]}).rates.map(row=>({
      key:String(row.key),category:String(row.category),item:String(row.item),unit:String(row.unit),unitPay:Number(row.unitPay),active:row.active!==false,
    })),
  };
}

export async function saveSubPaySchedule(expectedRevision:number,rates:readonly SubPayRate[]):Promise<SubPaySchedule> {
  const {data,error}=await client().rpc('ez_save_sub_pay_schedule',{
    p_expected_revision:expectedRevision,
    p_rates:rates.map(row=>({key:row.key,category:row.category,item:row.item,unit:row.unit,unitPay:row.unitPay,active:row.active!==false})),
  });
  if(error)throw error;
  if(!data||typeof data!=='object'||!Array.isArray((data as {rates?:unknown}).rates))throw Error('The private sub-pay schedule response was invalid.');
  return {
    revision:Number((data as {revision:number}).revision),
    rates:(data as {rates:SubPayRate[]}).rates.map(row=>({
      key:String(row.key),category:String(row.category),item:String(row.item),unit:String(row.unit),unitPay:Number(row.unitPay),active:row.active!==false,
    })),
  };
}

export async function reviewRpc<T>(name:'sns_review_create'|'sns_review_list'|'sns_review_revoke'|'sns_review_accept'|
  'sns_review_open'|'sns_review_check'|'sns_review_view'|'sns_review_submit',args:Record<string,unknown>):Promise<T> {
  const {data,error}=await client().rpc(name,args);
  if(error)throw Error(error.message);
  return data as T;
}
