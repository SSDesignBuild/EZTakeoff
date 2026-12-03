import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {staffClient} from '../lib/staffLibrary';
import {companyConstructionDefaults} from '../lib/companyConstructionDefaults';
import {confirmStaffInvitation,finishStaffInvitation,readStaffInvitation} from '../lib/staffInvitation';

export function StaffInvitation(){
  const pending=useRef<ReturnType<typeof confirmStaffInvitation>|null>(null);
  const [recipient,setRecipient]=useState<Awaited<ReturnType<typeof confirmStaffInvitation>>|null>(null);
  const [stage,setStage]=useState<'checking'|'password'|'access'|'done'|'invalid'>('checking');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    if(!pending.current){
      const invitation=readStaffInvitation(window.location.search,window.location.hash);
      window.history.replaceState(window.history.state,'',window.location.pathname);
      pending.current=staffClient?confirmStaffInvitation(staffClient.auth,invitation,window.sessionStorage):
        Promise.reject(new Error('Staff access is unavailable on this deployment.'));
    }
    pending.current.then(user=>{if(active){setRecipient(user);setStage('password');}},
      error=>{if(active){setMessage(error instanceof Error?error.message:'The invitation could not be verified.');setStage('invalid');}});
    return ()=>{active=false;};
  },[]);

  async function activate(){
    try{
      const defaults=await companyConstructionDefaults();
      if(!defaults)throw Error();
      finishStaffInvitation(window.sessionStorage);
      setStage('done');setMessage(defaults.editable?'Your company construction settings are ready.':'Your staff workspace is ready.');
    }catch{
      setStage('access');setMessage('Your password is saved. Retry staff access or contact the person who invited you.');
    }
  }

  return <main className="main-panel"><section className="consultation-option-card" style={{maxWidth:500,margin:'clamp(24px,8vh,80px) auto',padding:'clamp(20px,5vw,40px)'}}>
    <p className="eyebrow">S&amp;S Design Build</p><h1>{stage==='done'?'Welcome to EZTakeoff':recipient?.purpose==='recovery'?'Reset your staff password':'Accept your staff invitation'}</h1>
    {stage==='checking'&&<p role="status">Verifying your invitation…</p>}
    {stage==='password'&&recipient&&<form onSubmit={async event=>{
      event.preventDefault();if(busy||!staffClient)return;
      const form=event.currentTarget,fields=new FormData(form);
      const password=String(fields.get('password')),confirm=String(fields.get('confirm'));
      if(password!==confirm){setMessage('Enter the same password in both fields.');return;}
      setBusy(true);setMessage('');
      try{
        const {data:current,error}=await staffClient.auth.getUser();
        if(error||current.user?.id!==recipient.id){setStage('invalid');setMessage('Your invitation session has expired. Open the latest invitation email.');return;}
        const result=await staffClient.auth.updateUser({password});
        if(result.error){setMessage(result.error.message);return;}
        form.reset();await activate();
      }catch{setMessage('The password could not be saved. Check your connection and try again.');}
      finally{setBusy(false);}
    }}>
      <p>Set a password for <strong>{recipient.email}</strong> to sign in to your workspace.</p>
      <label>New password<input required minLength={8} name="password" type="password" autoComplete="new-password"/></label>
      <label>Confirm password<input required minLength={8} name="confirm" type="password" autoComplete="new-password"/></label>
      <button className="primary-btn" disabled={busy} type="submit">{busy?'Setting up access…':'Set password and continue'}</button>
    </form>}
    {message&&<p role="status">{message}</p>}
    {stage==='access'&&<button type="button" className="secondary-btn" disabled={busy} onClick={async()=>{setBusy(true);try{await activate();}finally{setBusy(false);}}}>Retry staff access</button>}
    {stage==='done'&&<Link to="/consultation" className="primary-btn">Open Sales Consultation</Link>}
    {stage==='invalid'&&<Link to="/">Return to EZTakeoff</Link>}
  </section></main>;
}
