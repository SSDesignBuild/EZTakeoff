import type { ServiceField } from '../data/services';
import { FieldRenderer } from './FieldRenderer';
type Values=Record<string,string|number|boolean>;
const nails:ServiceField[]=[
 {key:'straightHangerModel',label:'Straight hanger manufacturer and model',type:'text'},
 {key:'straightHangerSize',label:'Joist size covered by the schedule',type:'select',options:['','2x8','2x10','2x12'].map(value=>({value,label:value||'Select size'}))},
 {key:'straightHangerReference',label:'Reviewed hanger schedule reference',type:'text'},
 {key:'straightHangerHeaderNail',label:'Header face nail · size, diameter and finish',type:'text',helper:'Enter the 1½-inch 10d connector nail only when the selected hanger schedule specifies it.'},
 {key:'straightHangerHeaderCount',label:'Header face nails per hanger',type:'number',min:1,step:1},
 {key:'straightHangerJoistNail',label:'Carried-joist nail · size, diameter and finish',type:'text'},
 {key:'straightHangerJoistCount',label:'Carried-joist nails per hanger',type:'number',min:1,step:1},
];
const flat:ServiceField[]=[
 {key:'flatNailerScrewSpec',label:'Flat-nailer screw · product, diameter, length and finish',type:'text'},
 {key:'flatNailerDetailRef',label:'Reviewed flat-nailer attachment detail',type:'text'},
];
export function DeckFastenerScheduleFields({values,onChange}:{values:Values;onChange:(key:string,value:string|number|boolean)=>void}){
 const fields=values.connectorFastenerChoice==='approved-screws'?flat:[...nails,...flat];
 return <details className="content-card"><summary>Reviewed fastener schedule</summary>
  <div className="deck-workflow-form-grid">{fields.map(field=><FieldRenderer key={field.key} field={field} value={values[field.key]??''} onChange={onChange}/>)}</div>
 </details>;
}
