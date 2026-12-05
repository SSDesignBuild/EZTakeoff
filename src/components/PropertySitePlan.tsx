import {alignDesignToHouse} from '../lib/propertySitePlan';
import {buildDeckModel} from '../lib/deckModel';
import {CountyParcelLibrary} from './CountyParcelLibrary';
import {usePlotScale} from './MappedBuildings';
import {useMemo,useState} from 'react';
import type {ConsultationProject} from '../lib/consultationProject';
import {analyzeSitePlan,designSiteFeatures,importParcel,parcelChoices,parseSitePlan,photoHouseOnSite,validateBoundary,type SitePlan,type SiteSource,type SitePoint} from '../lib/propertySitePlan';
const colors={deck:'#b78a58',stairs:'#9a6b38',roof:'#5680ac',concrete:'#9da6a4'};
const blankSource=(address:string):SiteSource=>({kind:'county-gis',name:'',date:'',reference:'',parcelId:'',address});
const fmt=(n:number)=>n.toFixed(2)+' ft';
// Preserve the user's raw edit while the parent saves valid geometry. In
// particular, clearing a number is not a request to move the design to zero.
// Replacing a controlled numeric field with Number('') inserted an unwanted 0
// under the caret (e.g. typing 20 saved 200 in the real browser gate).
function SitePlacementInput({coordinate,value,onValue}:{coordinate:keyof SitePlan['placement'];value:number;onValue:(n:number)=>void}){
 const [draft,setDraft]=useState<string|null>(null);
 const valid=(raw:string)=>{
  if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return null;
  const n=Number(raw);
  return Number.isFinite(n)&&(coordinate==='degrees'||Math.abs(n)<=100000)?n:null;
 };
 const invalid=draft!==null&&draft!==''&&valid(draft)===null;
 return <input type="text" inputMode="decimal" value={draft??String(value)} aria-invalid={invalid||undefined} title={coordinate==='degrees'?'Enter an angle in degrees':'Enter a signed distance in feet (up to 100,000 ft)'} onChange={e=>{const raw=e.currentTarget.value;setDraft(raw);const n=valid(raw);if(n!==null&&n!==value)onValue(n);}} onBlur={()=>setDraft(null)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>;
}
export function PropertySitePlan({project,onChange}:{project:ConsultationProject;onChange:(patch:Partial<ConsultationProject>)=>void}){
 const site=useMemo(()=>parseSitePlan(project.values.propertySitePlan),[project.values.propertySitePlan]),[dataset,setDataset]=useState<unknown>(null),[query,setQuery]=useState(''),[source,setSource]=useState(()=>blankSource(project.client.address)),[error,setError]=useState(''),[manual,setManual]=useState(''),[placing,setPlacing]=useState(false),[boundaryIndex,setBoundaryIndex]=useState('0'),[ruleFt,setRuleFt]=useState(''),[ruleRef,setRuleRef]=useState(''),[trace,setTrace]=useState<SitePoint[]|null>(null);
 const choices=useMemo(()=>dataset?parcelChoices(dataset,query):[],[dataset,query]);
 const [corner,setCorner]=useState<number|null>(null);
 const [adjusting,setAdjusting]=useState(false),[aligning,setAligning]=useState(false);
 const designDeck=useMemo(()=>buildDeckModel(project.values),[project.values]);
 const [attachmentEdge,setAttachmentEdge]=useState<number|null>(null);
 const deckEdge=attachmentEdge??designDeck.houseEdgeIndices[0]??0;
 const geometry=useMemo(()=>designSiteFeatures(project),[project.values,project.coverFamily,project.coverWidthFt,project.coverProjectionFt,project.coverHeightFt,project.coverFraming,project.coverMount,project.coverRoofStyle,project.coverFrontOverhangFt,project.coverSideOverhangFt,project.coverFlushFront,project.coverLeftOverhangFt,project.coverRightOverhangFt,project.coverExtendLeftFt,project.coverExtendRightFt,project.coverExtendFrontFt,project.roomLeftInsetFt,project.roomRightInsetFt,project.roomFrontInsetFt]);
 const review=useMemo(()=>site?analyzeSitePlan(site,geometry.features):null,[site?JSON.stringify(site):'',geometry]);
 const [baseMode,setBaseMode]=useState<'gis'|'manual'>('gis');
 const save=(next:SitePlan)=>{onChange({values:{...project.values,propertySitePlan:JSON.stringify(next)}});setError('');};
 const needSource=()=>{if(!source.name.trim()||!source.reference.trim()||!source.date.trim())throw Error('Enter the data provider, source reference and data/survey date.');};
 const apply=(f:typeof choices[number])=>{try{needSource();save(importParcel(f,{...source,kind:'county-gis'}));setPlacing(true);}catch(e){setError(String(e instanceof Error?e.message:e));}};
 const addManual=()=>{try{needSource();const boundary=validateBoundary(JSON.parse(manual));save({version:1,boundary,source:{...source,kind:source.kind==='survey'?'survey':'manual'},placement:{x:0,y:0,degrees:0},rules:{}});setPlacing(true);}catch(e){setError(e instanceof Error?e.message:String(e));}};
 const houses=useMemo(()=>!site?[]:site.house?[site.house]:photoHouseOnSite(project,site),[site,project.values]);
 const points=site&&review?[...site.boundary,...review.placed.flatMap(f=>f.points),...houses.flat(),...(trace??[])]:[];const minX=points.length?Math.min(...points.map(p=>p.x)):0,minY=points.length?Math.min(...points.map(p=>p.y)):0,maxX=points.length?Math.max(...points.map(p=>p.x)):10,maxY=points.length?Math.max(...points.map(p=>p.y)):10;const pad=Math.max(4,(Math.max(maxX-minX,maxY-minY))*.08),w=maxX-minX+pad*2,h=maxY-minY+pad*2;
 const map=usePlotScale(w,h),unit=map.unit,font=unit*12;
 const labelLeft=minX-pad,labelTop=minY-pad,labelRight=maxX+pad,labelBottom=maxY+pad;
 const labels=useMemo(()=>{
  type Rect={x:number;y:number;w:number;h:number};
  const occupied:Rect[]=[...houses,...(review?.placed.map(f=>f.points)??[])].filter(p=>p.length).map(points=>{
   const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);
   return {x:x-unit*3,y:y-unit*3,w:Math.max(...xs)-x+unit*6,h:Math.max(...ys)-y+unit*6};
  });
  const output:{key:string;value:string;x:number;y:number;clearance:boolean}[]=[];
  const winding=(site?.boundary??[]).reduce((n,p,i,a)=>{const next=a[(i+1)%a.length];return n+p.x*next.y-next.x*p.y;},0)>=0?1:-1;
  const place=(key:string,value:string,a:SitePoint,b:SitePoint,clearance:boolean)=>{
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=dy/len*winding,ny=-dx/len*winding;
   const width=font*(.62*value.length+.6),height=font*1.23;
   for(const station of [.5,.34,.66,.2,.8])for(const offset of [1,-1,2,-2]){
    const left=labelLeft+unit*3,right=labelRight-unit*3-width,top=labelTop+font*1.8,bottom=labelBottom-font*2.1-height;
    if(left>right||top>bottom)return false;
    const x=Math.max(left,Math.min(right,a.x+dx*station+nx*offset*font-width/2));
    const y=Math.max(top,Math.min(bottom,a.y+dy*station+ny*offset*font-height/2));
    if(occupied.some(r=>x<r.x+r.w&&x+width>r.x&&y<r.y+r.h&&y+height>r.y))continue;
    occupied.push({x,y,w:width,h:height});output.push({key,value,x:x+width/2,y:y+height/2,clearance});return true;
   }
   return false;
  };
  for(const edge of review?.boundary??[]){
   const key='L'+(edge.index+1);
   if(!place(key,key+': '+edge.length.toFixed(1)+'′',edge.a,edge.b,false))place(key,key,edge.a,edge.b,false);
  }
  for(const e of review?.boundary??[])if(e.clearance&&e.clearance.distance>0)
   place('C'+e.index,e.clearance.distance.toFixed(1)+'′',e.clearance.from,e.clearance.to,true);
  return output;
 },[review,houses,font,unit,labelLeft,labelRight,labelTop,labelBottom,site]);
 const targetScale=unit*64,power=10**Math.floor(Math.log10(targetScale));
 const scaleFt=[1,2,5,10].map(n=>n*power).reduce((a,b)=>Math.abs(a-targetScale)<Math.abs(b-targetScale)?a:b);
 const poly=(ps:{x:number;y:number}[])=>ps.map(p=>`${p.x},${p.y}`).join(' ');
 const setPlacement=(key:keyof SitePlan['placement'],v:number)=>{if(site&&Number.isFinite(v))save({...site,placement:{...site.placement,[key]:v}});};
 const exportDrawing=()=>{if(!map.node||!site)return;const clone=map.node.cloneNode(true) as SVGSVGElement;clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('width','1200');clone.setAttribute('height',String(Math.round(1200*h/w)));const a=document.createElement('a');const blob=new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml'}),url=URL.createObjectURL(blob);a.href=url;a.download='SS-site-plan.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <section className="consultation-option-card property-site-plan"><h4>Site plan & property lines</h4><p className="muted">Import authorized county GIS data or measured survey coordinates. Place the same design used by the 3D view and takeoff. GIS distances are approximate; verify the parcel, easements, zoning and survey before permitting.</p>
 {!site&&<><div className="studio-segmented"><button aria-pressed={baseMode==='gis'} onClick={()=>{setBaseMode('gis');setSource(s=>({...s,kind:'county-gis'}));}}>County parcel</button><button aria-pressed={baseMode==='manual'} onClick={()=>{setBaseMode('manual');setSource(s=>({...s,kind:'survey'}));}}>Survey / measured lot</button></div><div className="consultation-quick-inputs"><label>Provider<input value={source.name} onChange={e=>setSource(s=>({...s,name:e.target.value}))} placeholder="County assessor or surveyor"/></label><label>Source reference<input value={source.reference} onChange={e=>setSource(s=>({...s,reference:e.target.value}))} placeholder="Data download or survey reference"/></label><label>Data or survey date<input type="date" value={source.date} onChange={e=>setSource(s=>({...s,date:e.target.value}))}/></label></div>
 {baseMode==='gis'?<><CountyParcelLibrary address={project.client.address} source={source} onSelect={next=>{save(next);setPlacing(true);}}/><p><a href="https://www.comptroller.tn.gov/office-functions/pa/gisredistricting/redistricting-and-land-use-maps/parcel-data.html" target="_blank" rel="noreferrer">Tennessee county parcel downloads</a> · Export the authorized parcel layer from QGIS as GeoJSON (EPSG:4326). No automatic restricted-service queries.</p><label>Import parcel GeoJSON<input type="file" accept=".json,.geojson,application/json" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>100*1024*1024)throw Error('Import a smaller county export (100 MB maximum).');const data=JSON.parse(await f.text());parcelChoices(data);setDataset(data);setQuery(project.client.address.trim());setError('');}catch(err){setError(err instanceof Error?err.message:String(err));}e.target.value='';}}/></label>{dataset!=null&&<><label>Search imported parcels by address or ID<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={project.client.address||'Address or parcel ID'}/></label><div style={{maxHeight:180,overflow:'auto'}}>{choices.map((c,i)=><button key={i} type="button" className="ghost-btn small-btn" style={{display:'block',margin:4}} onClick={()=>apply(c)}>{c.label||'Parcel '+(i+1)}</button>)}{!choices.length&&<p>No matching polygon in this dataset.</p>}</div></>}</>:<><label>Boundary coordinates in feet (x east, y south)<textarea rows={4} value={manual} onChange={e=>setManual(e.target.value)} placeholder={'[{"x":0,"y":0},{"x":80,"y":0},{"x":80,"y":120},{"x":0,"y":120}]'}/></label><button className="secondary-btn" onClick={addManual}>Use surveyed / measured boundary</button></> }</>}
 {site&&review&&<><p><strong>{site.source.name}</strong> · {site.source.parcelId||'Measured boundary'} · {site.source.date} · {(review.areaSqFt/43560).toFixed(3)} acres</p><div className="consultation-quick-inputs">{(['x','y','degrees'] as const).map(k=><label key={k}>{k==='degrees'?'Rotation (°)':k==='x'?'East offset (ft)':'South offset (ft)'}<SitePlacementInput coordinate={k} value={site.placement[k]} onValue={v=>setPlacement(k,v)}/></label>)}<button type="button" className="ghost-btn" aria-pressed={placing} onClick={()=>setPlacing(v=>!v)}>{placing?'Click map to place origin':'Place on map'}</button></div>
 <svg ref={map.ref} viewBox={`${minX-pad} ${minY-pad} ${w} ${h}`} style={{width:'100%',height:'auto',maxHeight:560,background:'#f8faf9',border:'1px solid #c8d0d1',touchAction:'manipulation',cursor:placing||trace?'crosshair':'default'}} aria-label="Property plan showing building footprint and property boundaries" onClick={e=>{if((!placing&&!trace&&corner===null)||!map.node)return;const m=map.node.getScreenCTM();if(!m)return;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());const point={x:Math.round(pt.x*4)/4,y:Math.round(pt.y*4)/4};if(trace&&corner!==null){setTrace(old=>(old??[]).map((p,i)=>i===corner?point:p));setCorner(null);return;}
 if(trace){if(!adjusting)setTrace(old=>[...(old??[]),point]);return;}save({...site,placement:{...site.placement,...point}});setPlacing(false);}}>
 <rect x={minX-pad} y={minY-pad} width={w} height={h} fill="#f8faf9"/><polygon points={poly(site.boundary)} fill="#e2eee1" stroke="#45624d" strokeWidth={unit*1.5}/>{houses.map((house,i)=><polygon key={i} points={poly(house)} fill="#ccd0d2" stroke="#52616b" strokeWidth={unit*1.25}><title>{site.house?(site.houseReference?'Mapped house footprint':'Traced house footprint'):'Photo-built house footprint'}</title></polygon>)}{review.placed.map(f=><polygon key={f.id} points={poly(f.points)} fill={colors[f.kind]} fillOpacity={f.kind==='roof'?.28:.72} stroke={colors[f.kind]} strokeWidth={unit*1.25}/>)}
 {aligning&&site.house&&site.house.map((point,i)=>{
  const next=site.house![(i+1)%site.house!.length];
  const attach=()=>{try{save({...site,placement:alignDesignToHouse(designDeck.points,deckEdge,site.house!,i)});setAligning(false);}catch(e){setError(e instanceof Error?e.message:'Could not place the design.');}};
  return <g key={i}><line x1={point.x} y1={point.y} x2={next.x} y2={next.y} stroke="#20765f" strokeWidth={unit*2} pointerEvents="none"/>
  <line x1={point.x} y1={point.y} x2={next.x} y2={next.y} stroke="transparent" strokeWidth={unit*16} strokeLinecap="round" tabIndex={0} role="button" aria-label={'Place on wall '+(i+1)} onClick={e=>{e.stopPropagation();attach();}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();attach();}}}><title>Wall {i+1} · {fmt(Math.hypot(next.x-point.x,next.y-point.y))}</title></line></g>;
 })}
 {trace&&<><polyline points={poly(trace)} stroke="#4e5b67" strokeWidth={font*.10} strokeDasharray="1 0.5" fill="none"/>{trace.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={unit*(adjusting?4:3)} stroke="transparent" strokeWidth={unit*(adjusting?12:0)} fill={corner===i?'#be5715':'#2c485b'} onClick={e=>{if(adjusting){e.stopPropagation();setCorner(i);}}}><title>Corner {i+1}</title></circle>)}</>}{review.boundary.map(edge=>edge.clearance&&edge.clearance.distance>0&&<line key={edge.index}
  x1={edge.clearance.from.x} y1={edge.clearance.from.y} x2={edge.clearance.to.x} y2={edge.clearance.to.y}
  stroke={edge.status==='below-rule'?'#b54131':'#376489'} strokeDasharray={`${unit*4} ${unit*3}`} strokeWidth={unit} pointerEvents="none"><title>Lot line {edge.index+1} clearance {fmt(edge.clearance.distance)}</title></line>)}
 <g pointerEvents="none" fontFamily="system-ui,sans-serif" fontSize={font} textAnchor="middle" paintOrder="stroke" stroke="#f8faf9" strokeWidth={unit*3} strokeLinejoin="round">
 {labels.map(label=><text key={label.key} x={label.x} y={label.y} dy=".34em" fontWeight={label.clearance?500:650} fill={label.clearance?'#243955':'#243e30'}>{label.value}</text>)}
 </g>
 <g fontFamily="system-ui,sans-serif" fontSize={font} fill="#263b4a" pointerEvents="none">
 <text x={labelLeft+unit*5} y={labelTop+font*1.2}>S&amp;S · {site.source.kind==='county-gis'?'GIS boundary (approx.)':'Measured site plan'} · N ↑</text>
 <line x1={labelLeft+unit*5} x2={labelLeft+unit*5+scaleFt} y1={labelBottom-unit*5} y2={labelBottom-unit*5} stroke="#243955" strokeWidth={unit*1.8}/>
 <text x={labelLeft+unit*5} y={labelBottom-unit*9}>{scaleFt} ft scale bar</text></g></svg>

 {site.house&&<div className="consultation-quick-inputs"><button type="button" className="ghost-btn" aria-pressed={aligning} onClick={()=>{setAligning(!aligning);setPlacing(false);setTrace(null);setCorner(null);}}>Place deck against house</button>
 {aligning&&<label>Deck edge<select value={deckEdge} onChange={e=>setAttachmentEdge(Number(e.target.value))}>{designDeck.edgeSegments.map(edge=><option key={edge.index} value={edge.index}>Edge {edge.index+1} · {fmt(edge.length)}</option>)}</select><small>Tap the attachment wall on the map.</small></label>}</div>}<div className="consultation-quick-inputs">{site.house&&<button type="button" className="ghost-btn" onClick={()=>{setPlacing(false);setAligning(false);setAdjusting(true);setCorner(null);setTrace(site.house!.map(p=>({...p})));}}>Adjust house outline</button>}
 <button type="button" className="ghost-btn" onClick={()=>{setAdjusting(false);setCorner(null);setPlacing(false);setTrace([]);}}>Trace measured house footprint</button>{trace&&<><span>{adjusting?(corner===null?'Select a house corner.':'Tap the corrected location.'):'Click measured footprint corners in order.'}</span><button type="button" className="secondary-btn" disabled={trace.length<3} onClick={()=>{try{save({...site,house:validateBoundary(trace),houseReference:undefined});setCorner(null);setTrace(null);}catch(e){setError(e instanceof Error?e.message:String(e));}}}>Save house footprint</button><button type="button" className="ghost-btn" onClick={()=>setTrace(p=>p?.slice(0,-1)??[])}>Undo point</button><button type="button" className="ghost-btn" onClick={()=>{setCorner(null);setTrace(null);}}>Cancel</button></>}{site.house&&<button type="button" className="ghost-btn" onClick={()=>save({...site,house:undefined,houseReference:undefined,houseLookupDismissed:true})}>Remove house footprint</button>}</div><p className="muted">Confirm house location and dimensions against a survey or current measurements.</p>
 {review.outside.length>0&&<p role="alert">Outside parcel boundary: {review.outside.join(', ')}. Reposition or verify boundaries.</p>}{geometry.issues.map(t=><p key={t} role="status" className="muted">{t}</p>)}
 <div style={{overflowX:'auto'}}><table style={{width:'100%'}}><thead><tr><th>Lot line</th><th>Length</th><th>Closest design</th><th>Entered setback</th><th>Check</th></tr></thead><tbody>{review.boundary.map(r=><tr key={r.index}><td>L{r.index+1}</td><td>{fmt(r.length)}</td><td>{r.clearance?fmt(r.clearance.distance)+' · '+r.clearance.feature:'—'}</td><td>{r.rule?fmt(r.rule.feet):'Not entered'}</td><td>{r.status.replace(/-/g,' ')}</td></tr>)}</tbody></table></div><div className="consultation-quick-inputs"><label>Lot line<select value={boundaryIndex} onChange={e=>setBoundaryIndex(e.target.value)}>{review.boundary.map(r=><option key={r.index} value={r.index}>L{r.index+1}</option>)}</select></label><label>Required distance (ft)<input type="number" min={0} step={.25} value={ruleFt} onChange={e=>setRuleFt(e.target.value)}/></label><label>Jurisdiction / rule reference<input value={ruleRef} onChange={e=>setRuleRef(e.target.value)}/></label><button className="secondary-btn small-btn" onClick={()=>{const n=Number(ruleFt);if(!ruleFt.trim()||!Number.isFinite(n)||n<0||n>10000||!ruleRef.trim()){setError('Enter a valid distance and verified rule reference.');return;}save({...site,rules:{...site.rules,[boundaryIndex]:{feet:n,reference:ruleRef.trim()}}});}}>Set entered rule</button></div><p className="muted">A distance check only compares against the rule you entered. It does not confirm zoning, easements, permitted encroachments or a legal survey.</p><button className="secondary-btn" onClick={exportDrawing}>Download vector site plan</button> <button className="ghost-btn" onClick={()=>{if(window.confirm('Remove this project’s parcel plan?'))onChange({values:{...project.values,propertySitePlan:''}});}}>Replace parcel</button></>}
 {error&&<p role="alert">{error}</p>}</section>;
}
