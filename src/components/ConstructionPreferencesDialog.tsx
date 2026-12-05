import {companyConstructionDefaults,type CompanyDefaults} from '../lib/companyConstructionDefaults';
import {useEffect,useRef,useState} from 'react';
import {ConsultationTechnicalSettings} from './ConsultationTechnicalSettings';
import {projectConstructionPreferences,saveConstructionPreferences,WOOD_STOCK_SECTIONS,type PreferenceValues} from '../lib/constructionPreferences';
import {staffClient} from '../lib/staffLibrary';
import {SubPayAdminPanel} from './SubPayAdminPanel';
export function ConstructionPreferencesDialog({onClose}:{onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[values,setValues]=useState<PreferenceValues>(projectConstructionPreferences),[error,setError]=useState('');
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
 const [company,setCompany]=useState<CompanyDefaults|null>(null),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
 const [masterAdmin,setMasterAdmin]=useState(false);
 useEffect(()=>{if(staffClient)void staffClient.auth.getSession().then(({data})=>setMasterAdmin(data.session?.user.email?.trim().toLowerCase()==='sergio@snsdesignbuild.com'));},[]);
 useEffect(()=>{
   let current=true;
   companyConstructionDefaults().then(result=>{
     if(!current)return;
     setCompany(result);
     if(result)setValues(projectConstructionPreferences(result.preferences));
   }).catch(()=>{if(current){setFailed(true);setError('Company settings could not be loaded. Reopen settings to try again.');}})
     .finally(()=>{if(current)setLoading(false);});
   return ()=>{current=false;};
 },[]);
 const set=(key:string,value:string|number)=>setValues(v=>({...v,[key]:value}));
 const select=(key:string,label:string,options:string[],fallback:string)=><label>{label}<select value={String(values[key]??fallback)} onChange={e=>set(key,e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>;
 const save=async()=>{if(loading||failed)return;try{for(const section of WOOD_STOCK_SECTIONS){const raw=String(values['woodStock'+section]??'');if(!raw.trim()||raw.trim().split(/[,;\s]+/).some(n=>!Number.isFinite(Number(n))||Number(n)<=0||Number(n)>80))throw new Error('Check the stock lengths for '+section);}if(company){
   setLoading(true);
   if(!await companyConstructionDefaults({revision:company.revision,preferences:values}))throw Error('Sign in again to save company defaults.');
 }else saveConstructionPreferences(values);
 onClose();}catch(e){setError(e instanceof Error?e.message:'Could not save settings.');setLoading(false);}};
 return <dialog ref={ref} className="construction-preferences-dialog" onCancel={e=>{e.preventDefault();onClose();}} aria-labelledby="construction-prefs-title"><header><h2 id="construction-prefs-title">Construction settings</h2><button type="button" className="ghost-btn" onClick={onClose}>Close</button></header><p>New deck and wood-roof jobs start with these settings. Existing projects keep their saved dimensions.</p><fieldset disabled={loading||failed||!!company&&!company.editable} className="preferences-fields"><ConsultationTechnicalSettings values={values} onValuesChange={setValues} open/><h3>Wood roof framing preferences</h3><div className="consultation-quick-inputs">{select('woodPostBearing','Eave post bearing',['notched','top'],'notched')}{select('woodPostSize','Post size',['6x6','8x8'],'6x6')}{select('woodBeamSize','Beam ply size',['2x8','2x10','2x12'],'2x10')}{select('woodRafterSize','Rafter size',['2x6','2x8','2x10','2x12'],'2x8')}{select('woodRafterSpacing','Rafter spacing (in)',['12','16','24'],'16')}<label>Beam plies<input type="number" min={2} max={3} step={1} value={Number(values.woodBeamPlies??2)} onChange={e=>set('woodBeamPlies',Number(e.target.value))}/></label></div><h3>Available framing stock (ft)</h3><p className="muted">Initial wood-roof allowances use the existing deck framing length set. Verify supplier lengths for each section; never assume a structural splice is permitted.</p><div className="consultation-quick-inputs">{WOOD_STOCK_SECTIONS.map(section=><label key={section}>{section}<input value={String(values['woodStock'+section]??'')} onChange={e=>set('woodStock'+section,e.target.value)}/></label>)}</div></fieldset>{masterAdmin&&<><h3>Subcontractor pay schedule</h3><SubPayAdminPanel/></>}{company&&!company.editable&&<p>Only designated settings editors can change company standards.</p>}{!company&&!loading&&!failed&&<p>Sign in to the staff library to use shared company defaults.</p>}{error&&<p role="alert">{error}</p>}<footer><button type="button" className="secondary-btn" disabled={loading||failed||!!company&&!company.editable} onClick={save}>{loading?'Loading…':company?'Save company defaults':'Save defaults on this device'}</button></footer></dialog>;
}
