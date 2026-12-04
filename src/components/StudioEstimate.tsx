import {useEffect,useState} from 'react';
import type {ConsultationProject,EstimateService} from '../lib/consultationProject';
import type {EstimateHandoffV1} from '../lib/estimatingBridge';

import {currentEstimatorHost,currentCloudUser,listEstimatorDesigns,saveEstimatorDesign,prepareEstimatorDesignImage} from '../lib/consultationCloud';
import {accountStorageKey} from '../lib/workspaceAccount';
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
type Preview={lines:EstimateService[];cash:number|null;financed:number|null;financingEnabled?:boolean;manual:string[];projectId:string;revision:number;};
export function StudioEstimate({project,handoff}:{project:ConsultationProject;handoff:EstimateHandoffV1}){
 const saved=project.estimatingResponse?.requestRevision===project.revision?project.estimatingResponse:null;
 const [live,setLive]=useState<Preview|null>(null),[error,setError]=useState(''),[attempt,retry]=useState(0);
 const [saving,setSaving]=useState(false);
 const embedded=window.parent!==window&&window.name==='sns-estimator-studio-v1';
 useEffect(()=>{
  setLive(null);setError('');
  if(!embedded)return;
  const nonce=crypto.randomUUID(),type='sns.studio.price.v1';
  function receive(e:MessageEvent){
   if(e.source!==window.parent||e.origin!==currentEstimatorHost()||e.data?.type!==type||e.data.nonce!==nonce)return;
   const result=e.data.estimate;
   if(result?.projectId===project.id&&result.revision===project.revision&&Array.isArray(result.lines)&&Array.isArray(result.manual)){setError('');setLive(result);}
   else setError(typeof e.data.error==='string'?e.data.error:'Pricing is unavailable.');
   window.clearTimeout(timer);
  }
  window.addEventListener('message',receive);
  const timer=window.setTimeout(()=>setError('Estimator pricing is unavailable.'),8000);
  // Use only the origin that supplied the verified staff session, including native WebViews.
  const origin=currentEstimatorHost();if(origin)window.parent.postMessage({type:'sns.studio.estimate.v1',handoff,nonce,quoteId:project.pendingEstimatorQuoteId||null},origin);
  return ()=>{window.clearTimeout(timer);window.removeEventListener('message',receive);};
 },[saved,handoff,project.id,project.revision,project.pendingEstimatorQuoteId,embedded,attempt]);
 async function openForPricing(){
  const user=currentCloudUser();if(saving||!user)return;
  setSaving(true);setError('');
  try{
   const key=accountStorageKey('sns-cloud-loaded-versions');
   const versions=JSON.parse(sessionStorage.getItem(key)||'{}') as Record<string,number>;
   const [existing]=await listEstimatorDesigns(project.id);
   if(existing&&versions[project.id]!==existing.current_revision)throw Error('Open the latest cloud revision before pricing this draft.');
   const record=await saveEstimatorDesign(project,existing?.current_revision??null,existing?.quote_id??project.pendingEstimatorQuoteId??null);
   if(currentCloudUser()?.id!==user.id)return;
   versions[project.id]=record.current_revision;sessionStorage.setItem(key,JSON.stringify(versions));
   await prepareEstimatorDesignImage(record,user.id).catch(()=>undefined);
   const preview=/^(deploy-preview-47|[a-f0-9]{24})--eztakeoff\.netlify\.app$/.test(location.hostname);
   const target=new URL(preview?'https://studio-440--snsestimating.netlify.app':'https://snsestimating.netlify.app');
   target.searchParams.set('studio','/consultation/from-estimator/'+record.id);location.assign(target);
  }catch(e){setError(e instanceof Error?e.message:'Could not save your design.');}
  finally{setSaving(false);}
 }
 const base=saved?.tiers.find(tier=>tier.id===saved.selectedTierId)??saved?.tiers[0];
 const rows=embedded?live?.lines:saved?.services;
 const cash=embedded?live?.cash:base?.price,financed=embedded?live?.financed:base?.financingPrice;
 const showFinance=embedded?live?.financingEnabled===true:saved?.financingEnabled===true;
 return <section className="studio-estimate-card" aria-label="Current estimate"><h3>Estimate</h3>
  {!!rows?.length&&<table><thead><tr><th>Service</th><th>Quantity</th><th>Amount</th></tr></thead>
  <tbody>{rows.map((line,i)=><tr key={i}><td>{line.name}</td><td>{line.quantity.toLocaleString(undefined,{maximumFractionDigits:2})} {line.unit}</td><td>{usd.format(line.total)}</td></tr>)}</tbody></table>}
  {showFinance&&financed!=null
    ? <div className="studio-estimate-total"><strong>Financing total</strong><strong>{usd.format(financed)}</strong></div>
    : cash!=null&&<div className="studio-estimate-total"><strong>Cash total</strong><strong>{usd.format(cash)}</strong></div>}
  {!!live?.manual.length&&<details><summary>Items to price ({live.manual.length})</summary><ul>{live.manual.map((x,i)=><li key={i}>{x}</li>)}</ul></details>}
  {error?<p role="status">{error} <button className="ghost-btn" onClick={()=>retry(n=>n+1)}>Refresh</button></p>:
    !(embedded?live:saved)&&<p>{embedded?'Loading Estimator pricing…':'Open this design in Estimator for current pricing.'}</p>}
  {embedded&&live&&<button type="button" className="ghost-btn" onClick={()=>retry(n=>n+1)}>Refresh Estimator price</button>}
  {!saved&&!embedded&&<button type="button" className="secondary-btn" disabled={saving} onClick={()=>void openForPricing()}>{saving?'Saving…':'Save and price design'}</button>}
 </section>;
}
