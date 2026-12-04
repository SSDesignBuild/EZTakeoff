import {clientReviewEnabled} from '../lib/clientReviewFeature';
import {ownerReviewRpc as estimatorReviewRpc} from '../lib/consultationCloud';
import {lazy,Suspense,useState} from 'react';
import type {ConsultationProject} from '../lib/consultationProject';
import {createEstimateHandoff} from '../lib/estimatingBridge';
import {reviewRpc as staffReviewRpc,type StaffDesign} from '../lib/staffLibrary';
import {makeReviewToken,hashReviewToken,applyReviewPatch,reviewOptions,omittedReviewScope,reviewLinkActivity,REVIEW_LABELS,type ReviewLinkRow} from '../lib/clientReview';
const SharedModel=lazy(()=>import('./Consultation3D').then(m=>({default:m.Consultation3D})));
export function ClientReviewPanel({record,onAccepted,estimator=false}:{record:StaffDesign;onAccepted:()=>Promise<void>;estimator?:boolean}){
 const ownerReviewRpc=estimator?estimatorReviewRpc:staffReviewRpc;
 const [days,setDays]=useState(14),[editable,setEditable]=useState(true),[rows,setRows]=useState<ReviewLinkRow[]>([]),[url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const omissions=omittedReviewScope(record.design_json,estimator);
 const [preview,setPreview]=useState<{id:string;revision:number;project:ConsultationProject}|null>(null);
 const [evening,setEvening]=useState(false);
 const refresh=async()=>{setRows(await ownerReviewRpc<ReviewLinkRow[]>('sns_review_list',{p_design:record.id}));setLoaded(true);};
 const act=async(f:()=>Promise<void>)=>{setBusy(true);setError('');try{await f();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const accept=async(row:ReviewLinkRow)=>{
  const args={p_link:row.id,p_version:row.proposal_version};
  if(estimator&&record.design_json.ghlContactId){
   const saved=record.design_json;
   const revised=applyReviewPatch(saved,row.proposal,reviewOptions(saved));
   const handoff=createEstimateHandoff({...revised,revision:saved.revision+1});
   await estimatorReviewRpc('sns_review_accept_priced_v1',{...args,p_handoff:handoff});
  }else{
   await ownerReviewRpc('sns_review_accept',args);
  }
  await onAccepted();
  await refresh();
 };
 return <section className="consultation-option-card"><h4>Client design review</h4>
 {omissions.length>0&&<details><summary>Saved design details available in the local presentation</summary><ul>{omissions.map(group=><li key={group}>{group}</li>)}</ul></details>}
 {estimator&&clientReviewEnabled()&&omissions.length===0&&<>
  <button type="button" className="ghost-btn" disabled={busy} onClick={()=>act(async()=>{
   const project=await estimatorReviewRpc<ConsultationProject>('sns_review_preview_snapshot_v1',{p_design:record.id,p_revision:record.current_revision});
   setPreview({id:record.id,revision:record.current_revision,project});setEvening(false);
  })}>Preview what the client will see</button>
  {preview?.id===record.id&&preview.revision===record.current_revision&&<div aria-label="Staff preview of shared design">
   <button type="button" className="ghost-btn" aria-pressed={evening} onClick={()=>setEvening(!evening)}>Evening lighting</button>
   <button type="button" className="ghost-btn" onClick={()=>setPreview(null)}>Close preview</button>
   <Suspense fallback={<p>Loading preview…</p>}><SharedModel project={preview.project} photoUrl={null} lightingPreview={evening} presentation viewportHeight={420}/></Suspense>
  </div>}
 </>}
 {!clientReviewEnabled()?<p role="status">For an in-person review, open Review &amp; export and choose Present design. Shared links will become available once every supported layout has passed the client review checks.</p>:<><div className="consultation-quick-inputs"><label>Link valid for (days)<input type="number" min={1} max={30} value={days} onChange={e=>setDays(Number(e.target.value))}/></label><label><input type="checkbox" checked={editable} onChange={e=>setEditable(e.target.checked)}/> Allow finish proposals</label></div><p>Saved design revision {record.current_revision}. Guests can propose the listed finish changes. {estimator?'S&S records each visible visit and submitted change for this quote.':'S&S records the first open, first visible 3D frame and most recent submission for each link.'}</p>
 <button type="button" className="secondary-btn" disabled={busy||omissions.length>0||days<1||days>30||!Number.isInteger(days)} onClick={()=>act(async()=>{const token=makeReviewToken(),hash=await hashReviewToken(token);await ownerReviewRpc('sns_review_create',{p_design:record.id,p_revision:record.current_revision,p_token_hash:hash,p_days:days,p_editable:editable,p_options:reviewOptions(record.design_json)});setUrl(location.origin+(estimator?'/quote-review#':'/review#')+token);await refresh();})}>Create expiring link</button> <button type="button" className="ghost-btn" disabled={busy} onClick={()=>act(refresh)}>Refresh activity</button>{url&&<div><label>Copy link now (not recoverable after leaving)<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button type="button" className="ghost-btn" onClick={()=>act(async()=>navigator.clipboard.writeText(url))}>Copy link</button></div>}
 {loaded&&!rows.length&&<p role="status">No review links for this design.</p>}
 {rows.length>0&&<p>Showing {rows.length} review {rows.length===1?'link':'links'}. {rows.filter(r=>r.opened_at).length} opened · {rows.filter(r=>r.viewed_at).length} displayed 3D · {rows.filter(r=>r.submitted_at).length} received a proposal.</p>}
 {rows.map(r=>{const {status,changed,canAccept}=reviewLinkActivity(r,record.current_revision);return <article key={r.id} style={{borderTop:'1px solid var(--border, #ccd1d5)',padding:'12px 0'}}>
  <strong>Revision {r.revision} · {status}</strong><p>Expires {new Date(r.expires_at).toLocaleString()}</p>
  <dl><dt>First opened</dt><dd>{r.opened_at?new Date(r.opened_at).toLocaleString():'Awaiting open'}</dd>
  <dt>First visible 3D frame</dt><dd>{r.viewed_at?new Date(r.viewed_at).toLocaleString():'Awaiting render'}</dd>
  <dt>Latest finish proposal</dt><dd>{r.submitted_at?new Date(r.submitted_at).toLocaleString():'Awaiting submission'}</dd></dl>
  {changed.map(k=><p key={k}>{REVIEW_LABELS[k]} · {r.proposal[k]}</p>)}
  {r.submitted_at&&!changed.length&&<p>The latest submission restores the original finishes.</p>}
  {r.submitted_at&&r.revision!==record.current_revision&&<p>This proposal belongs to an earlier revision.</p>}
  {canAccept&&<button type="button" disabled={busy} onClick={()=>act(()=>accept(r))}>Accept proposal as new revision</button>}
  {status==='Active'&&r.can_revoke!==false&&<button type="button" className="ghost-btn small-btn" disabled={busy} onClick={()=>act(async()=>{await ownerReviewRpc('sns_review_revoke',{p_link:r.id});await refresh();})}>Revoke link</button>}</article>;})}{error&&<p role="alert">{error}</p>}</>}
 </section>;
}
