import {useEffect,useState} from 'react';
import {listCountyDatasets,loadCountyDataset,lookupCountyParcels,makeCountyParcelDataset,removeCountyDataset,searchCountyLibrary,storeCountyDataset,type CountyParcelMetadata} from '../lib/parcelLibrary';
import {importParcel,type ParcelChoice,type SitePlan,type SiteSource} from '../lib/propertySitePlan';
export function CountyParcelLibrary({address,source,onSelect}:{address:string;source:SiteSource;onSelect:(site:SitePlan)=>void}){
 const [rows,setRows]=useState<CountyParcelMetadata[]>([]),[query,setQuery]=useState(address),[matches,setMatches]=useState<{choice:ParcelChoice;source:CountyParcelMetadata}[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const refresh=async()=>setRows(await listCountyDatasets());useEffect(()=>{refresh().catch(()=>setMessage('Local parcel library is unavailable in this browser.'));},[]);
 useEffect(()=>{
  if(!address.trim()||!rows.length)return;
  let active=true;
  const timer=window.setTimeout(()=>{
   void searchCountyLibrary(address).then(found=>{
    if(!active)return;
    setQuery(address);setMatches(found);
    if(found.length===1){
      const {choice,source:s}=found[0];
      try{onSelect(importParcel(choice,{kind:'county-gis',name:s.name,reference:s.reference,
        date:s.date,parcelId:choice.id,address:choice.address||address}));}
      catch(e){setMessage(e instanceof Error?e.message:String(e));}
    }else setMessage(found.length?
      `${found.length} matching parcels found. Confirm the right property below.`:
      'No matching parcel in the authorized county files saved on this device.');
   }).catch(()=>{if(active)setMessage('Local parcel lookup is unavailable. Import the authorized county file or a measured survey.');});
  },250);
  return ()=>{active=false;window.clearTimeout(timer);};
 },[address,rows.length,onSelect]);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setMessage('');try{await fn();}catch(e){setMessage(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const search=async()=>{if(!query.trim())throw Error('Enter a property address or parcel ID.');const result=await searchCountyLibrary(query);setMatches(result);setMessage(result.length?`${result.length} matching parcel(s). Confirm the correct property before using it.`:'No match in your saved county data. Import the relevant county or verify the parcel ID.');};
 return <section className="consultation-option-card"><h4>Saved county parcel library</h4><p className="muted">The project address is looked up automatically across authorized county files saved on this device. Add each county file once for future jobs. Searching saved county files stays on this device. When automatic online lookup is available, the entered address is sent to the official county map service. Tax maps are approximate; setback requirements still require jurisdiction confirmation.</p><label>Save authorized county GeoJSON<input type="file" accept=".json,.geojson,application/json" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;void run(async()=>{if(file.size>100*1024*1024)throw Error('County file exceeds 100 MB. Export a smaller area.');const dataset=makeCountyParcelDataset(JSON.parse(await file.text()),source);await storeCountyDataset(dataset);await refresh();setMatches(lookupCountyParcels(dataset,query).map(choice=>({choice,source:dataset})));setMessage(`${dataset.count.toLocaleString()} authorized parcel records saved on this device.`);});}}/></label>
 <div className="consultation-quick-inputs"><label>Property address or parcel ID<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={address||'Street address or parcel ID'}/></label><button type="button" className="secondary-btn" disabled={busy||!query.trim()} onClick={()=>run(search)}>Find parcel in saved counties</button><button type="button" className="ghost-btn" disabled={busy||!address} onClick={()=>setQuery(address)}>Use project address</button></div>
 {rows.map(r=><div key={r.id} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}><span>{r.name} · {r.date} · {r.count.toLocaleString()} parcels</span><button className="ghost-btn small-btn" disabled={busy} type="button" onClick={()=>run(async()=>{const d=await loadCountyDataset(r.id);setMatches(d?lookupCountyParcels(d,query).map(choice=>({choice,source:r})):[]);})}>Search this county</button><button className="ghost-btn small-btn" disabled={busy} type="button" onClick={()=>run(async()=>{if(!window.confirm('Remove this cached county dataset? Saved project boundaries are retained.'))return;await removeCountyDataset(r.id);setMatches(m=>m.filter(x=>x.source.id!==r.id));await refresh();})}>Remove cached county</button></div>)}
 <div style={{maxHeight:180,overflow:'auto'}}>{matches.map(({choice,source:s},i)=><button key={s.id+':'+i} type="button" className="ghost-btn small-btn" style={{display:'block',margin:4}} onClick={()=>{try{onSelect(importParcel(choice,{kind:'county-gis',name:s.name,reference:s.reference,date:s.date,parcelId:choice.id,address:choice.address||query}));}catch(e){setMessage(e instanceof Error?e.message:String(e));}}}>{choice.label} · {s.name} · {s.date}</button>)}</div>{message&&<p role="status">{message}</p>}</section>;
}
