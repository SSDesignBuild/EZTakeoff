import { measuredWallLabels,wallLabel } from '../lib/enclosurePerimeter';
import {useMemo,useState} from 'react';
import { SunroomSectionEditor } from './SunroomSectionEditor';
import './EliteSunroomStudioOptions.css';
import type { DeckModel } from '../lib/deckModel';
import type { ConsultationProject } from '../lib/consultationProject';
import type { CoverWallSide,RenaissanceWallMeasure } from '../lib/renaissanceCoverWallLayout';
import type { EliteSunroomSettings } from '../lib/eliteSunroomStudio';
import { planRenaissanceCoverWalls } from '../lib/renaissanceCoverWallLayout';
import { currentEliteSunroomSettings,eliteWallSections,eliteWallDimensionWarnings,
  eliteSunroomTakeoff,fitEliteTransom,copyEliteSectionStyle } from '../lib/eliteSunroomStudio';
import { SERVICES } from '../data/services';

const sunroomService=SERVICES.find(service=>service.slug==='sunrooms');
const FIELD_KEYS=['roomSystem','framingColor','panelColor','windowColor'] as const;
export function EliteSunroomStudioOptions({project,model,onChange,measuredRuns}:{
 project:ConsultationProject;model:DeckModel;measuredRuns?:RenaissanceWallMeasure[];
 onChange:(changes:Partial<ConsultationProject>)=>void;
}){
 const [tab,setTab]=useState<'walls'|'finishes'>('walls');

 const [selectedSide,setSelectedSide]=useState<CoverWallSide>('front');
 const settings=currentEliteSunroomSettings(project);
 const center:[number,number]=[(model.minX+model.maxX)/2,(model.minY+model.maxY)/2];
 const deckHeight=Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)));
 const walls=useMemo(()=>measuredRuns??planRenaissanceCoverWalls(model,project,center,deckHeight).eliteRuns,
  [model,project,center[0],center[1],deckHeight,measuredRuns]);
 const names=measuredWallLabels(model,walls);
 const side=walls.some(w=>w.id===selectedSide)?selectedSide:(walls[0]?.id??'front');
 const wall=walls.find(w=>w.id===side);
 const configured=wall?eliteWallSections(project,wall):[];
 const mismatch=wall?eliteWallDimensionWarnings(wall,configured):[];
 const estimate=eliteSunroomTakeoff(project,walls.filter(w=>
   ![2,4,6].includes(Number(project.coverPrivacyWallGaps?.[w.id]??0))));
 const changeSettings=(key:typeof FIELD_KEYS[number],value:string)=>{
  onChange({eliteSunroom:{...settings,[key]:value} as EliteSunroomSettings});
 };
 const editWall=(updater:(current:Record<string,string|number|boolean>)=>
   Record<string,string|number|boolean>)=>{
  if(!wall)return;
  const next=updater({sunroomSections:JSON.stringify(configured)});
  onChange({eliteSunroom:{...settings,walls:{...settings.walls,
    [side]:String(next.sunroomSections??'[]')}}});
 };
 const copyRoomStyle=()=>{
  if(configured.length!==1)return;
  const source=configured[0],copy={...settings.walls};
  for(const target of walls){
   if(target.id===side)continue;
   const sections=eliteWallSections(project,target);
   if(sections.length!==1)continue; // preserve legacy multi-section configurations
   copy[target.id]=JSON.stringify([copyEliteSectionStyle(source,sections[0],target)]);
  }
  onChange({eliteSunroom:{...settings,walls:copy}});
 };
 const resetWall=()=>{
  if(!wall)return;
  const copy={...settings.walls};delete copy[side];
  onChange({eliteSunroom:{...settings,walls:copy}});
 };
 return <article className="content-card elite-studio-options">
   <div className="studio-setting-tabs" role="group" aria-label="Sunroom settings">
     <button type="button" aria-pressed={tab==='walls'} onClick={()=>setTab('walls')}>Wall openings</button>
     <button type="button" aria-pressed={tab==='finishes'} onClick={()=>setTab('finishes')}>System and finishes</button>
   </div>
   {tab==='finishes'&&<div className="form-grid elite-studio-global-grid">
     {FIELD_KEYS.map(key=>{
       const field=sunroomService?.fields.find(item=>item.key===key);
       return <label key={key} className="form-field"><span>{field?.label??key}</span>
         <select value={settings[key]} onChange={e=>changeSettings(key,e.target.value)}>
           {field?.options?.map(opt=><option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
         </select></label>;
     })}
     <p>Clear insulated glass. Verify thickness, tempering and Low-E specification before ordering.</p>
   </div>}
   {tab==='walls'&&<div className="elite-wall-workbench">
   <div className="elite-studio-side-tabs" role="group" aria-label="Select sunroom wall side">
     {walls.map(run=>{
       const sections=eliteWallSections(project,run);
       const name=names[run.id]??wallLabel(run.id);
       return <button type="button" key={run.id} className={'ghost-btn small-btn'+(run.id===side?' active':'')}
         aria-pressed={run.id===side} onClick={()=>setSelectedSide(run.id)}>
         <strong>{name}</strong><span>{run.widthFt.toFixed(2)} ft clear</span>
         <small>{sections.some(section=>section.doorType!=='none')?'With entry':'Window wall'}</small>
       </button>;
     })}
   </div>
   {wall&&<>
     <div className="elite-studio-wall-status">
       <strong>{names[side]??wallLabel(side)} — {configured.length===1?'one complete physical opening':configured.length+' saved sections (rebuild required)'}</strong>
       <span>Measured clear opening: {wall.widthFt.toFixed(2)} ft.
         Entered total: {configured.reduce((n,s)=>n+s.width,0).toFixed(2)} ft.
         {' '}Internal uprights: {configured.reduce((n,s)=>n+s.uprights,0)}.
         {' '}A wall with no door and 2 uprights has 3 window bays.</span>
       <button type="button" className="ghost-btn small-btn" onClick={resetWall}>
         Rebuild as one measured opening (replaces this wall's saved sections)
       </button>
     </div>
     {!!mismatch.length&&<div className="consultation-handoff-warnings" role="alert">
       <strong>Wall geometry and takeoff need verification</strong>
       {mismatch.map((issue,i)=><p key={i}>{issue}</p>)}
     </div>}
     {[2,4,6].includes(Number(project.coverPrivacyWallGaps?.[side]??0))&&
       <p className="consultation-visual-note" role="alert">
         A privacy wall is also selected here. It replaces the glass assembly
         for this side; remove the privacy wall to include Elite glazing.
       </p>}
     <button type="button" className="secondary-btn" disabled={configured.length!==1}
       onClick={copyRoomStyle}>Apply this wall style to all sunroom walls</button>
     <p className="consultation-visual-note">Copy window, kick, transom and framing settings; preserve measured dimensions and entry placement. Transom ends automatically follow this wall's measured roof slope. Older multi-section walls must be rebuilt before copying.</p>
     <SunroomSectionEditor transformSectionPatch={(section,patch)=>{
       const next={...section,...patch};
       if(patch.leftTransomHeight!==undefined)return fitEliteTransom(wall,next,'left',patch.leftTransomHeight);
       if(patch.rightTransomHeight!==undefined)return fitEliteTransom(wall,next,'right',patch.rightTransomHeight);
       return next;
     }} values={{sunroomSections:JSON.stringify(configured)}}
       onValuesChange={editWall} onePhysicalOpening
       transomEndLabels={side==='left'||side==='right'
         ?['Rear end','Front end']:['Left end','Right end']}/>
   </>}
   </div>}
   <div className="elite-studio-wall-status">
     <strong>Current combined Elite wall takeoff</strong>
     <span>{estimate.sections.length} physical opening sections across {walls.length} cover walls ·
       {' '}{estimate.estimate.materials.length} material schedule rows.
       Reuses Admin Sunrooms 24-foot stock optimizer, including DRC, H, receiver,
       base and top cap, window openings and Prime full-view door.</span>
     {!!estimate.dimensionWarnings.length&&
       <p className="consultation-visual-note" role="alert">
         Some wall dimensions do not yet match the actual posts/roof.
         Resolve the notices above on each wall before client approval.
       </p>}
   </div>
 </article>;
}
