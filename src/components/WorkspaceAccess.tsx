import {useEffect,useState,type ReactNode} from 'react';
import {clearEstimatorHost,estimatorHostExpiry,currentCloudUser,estimatorHostSession,signOutEstimator,validateWorkspaceUser} from '../lib/consultationCloud';
import {setWorkspaceAccount} from '../lib/workspaceAccount';
import {EstimatorSignInForm} from './EstimatorSignInForm';
import {EZTakeoffLogo} from './EZTakeoffLogo';

const estimatorOrigin='https://snsestimating.netlify.app';
const trustedParents=new Set([estimatorOrigin,'capacitor://localhost','https://localhost']);
const configured=import.meta.env.VITE_ESTIMATOR_WEB_ORIGIN;
const pair=/^(deploy-preview-47|[a-f0-9]{24})--eztakeoff\.netlify\.app$/.test(window.location.hostname);
const previewHost=configured&&/^https:\/\/[a-z0-9-]+--snsestimating\.netlify\.app$/.test(configured)?configured:
 pair?'https://studio-440--snsestimating.netlify.app':'';
if(previewHost && /^https:\/\/[a-z0-9-]+--snsestimating\.netlify\.app$/.test(previewHost))trustedParents.add(previewHost);

export function WorkspaceAccess({children}:{children:ReactNode}){
 const [account,setAccount]=useState(''),[waiting,setWaiting]=useState(true),[error,setError]=useState('');
 const embedded=window.parent!==window&&window.name==='sns-estimator-studio-v1';
 useEffect(()=>{
  let active=true,sequence=0,expiry:number|undefined;
  const nonce=crypto.randomUUID();
  async function verify(token?:string,origin=''){
   const n=++sequence;
   try {
    if(!token && (embedded || !currentCloudUser())){if(active){setWorkspaceAccount('');setAccount('');setWaiting(false);}return;}
    const user=token?await estimatorHostSession(token,origin,()=>active&&sequence===n):await validateWorkspaceUser();
    if(active&&n===sequence){if(embedded){
      window.clearTimeout(expiry);
      expiry=window.setTimeout(()=>{clearEstimatorHost();setWorkspaceAccount('');setAccount('');setWaiting(false);},Math.max(0,estimatorHostExpiry()-Date.now()));
     }
     setWorkspaceAccount(user.id);setAccount(user.id);setError('');setWaiting(false);}
   }catch(e){if(active&&n===sequence){if(embedded)clearEstimatorHost();setWorkspaceAccount('');setAccount('');setError(e instanceof Error?e.message:'Sign-in unavailable');setWaiting(false);}}
  }
  function message(e:MessageEvent){
   if(!embedded||e.source!==window.parent||!trustedParents.has(e.origin)||e.data?.type!=='sns.studio.session.v1'||e.data.nonce!==nonce)return;
   if(typeof e.data.accessToken==='string')void verify(e.data.accessToken,e.origin);
  }
  const changed=()=>{if(!embedded)void verify();};
  window.addEventListener('message',message);window.addEventListener('estimator-session-changed',changed);
  if(embedded){
   // This message contains only a fresh challenge. The host sends its reply to the exact child origin.
   window.parent.postMessage({type:'sns.studio.ready.v1',nonce},'*');
  }else void verify();
  const timer=embedded?window.setTimeout(()=>{if(active){setWaiting(false);}},7000):undefined;
  return ()=>{active=false;window.clearTimeout(timer);window.clearTimeout(expiry);if(embedded)clearEstimatorHost();window.removeEventListener('message',message);window.removeEventListener('estimator-session-changed',changed);};
 },[embedded]);
 if(account)return <div key={account} className="staff-workspace">{children}</div>;
 const sharedLogin=new URL(previewHost&&trustedParents.has(previewHost)?previewHost:estimatorOrigin);
 sharedLogin.searchParams.set('studio',window.location.pathname+window.location.search+window.location.hash);
 return <main className="workspace-login"><section><EZTakeoffLogo decorative wordmark/><h1>{waiting?'Opening your workspace':'Sign in to EZTakeoff'}</h1>
  {error&&<p role="alert">{error}</p>}
  {!waiting&&(embedded?<button className="primary-btn" onClick={()=>window.location.reload()}>Reconnect to Estimator</button>:
   window.location.origin==='https://eztakeoff.netlify.app'||Boolean(previewHost)?<><a className="primary-btn" href={sharedLogin.href}>Continue with S&amp;S Estimator</a>{previewHost&&<details><summary>Sign in to preview</summary><EstimatorSignInForm/></details>}</>:<EstimatorSignInForm/>)}
 </section></main>;
}
export function WorkspaceSignOut(){
 if(window.parent!==window&&window.name==='sns-estimator-studio-v1')return null;
 return <button type="button" onClick={()=>void signOutEstimator()}>Sign out</button>;
}
