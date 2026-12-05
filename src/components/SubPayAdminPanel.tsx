import { useEffect, useState } from 'react';
import { getSubPaySchedule, saveSubPaySchedule } from '../lib/staffLibrary';
import type { SubPayRate, SubPaySchedule } from '../lib/subPay';

const slug = (value:string) => value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,68);

export function SubPayAdminPanel() {
  const [schedule,setSchedule]=useState<SubPaySchedule|null>(null);
  const [draft,setDraft]=useState<SubPayRate[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [showInactive,setShowInactive]=useState(false);

  const load=async()=>{
    setLoading(true);setStatus('');
    try {
      const value=await getSubPaySchedule();
      setSchedule(value);
      setDraft(value.rates.map(row=>({...row,active:row.active!==false})));
    } catch(error) {
      setStatus(error instanceof Error?error.message:'Could not load the private sub-pay schedule.');
    } finally {setLoading(false);}
  };
  useEffect(()=>{void load();},[]);

  const update=(index:number,patch:Partial<SubPayRate>)=>
    setDraft(rows=>rows.map((row,rowIndex)=>rowIndex===index?{...row,...patch}:row));
  const add=()=>{
    const item='New subcontractor pay item';
    const keyBase=slug(item)||'new-item';
    const key=draft.some(row=>row.key===keyBase)?keyBase+'-'+Date.now().toString(36):keyBase;
    setDraft(rows=>[...rows,{key,category:'Custom Extras',item,unit:'each',unitPay:0,active:true}]);
  };
  const deactivate=(index:number)=>update(index,{active:false});
  const restore=(index:number)=>update(index,{active:true});

  const save=async()=>{
    const active=draft.filter(row=>row.active!==false);
    if(!active.length){setStatus('Keep at least one active rate. Deactivate rows instead of deleting the entire schedule.');return;}
    const keys=new Set<string>();
    for(const row of draft){
      if(!/^[a-z0-9-]{1,80}$/.test(row.key)||keys.has(row.key)){setStatus('Every rate needs a unique lowercase key (letters, numbers and hyphens only).');return;}
      if(!row.category.trim()||!row.item.trim()||!row.unit.trim()){setStatus('Category, item and unit are required for every row.');return;}
      if(!Number.isFinite(Number(row.unitPay))||Number(row.unitPay)<0){setStatus('Sub pay must be a non-negative number.');return;}
      keys.add(row.key);
    }
    if(!schedule){setStatus('Schedule revision is not loaded.');return;}
    setBusy(true);setStatus('');
    try {
      const next=await saveSubPaySchedule(schedule.revision,draft.map(row=>({...row,unitPay:Number(row.unitPay),active:row.active!==false})));
      setSchedule(next);setDraft(next.rates.map(row=>({...row,active:row.active!==false})));
      setStatus('Saved as schedule revision '+next.revision+'. Existing design snapshots remain unchanged.');
    } catch(error) {
      setStatus(error instanceof Error?error.message:'Could not save the private sub-pay schedule.');
    } finally {setBusy(false);}
  };

  const visible=draft.filter(row=>showInactive||row.active!==false);
  return <details className="sub-pay-admin-panel">
    <summary><span><span className="eyebrow">Master admin · Sergio</span><strong>Sub-pay schedule settings</strong></span><small>{schedule?('Revision '+schedule.revision+' · '+draft.filter(row=>row.active!==false).length+' active rows'):'Loading schedule…'}</small></summary>
    <div className="sub-pay-admin-body">
      <p className="sub-pay-warning">Changes create a new schedule revision. Saved job snapshots do not change retroactively. Deactivate a row when it should stop being offered; do not reuse its key for a different item.</p>
      <div className="sub-pay-admin-actions">
        <button type="button" className="secondary-btn" disabled={loading||busy} onClick={add}>+ Add pay item</button>
        <label className="sub-pay-toggle"><input type="checkbox" checked={showInactive} onChange={event=>setShowInactive(event.target.checked)}/> Show inactive rows</label>
        <button type="button" className="primary-btn" disabled={loading||busy||!schedule} onClick={()=>void save()}>{busy?'Saving…':'Save schedule revision'}</button>
      </div>
      {loading&&<p className="muted">Loading the private schedule…</p>}
      {!loading&&<div className="sub-pay-admin-table-wrap"><table className="sub-pay-admin-table">
        <thead><tr><th>Key</th><th>Category</th><th>Item</th><th>Unit</th><th>Sub pay $</th><th>Status</th><th /></tr></thead>
        <tbody>{visible.map((row)=>{
          const index=draft.indexOf(row);
          return <tr key={row.key}>
            <td><input aria-label={row.item+' key'} value={row.key} onChange={event=>update(index,{key:event.target.value})}/></td>
            <td><input aria-label={row.item+' category'} value={row.category} onChange={event=>update(index,{category:event.target.value})}/></td>
            <td><input aria-label={row.item+' item'} value={row.item} onChange={event=>update(index,{item:event.target.value})}/></td>
            <td><input aria-label={row.item+' unit'} value={row.unit} onChange={event=>update(index,{unit:event.target.value})}/></td>
            <td><input aria-label={row.item+' sub pay'} type="number" min="0" step="0.01" value={row.unitPay} onChange={event=>update(index,{unitPay:Number(event.target.value)})}/></td>
            <td><span className={row.active===false?'sub-pay-admin-inactive':'sub-pay-admin-active'}>{row.active===false?'Inactive':'Active'}</span></td>
            <td>{row.active===false?<button type="button" className="ghost-btn small-btn" onClick={()=>restore(index)}>Restore</button>:<button type="button" className="ghost-btn small-btn" onClick={()=>deactivate(index)}>Deactivate</button>}</td>
          </tr>;
        })}</tbody>
      </table></div>}
      {status&&<p className="sub-pay-status" role="status">{status}</p>}
      <p className="sub-pay-hidden-note">This editor is limited to the master-admin account. Clients and ordinary staff cannot read or change the company schedule.</p>
    </div>
  </details>;
}

