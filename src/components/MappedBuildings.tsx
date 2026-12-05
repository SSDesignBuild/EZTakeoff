import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {mappedBuildingSource,mappedCountyBuildings,type MappedBuilding} from '../lib/publicCountyParcel';
import type {SitePlan} from '../lib/propertySitePlan';

/** SVG coordinates follow survey feet. Text and controls follow the rendered viewport in CSS pixels. */
export function usePlotScale(width:number,height:number){
 const [node,ref]=useState<SVGSVGElement|null>(null),[size,setSize]=useState({width:600,height:400});
 useLayoutEffect(()=>{
  if(!node)return;
  const measure=()=>{const w=node.clientWidth,h=node.clientHeight;if(w&&h)setSize(old=>old.width===w&&old.height===h?old:{width:w,height:h});};
  measure();const observer=new ResizeObserver(measure);observer.observe(node);return ()=>observer.disconnect();
 },[node]);
 return {node,ref,unit:Math.max(width/size.width,height/size.height)};
}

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
  const xs=buildings.flatMap(b=>b.points.map(p=>p.x)),ys=buildings.flatMap(b=>b.points.map(p=>p.y));
  const minX=xs.length?Math.min(...xs):0,minY=ys.length?Math.min(...ys):0;
  const width=xs.length?Math.max(...xs)-minX:1,height=ys.length?Math.max(...ys)-minY:1;
  const pad=Math.max(5,Math.max(width,height)*.12),map=usePlotScale(width+2*pad,height+2*pad);
  if(!source||site.house)return null;
  const useBuilding=(b:MappedBuilding)=>{onChange({...site,house:b.points,houseReference:b.reference});setBuildings([]);setMessage('Mapped footprint added. Verify its shape and placement.');};
  const badges:{x:number;y:number}[]=[],r=map.unit*11;
  return <div className="mapped-buildings">
    <button type="button" className="secondary-btn" disabled={busy} onClick={load}>{busy?'Finding buildings…':'Find mapped buildings'}</button>
    {message&&<p role="status">{message}</p>}
    {!!buildings.length&&<><svg ref={map.ref} viewBox={[minX-pad,minY-pad,width+2*pad,height+2*pad].join(' ')} role="group" aria-label="Mapped building choices" style={{width:'100%',height:180,background:'#eef0eb'}}>
      {buildings.map((building,i)=>{
        const bx=building.points.map(p=>p.x),by=building.points.map(p=>p.y);
        const x=(Math.min(...bx)+Math.max(...bx))/2,y=(Math.min(...by)+Math.max(...by))/2;
        const offsets=[[0,0],[0,-2.5],[2.5,0],[-2.5,0],[0,2.5],[2.5,-2.5],[-2.5,2.5]];
        const label=offsets.map(([dx,dy])=>({x:Math.max(minX-pad+r,Math.min(minX+width+pad-r,x+dx*r)),y:Math.max(minY-pad+r,Math.min(minY+height+pad-r,y+dy*r))}))
         .find(p=>badges.every(b=>Math.hypot(b.x-p.x,b.y-p.y)>2.15*r))??{x,y};
        badges.push(label);
        return <g key={building.id} tabIndex={0} role="button" aria-label={'Use building '+(i+1)} style={{cursor:'pointer'}}
          onClick={()=>useBuilding(building)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();useBuilding(building);}}}>
          <polygon points={building.points.map(p=>p.x+','+p.y).join(' ')} fill="#b8c6bd" stroke="#344a3f" strokeWidth={map.unit*1.5}/>
          <line x1={x} y1={y} x2={label.x} y2={label.y} stroke="#183c34" strokeWidth={map.unit*1.5}/>
          <circle cx={label.x} cy={label.y} r={r} fill="#183c34" stroke="white" strokeWidth={map.unit*1.4}/>
          <text x={label.x} y={label.y} textAnchor="middle" dy=".35em" fontFamily="system-ui,sans-serif" fontWeight={700} fontSize={map.unit*13} fill="white">{i+1}</text>
        </g>;
      })}
    </svg><div className="studio-segmented">{buildings.map((building,i)=><button type="button" key={building.id}
      onClick={()=>useBuilding(building)}>Use building {i+1}{building.occupancy?' · '+building.occupancy:''} · {building.sourceDate}</button>)}</div></>}
    <small>{source.label}. Confirm against current conditions. <a href={source.url} target="_blank" rel="noreferrer">Map source</a></small>
  </div>;
}
