import {photoCanvasForExport} from '../lib/housePhotoCamera';
import {buildClientRenderManifest,type ClientRenderManifest} from '../lib/clientRenderManifest';
import {readPhotoHouse} from '../lib/photoHouseModel';
import {formatSceneHour} from '../lib/solarLighting';
import {hasLowerTierDeck} from '../lib/deckModel';
import {lowerTierSelectionIssues} from '../lib/lowerTierSelection';
import {buildDeckModel} from '../lib/deckModel';
import {photoConstructionCoverageIssue} from '../lib/photoRenderCoverage';
import {type ClientRenderPassArtifacts,type ClientRenderPassCapture} from '../lib/clientRenderPasses';
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import type {ConsultationProject} from '../lib/consultationProject';
import {EZTakeoffLogo} from './EZTakeoffLogo';
import './ClientPresentation.css';

const View=lazy(()=>import('./Consultation3D').then(m=>({default:m.Consultation3D})));

export function ClientPresentation({project,photoUrl,onClose,onRenderManifest,initialTimeOfDay=14}:{
 project:ConsultationProject;photoUrl:string|null;onClose:()=>void;
 onRenderManifest?:(manifest:ClientRenderManifest,renderedPng:Blob,passes:ClientRenderPassArtifacts|null)=>void;initialTimeOfDay?:number;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 const saveButton=useRef<HTMLButtonElement>(null);
 const close=useRef(onClose);
 close.current=onClose;
 const photoHouse=readPhotoHouse(project.values.housePhotoModel);
 const photoCoverageIssue=photoUrl?.startsWith('blob:')&&photoHouse?
   photoConstructionCoverageIssue(photoHouse,buildDeckModel(project.values)):null;
 const canMatch=!!(photoUrl?.startsWith('blob:')&&photoHouse?.photoAspect&&photoHouse.photoDigest&&!photoCoverageIssue);
 const lowerFinishIssue=hasLowerTierDeck(project.values)?lowerTierSelectionIssues(project.values)[0]:null;
 const [photoMatch,setPhotoMatch]=useState(canMatch);
 const [timeOfDay,setTimeOfDay]=useState(initialTimeOfDay),[fit,setFit]=useState(0),[message,setMessage]=useState('');
 const [exporting,setExporting]=useState(false);
 const focusAfterSave=useRef(false);
 const currentHour=useRef(timeOfDay),currentPhotoMatch=useRef(photoMatch);
 currentHour.current=timeOfDay;currentPhotoMatch.current=photoMatch;
 const waiting=useRef<{hour:number;matchPhoto:boolean;resolve:()=>void;timer:number}|null>(null);
 const passCapture=useRef<ClientRenderPassCapture|null>(null);
 const registerPassCapture=useCallback((capture:ClientRenderPassCapture|null)=>{passCapture.current=capture;},[]);
 const [height,setHeight]=useState(()=>Math.max(280,window.innerHeight*.72)),[ready,setReady]=useState(false);
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  const opener=el.ownerDocument.activeElement;
  el.showModal();
  const size=()=>setHeight(Math.max(280,window.innerHeight*.72));
  const escape=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&el.open){event.preventDefault();close.current();}
  };
  window.addEventListener('resize',size);
  window.addEventListener('keydown',escape,true);
  return ()=>{
   window.removeEventListener('resize',size);window.removeEventListener('keydown',escape,true);el.close();
   if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true});
  };
 },[]);
 useEffect(()=>{
  if(!exporting&&focusAfterSave.current){
   focusAfterSave.current=false;
   saveButton.current?.focus({preventScroll:true});
  }
 },[exporting]);
 const imageName=(label:string)=>'EZTakeoff-design-'+project.revision+'-'+label+'.png';
 const rendered=(hour:number,photoMatched:boolean)=>{
  const next=waiting.current;
  if(next&&Math.abs(next.hour-hour)<.001&&(!next.matchPhoto||photoMatched)){
   waiting.current=null;window.clearTimeout(next.timer);next.resolve();
  }
 };
 const waitForFrame=(hour:number,matchPhoto:boolean)=>new Promise<void>((resolve,reject)=>{
  const needsMatchedPhoto=matchPhoto&&canMatch;
  const unchanged=Math.abs(currentHour.current-hour)<.001&&(!needsMatchedPhoto||currentPhotoMatch.current);
  if(unchanged){requestAnimationFrame(()=>resolve());return;}
  const timer=window.setTimeout(()=>{if(waiting.current?.timer===timer){waiting.current=null;reject(new Error('The photo-aligned scene did not finish rendering.'));}},8000);
  waiting.current={hour,matchPhoto:needsMatchedPhoto,resolve,timer};
  setTimeOfDay(hour);
  if(needsMatchedPhoto)setPhotoMatch(true);
 });
 const exportCanvas=(label=formatSceneHour(timeOfDay),referenceImageFile=imageName('current'))=>{
  const frame=dialog.current?.querySelector('canvas');
  if(!frame)throw new Error('The design image is not ready.');
  const source=photoCanvasForExport(frame),out=document.createElement('canvas');out.width=source.width;out.height=source.height;
  const ctx=out.getContext('2d');if(!ctx)throw new Error('Canvas export is unavailable.');
  ctx.drawImage(source,0,0);
  const band=Math.max(30,Math.round(out.height*.045));
  ctx.fillStyle='rgba(11,22,34,.76)';ctx.fillRect(0,out.height-band,out.width,band);
  ctx.fillStyle='#ffffff';ctx.font=`${Math.max(11,Math.round(out.width*.013))}px Arial`;
  ctx.fillText('S&S DESIGN BUILD  ·  '+label.toUpperCase()+'  ·  CONCEPT VISUALIZATION  ·  VERIFY MATERIALS AND SITE CONDITIONS',
   Math.max(10,Math.round(out.width*.015)),out.height-band*.35,out.width*.97);
  return {canvas:out,frame:{canvasWidthPx:frame.width,canvasHeightPx:frame.height,
   outputWidthPx:out.width,outputHeightPx:out.height,
   photoMatched:!!frame.closest('[data-photo-view="calibrated"]'),referenceImageFile,footnoteBandPx:band}};
 };
 const frameBlob=async(hour:number,label:string,name:string)=>{
  const capture=exportCanvas(label,name);
  const blob=await new Promise<Blob>((resolve,reject)=>{
   capture.canvas.toBlob(result=>result?resolve(result):reject(new Error('The image could not be saved.')),'image/png');
  });
  let passes:ClientRenderPassArtifacts|null=null;
  if(onRenderManifest&&capture.frame.photoMatched&&passCapture.current){
   try{passes=await passCapture.current(capture.frame);}catch{passes=null;}
  }
  const frame={...capture.frame,...(passes?{capturedPasses:{maskFile:passes.maskFile,
   depthFile:passes.depthFile,depthEncoding:passes.depthEncoding}}:{})};
  return {blob,passes,manifest:onRenderManifest?buildClientRenderManifest(project,hour,frame):null};
 };
 const download=(blob:Blob,name:string)=>{
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;
  dialog.current?.ownerDocument.body.appendChild(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 const share=()=>{
  try {
   const [,encoded]=exportCanvas().canvas.toDataURL('image/png').split(',',2);
   const pixels=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
   const file=new File([pixels],imageName(formatSceneHour(timeOfDay).replace(/[^0-9A-Z]/gi,'')),{type:'image/png'});
   if(!navigator.canShare?.({files:[file]})){setMessage('Use Save image to download the PNG.');return;}
   void navigator.share({files:[file]}).catch((error:DOMException)=>{
    if(error.name!=='AbortError')setMessage('Sharing failed. Use Save image to download the PNG.');
   });
  }catch{setMessage('Use Save image to download the PNG.');}
 };
 const save=async()=>{
  setExporting(true);setMessage('');
  try{await waitForFrame(timeOfDay,false);
   const label=formatSceneHour(timeOfDay),name=imageName(label.replace(/[^0-9A-Z]/gi,''));
   const captured=await frameBlob(timeOfDay,label,name);
   if(captured.manifest)onRenderManifest?.(captured.manifest,captured.blob,captured.passes);
   download(captured.blob,name);
   focusAfterSave.current=true;setMessage('Presentation image saved.');}
  catch(error){setMessage(error instanceof Error?error.message:'The image could not be saved.');}
  finally{setExporting(false);}
 };
 const saveDayAndEvening=async()=>{
  setExporting(true);setMessage('Rendering the day and evening views…');
  const previousHour=currentHour.current,previousPhoto=currentPhotoMatch.current;
  try{
   await waitForFrame(14,true);const day=await frameBlob(14,'Day · 2:00 PM',imageName('day'));
   await waitForFrame(19.5,true);const evening=await frameBlob(19.5,'Evening · 7:30 PM',imageName('evening'));
   if(day.manifest)onRenderManifest?.(day.manifest,day.blob,day.passes);
   if(evening.manifest)onRenderManifest?.(evening.manifest,evening.blob,evening.passes);
   download(day.blob,imageName('day'));download(evening.blob,imageName('evening'));
   setMessage('Day and evening images saved. Compare them with site conditions before sharing.');
  }catch(error){setMessage(error instanceof Error?error.message:'The day and evening images could not be saved.');}
  finally{if(waiting.current)window.clearTimeout(waiting.current.timer);waiting.current=null;
   setTimeOfDay(previousHour);setPhotoMatch(previousPhoto);setExporting(false);}
 };
 return <dialog className="client-presentation" ref={dialog} aria-labelledby="presentation-name" onCancel={e=>{e.preventDefault();onClose();}}>
  <header><div className="ez-brand-heading"><EZTakeoffLogo/><div><p>S&amp;S DESIGN BUILD</p><h2 id="presentation-name">{project.title||'Your outdoor living design'}</h2></div></div>
   <button type="button" onClick={onClose} autoFocus>Close presentation</button></header>
  <Suspense fallback={<p role="status">Preparing the design…</p>}>
   <View project={project} photoUrl={photoUrl} photoMode={photoMatch&&canMatch} presentation timeOfDay={timeOfDay}
     viewportHeight={height} fitRequest={fit} onFirstFrame={()=>setReady(true)} onRenderedTime={rendered}
     onPassCaptureReady={onRenderManifest?registerPassCapture:undefined}/>
  </Suspense>
  <footer><label className="presentation-time-control">Time of day
    <input type="range" min="6" max="22" step="0.5" value={timeOfDay} disabled={exporting} aria-label="Presentation time of day"
      onChange={event=>setTimeOfDay(Number(event.target.value))}/><output>{formatSceneHour(timeOfDay)}</output></label>
   {canMatch&&<button type="button" aria-pressed={photoMatch} disabled={exporting} onClick={()=>{setReady(false);setPhotoMatch(x=>!x);}}>{photoMatch?'Orbit view':'House photo view'}</button>}
   {!photoMatch&&<button type="button" disabled={exporting} onClick={()=>setFit(f=>f+1)}>Fit design</button>}
   <button type="button" onClick={save} disabled={!ready||exporting||!!lowerFinishIssue} ref={saveButton}>Save image</button>
   <button type="button" onClick={saveDayAndEvening} disabled={!ready||exporting||!!lowerFinishIssue||!!photoCoverageIssue}>Save day + evening</button>
   {typeof navigator.share==='function'&&<button type="button" onClick={share} disabled={!ready||exporting||!!lowerFinishIssue}>Share image</button>}
   <small role="status">{lowerFinishIssue||photoCoverageIssue||message||(photoMatch?'Photo-aligned concept · original photo shadows remain':'Drag to orbit · Pinch to zoom')}</small></footer>
 </dialog>;
}
