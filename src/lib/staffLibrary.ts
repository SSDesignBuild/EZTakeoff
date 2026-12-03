import { createClient } from '@supabase/supabase-js';
import type { ConsultationProject } from './consultationProject';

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

export async function reviewRpc<T>(name:'sns_review_create'|'sns_review_list'|'sns_review_revoke'|'sns_review_accept'|
  'sns_review_open'|'sns_review_check'|'sns_review_view'|'sns_review_submit',args:Record<string,unknown>):Promise<T> {
  const {data,error}=await client().rpc(name,args);
  if(error)throw Error(error.message);
  return data as T;
}
