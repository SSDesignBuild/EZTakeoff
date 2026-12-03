import {clientReviewEnabled} from '../lib/clientReviewFeature';
import {EZTakeoffLogo} from './EZTakeoffLogo';
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {reviewRpc as staffReviewRpc} from '../lib/staffLibrary';
import {guestReviewRpc as estimatorReviewRpc} from '../lib/consultationCloud';
import {applyReviewPatch,REVIEW_FIELDS,REVIEW_LABELS,type ReviewSession,type ReviewPatch,type ReviewField} from '../lib/clientReview';
const Live3D=lazy(()=>import('./Consultation3D').then(m=>({default:m.Consultation3D})));
export function ClientReviewPage({estimator=false}:{estimator?:boolean}){
 const [token,setToken]=useState(()=>location.hash.slice(1));
 useEffect(()=>{const sync=()=>setToken(location.hash.slice(1));window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);},[]);
 return <GuestReview key={String(estimator)+token} token={token} estimator={estimator}/>;
}
function GuestReview({token,estimator}:{token:string;estimator:boolean}){
 const visit=useRef({id:'',visibleFrame:false,sending:false,recorded:false});
 const [session,setSession]=useState<ReviewSession|null>(null),[patch,setPatch]=useState<ReviewPatch>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[evening,setEvening]=useState(false),[fit,setFit]=useState(0);
 const request=<T,>(name:'sns_review_open'|'sns_review_check'|'sns_review_view'|'sns_review_submit',data:Record<string,unknown>={})=>estimator?estimatorReviewRpc<T>(name,{p_token:token,...data}):staffReviewRpc<T>(name,{p_token:token,...data});
 const open=async()=>{setBusy(true);setError('');try{const s=await request<ReviewSession>('sns_review_open');if(!s?.snapshot||s.snapshot.schemaVersion!==1)throw Error('Invalid review snapshot.');visit.current={id:crypto.randomUUID(),visibleFrame:false,sending:false,recorded:false};setSession(s);setPatch(s.proposal??{});}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const sendVisibleVisit=useCallback(async()=>{
  const current=visit.current;
  if(!current.visibleFrame||current.sending||current.recorded||document.visibilityState!=='visible')return;
  current.sending=true;
  try{
   if(estimator)await estimatorReviewRpc('sns_review_visit_v1',{p_token:token,p_visit:current.id});
   else await staffReviewRpc('sns_review_view',{p_token:token});
   current.recorded=true;
  }catch{
   // The server may already have recorded this visit. Reuse its id on the next successful check.
  }finally{current.sending=false;}
 },[estimator,token]);
 const id=session?.id;
 useEffect(()=>{
  if(!id)return;
  let active=true;
  const check=async()=>{
   try{
    await request('sns_review_check');
    if(active)await sendVisibleVisit();
   }catch{
    if(active){setSession(null);setPatch({});setError('The review link has expired, been revoked or cannot be validated. Open it again to retry.');}
   }
  };
  const interval=window.setInterval(check,30000);
  window.addEventListener('focus',check);
  window.addEventListener('online',check);
  return ()=>{active=false;clearInterval(interval);window.removeEventListener('focus',check);window.removeEventListener('online',check);};
 },[id,token,sendVisibleVisit]);
 const reportViewed=()=>{
  if(!session||document.visibilityState!=='visible')return;
  visit.current.visibleFrame=true;
  void sendVisibleVisit();
 };
 const submit=async()=>{if(!session)return;setBusy(true);setError('');try{const result=await request<{proposal_version:number}>('sns_review_submit',{p_patch:patch,p_expected:session.proposal_version});setSession({...session,proposal_version:result.proposal_version,proposal:patch});setMessage('Your proposed finishes were sent to S&S. They are not an approved construction or price change.');}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const enabled=clientReviewEnabled()&&/^[a-f0-9]{64}$/.test(token);
 let preview=session?.snapshot;try{if(session)preview=applyReviewPatch(session.snapshot,patch,session.options);}catch{/* invalid server response is not applied */}
 return <main className="consultation-panel client-review workspace-app" style={{maxWidth:1100,margin:'24px auto',padding:16}}><header className="ez-brand-heading"><EZTakeoffLogo/><div><p className="eyebrow">S&S Design Build · Private client review</p><h2>Your outdoor living design</h2></div></header>
 {!session?<><p>Use the interactive model to explore your project. S&S records when this link is opened, the model is viewed and a finish proposal is submitted, so the team can follow up. {estimator&&'Each visit that displays the model and each submitted change has a timestamp.'} No advertising tracking, camera access or background location collection is used here.</p><p>Anyone with this link can use it while active. Do not forward it unless you intend to share the design.</p><button type="button" disabled={!enabled||busy} className="secondary-btn" onClick={open}>{busy?'Opening…':'Open design'}</button>{!enabled&&<p role="status">This link is invalid or client review is not enabled.</p>}</>:preview&&<><p className="muted">Design revision {session.revision} · Expires {new Date(session.expires_at).toLocaleString()} · Activity recording is active while using this review.</p><div className="studio-view-toolbar"><button className="ghost-btn" aria-pressed={!evening} onClick={()=>setEvening(false)}>Day</button><button className="ghost-btn" aria-pressed={evening} onClick={()=>setEvening(true)}>Evening</button><button className="ghost-btn" onClick={()=>setFit(x=>x+1)}>Fit design</button></div><Suspense fallback={<p>Loading interactive 3D…</p>}><Live3D project={preview} photoUrl={null} presentation viewportHeight={480} lightingPreview={evening} fitRequest={fit} onFirstFrame={reportViewed}/></Suspense>{session.editable&&<section className="consultation-option-card"><h3>Try your own finishes</h3><div className="consultation-quick-inputs">{REVIEW_FIELDS.filter(k=>session.options[k]?.length).map(k=><label key={k}>{REVIEW_LABELS[k]}<select value={patch[k]??''} onChange={e=>{const v=e.target.value;setPatch(old=>{const next={...old};if(v)next[k as ReviewField]=v;else delete next[k as ReviewField];return next;});setMessage('');}}><option value="">Original design</option>{session.options[k]!.map(v=><option key={v} value={v}>{v}</option>)}</select></label>)}</div><button type="button" className="secondary-btn" disabled={busy} onClick={submit}>Send proposed finishes to S&amp;S</button> <button type="button" className="ghost-btn" disabled={busy} onClick={()=>{setPatch({});setMessage('');}}>Reset preview</button></section>}<p className="muted">Selections are design preferences. S&S must review material compatibility, dimensions and revised pricing before approval.</p></>}
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}</main>;
}
