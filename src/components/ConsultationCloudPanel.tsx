import {accountStorageKey} from '../lib/workspaceAccount';
import { useEffect, useState } from 'react';
import type { ConsultationProject } from '../lib/consultationProject';
import {readHousePhoto,saveHousePhoto} from '../lib/consultationPhoto';
import {ClientReviewPanel} from './ClientReviewPanel';
import {clientReviewEnabled} from '../lib/clientReviewFeature';
import {
 cloudConfigured,currentCloudUser,currentEstimatorHost,signOutEstimator,
 listEstimatorDesigns,saveEstimatorDesign,isValidQuoteId,listContactQuotes,
 uploadEstimatorHousePhoto,downloadEstimatorHousePhoto,prepareEstimatorDesignImage,openPricedEstimatorDesign,
 type CloudDesignRecord,
} from '../lib/consultationCloud';

type User={id:string;email?:string};
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
type Props={
 project:ConsultationProject|null;
 estimatorDesignId?:string;
 onOpen:(project:ConsultationProject)=>boolean;
 onPhotoRestored:(projectId:string)=>void;
};
export function ConsultationCloudPanel({project,onOpen,onPhotoRestored,estimatorDesignId}:Props){
 const [user,setUser]=useState<User|null>(()=>currentCloudUser());
 const [quoteId,setQuoteId]=useState('');
 const [contactQuotes,setContactQuotes]=useState<Awaited<ReturnType<typeof listContactQuotes>>>([]);
 const [quoteStatus,setQuoteStatus]=useState('');
 const [quoteRefresh,setQuoteRefresh]=useState(0);
 const activeQuote=contactQuotes.find(row=>row.id===quoteId);
 const [items,setItems]=useState<CloudDesignRecord[]>([]);
 const [loadedVersions,setLoadedVersions]=useState<Record<string,number>>(()=>{
  try{
   const raw=window.sessionStorage.getItem(accountStorageKey('sns-cloud-loaded-versions'));
   return raw?JSON.parse(raw) as Record<string,number>:{};
  }catch{return {};}
 });
 useEffect(()=>{
  try{window.sessionStorage.setItem(accountStorageKey('sns-cloud-loaded-versions'),JSON.stringify(loadedVersions));}
  catch{/* Session storage disabled; runtime optimistic-lock tracking remains active. */}
 },[loadedVersions]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const prepareImage=async(record:CloudDesignRecord,accountId:string)=>{
  try{
   await prepareEstimatorDesignImage(record,accountId);
   if(currentCloudUser()?.id===accountId)setMessage('Cloud revision '+record.current_revision+' and its job design image are saved.');
   return true;
  }catch{
   if(currentCloudUser()?.id===accountId)setMessage('Cloud revision '+record.current_revision+' is saved. Its job image is pending. Use Prepare job image to retry.');
   return false;
  }
 };
 useEffect(()=>{
  const sessionChanged=()=>{
   setUser(currentCloudUser());
   setItems([]);
   setLoadedVersions({});
   setMessage('');
   setError('');
  };
  window.addEventListener('estimator-session-changed',sessionChanged);
  return ()=>window.removeEventListener('estimator-session-changed',sessionChanged);
 },[]);
 useEffect(()=>{
  let active=true;
  setContactQuotes([]);setQuoteStatus('');
  if(user&&project?.ghlContactId){
   setQuoteStatus('Loading your Estimator quotes…');
   listContactQuotes(project.ghlContactId).then(rows=>{
    if(active){setContactQuotes(rows);setQuoteStatus(rows.length?'':'No open quotes found for this lead.');}
   }).catch(()=>{if(active)setQuoteStatus('Could not load quotes from Estimator.');});
  }
  return ()=>{active=false;};
 },[user?.id,project?.ghlContactId,project?.id,quoteRefresh]);
 const reload=async()=>{
  const rows=await listEstimatorDesigns(estimatorDesignId);setItems(rows);
  return rows;
 };
 useEffect(()=>{
  if(!user)return;
  let active=true;
  setItems([]);setMessage('');setError('');
  listEstimatorDesigns(estimatorDesignId).then(rows=>{
   if(active){setItems(rows);if(estimatorDesignId&&!rows.length)setMessage('This design is unavailable to this Estimator account.');}
  })
   .catch(e=>{if(active)setError(e instanceof Error?e.message:String(e));});
  return ()=>{active=false;};
 },[user?.id,estimatorDesignId]);
 useEffect(()=>{
  if(!project){setQuoteId('');return;}
  const current=items.find(item=>item.id===project.id);
  const fromEstimator=project.pendingEstimatorQuoteId??'';
  setQuoteId(current?.quote_id??(isValidQuoteId(fromEstimator)?fromEstimator:''));
 },[project?.id,items]);
 const open=async(item:CloudDesignRecord)=>{
  if(!item.design_json||item.design_json.schemaVersion!==1||
    item.design_json.id!==item.id){
   setError('This cloud design has an invalid or mismatched schema.');return;
  }
  // House image is deliberately NOT copied to cloud as JSON.
  // Keep local photos only if they already exist for this design ID.
  const account=user?.id;
  setBusy(true);
  const {project:saved,priceUnavailable}=await openPricedEstimatorDesign(item);
  setBusy(false);
  if(currentCloudUser()?.id!==account||!onOpen(saved))return;
  const versions={...loadedVersions,[item.id]:item.current_revision};
  try{window.sessionStorage.setItem(accountStorageKey('sns-cloud-loaded-versions'),JSON.stringify(versions));}catch{}
  setLoadedVersions(versions);
  setMessage('Cloud revision '+item.current_revision+' loaded.'+(priceUnavailable?' Linked Estimator pricing is unavailable.':saved.estimatingResponse?' Saved Estimator pricing is ready in Review & export.':''));
  setError('');
 };
 const save=async()=>{
  if(!project||!user)return;
  setBusy(true);setError('');setMessage('');
  try{
   if(quoteId.trim()&&!isValidQuoteId(quoteId.trim())){
    throw new Error('Quote ID must be an Estimator quote UUID.');
   }
   const current=items.find(item=>item.id===project.id);
   if(current&&loadedVersions[project.id]===undefined){
    throw new Error('An existing cloud design already has this ID. Load its current revision before saving; your local draft was not overwritten.');
   }
   if(current?.accepted_revision!==null&&current?.accepted_revision!==undefined)
    throw new Error('This design has an accepted revision and is frozen.');
   const saved=await saveEstimatorDesign(project,
    loadedVersions[project.id]??null,quoteId.trim()||null);
   setLoadedVersions(all=>({...all,[project.id]:saved.current_revision}));
   setMessage('Design saved securely · cloud revision '+saved.current_revision+
    '. Client home photographs remain on this device.');
   await prepareImage(saved,user.id);
   await reload();
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 };
 const uploadPhoto=async()=>{
  if(!project||!user)return;
  setBusy(true);setError('');setMessage('');
  try{
   const record=items.find(item=>item.id===project.id);
   if(!record)throw new Error('Save the design to cloud before uploading its photo.');
   if(record.accepted_revision!==null)throw new Error('Accepted design media is locked.');
   const photo=await readHousePhoto(project.id);
   if(!photo)throw new Error('No property photo is stored in this browser.');
   await uploadEstimatorHousePhoto(project.id,photo);
   setMessage('Property photograph securely uploaded to private Estimator storage.');
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 };
 const restorePhoto=async()=>{
  if(!project||!user)return;
  setBusy(true);setError('');setMessage('');
  try{
   const record=items.find(item=>item.id===project.id);
   if(!record)throw new Error('Load a cloud design first.');
   const photo=await downloadEstimatorHousePhoto(project.id);
   if(!photo)throw new Error('This design has no private cloud photo.');
   await saveHousePhoto(project.id,new File([photo],'home-photo',{type:photo.type}));
   onPhotoRestored(project.id);
   setMessage('Private home photograph restored to this browser.');
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 };
 const logout=async()=>{
  setBusy(true);
  try{
   await signOutEstimator();setUser(null);setItems([]);setLoadedVersions({});
   try{window.sessionStorage.removeItem(accountStorageKey('sns-cloud-loaded-versions'));}catch{}
   setMessage('');setError('');
  }
  finally{setBusy(false);}
 };
 if(!cloudConfigured())return <section className="content-card" style={{padding:20,marginBottom:16}}>
  <strong>Estimator cloud not configured</strong>
  <p className="muted">Designs continue to save locally. An administrator must configure the correct S&S Estimator cloud connection.</p>
 </section>;
 return <section className="content-card" style={{padding:20,marginBottom:16}}>
  <div className="consultation-list-heading">
   <div><p className="eyebrow">S&S ESTIMATOR CLOUD</p>
    <h3>{estimatorDesignId?'Open design from Estimator':'Secure design library'}</h3>
    <p className="muted">{estimatorDesignId?'Use your Estimator account to open the saved Studio revision.':'Cross-device saved designs use the Estimator account and quote permissions. Estimator remains the source of selling prices.'}</p></div>
   {user&&!currentEstimatorHost()&&<button type="button" className="ghost-btn small-btn" disabled={busy} onClick={logout}>Sign out</button>}
  </div>
  {!user?<p role="status">Your EZTakeoff session has ended. <a href="/">Return to the sign-in screen</a> to reconnect.</p>:<>
   <p className="muted">Signed in: {user.email??'Estimator team member'}</p>
   {project&&<div className="consultation-form" style={{maxWidth:720}}>
    {project.ghlContactId?<><label>Estimator quote for this lead
     <select value={quoteId} onChange={e=>setQuoteId(e.target.value)}>
      <option value="" disabled={!!items.find(item=>item.id===project.id)?.quote_id}>Save design without adding a quote link</option>
      {quoteId&&!contactQuotes.some(row=>row.id===quoteId)&&<option value={quoteId}>Existing quote link · {quoteId.slice(-8)}</option>}
      {contactQuotes.map(row=><option key={row.id} value={row.id}>{row.status||'Quote'} · {new Date(row.created_at).toLocaleDateString()} · {row.id.slice(-8)}</option>)}
     </select></label><button className="ghost-btn small-btn" type="button" onClick={()=>setQuoteRefresh(n=>n+1)}>Refresh Estimator quotes</button>
     {quoteStatus&&<small role="status">{quoteStatus}</small>}
     {activeQuote&&<div className="stored-estimator-price"><strong>Saved Estimator quote</strong>
      {typeof activeQuote.cash_price==='number'&&<span>Cash price · {dollars.format(activeQuote.cash_price)}</span>}
      {typeof activeQuote.financing_price==='number'&&<span>Financing price · {dollars.format(activeQuote.financing_price)}</span>}
      <small>Updated in Estimator {new Date(activeQuote.updated_at).toLocaleString()}. Studio design edits require repricing.</small></div>}
     </>:<label>Estimator quote ID (optional)
     <input type="text" value={quoteId} placeholder="Paste the quote UUID to link this design"
       onChange={e=>setQuoteId(e.target.value)} />
    </label>}
    <p className="muted">Quote assignment is checked by database permissions. Saving never changes Estimator prices or overwrites previous design revisions.</p>
    <button className="secondary-btn" type="button" disabled={busy} onClick={save}>
      {busy?'Saving…':'Save this design to secure cloud'}
    </button>
    {items.some(item=>item.id===project.id)&&<div className="consultation-form-two" style={{marginTop:12}}>
      <a className="ghost-btn" href={'/consultation/from-estimator/'+project.id}>Staff link to saved design</a>
      <button type="button" className="ghost-btn" disabled={busy} onClick={async()=>{
       const saved=items.find(item=>item.id===project.id);
       if(!saved)return;
       setBusy(true);
       try{await prepareImage(saved,user.id);}finally{setBusy(false);}
      }}>Prepare job image</button>
      <button className="ghost-btn" type="button" disabled={busy||!project.photoPresent} onClick={uploadPhoto}>
        Upload home photo privately
      </button>
      <button className="ghost-btn" type="button" disabled={busy} onClick={restorePhoto}>
        Restore private cloud photo
      </button>
    </div>}
   </div>}
   {clientReviewEnabled()&&items.filter(item=>item.id===project?.id&&item.quote_id).map(item=>
    <ClientReviewPanel key={item.id} record={item} estimator onAccepted={async()=>{
      const updated=(await reload()).find(row=>row.id===item.id);
      if(!updated||currentCloudUser()?.id!==user.id)return;
      const imageReady=await prepareImage(updated,user.id);
      if(currentCloudUser()?.id!==user.id)return;
      const pricing=updated.design_json.estimateHandoff?'The updated takeoff is ready to reprice in Estimator.'
        :'Reopen the design and select its Estimator lead to prepare the revised takeoff.';
      setMessage('Proposal accepted. '+pricing+(imageReady?'':' The job image is pending. Use Prepare job image to retry.'));
    }}/>)}
   <div style={{marginTop:16}}>
    <div className="consultation-list-heading">
     <h4>{estimatorDesignId?'Saved design':'Team-accessible designs ('+items.length+')'}</h4>
     <button type="button" className="ghost-btn small-btn" disabled={busy}
      onClick={async()=>{setBusy(true);setError('');try{await reload();}
        catch(e){setError(e instanceof Error?e.message:String(e));}
        finally{setBusy(false);}}}>Refresh library</button>
    </div>
    {items.length===0&&!estimatorDesignId&&<p className="muted">No cloud designs visible to your Estimator account yet.</p>}
    {items.map(item=><button type="button" key={item.id} disabled={busy}
       className="consultation-project-row" onClick={()=>open(item)}>
      <strong>{item.design_json?.client?.name||item.design_json?.title||'Untitled design'}</strong>
      <span>{item.design_json?.client?.address||'No property address'} · {item.quote_id?'Linked to Estimator quote':'Unlinked draft'}</span>
      <small>Cloud revision {item.current_revision} · {item.accepted_revision!==null?'Accepted / frozen':'Editable'} · {new Date(item.updated_at).toLocaleDateString()}</small>
    </button>)}
   </div>
  </>}
  {error&&<p role="alert" style={{color:'#b94e40'}}>{error}</p>}
  {message&&<p role="status">{message}</p>}
  <p className="muted">House photo bytes are never included in design JSON or estimating requests. Private photo sync requires a separate explicit upload/download. Only authorized Estimator accounts can access a cloud design and its media.</p>
 </section>;
}
