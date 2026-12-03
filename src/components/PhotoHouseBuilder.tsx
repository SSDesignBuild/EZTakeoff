import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { DeckModel } from '../lib/deckModel';
import { outlineExclusion, photoHomography, PHOTO_EXCLUSION_KINDS, type PhotoExclusionKind, type PhotoPoint } from '../lib/housePhotoFacade';
import { readPhotoPixels, type PhotoPixels } from '../lib/housePhotoSuggestions';
import { localPhotoDigest } from '../lib/consultationPhoto';
import { facadeStation,photoHouseFromPixels, readPhotoHouse, setMeasuredSide, sidePhotoQuad, splitHouseSection, type PhotoHouse, type SidePhoto } from '../lib/photoHouseModel';

const Preview=lazy(()=>import('./visual3d/PhotoHousePreview'));
type Mode='select'|'corners'|'split'|'outline'|'window'|'door'|'side';
const points=(p:PhotoPoint[])=>p.map(q=>q.x*100+','+q.y*100).join(' ');
const corners=['top left','top right','bottom right','bottom left'];
export function PhotoHouseBuilder({url,model,stored,onSave,onView}:{url:string;model:DeckModel;stored:unknown;onSave:(h:PhotoHouse)=>void;onView:()=>void}){
 const [house,setHouse]=useState<PhotoHouse|null>(null);
 const pixels=useRef<PhotoPixels|null>(null);
 const digest=useRef('');
 const [mode,setMode]=useState<Mode>('select'),[marks,setMarks]=useState<PhotoPoint[]>([]);
 const [sideEnd,setSideEnd]=useState<SidePhoto['end']>('right'),[sideDepth,setSideDepth]=useState('');
 const [kind,setKind]=useState<PhotoExclusionKind>('Existing deck'),[message,setMessage]=useState('Reading the property photo…');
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
    if(!draft)setMode('corners');
   };
   const fallback=()=>{try{applyDraft(photoHouseFromPixels(image,edge,width));}catch{applyDraft(null);}};
   try {
    worker=new Worker(new URL('../lib/photoHouseDraft.worker.ts',import.meta.url),{type:'module'});
    worker.onmessage=({data}:{data:{house:PhotoHouse|null}})=>{worker?.terminate();applyDraft(data.house);};
    worker.onerror=()=>{worker?.terminate();if(active)fallback();};
    worker.postMessage({image,edge,width});
   }catch{fallback();}
  }).catch(()=>{if(active)setMessage('This image could not be analyzed. Try a larger, well-lit property photo.');});
  return ()=>{active=false;worker?.terminate();};
 },[url]);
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
    if(house)geometry.exclusions=house.exclusions;
    setHouse(geometry);start('select');setMessage('Wall outline updated. Review the detected openings and section boundaries.');return;
   }
   if(mode==='outline'){if(marks.length<48)setMarks([...marks,p]);return;}
   if(!house||mode==='select')return;
   if(mode==='side'){
    if(!marks.length){setMarks([p]);return;}
    setHouse(setMeasuredSide(house,{end:sideEnd,farEave:marks[0],farBase:p},Number(sideDepth)));
    start('select');setMessage('Side wall added. Rotate the preview to check both faces.');return;
   }
   const station=facadeStation(house,p);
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
  mode==='side'?'The outlined front wall supplies the near corners. Tap the '+(marks.length?'base':'eave')+' at the far end of the visible side wall.':
  mode==='outline'?'Tap around the item on the photo. Close the outline to leave it out.':
  mode==='split'?'Tap the wall where two sections meet, then choose which section to keep.':
  mode==='door'||mode==='window'?'Tap '+(marks.length?'the opposite corner':'one corner')+' of the '+mode+'. An overlapping suggestion will be replaced.':'';
 function dimension(key:'width'|'height'|'depth'|'rise'|'peak',label:string,min:number,max:number){
  if(!house)return null;
  return <label>{label}<input type="number" key={house[key]} defaultValue={house[key]} min={min} max={max} step="any" onBlur={e=>{
   const value=e.target.valueAsNumber;
   if(!Number.isFinite(value)||value<min||value>max){e.target.value=String(house[key]);setMessage('Enter '+label+' between '+min+' and '+max+'.');return;}
   if(value!==house[key])update({[key]:value});
  }}/></label>;
 }
 return <section className="photo-house-builder" aria-label="House from photo">
  <h3>House from photo</h3>
  <p>Check the draft against the photo. Confirm the dimensions and any hidden sides under Scale, roof and placement.</p>
  <div className="photo-house-views">
   <div className={'photo-house-source mode-'+mode}>
    <img src={url} alt="Property photo with selectable house sections" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();pick({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});}}/>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     {house&&f&&<><polygon className="house-boundary" points={points(house.quad)}/>
      {house.sidePhoto&&<polygon className="house-boundary" points={points(sidePhotoQuad(house.quad,house.sidePhoto))}/>}
      {house.sections.map((s,i)=>{const l=i?house.sections[i-1].end:0;return <polygon key={i} className={s.keep?'kept-section':'omitted-section'} points={points([f(l,0),f(s.end,0),f(s.end,1),f(l,1)])}/>;})}
      {house.openings.map((o,i)=>{const b=o.box;return <polygon key={i} className={o.keep?'kept-opening':'omitted-section'} points={points([f(b.left,b.top),f(b.right,b.top),f(b.right,b.bottom),f(b.left,b.bottom)])}/>;})}
      {house.exclusions.map((e,i)=><polygon key={i} className="omitted-section" points={points(e.outline??[{x:e.left,y:e.top},{x:e.right,y:e.top},{x:e.right,y:e.bottom},{x:e.left,y:e.bottom}])}/>)}</>}
     {marks.length>0&&<polyline className="house-boundary" points={points(marks)}/>}
     {marks.map((p,i)=><circle key={i} cx={p.x*100} cy={p.y*100} r=".75" fill="white"/>)}
    </svg>
   </div>
   {house&&<Suspense fallback={<p>Loading 3D house…</p>}><Preview house={house} photoUrl={url}/></Suspense>}
  </div>
  <div className="photo-house-actions">
   <button type="button" className="ghost-btn" disabled={!ready} onClick={()=>start('corners')}>Trace wall corners</button>
   {house&&<><button type="button" className="secondary-btn" onClick={()=>start('split')}>Split a house section</button>
    <button type="button" className="ghost-btn" onClick={()=>{setSideDepth('');start('side');}}>Trace a visible side wall</button>
    <button type="button" className="ghost-btn" disabled={house.openings.length>=12} onClick={()=>start('window')}>Mark a window</button>
    <button type="button" className="ghost-btn" disabled={house.openings.length>=12} onClick={()=>start('door')}>Mark a door</button>
    <button type="button" className="secondary-btn" disabled={house.exclusions.length>=12} onClick={()=>start('outline')}>Outline an item to leave out</button></>}
  </div>
  {mode==='side'&&<div className="consultation-quick-inputs">
   <label>Side in the photograph<select value={sideEnd} onChange={e=>{setSideEnd(e.target.value as SidePhoto['end']);setMarks([]);}}><option value="left">Left</option><option value="right">Right</option></select></label>
   <label>Measured side length (ft)<input type="number" value={sideDepth} min={1} max={160} step="any" onChange={e=>setSideDepth(e.target.value)}/></label>
  </div>}
  {instructions&&<p role="status">{instructions}</p>}
  {mode==='outline'&&house&&<div className="photo-house-actions"><label>Item to leave out<select value={kind} onChange={e=>setKind(e.target.value as PhotoExclusionKind)}>{PHOTO_EXCLUSION_KINDS.map(k=><option key={k}>{k}</option>)}</select></label>
   <button type="button" disabled={marks.length<3} onClick={()=>{try{update({exclusions:[...house.exclusions,outlineExclusion(marks,kind)]});start('select');}catch(e){setMessage(e instanceof Error?e.message:'Invalid outline.');}}}>Close outline and leave out</button></div>}
  {mode!=='select'&&<div className="photo-house-actions">{marks.length>0&&<button type="button" onClick={()=>setMarks(marks.slice(0,-1))}>Undo last point</button>}<button type="button" onClick={()=>start('select')}>Cancel selection</button></div>}
  {house&&<><fieldset className="photo-house-parts"><legend>Keep in the 3D house</legend>
   {house.sidePhoto&&<button type="button" className="ghost-btn small-btn" onClick={()=>update({sidePhoto:undefined})}>Remove side-wall photo</button>}
   {house.sections.map((s,i)=><label key={'s'+i}><input type="checkbox" checked={s.keep} onChange={e=>update({sections:house.sections.map((other,j)=>i===j?{...other,keep:e.target.checked}:other)})}/>Wall section {i+1}</label>)}
   {house.openings.map((o,i)=><label key={'o'+i}><input type="checkbox" checked={o.keep} onChange={e=>update({openings:house.openings.map((other,j)=>i===j?{...other,keep:e.target.checked}:other)})}/>{o.kind==='door'?'Door':'Window'} {i+1}</label>)}
   {house.exclusions.map((e,i)=><button key={i} className="ghost-btn small-btn" type="button" onClick={()=>update({exclusions:house.exclusions.filter((_,j)=>i!==j)})}>Restore {e.kind.toLowerCase()} {i+1}</button>)}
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
   <label>Roof profile<select value={house.roof} onChange={e=>update({roof:e.target.value as PhotoHouse['roof']})}><option value="flat">Flat or unconfirmed</option><option value="gable-end">Gable facing the photo</option><option value="ridge-parallel">Ridge parallel to the photographed wall</option></select></label>
   {house.roof!=='flat'&&<>{dimension('rise','Ridge rise above eave (ft)',0,40)}{dimension('peak','Ridge position (0.02–0.98)',.02,.98)}</>}
   <label>Place along drawing edge<select value={edge} onChange={e=>update({edge:Number(e.target.value)})}>{model.edgeSegments.map(s=><option key={s.index} value={s.index}>Edge {s.index+1} · {s.length.toFixed(1)} ft</option>)}</select></label>
  </div><small>Initial width uses the drawing edge. The photo estimates eave height and visible gable rise. Depth starts at 12 ft until measured.</small></details>
  <button type="button" className="primary-btn" disabled={!house.sections.some(s=>s.keep)||mode!=='select'||!model.edgeSegments.some(e=>e.index===edge)} onClick={()=>{onSave(house);onView();}}>Use house in Studio</button>
  </>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
