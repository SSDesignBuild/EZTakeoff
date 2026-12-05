import {useEffect,useRef,useState} from 'react';
import type {ConsultationProject,EstimateService} from '../lib/consultationProject';
import type {EstimateHandoffV1} from '../lib/estimatingBridge';

import {currentEstimatorHost,currentCloudUser,estimatorPricingAccessToken,listEstimatorDesigns,saveEstimatorDesign,prepareEstimatorDesignImage} from '../lib/consultationCloud';
import {estimatorPriceBridgeOrigin,estimatorPriceBridgeUrl,parseEstimatorPricePreview,priceBridgeContextMatches,studioDisplayedTotal,type EstimatorPricePreview} from '../lib/estimatorPriceBridge';
import {accountStorageKey} from '../lib/workspaceAccount';
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
type Preview={lines:EstimateService[];cash:number|null;financed:number|null;financingEnabled?:boolean;manual:string[];projectId:string;revision:number;priceAccountId?:string;};
type BridgeJob={origin:string;url:string;nonce:string;requestNonce:string;userId:string;
 handoff:EstimateHandoffV1;quoteId:string|null;projectId:string;revision:number;};
export function StudioEstimate({project,handoff}:{project:ConsultationProject;handoff:EstimateHandoffV1}){
 const saved=project.estimatingResponse?.requestRevision===project.revision?project.estimatingResponse:null;
 const [live,setLive]=useState<Preview|null>(null),[error,setError]=useState(''),[attempt,retry]=useState(0);
 const [saving,setSaving]=useState(false),[pricePending,setPricePending]=useState(false);
 const [bridgeJob,setBridgeJob]=useState<BridgeJob|null>(null);
 const bridgeFrame=useRef<HTMLIFrameElement|null>(null);
 const currentProject=useRef({id:project.id,revision:project.revision});
 currentProject.current={id:project.id,revision:project.revision};
 const embedded=window.parent!==window&&window.name==='sns-estimator-studio-v1';
 useEffect(()=>{
  if(!embedded)return;
  setLive(null);setError('');
  const nonce=crypto.randomUUID(),type='sns.studio.price.v1';
  function receive(e:MessageEvent){
   if(e.source!==window.parent||e.origin!==currentEstimatorHost()||e.data?.type!==type||e.data.nonce!==nonce)return;
   const result=e.data.estimate;
   if(result?.projectId===currentProject.current.id&&result.revision===currentProject.current.revision&&
      Array.isArray(result.lines)&&Array.isArray(result.manual)){setError('');setLive(result);}
   else setError(typeof e.data.error==='string'?e.data.error:'Pricing is unavailable.');
   window.clearTimeout(timer);
  }
  window.addEventListener('message',receive);
  const timer=window.setTimeout(()=>setError('Estimator pricing is unavailable.'),8000);
  // Use only the origin that supplied the verified staff session, including native WebViews.
  const origin=currentEstimatorHost();if(origin)window.parent.postMessage({type:'sns.studio.estimate.v1',handoff,nonce,quoteId:project.pendingEstimatorQuoteId||null},origin);
  return ()=>{window.clearTimeout(timer);window.removeEventListener('message',receive);};
 },[saved,handoff,project.id,project.revision,project.pendingEstimatorQuoteId,embedded,attempt]);
 useEffect(()=>{if(!embedded){setLive(null);setBridgeJob(null);setPricePending(false);setError('');}},[project.id,project.revision,embedded]);
 useEffect(()=>{
  const accountChanged=()=>{
   setLive(null);setBridgeJob(null);setPricePending(false);
   setError('Estimator account changed. Price the design again.');
  };
  window.addEventListener('estimator-session-changed',accountChanged);
  return ()=>window.removeEventListener('estimator-session-changed',accountChanged);
 },[]);
 useEffect(()=>{
  if(!bridgeJob)return;
  let active=true;
  let requested=false;
  const fail=(message:string)=>{if(!active)return;setError(message);setPricePending(false);setBridgeJob(null);};
  const timer=window.setTimeout(()=>fail('Estimator pricing timed out. Try Refresh Estimator price.'),30000);
  async function receive(event:MessageEvent){
   if(event.source!==bridgeFrame.current?.contentWindow||event.origin!==bridgeJob?.origin||
      event.data?.nonce!==bridgeJob?.nonce)return;
   if(event.data.type==='sns.pricing.ready.v1'){
    if(requested)return;
    requested=true;
    try{
     const accessToken=await estimatorPricingAccessToken(bridgeJob.userId);
     if(!active)return;
     if(!priceBridgeContextMatches(bridgeJob,{userId:currentCloudUser()?.id,
       projectId:currentProject.current.id,revision:currentProject.current.revision})){
      fail('Estimator account or design changed. Price the design again.');return;
     }
     bridgeFrame.current?.contentWindow?.postMessage({type:'sns.pricing.request.v1',nonce:bridgeJob.nonce,
      requestNonce:bridgeJob.requestNonce,accessToken,handoff:bridgeJob.handoff,quoteId:bridgeJob.quoteId},bridgeJob.origin);
    }catch(cause){fail(cause instanceof Error?cause.message:'Estimator session is unavailable.');}
   }else if(event.data.type==='sns.pricing.result.v1'&&event.data.requestNonce===bridgeJob.requestNonce){
    window.clearTimeout(timer);
    if(!priceBridgeContextMatches(bridgeJob,{userId:currentCloudUser()?.id,
      projectId:currentProject.current.id,revision:currentProject.current.revision})){
     fail('Estimator account or design changed. Price the design again.');return;
    }
    if(typeof event.data.error==='string'){fail(event.data.error.slice(0,360));return;}
    try{
     const result:EstimatorPricePreview=parseEstimatorPricePreview(event.data.estimate,bridgeJob.projectId,bridgeJob.revision);
     if(active){setLive({...result,priceAccountId:bridgeJob.userId});setError('');setPricePending(false);setBridgeJob(null);}
    }catch(cause){fail(cause instanceof Error?cause.message:'Estimator returned invalid pricing.');}
   }
  }
  window.addEventListener('message',receive);
  return ()=>{active=false;window.clearTimeout(timer);window.removeEventListener('message',receive);};
 },[bridgeJob]);
 async function openForPricing(){
  const user=currentCloudUser();if(saving||pricePending||!user)return;
  setSaving(true);setError('');
  try{
   const key=accountStorageKey('sns-cloud-loaded-versions');
   const versions=JSON.parse(sessionStorage.getItem(key)||'{}') as Record<string,number>;
   const [existing]=await listEstimatorDesigns(project.id);
   if(currentCloudUser()?.id!==user.id||currentProject.current.id!==project.id||
     currentProject.current.revision!==project.revision)return;
   if(existing&&versions[project.id]!==existing.current_revision)throw Error('Open the latest cloud revision before pricing this draft.');
   const record=await saveEstimatorDesign(project,existing?.current_revision??null,existing?.quote_id??project.pendingEstimatorQuoteId??null);
   if(currentCloudUser()?.id!==user.id)return;
   if(currentProject.current.id!==project.id||currentProject.current.revision!==project.revision)return;
   versions[project.id]=record.current_revision;sessionStorage.setItem(key,JSON.stringify(versions));
   void prepareEstimatorDesignImage(record,user.id).catch(()=>undefined);
   const origin=estimatorPriceBridgeOrigin(),nonce=crypto.randomUUID();
   setLive(null);setPricePending(true);
   setBridgeJob({origin,url:estimatorPriceBridgeUrl(origin,nonce),nonce,requestNonce:crypto.randomUUID(),
    userId:user.id,handoff,quoteId:record.quote_id,projectId:project.id,revision:project.revision});
  }catch(e){setError(e instanceof Error?e.message:'Could not save your design.');}
  finally{setSaving(false);}
 }
 const activeLive=live?.projectId===project.id&&live.revision===project.revision&&
   (embedded||live.priceAccountId===currentCloudUser()?.id)?live:null;
 const base=saved?.tiers.find(tier=>tier.id===saved.selectedTierId)??saved?.tiers[0];
 const rows=activeLive?.lines??(embedded?undefined:saved?.services);
 const cash=activeLive?activeLive.cash:base?.price,financed=activeLive?activeLive.financed:base?.financingPrice;
 const showFinance=activeLive?activeLive.financingEnabled===true:saved?.financingEnabled===true;
 const total=studioDisplayedTotal({cash,financed,financingEnabled:showFinance,manual:activeLive?.manual});
 return <section className="studio-estimate-card" aria-label="Estimator estimate"><h3>Estimate</h3>
  {!embedded&&(activeLive?<small>Current Estimator price</small>:saved?<small>Saved Estimator quote · refresh to check current pricing</small>:null)}
  {!!rows?.length&&<table><thead><tr><th>Service</th><th>Quantity</th><th>Amount</th></tr></thead>
  <tbody>{rows.map((line,i)=><tr key={i}><td>{line.name}</td><td>{line.quantity.toLocaleString(undefined,{maximumFractionDigits:2})} {line.unit}</td><td>{usd.format(line.total)}</td></tr>)}</tbody></table>}
  {total!=null&&<div className="studio-estimate-total"><strong>Total</strong><strong>{usd.format(total)}</strong></div>}
  {!!activeLive?.manual.length&&<details><summary>Items to price ({activeLive.manual.length})</summary><ul>{activeLive.manual.map((x,i)=><li key={i}>{x}</li>)}</ul></details>}
  {!!activeLive?.manual.length&&<p role="status">Pricing incomplete — review items in Estimator.</p>}
  {error?<p role="status">{error} {embedded&&<button className="ghost-btn" onClick={()=>retry(n=>n+1)}>Refresh</button>}</p>:
    !(activeLive||saved)&&<p>{embedded?'Loading Estimator pricing…':pricePending?'Loading current Estimator price…':'Price this design using your signed-in Estimator account.'}</p>}
  {embedded&&activeLive&&<button type="button" className="ghost-btn" onClick={()=>retry(n=>n+1)}>Refresh Estimator price</button>}
  {!embedded&&<button type="button" className="secondary-btn" disabled={saving||pricePending} onClick={()=>void openForPricing()}>{saving?'Saving…':pricePending?'Pricing…':activeLive||saved?'Refresh Estimator price':'Price design'}</button>}
  {bridgeJob&&<iframe ref={bridgeFrame} title="Estimator pricing bridge" src={bridgeJob.url} aria-hidden="true" tabIndex={-1}
   referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" style={{position:'absolute',width:1,height:1,opacity:0,pointerEvents:'none',border:0}}
   onLoad={()=>bridgeFrame.current?.contentWindow?.postMessage({type:'sns.pricing.hello.v1',nonce:bridgeJob.nonce},bridgeJob.origin)}/>}
 </section>;
}
