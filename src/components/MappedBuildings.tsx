import {useEffect,useRef,useState} from 'react';
import {mappedBuildingSource,mappedCountyBuildings,type MappedBuilding} from '../lib/publicCountyParcel';
import type {SitePlan} from '../lib/propertySitePlan';

export function MappedBuildings({site,onChange}:{site:SitePlan;onChange:(site:SitePlan)=>void}){
  const [buildings,setBuildings]=useState<MappedBuilding[]>([]);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>{setBuildings([]);setMessage('');setBusy(false);return ()=>request.current?.abort();},[site.source.parcelId,site.source.reference]);
  const source=mappedBuildingSource(site);
  const latest=useRef({site,onChange});latest.current={site,onChange};
  const load=async()=>{
    request.current?.abort();
    const controller=new AbortController();request.current=controller;setBusy(true);
    try{
      const rows=await mappedCountyBuildings(site,controller.signal);
      if(controller.signal.aborted)return;
      const current=latest.current;
      if(current.site.source.parcelId!==site.source.parcelId||current.site.source.reference!==site.source.reference)return;
      if(rows.length===1&&!current.site.house){
        current.onChange({...current.site,house:rows[0].points,houseLookupDismissed:false,houseReference:rows[0].reference});
        setBuildings([]);setMessage('Mapped building added to drawing.');return;
      }
      setBuildings(rows);setMessage(rows.length?'Select the building footprint that represents the house.':'No supported building footprint was found inside this parcel.');
    }catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'Building lookup unavailable.');}
    finally{if(!controller.signal.aborted)setBusy(false);}
  };
  useEffect(()=>{
    if(source&&!site.house&&!site.houseLookupDismissed)void load();
    return ()=>request.current?.abort();
  },[site.source.parcelId,site.source.reference,!!site.house,site.houseLookupDismissed]);
  if(!source||site.house)return null;
  const points=buildings.flatMap(b=>b.points);
  const minX=Math.min(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y));
  const width=Math.max(...points.map(p=>p.x))-minX,height=Math.max(...points.map(p=>p.y))-minY;
  return <div className="mapped-buildings">
    <button type="button" className="secondary-btn" disabled={busy} onClick={load}>{busy?'Finding buildings…':'Find mapped buildings'}</button>
    {message&&<p role="status">{message}</p>}
    {!!buildings.length&&<><svg viewBox={[minX-5,minY-5,width+10,height+10].join(' ')} role="img" aria-label="Mapped building choices" style={{width:'100%',height:180,background:'#eef0eb'}}>
      {buildings.map((building,i)=><g key={building.id}>
        <polygon points={building.points.map(p=>p.x+','+p.y).join(' ')} fill="#b8c6bd" stroke="#344a3f" strokeWidth=".5"/>
        <text x={building.points[0].x} y={building.points[0].y} fontSize={Math.max(3,width/35)} fill="#142d26">{i+1}</text>
      </g>)}
    </svg><div className="studio-segmented">{buildings.map((building,i)=><button type="button" key={building.id}
      onClick={()=>{onChange({...site,house:building.points,houseReference:building.reference});setBuildings([]);setMessage('Mapped footprint added. Verify its shape and placement.');}}>Use building {i+1}{building.occupancy?' · '+building.occupancy:''} · {building.sourceDate}</button>)}</div></>}
    <small>{source.label}. Confirm against current conditions. <a href={source.url} target="_blank" rel="noreferrer">Map source</a></small>
  </div>;
}
