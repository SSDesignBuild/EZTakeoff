import { measuredWallLabels,wallBaseId,wallLabel } from '../lib/enclosurePerimeter';
import {useMemo,useState,type ReactNode} from 'react';
import { SunroomProjectSettings, SunroomSectionEditor } from './SunroomSectionEditor';
import { RoomSectionPicker, roomWallSections } from './RoomConfiguration';
import type { DeckModel } from '../lib/deckModel';
import type { ConsultationProject } from '../lib/consultationProject';
import type { CoverWallSide,RenaissanceWallMeasure } from '../lib/renaissanceCoverWallLayout';
import type { EliteSunroomSettings } from '../lib/eliteSunroomStudio';
import { planRenaissanceCoverWalls } from '../lib/renaissanceCoverWallLayout';
import { currentEliteSunroomSettings,eliteWallSections,eliteWallDimensionWarnings,
  eliteSunroomTakeoff,fitEliteTransom,copyEliteSectionStyle } from '../lib/eliteSunroomStudio';

export function EliteSunroomStudioOptions({project,model,onChange,measuredRuns,displayWall,projectGroups}:{
 project:ConsultationProject;model:DeckModel;measuredRuns?:RenaissanceWallMeasure[];
 onChange:(changes:Partial<ConsultationProject>)=>void;
 displayWall?:(side:CoverWallSide)=>string;
 projectGroups?:ReactNode;
}){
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
 const changeSettings=(key:string,value:string|number|boolean)=>{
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
 return <article className="content-card elite-studio-options room-config">
   <div className="room-config-toolbar">
     <h3>Sunroom walls</h3>
     <RoomSectionPicker label="Select sunroom wall side" selected={side} onSelect={setSelectedSide}
       sections={roomWallSections(walls,id=>displayWall?.(id)??names[id]??wallLabel(id))}/>
   </div>
   {wall ? <div className="elite-wall-workbench">
     {!!mismatch.length&&<div className="consultation-handoff-warnings" role="alert">
       <strong>Verify the wall dimensions</strong>
       {mismatch.map((issue,index)=><p key={index}>{issue}</p>)}
     </div>}
     {[2,4,6].includes(Number(project.coverPrivacyWallGaps?.[side]??0))&&
       <p className="consultation-visual-note" role="alert">A privacy wall replaces the glass on this side.</p>}
     <SunroomSectionEditor key={side} transformSectionPatch={(section,patch)=>{
       const next={...section,...patch};
       if(patch.leftTransomHeight!==undefined)return fitEliteTransom(wall,next,'left',patch.leftTransomHeight);
       if(patch.rightTransomHeight!==undefined)return fitEliteTransom(wall,next,'right',patch.rightTransomHeight);
       return next;
     }} values={{sunroomSections:JSON.stringify(configured)}}
       onValuesChange={editWall} onePhysicalOpening
       projectGroups={<><SunroomProjectSettings values={{roomSystem:settings.roomSystem,framingColor:settings.framingColor,panelColor:settings.panelColor,windowColor:settings.windowColor}} onChange={changeSettings}/>{projectGroups}</>}
       fixedAttachments={!!wall.receiverSurfaces}
       actions={<>
         <div className="tag-row">
           <button type="button" className="ghost-btn" disabled={configured.length!==1||walls.length<2}
             onClick={copyRoomStyle}>Apply style to all walls</button>
         </div>
         <small>Changes save as you edit.</small>
       </>}
       transomEndLabels={['left','right'].includes(wallBaseId(side))
         ?['Rear end','Front end']:['Left end','Right end']}/>
   </div> : <p>No measured sunroom wall openings are available.</p>}
   <details className="elite-studio-wall-status">
     <summary>Takeoff and review notes</summary>
     <p>{estimate.sections.length} measured sections across {walls.length} walls · {estimate.estimate.materials.length} material rows.</p>
     <p>Each opening can contain several windows, divided by uprights. The transom follows the measured roof slope above the level window head.</p>
     <p>Verify glass thickness, tempering and Low-E specification before ordering.</p>
     {!!estimate.dimensionWarnings.length&&<p role="alert">Resolve measured wall or roof warnings before client approval.</p>}
   </details>
 </article>;
}
