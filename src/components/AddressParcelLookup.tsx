import { useEffect, useRef, useState } from 'react';
import { findAddressParcel,useSavedParcel,type ParcelMatch } from '../lib/addressParcel';
import { parseSitePlan, type SitePlan } from '../lib/propertySitePlan';
import {normalizeParcelAddress,parcelAddressMatches} from '../lib/parcelLibrary';

export function AddressParcelLookup({address,stored,onFound}:{address:string;stored:unknown;onFound:(site:SitePlan)=>void}){
  const [online,setOnline]=useState(false),[message,setMessage]=useState('');
  const [choices,setChoices]=useState<{address:string;rows:ParcelMatch[]}|null>(null);
  const latest=useRef(onFound);
  latest.current=onFound;
  useEffect(()=>{
    const controller=new AbortController();
    setChoices(null);
    const existing=parseSitePlan(stored);
    if(existing){
      const prior=existing.source.address;
      const different=prior&&normalizeParcelAddress(address)&&!parcelAddressMatches(prior,'',address);
      setMessage(different?'The saved boundary is for '+prior+'. Use Replace parcel in Site plan to change properties.':'Saved site plan · '+(prior||existing.source.name));return;
    }
    if(!/^\s*\d+\s+\S+/.test(address)){setMessage('');return;}
    const timer=setTimeout(async()=>{
      setMessage('Looking up the property…');
      try{
        const result=await findAddressParcel(address,online,controller.signal);
        if(controller.signal.aborted)return;
        if(result.site)latest.current(result.site);
        if(result.choices)setChoices({address,rows:result.choices});
        setMessage(result.message);
      }catch{if(!controller.signal.aborted)setMessage('Parcel lookup unavailable. You can continue the design.');}
    },650);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[address,stored,online]);
  return <div className="property-address-lookup">
    <label><input type="checkbox" checked={online} onChange={e=>setOnline(e.target.checked)}/> Search Metro Nashville online for a Davidson County parcel</label>
    {message&&<small role="status">{message}</small>}
    {choices?.address===address&&<div>{choices.rows.map((match,i)=><button key={i} type="button" className="ghost-btn small-btn" onClick={()=>{
      try{latest.current(useSavedParcel(match,address));setChoices(null);}catch(e){setMessage(e instanceof Error?e.message:'The boundary could not be imported.');}
    }}>{match.choice.label} · {match.source.name}</button>)}</div>}
  </div>;
}
