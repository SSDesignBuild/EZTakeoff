import {staffClient} from './staffLibrary';
import {sanitizeConstructionPreferences,type PreferenceValues} from './constructionPreferences';

export interface CompanyDefaults {
  revision:number;
  editable:boolean;
  preferences:PreferenceValues;
}

export async function companyConstructionDefaults(update?:{revision:number;preferences:PreferenceValues}):Promise<CompanyDefaults|null>{
  if(!staffClient)return null;
  const {data:session,error:sessionError}=await staffClient.auth.getSession();
  if(sessionError)throw sessionError;
  if(!session.session)return null;
  const args=update?{p_expected:update.revision,p_preferences:sanitizeConstructionPreferences(update.preferences)}:{};
  const {data,error}=await staffClient.rpc('ez_construction_defaults',args);
  if(error)throw Error(error.message);
  if(!data||!Number.isInteger(data.revision)||typeof data.editable!=='boolean')throw Error('Could not read company defaults.');
  return {...data,preferences:sanitizeConstructionPreferences(data.preferences)};
}
