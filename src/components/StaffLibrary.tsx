import {useEffect,useState} from 'react';
import {currentCloudUser} from '../lib/consultationCloud';
import {saveHousePhoto} from '../lib/consultationPhoto';
import {listStaffDesigns,staffClient,staffPhotos,staffRevisions,type StaffDesign} from '../lib/staffLibrary';
import type {ConsultationProject} from '../lib/consultationProject';

/** Legacy store recovery only. New designs and edits use the Estimator cloud
 * panel on this same screen; no second account or legacy write is requested. */
export function StaffLibrary({onOpen,onPhotoRestored}:{
 onOpen:(design:ConsultationProject)=>boolean;
 onPhotoRestored:(id:string)=>void;
}){
 const [rows,setRows]=useState<StaffDesign[]>([]);
 const [revisions,setRevisions]=useState<Record<string,Awaited<ReturnType<typeof staffRevisions>>>>({});
 const [status,setStatus]=useState('Checking for earlier library access…');
 const [recoverable,setRecoverable]=useState(false);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  const recover=async()=>{
   const estimatorEmail=currentCloudUser()?.email?.trim().toLowerCase();
   if(!staffClient||!estimatorEmail){setStatus('Earlier staff-library projects remain in the separate archive. Ask an administrator for a verified export if they are needed.');return;}
   try{
    // getUser verifies the old project's token. A matching email prevents a
    // previous browser user's archive from showing under a different account.
    const {data,error}=await staffClient.auth.getUser();
    if(error||data.user?.email?.trim().toLowerCase()!==estimatorEmail){
     if(active)setStatus('Earlier staff-library projects remain in the separate archive. Ask an administrator for a verified export if they are needed.');
     return;
    }
    const saved=await listStaffDesigns();
    if(active){setRows(saved);setRecoverable(true);setStatus(saved.length?'Earlier projects are available as read-only copies.':'No earlier projects are visible to this account.');}
   }catch{if(active)setStatus('Earlier library recovery is unavailable here. Ask an administrator for a verified export.');}
  };
  void recover();
  return ()=>{active=false;};
 },[]);
 const showRevisions=async(id:string)=>{
  setBusy(true);
  try{const list=await staffRevisions(id);setRevisions(previous=>({...previous,[id]:list}));}
  catch{setStatus('Could not load that project’s earlier revision list.');}
  finally{setBusy(false);}
 };
 const restorePhoto=async(row:StaffDesign)=>{
  setBusy(true);
  try{
   const {data,error}=await staffPhotos().download(row.id+'/house-photo');
   if(error||!data)throw error??Error('Photo unavailable');
   await saveHousePhoto(row.id,new File([data],'house-photo',{type:data.type}));
   onPhotoRestored(row.id);
   if(onOpen({...row.design_json,photoPresent:true}))
    setStatus('Earlier project and its private property photo opened on this device.');
   else setStatus('Private property photo restored to this browser; the current design draft was kept.');
  }catch{setStatus('That project’s private photo could not be restored.');}
  finally{setBusy(false);}
 };
 return <section className="content-card staff-library" aria-label="Earlier project recovery">
  <h3>Earlier project recovery</h3>
  <p>Current projects save through the Estimator cloud below. Earlier staff-library records remain in their original private store.</p>
  {recoverable&&rows.map(row=><div key={row.id} className="consultation-project-row">
   <button type="button" disabled={busy} onClick={()=>{
    if(onOpen(row.design_json))setStatus('Opened a local copy. Save it to the Estimator cloud to continue it across devices.');
   }}>{row.design_json.title||'Untitled project'} · Revision {row.current_revision}</button>
   <button type="button" className="ghost-btn" disabled={busy} onClick={()=>void restorePhoto(row)}>Restore private photo and open</button>
   <button type="button" className="ghost-btn" disabled={busy} onClick={()=>void showRevisions(row.id)}>View revision history</button>
   {revisions[row.id]&&<ol>{revisions[row.id].map(item=><li key={item.revision}>
    Revision {item.revision} · {new Date(item.saved_at).toLocaleString()}</li>)}</ol>}
  </div>)}
  <p role="status">{status}</p>
 </section>;
}
