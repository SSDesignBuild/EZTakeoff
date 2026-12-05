import {companyConstructionDefaults} from '../lib/companyConstructionDefaults';
import { ClientReviewPanel } from './ClientReviewPanel';
import { useEffect, useState } from 'react';
import { readHousePhoto, saveHousePhoto } from '../lib/consultationPhoto';
import type { ConsultationProject } from '../lib/consultationProject';
import { listStaffDesigns, saveStaffDesign, staffClient, staffPhotos, staffRevisions, type StaffDesign } from '../lib/staffLibrary';
import { SubPayPanel } from './SubPayPanel';

export function StaffLibrary({project,onOpen,onPhotoRestored}:{
  project:ConsultationProject|null;
  onOpen:(design:ConsultationProject)=>boolean;
  onPhotoRestored:(id:string)=>void;
}) {
  const [user,setUser]=useState<string|null>(null);
  const [rows,setRows]=useState<StaffDesign[]>([]);
  const [versions,setVersions]=useState<Record<string,number>>({});
  const [history,setHistory]=useState<Awaited<ReturnType<typeof staffRevisions>>>([]);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const current=rows.find(row=>row.id===project?.id);
  useEffect(()=>{
    const applySession=(session:{user:{id:string}}|null)=>{
      setUser(session?.user.id??null);
    };
    const auth=staffClient?.auth.onAuthStateChange((_event,session)=>applySession(session));
    if(staffClient)void staffClient.auth.getSession().then(({data})=>applySession(data.session));
    return ()=>auth?.data.subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    let active=true;
    setRows([]); setVersions({}); setStatus('');
    if(user)companyConstructionDefaults().then(()=>listStaffDesigns()).then(result=>{if(active)setRows(result);})
      .catch(()=>{if(active)setStatus('Could not load the staff library.');});
    return ()=>{active=false;};
  },[user]);
  useEffect(()=>{
    let active=true;
    setHistory([]);
    if(current)staffRevisions(current.id).then(result=>{if(active)setHistory(result);})
      .catch(()=>{if(active)setStatus('Could not load revision history.');});
    return ()=>{active=false;};
  },[current?.id,current?.current_revision,user]);
  if(!staffClient)return null;
  const auth=staffClient.auth;
  async function run(action:()=>Promise<void>) {
    setBusy(true); setStatus('');
    try {await action();} catch(error) {
      setStatus(error && typeof error==='object' && 'message' in error ? String(error.message) : 'Staff library request failed.');
    } finally {setBusy(false);}
  }
  return <section className="content-card staff-library"><h3>EZTakeoff staff library</h3>
    {!user?<form className="consultation-form" onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget, fields=new FormData(form);
      void run(async()=>{
        const {error}=await auth.signInWithPassword({email:String(fields.get('email')),password:String(fields.get('password'))});
        if(error)throw error;
        form.reset();
      });
    }}>
      <label>Staff email<input name="email" type="email" required autoComplete="username"/></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password"/></label>
      <button disabled={busy} className="secondary-btn">Sign in to EZTakeoff</button>
      <button type="button" disabled={busy} className="ghost-btn" onClick={event=>{
        const email=event.currentTarget.form?.elements.namedItem('email') as HTMLInputElement|null;
        if(!email?.reportValidity())return;
        void run(async()=>{
          const {error}=await auth.resetPasswordForEmail(email.value.trim(),{redirectTo:window.location.origin+'/staff/invite'});
          if(error)throw error;
          setStatus('If this address belongs to a staff account, a password reset email will arrive shortly.');
        });
      }}>Reset staff password</button>
    </form>:<>
      <button disabled={busy} onClick={()=>run(async()=>{const {error}=await auth.signOut();if(error)throw error;})}>Sign out</button>
      {rows.map(row=><button key={row.id} disabled={busy} onClick={()=>{
        if(onOpen(row.design_json))setVersions(previous=>({...previous,[row.id]:row.current_revision}));
      }}>{row.design_json.title} · Revision {row.current_revision}</button>)}
      {project&&<button disabled={busy} onClick={()=>run(async()=>{
        const saved=await saveStaffDesign(project,versions[project.id]??0);
        setVersions(previous=>({...previous,[project.id]:saved.current_revision}));
        setRows(await listStaffDesigns());setStatus('Saved revision '+saved.current_revision+'.');
      })}>Save current design to staff library</button>}
      {project&&<SubPayPanel project={project}/>}
      {current&&<>{current.owner_id===user&&<ClientReviewPanel key={current.id} record={current} onAccepted={async()=>{setRows(await listStaffDesigns());setStatus('Proposal accepted. Open the new cloud revision to continue editing.');}}/>}<details><summary>Revision history</summary><ol>{history.map(row=><li key={row.revision}>
        Revision {row.revision} · {new Date(row.saved_at).toLocaleString()}</li>)}</ol></details>
      <button disabled={busy||!project?.photoPresent} onClick={()=>run(async()=>{
        const blob=await readHousePhoto(current.id);if(!blob)throw Error('Choose a property photo first.');
        const {error}=await staffPhotos().upload(current.id+'/house-photo',blob,{upsert:true,contentType:blob.type});
        if(error)throw error;setStatus('Property photo saved privately.');
      })}>Upload private photo</button>
      <button disabled={busy} onClick={()=>run(async()=>{
        const {data,error}=await staffPhotos().download(current.id+'/house-photo');
        if(error)throw error;
        await saveHousePhoto(current.id,new File([data],'house-photo',{type:data.type}));
        onPhotoRestored(current.id);setStatus('Property photo restored on this device.');
      })}>Restore private photo</button></>}
    </>}
    <p role="status">{status}</p>
  </section>;
}
