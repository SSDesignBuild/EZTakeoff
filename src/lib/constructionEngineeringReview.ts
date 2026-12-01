import {CAD_SHEET_HEIGHT,CAD_SHEET_WIDTH,cadText,line,rect,text,type ConstructionDrawingSet,type ConstructionSheet} from './constructionCadScene';

export const PROJECT_DRAWING_TITLE='S&S DESIGN BUILD / PROJECT DRAWINGS';
export const PROJECT_REVIEW_PATHS=[
 ['not-recorded','Not recorded'],
 ['drafts-requested','Drawings requested; no separate engineering review specified'],
 ['engineer-submission','Submit drawings to engineer'],
 ['authority-directed','Other jurisdiction-directed review'],
] as const;
export function projectReviewPathLabel(value:unknown):string{return PROJECT_REVIEW_PATHS.find(([key])=>key===value)?.[1]??PROJECT_REVIEW_PATHS[0][1];}
const finite=(n:unknown)=>typeof n==='number'&&Number.isFinite(n);
const point=(p:{x:number;y:number})=>p&&finite(p.x)&&finite(p.y);
/** An unresolved design may be submitted; malformed or nonfinite CAD may not. */
export function validReviewGeometry(set:ConstructionDrawingSet):boolean{
 if(!set.sheets.length||new Set(set.sheets.map(s=>s.id)).size!==set.sheets.length)return false;
 const blocks=new Set(set.blocks.map(b=>b.name));
 const valid=(e:ConstructionSheet['entities'][number]):boolean=>{
  switch(e.type){
   case 'line':return point(e.a)&&point(e.b);
   case 'polyline':return e.points.length>=2&&e.points.every(point);
   case 'circle':return point(e.center)&&finite(e.radius)&&e.radius>0;
   case 'text':return point(e.at)&&finite(e.height)&&e.height>0&&(e.rotation===undefined||finite(e.rotation));
   case 'dimension':return point(e.a)&&point(e.b)&&finite(e.measuredIn)&&finite(e.offset)&&e.measuredIn>0&&Math.hypot(e.a.x-e.b.x,e.a.y-e.b.y)>0;
   case 'insert':return point(e.at)&&finite(e.scale)&&e.scale>0&&blocks.has(e.name);
   default:return false;
  }
 };
 return set.sheets.every(s=>finite(s.width)&&finite(s.height)&&finite(s.scale)&&s.width>0&&s.height>0&&s.scale>0&&s.entities.every(valid))&&set.blocks.every(b=>b.entities.every(valid));
}
function wrap(s:string,max=137){const words=cadText(s).split(/\s+/),out:string[]=[];let row='';for(let word of words){if(row&&row.length+word.length+1>max){out.push(row);row='';}while(word.length>max){out.push(word.slice(0,max));word=word.slice(max);}row+=(row?' ':'')+word;}if(row)out.push(row);return out;}
/** Export the same neutral drawing geometry for a permit drafter, engineer or
 * field team. Workflow status is not part of the CAD title block. Keep all
 * issue metadata on the set, and use a separate project status register. */
export function engineeringReviewSet(input:ConstructionDrawingSet,_values:Record<string,string|number|boolean>={}):ConstructionDrawingSet{
 if(!validReviewGeometry(input))throw Error('CAD contains invalid or non-finite geometry. Correct the model before submitting.');
 const output:ConstructionDrawingSet={...input,title:`Project drawings - ${input.title}`,issues:[...input.issues],warnings:[...input.warnings],sheets:input.sheets.map(s=>({...s,entities:s.entities.map(e=>e.type==='text'&&e.text==='S&S DESIGN BUILD / CONSTRUCTION COORDINATION'?{...e,text:PROJECT_DRAWING_TITLE}:e)}))};
 for(const [index,s] of output.sheets.entries()){
  let numbered=false;
  s.entities=s.entities.map(e=>{
   if(e.type!=='text')return e;
   if(/^SHEET \d+ OF \d+$/.test(e.text)){numbered=true;return {...e,text:`SHEET ${index+1} OF ${output.sheets.length}`};}
   if(e.layer==='TITLE'&&e.text===s.id&&e.at.x>=1006&&e.align!=='right')return {...e,height:Math.min(e.height,150/(Math.max(1,s.id.length)*.6))};
   return e;
  });
  if(!numbered)text(s,1180,s.height-9,`${index+1} / ${output.sheets.length}`,8,'TITLE',false,'right');
 }
 return output;
}
/** Companion document, intentionally not included in the drawing PDF/DXF.
 * Records all open items without obscuring or requiring redrafting of sheets.
 * It does not claim that any authority has granted approval. */
export function projectStatusRegister(input:ConstructionDrawingSet,values:Record<string,string|number|boolean>={},orderBlocked=false):ConstructionDrawingSet{
 if(!validReviewGeometry(input))throw Error('CAD contains invalid or non-finite geometry. Correct the model before submitting.');
 const notes:string[]=[
 `Project: ${input.projectMetadata?.jobName??values.poJobName??'Not entered'} | Address: ${input.projectMetadata?.address??values.jobAddress??'Not entered'} | Revision: ${input.revision}`,
 `Drawing package: ${input.sheets.length} sheets. ${input.issues.length||orderBlocked?'Open model/order items; installer/order release is held.':'No current model/export blockers reported; confirm applicable permit and field requirements.'}`,
 'The drawing package does not establish a seal, permit, structural capacity or authorization. Record any applicable local review, permit and field decisions separately. A jurisdiction that does not require engineering does not resolve a missing load path, unknown member or incompatible product.',
 `Jurisdiction / code: ${values.woodJurisdiction||'Not provided'} | Lumber species / grade: ${values.woodSpecies||'Not provided'} / ${values.woodGrade||'Not provided'}`,
 `Design loads: ${values.woodDesignLoads||'Not provided'}`,
 `Recorded review path: ${projectReviewPathLabel(values.projectDrawingReviewPath)} | Reference / decision: ${values.projectDrawingReviewReference||'Not recorded'}`,
 'Review-path information is entered by the project team. It does not change calculated open items, installer or purchasing holds.',
 'Use the sheet/member IDs and revision when recording decisions. Proposed quantities and measured cuts are distinct from the purchasing order.',
 ...[...new Set(input.issues)].map((i,n)=>`OPEN ${n+1}: ${i}`),
 ...[...new Set(input.warnings)].map((i,n)=>`BASIS ${n+1}: ${i}`),
 ...input.sheets.map(s=>`SHEET ${s.id}: ${s.title}`),
 ];
 const registers:ConstructionSheet[]=[];let sheet:ConstructionSheet;let y=0;
 const newPage=()=>{const id=`PR-${String(registers.length+1).padStart(2,'0')}`;sheet={id,title:'Project status and review register',scale:1,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};registers.push(sheet);rect(sheet,24,24,1176,744,'TITLE');text(sheet,42,52,'S&S DESIGN BUILD / PROJECT STATUS REGISTER',15,'TITLE',true);text(sheet,42,76,'COMPANION TO PROJECT DRAWINGS',11,'TITLE',true);line(sheet,{x:42,y:88},{x:1180,y:88},'TITLE');text(sheet,42,742,'Record decisions by sheet/member ID and revision.',10,'TITLE');text(sheet,1180,742,`${id} / REV ${cadText(input.revision).slice(0,32)}`,10,'TITLE',true,'right');y=112;};
 newPage();for(const note of notes){for(const row of wrap(note)){if(y>690)newPage();text(sheet!,42,y,row,10,'NOTES');y+=14;}y+=9;}
 return {...input,title:`Project status register - ${input.title}`,sheets:registers,blocks:[]};
}
