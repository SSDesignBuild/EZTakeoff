import {useState} from 'react';
import {constructionDxf,constructionVectorPdf} from '../lib/constructionCadExport';
import {constructionSheetSvg} from '../lib/constructionCadScene';
import {townCountryDrawings} from '../lib/townCountryDrawings';
import type {townCountryCover} from '../lib/townCountryCover';

export function TownCountrySheets({values,geometry}:{values:Record<string,string|number|boolean>;geometry:ReturnType<typeof townCountryCover>}){
 const [open,setOpen]=useState(false),[index,setIndex]=useState(0);
 const set=open?townCountryDrawings(geometry,String(values.poJobName??'Town & Country patio cover')):null;
 function download(format:'pdf'|'dxf'){
  if(!set)return;
  const blob=format==='pdf'?new Blob([new Uint8Array(constructionVectorPdf(set)).buffer],{type:'application/pdf'}):new Blob([constructionDxf(set)],{type:'application/dxf'});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download='town-country-patio-sheets.'+format;anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary>Town &amp; Country installation drawings</summary>
   {set&&<><div className="preview-toolbar"><label>Drawing<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
     {set.sheets.map((s,i)=><option key={s.id} value={i}>{s.id} · {s.title}</option>)}
   </select></label>
   <button type="button" className="ghost-btn small-btn" onClick={()=>download('pdf')}>Download PDF</button>
   <button type="button" className="ghost-btn small-btn" onClick={()=>download('dxf')}>Download DXF</button></div>
   <div className="cad-sheet-preview" dangerouslySetInnerHTML={{__html:constructionSheetSvg(set.sheets[index],[])}}/></>}
 </details>;
}
