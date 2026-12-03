import {useMemo} from 'react';
import type {ConsultationProject} from '../lib/consultationProject';
import {buildDeckModel} from '../lib/deckModel';
import {receiverFaces,resolveCoverReceiver} from '../lib/coverReceiver';

export function CoverReceiverControls({project,onChange}:{project:ConsultationProject;onChange:(p:Partial<ConsultationProject>)=>void}){
 const v=project.values,model=useMemo(()=>buildDeckModel(v),[v]);
 const faces=useMemo(()=>receiverFaces(model,project),[model,project]);
 const set=(fields:Record<string,string|number>)=>onChange({values:{...v,...fields}});
 const mode=String(v.coverReceiverMode||'design');
 const selected=faces.find(f=>f.edge===Number(v.coverReceiverEdge)&&Math.abs(f.from-Number(v.coverReceiverStartFt))<.02);
 const result=resolveCoverReceiver(model,project,Math.max(.35,Math.min(26,Number(v.deckHeight??5))));
 return <div className="consultation-option-card">
  <label>Receiving surface<select value={mode} onChange={e=>set({coverReceiverMode:e.target.value,coverReceiverEdge:selected?.edge??faces[0]?.edge??-1,coverReceiverStartFt:selected?.from??faces[0]?.from??0})}>
   <option value="design">Design height</option><option value="wall">Wall below fascia</option><option value="fascia">Fascia</option><option value="roof">Roof plane</option></select></label>
  {mode!=='design'&&<>
   <label>House face<select value={selected?faces.indexOf(selected):''} onChange={e=>{const f=faces[Number(e.target.value)];if(f)set({coverReceiverEdge:f.edge,coverReceiverStartFt:f.from});}}>
    <option value="" disabled>Select a measured face</option>{faces.map((f,i)=><option key={i} value={i}>Edge {f.edge+1} · {(f.to-f.from).toFixed(1)} ft · eave {f.eave.toFixed(1)} ft</option>)}</select></label>
   <label>Receiver height above grade (ft)<input type="number" step="any" value={String(v.coverReceiverElevationFt??'')} onChange={e=>set({coverReceiverElevationFt:e.target.value})}/></label>
   {mode!=='wall'&&<label>{mode==='roof'?'Distance behind wall to roof receiver':'Distance from wall to fascia'} (ft)<input type="number" min={0} max={20} step="any" value={String(v.coverReceiverOffsetFt??'')} onChange={e=>set({coverReceiverOffsetFt:e.target.value})}/></label>}
   {result.issue&&<small role="status">{result.issue} Showing the design-height layout.</small>}
  </>}
 </div>;
}
