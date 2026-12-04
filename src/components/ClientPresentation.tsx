import {photoCanvasForExport} from '../lib/housePhotoCamera';
import {readPhotoHouse} from '../lib/photoHouseModel';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import type {ConsultationProject} from '../lib/consultationProject';
import {EZTakeoffLogo} from './EZTakeoffLogo';
import './ClientPresentation.css';

const View=lazy(()=>import('./Consultation3D').then(m=>({default:m.Consultation3D})));

export function ClientPresentation({project,photoUrl,onClose,initialEvening=false}:{
 project:ConsultationProject;photoUrl:string|null;onClose:()=>void;initialEvening?:boolean;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 const saveButton=useRef<HTMLButtonElement>(null);
 const close=useRef(onClose);
 close.current=onClose;
 const canMatch=!!(photoUrl&&readPhotoHouse(project.values.housePhotoModel)?.photoAspect);
 const [photoMatch,setPhotoMatch]=useState(false);
 const [evening,setEvening]=useState(initialEvening),[fit,setFit]=useState(0),[message,setMessage]=useState('');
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
 const imageName=()=> 'EZTakeoff-design-'+project.revision+(evening?'-evening':'-day')+'.png';
 const share=()=>{
  const canvas=dialog.current?.querySelector('canvas');
  if(!canvas)return;
  try {
   const [, encoded]=photoCanvasForExport(canvas).toDataURL('image/png').split(',',2);
   const pixels=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
   const file=new File([pixels],imageName(),{type:'image/png'});
   if(!navigator.canShare?.({files:[file]})){setMessage('Use Save image to download the PNG.');return;}
   void navigator.share({files:[file]}).catch((error:DOMException)=>{
    if(error.name!=='AbortError')setMessage('Sharing failed. Use Save image to download the PNG.');
   });
  }catch{setMessage('Use Save image to download the PNG.');}
 };
 const save=()=>{
  const frame=dialog.current?.querySelector('canvas');
  if(!frame)return;
  try{photoCanvasForExport(frame).toBlob(blob=>{
   if(!blob){setMessage('The image could not be saved.');return;}
   const url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download=imageName();
   frame.ownerDocument.body.appendChild(link);link.click();link.remove();
   saveButton.current?.focus({preventScroll:true});
   window.setTimeout(()=>URL.revokeObjectURL(url),1500);setMessage('Presentation image saved.');
  },'image/png');}catch{setMessage('The image could not be saved from this browser.');}
 };
 return <dialog className="client-presentation" ref={dialog} aria-labelledby="presentation-name" onCancel={e=>{e.preventDefault();onClose();}}>
  <header><div className="ez-brand-heading"><EZTakeoffLogo/><div><p>S&amp;S DESIGN BUILD</p><h2 id="presentation-name">{project.title||'Your outdoor living design'}</h2></div></div>
   <button type="button" onClick={onClose} autoFocus>Close presentation</button></header>
  <Suspense fallback={<p role="status">Preparing the design…</p>}>
   <View project={project} photoUrl={photoUrl} photoMode={photoMatch&&canMatch} presentation lightingPreview={evening} viewportHeight={height} fitRequest={fit} onFirstFrame={()=>setReady(true)}/>
  </Suspense>
  <footer><div role="group" aria-label="Presentation lighting"><button type="button" aria-pressed={!evening} onClick={()=>setEvening(false)}>Day</button><button type="button" aria-pressed={evening} onClick={()=>setEvening(true)}>Evening</button></div>
   {canMatch&&<button type="button" aria-pressed={photoMatch} onClick={()=>setPhotoMatch(x=>!x)}>Photo view</button>}
   {!photoMatch&&<button type="button" onClick={()=>setFit(f=>f+1)}>Fit design</button>}<button type="button" onClick={save} disabled={!ready} ref={saveButton}>Save image</button>
   {typeof navigator.share==='function'&&<button type="button" onClick={share} disabled={!ready}>Share image</button>}
   <small role="status">{message||(photoMatch?'Photo-aligned design':'Drag to orbit · Pinch to zoom')}</small></footer>
 </dialog>;
}
