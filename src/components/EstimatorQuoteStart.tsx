import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {currentCloudUser,readEstimatorQuoteStart,type EstimatorQuoteStart as Quote} from '../lib/consultationCloud';
import {EstimatorSignInForm} from './EstimatorSignInForm';

export function EstimatorQuoteStart({id,creating,onCreate}:{id:string;creating:boolean;onCreate:(quote:Quote)=>void}){
 const [account,setAccount]=useState(()=>currentCloudUser()?.id);
 const [result,setResult]=useState<Quote|null>(null);
 const [error,setError]=useState('');
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  const changed=()=>{setResult(null);setError('');setAccount(currentCloudUser()?.id);};
  window.addEventListener('estimator-session-changed',changed);
  return ()=>window.removeEventListener('estimator-session-changed',changed);
 },[]);
 useEffect(()=>{
  let active=true;setResult(null);setError('');
  if(account)readEstimatorQuoteStart(id).then(quote=>{if(active)setResult(quote);})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:'Could not load the quote.');});
  return ()=>{active=false;};
 },[account,id,attempt]);
 return <section className="content-card" style={{padding:20}}>
  <h2>{result?.client.name||'Designs for this Estimator quote'}</h2>
  {!account?<EstimatorSignInForm/>:error?<><p role="alert">{error}</p><button className="ghost-btn" onClick={()=>retry(n=>n+1)}>Retry</button></>:
   !result?<p role="status">Loading your quote…</p>:<>
    <p>{result.client.address}</p>
    {result.designs.map(d=><Link className="consultation-project-row" key={d.id} to={'/consultation/from-estimator/'+d.id}>Open saved design · Revision {d.current_revision} · {d.id.slice(-8)}</Link>)}
    {result.sold?(!result.designs.length&&<p>This sold quote has no linked design.</p>):
     <button className="primary-btn" disabled={creating} onClick={()=>onCreate(result)}>{creating?'Creating…':'Create a design for this quote'}</button>}
   </>}
 </section>;
}
