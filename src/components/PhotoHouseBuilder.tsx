import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import {houseRepairKey} from '../lib/houseRepair';
import {scalePhotoDraft} from '../lib/housePhotoScale';
import type {HouseDepth} from '../lib/houseDepth';
import type { DeckModel } from '../lib/deckModel';
import { outlineExclusion, photoHomography, PHOTO_EXCLUSION_KINDS, type PhotoExclusionKind, type PhotoPoint } from '../lib/housePhotoFacade';
import { readPhotoPixels, type PhotoPixels } from '../lib/housePhotoSuggestions';
import { localPhotoDigest } from '../lib/consultationPhoto';
import {HOUSE_SIDINGS,type HouseSiding} from '../lib/houseContext';
import { facadeStation,photoHouseFromPixels, readPhotoHouse, retainedSections, setMeasuredSide, sidePhotoQuad, splitHouseSection, type PhotoHouse, type SidePhoto } from '../lib/photoHouseModel';

const Preview=lazy(()=>import('./visual3d/PhotoHousePreview'));
type Mode='select'|'corners'|'split'|'outline'|'foreground'|'window'|'door'|'side'|'anchor'|'protect'|'downspout';
const points=(p:PhotoPoint[])=>p.map(q=>q.x*100+','+q.y*100).join(' ');
const corners=['top left','top right','bottom right','bottom left'];
export function PhotoHouseBuilder({url,projectId,model,stored,onSave,onView,onDepthReady}:{url:string;projectId:string;model:DeckModel;stored:unknown;onSave:(h:PhotoHouse)=>void;onView:(detail?:string)=>void;onDepthReady:(field:HouseDepth)=>void}){
 const [house,setHouse]=useState<PhotoHouse|null>(null);
 const pixels=useRef<PhotoPixels|null>(null);
 const [building,setBuilding]=useState(false),[editing,setEditing]=useState(false);
 const adjustmentsId=useId();
 const task=useRef<AbortController|null>(null);
 const latest=useRef({onSave,onView,onDepthReady});
 latest.current={onSave,onView,onDepthReady};
 const digest=useRef('');
 const [mode,setMode]=useState<Mode>('select'),[marks,setMarks]=useState<PhotoPoint[]>([]);
 const [sideEnd,setSideEnd]=useState<SidePhoto['end']>('right'),[sideDepth,setSideDepth]=useState('');
 const [kind,setKind]=useState<PhotoExclusionKind>('Patio cover'),[foregroundKind,setForegroundKind]=useState<PhotoExclusionKind>('AC unit'),[message,setMessage]=useState('Reading the property photo…');
 const [ready,setReady]=useState(false);
 const preferred=model.edgeSegments.find(e=>model.houseEdgeIndices.includes(e.index))??model.edgeSegments[0];
 const edge=house?.edge??preferred?.index??0;
 const width=house?.width??(preferred?Math.max(3,Math.min(250,Math.round(preferred.length*10)/10)):24);
 useEffect(()=>{
  let active=true;
  let worker:Worker|undefined;
  Promise.all([readPhotoPixels(url),localPhotoDigest(url)]).then(([image,hash])=>{
   if(!active)return;
   pixels.current=image;digest.current=hash;setReady(true);
   const saved=readPhotoHouse(stored);
   if(saved?.photoDigest===hash){setHouse(saved);setMessage('Saved house model loaded.');return;}
   const applyDraft=(draft:PhotoHouse|null)=>{
    if(!active)return;
    setHouse(draft&&{...draft,photoDigest:hash});
    setMessage(draft?'Draft ready. Review the detected wall, roof and openings.':'Tap the four wall corners to identify the visible face.');
    if(!draft){setMode('corners');setEditing(true);}
   };
   const fallback=()=>{try{const d=photoHouseFromPixels(image,edge,width);applyDraft(d&&scalePhotoDraft(image,d));}catch{applyDraft(null);}};
   try {
    worker=new Worker(new URL('../lib/photoHouseDraft.worker.ts',import.meta.url),{type:'module'});
    worker.onmessage=({data}:{data:{house:PhotoHouse|null}})=>{worker?.terminate();applyDraft(data.house);};
    worker.onerror=()=>{worker?.terminate();if(active)fallback();};
    worker.postMessage({image,edge,width});
   }catch{fallback();}
  }).catch(()=>{if(active)setMessage('This image could not be analyzed. Try a larger, well-lit property photo.');});
  return ()=>{active=false;worker?.terminate();task.current?.abort();};
 },[url]);
 async function build(depthRequested=true){
  if(!house||task.current||!house.sections.some(s=>s.keep))return;
  const controller=new AbortController();task.current=controller;setBuilding(true);setMessage('Building your house…');
  const details:string[]=[];
  if(depthRequested)try{
   const {generateHouseDepth}=await import('../lib/houseDepth');
   const field=await generateHouseDepth(projectId,url,controller.signal,text=>{if(!controller.signal.aborted)setMessage(text);});
   if(!controller.signal.aborted)latest.current.onDepthReady(field);
  }catch(error){
   if(controller.signal.aborted)return;
   task.current=null;setBuilding(false);setEditing(true);
   setMessage(`Photo depth could not be generated: ${error instanceof Error?error.message:'Unknown error'}. Retry Build my house, or use the measured house without photo depth below.`);
   return;
  }
  if(!controller.signal.aborted&&houseRepairKey(house))try{
   const {generateHouseRepair}=await import('../lib/houseRepair');
   await generateHouseRepair(projectId,url,house,controller.signal,text=>{if(!controller.signal.aborted)setMessage(text);});
   details.push('Selected objects removed. Concealed surfaces are estimated.');
  }catch{
   details.push('The removal model was unavailable. Nearby photo colors approximate the selected area.');
  }
  if(controller.signal.aborted)return;
  task.current=null;setBuilding(false);latest.current.onSave(house);
  if(depthRequested){
   setEditing(true);
   setMessage([...details,'House ready. Review the shape and openings, then use it in the drawing.'].join(' '));
  }else latest.current.onView(details.join(' '));
 }
 const start=(next:Mode)=>{setMode(next);setMarks([]);setMessage('');};
 const update=(change:Partial<PhotoHouse>)=>{if(house){setHouse({...house,...change});setMessage('');}};
 function pick(p:PhotoPoint){
  if(!pixels.current)return;
  try{
   if(mode==='corners'){
    const next=[...marks,p];
    if(next.length<4){setMarks(next);return;}
    const geometry=photoHouseFromPixels(pixels.current,edge,width,next);
    if(!geometry)throw Error('Could not build this facade. Trace its four corners again.');
    geometry.photoDigest=digest.current;
    if(house){geometry.exclusions=house.exclusions;geometry.foregroundObjects=house.foregroundObjects;geometry.attachmentStation=house.attachmentStation;geometry.scaleSource=house.scaleSource;geometry.sidingStyle=house.sidingStyle;geometry.roofColor=house.roofColor;geometry.roofMaterial=house.roofMaterial;geometry.stonePlinthFt=house.stonePlinthFt;geometry.entrySteps=house.entrySteps;geometry.trimColor=house.trimColor;geometry.eaveOverhangFt=house.eaveOverhangFt;geometry.gutters=house.gutters;geometry.downspouts=house.downspouts;}
    setHouse(geometry);start('select');setMessage('Wall outline updated. Review the detected openings and section boundaries.');return;
   }
   if(mode==='outline'||mode==='protect'||mode==='foreground'){if(marks.length<48)setMarks([...marks,p]);return;}
   if(!house||mode==='select')return;
   if(mode==='anchor'){
    const station=facadeStation(house,p).x;
    if(!retainedSections(house).some(s=>station>=s.from&&station<=s.to))throw Error('Choose a retained wall section to place the deck.');
    setHouse({...house,attachmentStation:station});start('select');setMessage('Deck center placed on the photographed wall.');return;
   }
   if(mode==='side'){
    if(!marks.length){setMarks([p]);return;}
    setHouse(setMeasuredSide(house,{end:sideEnd,farEave:marks[0],farBase:p},Number(sideDepth)));
    start('select');setMessage('Side wall added. Rotate the preview to check both faces.');return;
   }
   const station=facadeStation(house,p);
   if(mode==='downspout'){
    if(!retainedSections(house).some(s=>station.x>=s.from&&station.x<=s.to))throw Error('Mark a downspout on a retained wall section.');
    const next=[...(house.downspouts??[]),Math.round(station.x*1000)/1000].filter((u,i,all)=>all.findIndex(v=>Math.abs(v-u)<.015)===i).sort((a,b)=>a-b);
    if(next.length>12)throw Error('Mark at most 12 visible downspouts.');
    setHouse({...house,downspouts:next});start('select');setMessage('Downspout marked on the photographed wall.');return;
   }
   if(mode==='window'||mode==='door'){
    if(!marks.length){setMarks([p]);return;}
    const a=facadeStation(house,marks[0]);
    const box={left:Math.min(a.x,station.x),top:Math.min(a.y,station.y),right:Math.max(a.x,station.x),bottom:Math.max(a.y,station.y)};
    if(box.right-box.left<.01||box.bottom-box.top<.01)throw Error('Tap opposite corners of the opening.');
    const remaining=house.openings.filter(o=>o.box.right<=box.left||o.box.left>=box.right||o.box.bottom<=box.top||o.box.top>=box.bottom);
    setHouse({...house,openings:[...remaining,{kind:mode,keep:true,box}]});start('select');return;
   }
   setHouse(splitHouseSection(house,station.x));start('select');
  }catch(e){setMarks([]);setMessage(e instanceof Error?e.message:'Could not apply this selection.');}
 }
 const f=house?photoHomography(house.quad):null;
 const instructions=mode==='corners'?'Tap the '+corners[marks.length]+' wall corner, starting at the eave.':
  mode==='anchor'?'Tap the spot on the wall where the center of the deck meets the house.':
  mode==='side'?'The outlined front wall supplies the near corners. Tap the '+(marks.length?'base':'eave')+' at the far end of the visible side wall.':
  mode==='downspout'?'Tap the visible downspout where it runs along the outlined wall.':
  mode==='protect'?'Outline the deck or other area to keep exactly as photographed.':
  mode==='foreground'?'Outline an existing object that must stay in front of the proposed design in this photo. Trace its visible edge closely.':
  mode==='outline'?'Tap around the item on the photo. Close the outline to leave it out.':
  mode==='split'?'Tap the wall where two sections meet, then choose which section to keep.':
  mode==='door'||mode==='window'?'Tap '+(marks.length?'the opposite corner':'one corner')+' of the '+mode+'. An overlapping suggestion will be replaced.':'';
 function dimension(key:'width'|'height'|'depth'|'rise'|'peak',label:string,min:number,max:number){
  if(!house)return null;
  return <label>{label}<input type="number" key={house[key]} defaultValue={house[key]} min={min} max={max} step="any" onBlur={e=>{
   const value=e.target.valueAsNumber;
   if(!Number.isFinite(value)||value<min||value>max){e.target.value=String(house[key]);setMessage('Enter '+label+' between '+min+' and '+max+'.');return;}
   if(value===house[key])return;
   if(key==='height'||key==='width'){
    const other=key==='height'?'width':'height',factor=value/house[key];
    const inferred=house.scaleSource&&house.scaleSource!=='entered';
    update({[key]:value,scaleSource:'entered',...(inferred?{[other]:Math.max(3,Math.min(other==='height'?60:250,Math.round(house[other]*factor*10)/10)),rise:Math.min(40,Math.round(house.rise*factor*10)/10)}:{})});
   }else update({[key]:value});
  }}/></label>;
 }
 return <section className="photo-house-builder" aria-label="House from photo">
  <h3>House from photo</h3>
  <div className="photo-house-actions">
   <button type="button" className="primary-btn" disabled={building||!house?.sections.some(s=>s.keep)||mode!=='select'} onClick={()=>build()}>Build my house</button>
   {building&&<button type="button" className="ghost-btn" onClick={()=>{task.current?.abort();task.current=null;setBuilding(false);setMessage('Build canceled.');}}>Cancel</button>}
  </div>
  {building&&<p role="status">{message}</p>}
  {!building&&<small>On-device rendering · about 41 MB on first use.{house&&houseRepairKey(house)&&<> Object removal adds 62 MB on first use. <a href="/licenses/lama.txt" target="_blank" rel="noreferrer">Model license</a></>}</small>}
  <div className="photo-house-adjustments">
  <button type="button" className="ghost-btn" aria-expanded={editing} aria-controls={adjustmentsId}
    onClick={()=>setEditing(open=>!open)}>Adjust house or remove an object</button>
  <div id={adjustmentsId} hidden={!editing}>
  {editing&&<fieldset disabled={building} className="photo-house-edit-fields">
  <div className="photo-house-views">
   <div className={'photo-house-source mode-'+mode}>
    <img src={url} alt="Property photo with selectable house sections" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();pick({x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))});}}/>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     {house&&f&&<><polygon className="house-boundary" points={points(house.quad)}/>
      {house.sidePhoto&&<polygon className="house-boundary" points={points(sidePhotoQuad(house.quad,house.sidePhoto))}/>}
      {house.sections.map((s,i)=>{const l=i?house.sections[i-1].end:0;return <polygon key={i} className={s.keep?'kept-section':'omitted-section'} points={points([f(l,0),f(s.end,0),f(s.end,1),f(l,1)])}/>;})}
      {(house.downspouts??[]).map((u,i)=><polyline key={'downspout'+i} className="house-boundary" points={points([f(u,0),f(u,1)])}><title>Downspout {i+1}</title></polyline>)}
      {house.openings.map((o,i)=>{const b=o.box;return <polygon key={i} className={o.keep?'kept-opening':'omitted-section'} points={points([f(b.left,b.top),f(b.right,b.top),f(b.right,b.bottom),f(b.left,b.bottom)])}/>;})}
      {house.exclusions.map((e,i)=><polygon key={i} className={e.kind==='Protected area'?'kept-section':'omitted-section'} points={points(e.outline??[{x:e.left,y:e.top},{x:e.right,y:e.top},{x:e.right,y:e.bottom},{x:e.left,y:e.bottom}])}/>)}
      {(house.foregroundObjects??[]).map((e,i)=><polygon key={'foreground'+i} className="foreground-object" points={points(e.outline??[{x:e.left,y:e.top},{x:e.right,y:e.top},{x:e.right,y:e.bottom},{x:e.left,y:e.bottom}])}/>)}</>}
     {house&&f&&<circle cx={f(house.attachmentStation??.5,1).x*100} cy={f(house.attachmentStation??.5,1).y*100} r="1.4" fill="#0c6475" stroke="white"><title>Deck center</title></circle>}
     {marks.length>0&&<polyline className="house-boundary" points={points(marks)}/>}
     {marks.map((p,i)=><circle key={i} cx={p.x*100} cy={p.y*100} r=".75" fill="white"/>)}
    </svg>
   </div>
   {house&&<Suspense fallback={<p>Loading 3D house…</p>}><Preview house={house} projectId={projectId} photoUrl={url}/></Suspense>}
  </div>
  <div className="photo-house-actions">
   <button type="button" className="ghost-btn" disabled={!ready} onClick={()=>start('corners')}>Trace wall corners</button>
   {house&&<><button type="button" className="secondary-btn" onClick={()=>start('split')}>Split a house section</button>
    <button type="button" className="ghost-btn" onClick={()=>start('anchor')}>Place deck on wall</button>
    <button type="button" className="ghost-btn" onClick={()=>{setSideDepth('');start('side');}}>Trace a visible side wall</button>
    <button type="button" className="ghost-btn" disabled={house.openings.length>=12} onClick={()=>start('window')}>Mark a window</button>
    <button type="button" className="ghost-btn" disabled={house.openings.length>=12} onClick={()=>start('door')}>Mark a door</button>
    <button type="button" className="ghost-btn" disabled={!house.gutters||(house.downspouts?.length??0)>=12} onClick={()=>start('downspout')}>Mark a downspout</button>
    <button type="button" className="secondary-btn" disabled={house.exclusions.length>=12} onClick={()=>start('outline')}>Outline an item to leave out</button>
    <button type="button" className="ghost-btn" disabled={(house.foregroundObjects?.length??0)>=12} onClick={()=>start('foreground')}>Keep an object in front</button>
    {house.exclusions.length>0&&<button type="button" className="ghost-btn" disabled={house.exclusions.length>=12} onClick={()=>start('protect')}>Protect part of the photo</button>}</>}
  </div>
  {mode==='side'&&<div className="consultation-quick-inputs">
   <label>Side in the photograph<select value={sideEnd} onChange={e=>{setSideEnd(e.target.value as SidePhoto['end']);setMarks([]);}}><option value="left">Left</option><option value="right">Right</option></select></label>
   <label>Measured side length (ft)<input type="number" value={sideDepth} min={1} max={160} step="any" onChange={e=>setSideDepth(e.target.value)}/></label>
  </div>}
  {instructions&&<p role="status">{instructions}</p>}
  {mode==='protect'&&house&&<button type="button" disabled={marks.length<3} onClick={()=>{try{
   update({exclusions:[...house.exclusions,outlineExclusion(marks,'Protected area')]});start('select');
  }catch(e){setMessage(e instanceof Error?e.message:'Invalid protected outline.');}}}>Keep outlined area</button>}
  {mode==='outline'&&house&&<div className="photo-house-actions"><label>Item to leave out<select value={kind} onChange={e=>setKind(e.target.value as PhotoExclusionKind)}>{PHOTO_EXCLUSION_KINDS.map(k=><option key={k}>{k}</option>)}</select></label>
   <button type="button" disabled={marks.length<3} onClick={()=>{try{update({exclusions:[...house.exclusions,outlineExclusion(marks,kind)]});start('select');}catch(e){setMessage(e instanceof Error?e.message:'Invalid outline.');}}}>Close outline and leave out</button></div>}
  {mode==='foreground'&&house&&<div className="photo-house-actions"><label>Existing foreground item<select value={foregroundKind} onChange={e=>setForegroundKind(e.target.value as PhotoExclusionKind)}>{PHOTO_EXCLUSION_KINDS.map(k=><option key={k}>{k}</option>)}</select></label>
   <button type="button" disabled={marks.length<3} onClick={()=>{try{update({foregroundObjects:[...(house.foregroundObjects??[]),outlineExclusion(marks,foregroundKind)]});start('select');}catch(e){setMessage(e instanceof Error?e.message:'Invalid foreground outline.');}}}>Keep outlined object in front</button></div>}
  {mode!=='select'&&<div className="photo-house-actions">{marks.length>0&&<button type="button" onClick={()=>setMarks(marks.slice(0,-1))}>Undo last point</button>}<button type="button" onClick={()=>start('select')}>Cancel selection</button></div>}
  {house&&<><fieldset className="photo-house-parts"><legend>Keep in the 3D house</legend>
   {house.sidePhoto&&<button type="button" className="ghost-btn small-btn" onClick={()=>update({sidePhoto:undefined})}>Remove side-wall photo</button>}
   {house.sections.map((s,i)=><label key={'s'+i}><input type="checkbox" checked={s.keep} onChange={e=>update({sections:house.sections.map((other,j)=>i===j?{...other,keep:e.target.checked}:other)})}/>Wall section {i+1}</label>)}
   {house.openings.map((o,i)=><label key={'o'+i}><input type="checkbox" checked={o.keep} onChange={e=>update({openings:house.openings.map((other,j)=>i===j?{...other,keep:e.target.checked}:other)})}/>{o.kind==='door'?'Door':'Window'} {i+1}</label>)}
   {house.exclusions.map((e,i)=><button key={i} className="ghost-btn small-btn" type="button" onClick={()=>update({exclusions:house.exclusions.filter((_,j)=>i!==j)})}>{e.kind==='Protected area'?'Clear protected area':'Restore '+e.kind.toLowerCase()} {i+1}</button>)}
   {(house.foregroundObjects??[]).map((e,i)=><button key={'foreground'+i} className="ghost-btn small-btn" type="button" onClick={()=>update({foregroundObjects:house.foregroundObjects?.filter((_,j)=>i!==j)})}>Remove foreground {e.kind.toLowerCase()} {i+1}</button>)}
   {(house.downspouts??[]).map((station,i)=><button key={'downspout'+i} className="ghost-btn small-btn" type="button" onClick={()=>update({downspouts:house.downspouts?.filter((_,j)=>i!==j)})}>Remove downspout {i+1} at {(station*house.width).toFixed(1)} ft</button>)}
  </fieldset>
  <details><summary>Scale, roof and placement</summary><div className="consultation-quick-inputs">
   {dimension('width','Wall width (ft)',3,250)}{dimension('height','Eave height (ft)',3,60)}{dimension('depth','House depth (ft)',1,160)}
   {house.sections.length>1&&house.sections.map((s,i)=>s.keep&&<label key={i}>Section {i+1} depth (ft)
    <input type="number" key={s.depthFt??'default'} min={1} max={160} step="any" placeholder={String(house.depth)}
     defaultValue={s.depthFt??''} onBlur={e=>{
      const input=e.currentTarget,depthFt=input.value===''?undefined:input.valueAsNumber;
      if(depthFt!==undefined&&(!Number.isFinite(depthFt)||depthFt<1||depthFt>160)){
       input.value=String(s.depthFt??'');setMessage('Enter a section depth from 1 to 160 feet.');return;
      }
      update({sections:house.sections.map((section,j)=>i===j?{...section,depthFt}:section)});
     }}/></label>)}
   {house.sections.length>1&&house.sections.map((s,i)=>s.keep&&<label key={'setback'+i}>Section {i+1} measured front setback (ft)
    <input type="number" key={s.frontOffsetFt??'flush'} min={0} max={40} step="any" placeholder="0 = flush"
     defaultValue={s.frontOffsetFt??''} onBlur={e=>{
      const input=e.currentTarget,frontOffsetFt=input.value===''?undefined:input.valueAsNumber;
      if(frontOffsetFt!==undefined&&(!Number.isFinite(frontOffsetFt)||frontOffsetFt<0||frontOffsetFt>40)){
       input.value=String(s.frontOffsetFt??'');setMessage('Enter a measured setback from 0 to 40 feet.');return;
      }
      update({sections:house.sections.map((section,j)=>i===j?{...section,frontOffsetFt}:section)});
     }}/></label>)}
   <label>Roof profile<select value={house.roof} onChange={e=>update({roof:e.target.value as PhotoHouse['roof']})}><option value="flat">Flat or unconfirmed</option><option value="gable-end">Gable facing the photo</option><option value="ridge-parallel">Gable ends, ridge parallel to the photographed wall</option><option value="hip">Hip roof, ridge parallel to the photographed wall</option></select></label>
   <label>Roof material<select value={house.roofMaterial??'shingle'} onChange={e=>update({roofMaterial:e.target.value as NonNullable<PhotoHouse['roofMaterial']>})}><option value="shingle">Shingle</option><option value="metal">Standing-seam metal</option></select></label>
   <label>Unseen wall material<select value={house.sidingStyle??'lap-fiber-cement'} onChange={e=>update({sidingStyle:e.target.value as HouseSiding})}>{HOUSE_SIDINGS.map(style=><option key={style} value={style}>{style.replace(/-/g,' ')}</option>)}</select></label>
   <label>Roof color<input type="color" value={house.roofColor??'#535657'} onChange={e=>update({roofColor:e.target.value})}/></label>
   <label>Trim, fascia and gutter color<input type="color" value={house.trimColor??'#e8e6df'} onChange={e=>update({trimColor:e.target.value})}/></label>
   <label>Eave/soffit projection (ft)<input type="number" min="0" max="4" step="0.1" value={house.eaveOverhangFt??.55} onChange={e=>update({eaveOverhangFt:Number(e.target.value)})}/></label>
   <label><input type="checkbox" checked={house.gutters??false} onChange={e=>update({gutters:e.target.checked})}/>Gutter on visible front eave</label>
   <label>Stone base height (ft)<input type="number" min="0" max="4" step="0.1" value={house.stonePlinthFt??0} onChange={e=>update({stonePlinthFt:Number(e.target.value)})}/></label>
   <label>Entry steps<select value={house.entrySteps??0} onChange={e=>update({entrySteps:Number(e.target.value)})}>{Array.from({length:7},(_,i)=><option key={i} value={i}>{i===0?'None':i}</option>)}</select></label>
   {house.roof!=='flat'&&<>{dimension('rise','Ridge rise above eave (ft)',0,40)}{dimension('peak','Ridge position (0.02–0.98)',.02,.98)}</>}
   <label>Place along drawing edge<select value={edge} onChange={e=>update({edge:Number(e.target.value)})}>{model.edgeSegments.map(s=><option key={s.index} value={s.index}>Edge {s.index+1} · {s.length.toFixed(1)} ft</option>)}</select></label>
  </div><small>{{door:'Estimated from an 80-inch door.',brick:'Estimated from 2⅔-inch modular brick courses.',windows:'Estimated from matching windows assumed 4 ft tall.',assumed:'No dependable scale cue. Eave height assumed 9 ft.',entered:'Dimensions entered by the salesperson.',drawing:'Width starts at the selected drawing edge.'}[house.scaleSource??'drawing']} Trace actual recesses and downspouts in the photo. Confirm all setbacks, overhangs and unseen depth on site.</small></details>
  <button type="button" className="primary-btn" disabled={!house.sections.some(s=>s.keep)||mode!=='select'||!model.edgeSegments.some(e=>e.index===edge)} onClick={()=>build(false)}>Use house in Studio</button>
  </>}
  {!building&&message&&<p role="status">{message}</p>}
  </fieldset>}</div></div>
  {!house&&!editing&&message&&<p role="status">{message}</p>}
 </section>;
}
