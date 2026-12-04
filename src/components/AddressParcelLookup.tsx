import {MappedBuildings} from './MappedBuildings';
import { useEffect, useRef, useState } from 'react';
import { countyForAddress,findAddressParcel,useSavedParcel,type ParcelMatch } from '../lib/addressParcel';
import { parseSitePlan, type SitePlan } from '../lib/propertySitePlan';
import {normalizeParcelAddress,parcelAddressMatches} from '../lib/parcelLibrary';
import {parcelStreet,type PublicCounty} from '../lib/publicCountyParcel';

export function AddressParcelLookup({address,stored,onFound}:{address:string;stored:unknown;onFound:(site:SitePlan)=>void}){
  const [message,setMessage]=useState('');
  const [override,setCounty]=useState<PublicCounty|''>('');
  const county=override||countyForAddress(address);
  const [choices,setChoices]=useState<{address:string;rows:ParcelMatch[]}|null>(null);
  const latest=useRef(onFound);
  latest.current=onFound;
  useEffect(()=>{
    const controller=new AbortController();
    setChoices(null);
    const existing=parseSitePlan(stored);
    if(existing){
      const prior=existing.source.address;
      const entered=parcelStreet(address).split(' ');
      const legacyReversed=[...entered.slice(1),entered[0]].join(' ');
      const different=prior&&normalizeParcelAddress(address)&&!parcelAddressMatches(prior,'',address)&&parcelStreet(prior)!==legacyReversed;
      setMessage(different?'The saved boundary is for '+prior+'. Use Replace parcel in Site plan to change properties.':'Saved site plan · '+(prior||existing.source.name));return;
    }
    if(!/^\s*\d+\s+\S+/.test(address)){setMessage('');return;}
    const timer=setTimeout(async()=>{
      setMessage('Looking up the property…');
      try{
        const result=await findAddressParcel(address,!!county,controller.signal,county);
        if(controller.signal.aborted)return;
        if(result.site)latest.current(result.site);
        if(result.choices)setChoices({address,rows:result.choices});
        setMessage(result.message);
      }catch{if(!controller.signal.aborted)setMessage('Parcel lookup unavailable. You can continue the design.');}
    },650);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[address,stored,county]);
  const site=parseSitePlan(stored);
  return <div className="property-address-lookup">
    {site&&<MappedBuildings site={site} onChange={onFound}/>}
    {!parseSitePlan(stored)&&address&&!countyForAddress(address)&&<label>Property county<select value={override} onChange={e=>setCounty(e.target.value as PublicCounty)}>
      <option value="">Choose county</option>{(['Davidson','Wilson','Rutherford','Montgomery'] as const).map(name=><option key={name}>{name}</option>)}
    </select></label>}
    {message&&<small role="status">{message}</small>}
    {choices?.address===address&&<div>{choices.rows.map((match,i)=><button key={i} type="button" className="ghost-btn small-btn" onClick={()=>{
      try{latest.current(useSavedParcel(match,address));setChoices(null);}catch(e){setMessage(e instanceof Error?e.message:'The boundary could not be imported.');}
    }}>{match.choice.label} · {match.source.name}</button>)}</div>}
  </div>;
}
