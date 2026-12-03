import type {staffClient} from './staffLibrary';

type StaffAuth=NonNullable<typeof staffClient>['auth'];
type Purpose='invite'|'recovery';
type Invitation={kind:'session';purpose:Purpose;access:string;refresh:string}|{kind:'token';purpose:Purpose;token:string}|{kind:'invalid'};
const marker='ez-staff-invite-setup-v1';

export function readStaffInvitation(search:string,hash:string):Invitation|null {
  const query=new URLSearchParams(search),fragment=new URLSearchParams(hash.replace(/^#/,''));
  const fragmentType=fragment.get('type'),queryType=query.get('type');
  if(fragmentType==='invite'||fragmentType==='recovery'){
    const access=fragment.get('access_token'),refresh=fragment.get('refresh_token');
    if(access&&refresh)return {kind:'session',purpose:fragmentType,access,refresh};
  }
  const token=query.get('token_hash');
  if((queryType==='invite'||queryType==='recovery')&&token)return {kind:'token',purpose:queryType,token};
  if(fragment.size||queryType||query.has('error')||query.has('code'))return {kind:'invalid'};
  return null;
}

export async function confirmStaffInvitation(auth:Pick<StaffAuth,'getUser'|'verifyOtp'|'setSession'>,invitation:Invitation|null,storage:Storage) {
  const invalid=()=>new Error('This link is invalid or has expired. Open the latest invitation or password reset email.');
  const [savedPurpose,savedId,savedPhase]=(storage.getItem(marker)??'').split(':');
  let purpose:Purpose=savedPurpose==='recovery'?'recovery':'invite',expected=savedId;
  if(invitation){
    storage.removeItem(marker);
    if(invitation.kind==='invalid')throw invalid();
    purpose=invitation.purpose;
    if(invitation.kind==='session'){
      const {data:verified,error}=await auth.getUser(invitation.access);
      if(error||!verified.user?.email_confirmed_at||(purpose==='invite'&&!verified.user.invited_at))throw invalid();
      const {data,error:sessionError}=await auth.setSession({access_token:invitation.access,refresh_token:invitation.refresh});
      if(sessionError||data.user?.id!==verified.user.id)throw invalid();
      expected=verified.user.id;
    }else{
      const {data,error}=await auth.verifyOtp({type:purpose,token_hash:invitation.token});
      if(error||!data.user)throw invalid();
      expected=data.user.id;
    }
  }
  if(!expected)throw invalid();
  const {data,error}=await auth.getUser();
  if(error||data.user?.id!==expected||!data.user?.email_confirmed_at||!data.user.email||(purpose==='invite'&&!data.user.invited_at))throw invalid();
  const passwordSaved=!invitation&&savedPhase==='password-saved';
  storage.setItem(marker,purpose+':'+expected+(passwordSaved?':password-saved':''));
  return {id:data.user.id,email:data.user.email,purpose,passwordSaved};
}

export function markStaffPasswordSaved(storage:Storage,recipient:{purpose:Purpose;id:string}){
  storage.setItem(marker,recipient.purpose+':'+recipient.id+':password-saved');
}
export function finishStaffInvitation(storage:Storage){storage.removeItem(marker);}
