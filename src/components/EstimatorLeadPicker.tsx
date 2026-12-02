import { useEffect, useState } from 'react';
import { cloudConfigured,currentCloudUser,findEstimatorContacts } from '../lib/consultationCloud';
import type { EstimatorContact } from '../lib/estimatorContact';

export function EstimatorLeadPicker({linked,onSelect}:{linked:boolean;onSelect:(contact:EstimatorContact)=>void}){
 const [rep,setRep]=useState(()=>currentCloudUser()?.id);
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [results,setResults]=useState<EstimatorContact[]>([]),[status,setStatus]=useState('');
 useEffect(()=>{
  const changed=()=>{setOpen(false);setResults([]);setQuery('');setStatus('');setRep(currentCloudUser()?.id);};
  window.addEventListener('estimator-session-changed',changed);
  return ()=>window.removeEventListener('estimator-session-changed',changed);
 },[]);
 useEffect(()=>{
  if(!rep||!open||linked)return;
  const controller=new AbortController();
  setResults([]);setStatus('Loading leads…');
  const timer=setTimeout(async()=>{
   try{
    const rows=await findEstimatorContacts(query,controller.signal);
    if(controller.signal.aborted||currentCloudUser()?.id!==rep)return;
    setResults(rows);setStatus(rows.length?'':'No matching leads.');
   }catch{if(!controller.signal.aborted)setStatus('Could not load Estimator leads. Check your connection and Estimator sign-in.');}
  },200);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[rep,open,query,linked]);
 if(!cloudConfigured())return null;
 if(linked)return <small>Linked to the selected GoHighLevel contact.</small>;
 if(!rep)return <small>Sign in to your Estimator account under Save &amp; sync to choose a GoHighLevel lead.</small>;
 return <div className="estimator-lead-picker"><button type="button" className="ghost-btn" aria-expanded={open}
  onClick={()=>{setQuery('');setResults([]);setOpen(!open);}}>{open?'Close leads':'Choose a GoHighLevel lead'}</button>
  {open&&<><label>Search Estimator leads<input type="search" value={query} onChange={e=>{setResults([]);setQuery(e.target.value);}}/></label>
   <div className="estimator-lead-results">{results.map(contact=><button type="button" className="ghost-btn" key={contact.id}
    onClick={()=>{if(currentCloudUser()?.id===rep){onSelect(contact);setOpen(false);setResults([]);}}}>
    <strong>{contact.name}</strong><small>{[contact.address,contact.phone||contact.email].filter(Boolean).join(' · ')}</small></button>)}</div>
   <small role="status">{status}</small></>}
 </div>;
}
