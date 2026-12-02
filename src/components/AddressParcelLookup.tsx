import { useEffect, useRef, useState } from 'react';
import { findAddressParcel } from '../lib/addressParcel';
import { parseSitePlan, type SitePlan } from '../lib/propertySitePlan';

export function AddressParcelLookup({address,stored,onFound}:{address:string;stored:unknown;onFound:(site:SitePlan)=>void}){
  const [online,setOnline]=useState(false),[message,setMessage]=useState('');
  const latest=useRef(onFound);
  latest.current=onFound;
  useEffect(()=>{
    const controller=new AbortController();
    const existing=parseSitePlan(stored);
    if(existing){setMessage('Saved site plan · '+(existing.source.address||existing.source.name));return;}
    if(!/^\s*\d+\s+\S+/.test(address)){setMessage('');return;}
    const timer=setTimeout(async()=>{
      setMessage('Looking up the property…');
      try{
        const result=await findAddressParcel(address,online,controller.signal);
        if(controller.signal.aborted)return;
        if(result.site)latest.current(result.site);
        setMessage(result.message);
      }catch{if(!controller.signal.aborted)setMessage('Parcel lookup unavailable. You can continue the design.');}
    },650);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[address,stored,online]);
  return <div className="property-address-lookup">
    <label><input type="checkbox" checked={online} onChange={e=>setOnline(e.target.checked)}/> Look up this street address with Metro Nashville for Davidson County coverage</label>
    {message&&<small role="status">{message}</small>}
  </div>;
}
