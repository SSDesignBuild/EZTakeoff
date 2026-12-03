import { useEffect, useState } from 'react';
import { cloudConfigured,currentCloudUser,EstimatorLeadAccessError,findEstimatorContacts } from '../lib/consultationCloud';
import type { EstimatorContact } from '../lib/estimatorContact';
import { EstimatorSignInForm } from './EstimatorSignInForm';

export function EstimatorLeadPicker({linked,onSelect}:{linked:boolean;onSelect:(contact:EstimatorContact)=>void}){
 const [rep,setRep]=useState(()=>currentCloudUser()?.id);
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [results,setResults]=useState<EstimatorContact[]>([]),[status,setStatus]=useState('');
 const [retry,setRetry]=useState(0),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const changed=()=>{setResults([]);setQuery('');setStatus('');setFailed(false);setRep(currentCloudUser()?.id);};
  window.addEventListener('estimator-session-changed',changed);
  return ()=>window.removeEventListener('estimator-session-changed',changed);
 },[]);
 useEffect(()=>{
  if(!rep||!open||linked)return;
  const controller=new AbortController();
  setResults([]);setStatus('Loading leads…');setFailed(false);
  const timer=setTimeout(async()=>{
   try{
    const rows=await findEstimatorContacts(query,controller.signal);
    if(controller.signal.aborted||currentCloudUser()?.id!==rep)return;
    setResults(rows);setStatus(rows.length?'':query.trim()?'No matching leads. Try another part of the name.':'Estimator returned no recent leads.');
   }catch(error){
    if(controller.signal.aborted||currentCloudUser()?.id!==rep)return;
    if(error instanceof EstimatorLeadAccessError){setStatus(error.message);return;}
    setFailed(true);setStatus('Could not load Estimator leads. Check your connection and try again.');
   }
  },200);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[rep,open,query,linked,retry]);
 if(!cloudConfigured())return <small>Estimator leads are unavailable here. You can enter customer details below.</small>;
 if(linked)return <small>Linked to the selected GoHighLevel contact.</small>;
 return <div className="estimator-lead-picker"><button type="button" className="ghost-btn" aria-expanded={open}
  onClick={()=>{setQuery('');setResults([]);setOpen(!open);}}>{open?'Close leads':'Choose a GoHighLevel lead'}</button>
  {open&&!rep&&<><small>Use your S&amp;S Estimator account to view GoHighLevel leads.</small><EstimatorSignInForm/></>}
  {open&&rep&&<><label>Search Estimator leads<input type="search" placeholder="Enter part of a name" value={query} onChange={e=>{setResults([]);setQuery(e.target.value);}}/></label>
   <div className="estimator-lead-results">{results.map(contact=><button type="button" className="ghost-btn" key={contact.id}
    onClick={()=>{if(currentCloudUser()?.id===rep){onSelect(contact);setOpen(false);setResults([]);}}}>
    <strong>{contact.name}</strong><small>{[contact.address,contact.phone||contact.email].filter(Boolean).join(' · ')}</small></button>)}</div>
   <small role="status">{status}</small>
   {failed&&<button type="button" className="ghost-btn" onClick={()=>setRetry(value=>value+1)}>Retry lead lookup</button>}</>}
 </div>;
}
