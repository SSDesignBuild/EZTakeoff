import {staffClient} from './staffLibrary';
import {currentCloudUser} from './consultationCloud';
import {sanitizeConstructionPreferences,type PreferenceValues} from './constructionPreferences';

export interface CompanyDefaults {
  revision:number;
  editable:boolean;
  preferences:PreferenceValues;
}

/** Read-only legacy company defaults while the two identity stores are migrated.
 * Never ask for a second password or write to the old backend in the app. */
export async function companyConstructionDefaults():Promise<CompanyDefaults|null>{
  if(!staffClient)return null;
  const estimatorEmail=currentCloudUser()?.email?.trim().toLowerCase();
  if(!estimatorEmail)return null;
  const {data:session,error:sessionError}=await staffClient.auth.getSession();
  if(sessionError)throw sessionError;
  if(!session.session)return null;
  const {data:user,error:userError}=await staffClient.auth.getUser();
  if(userError||user.user?.email?.trim().toLowerCase()!==estimatorEmail)return null;
  const {data,error}=await staffClient.rpc('ez_construction_defaults',{});
  if(error)throw Error(error.message);
  if(!data||!Number.isInteger(data.revision)||typeof data.editable!=='boolean')throw Error('Could not read company defaults.');
  return {...data,preferences:sanitizeConstructionPreferences(data.preferences)};
}
