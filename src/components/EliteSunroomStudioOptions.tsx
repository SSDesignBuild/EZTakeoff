import { isSolidEnclosureRoof, measuredWallLabels, wallBaseId, wallLabel, wallSystem } from '../lib/enclosurePerimeter';
import {useMemo,useState,type ReactNode} from 'react';
import { SunroomProjectSettings, SunroomSectionEditor } from './SunroomSectionEditor';
import { DraftNumberInput } from './DraftNumberInput';
import { RoomActions, RoomHeader, RoomSectionPicker, RoomSettingsGroup, RoomTargetPicker, roomWallSections, type RoomAddTargets, type RoomSaveState } from './RoomConfiguration';
import type { DeckModel } from '../lib/deckModel';
import type { ConsultationProject } from '../lib/consultationProject';
import type { CoverWallSide,RenaissanceWallMeasure } from '../lib/renaissanceCoverWallLayout';
import type { EliteSunroomSettings } from '../lib/eliteSunroomStudio';
import { planRenaissanceCoverWalls } from '../lib/renaissanceCoverWallLayout';
import { currentEliteSunroomSettings,eliteWallSettings,eliteWallSections,eliteWallDimensionWarnings,
  eliteSunroomTakeoff,fitEliteTransom,copyEliteSectionStyle } from '../lib/eliteSunroomStudio';

export function EliteSunroomStudioOptions({project,model,onChange,measuredRuns,displayWall,projectGroups,settingsCards,roomSave,roomSwitch,addWalls,onRemoveWall}:{
 project:ConsultationProject;model:DeckModel;measuredRuns?:RenaissanceWallMeasure[];
 onChange:(changes:Partial<ConsultationProject>)=>void;
 displayWall?:(side:CoverWallSide)=>string;
 projectGroups?:ReactNode;
 settingsCards?:ReactNode;
 roomSave?:RoomSaveState;
 roomSwitch?:ReactNode;
 addWalls?:RoomAddTargets<CoverWallSide>;
 onRemoveWall?:(side:CoverWallSide)=>void;
}){
 const [selectedSide,setSelectedSide]=useState<CoverWallSide>('front');
 const [targetAction,setTargetAction]=useState<'add'|'duplicate'|null>(null);
 const settings=currentEliteSunroomSettings(project);
 const center:[number,number]=[(model.minX+model.maxX)/2,(model.minY+model.maxY)/2];
 const deckHeight=Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)));
 const wallPlan=useMemo(()=>measuredRuns?null:planRenaissanceCoverWalls(model,project,center,deckHeight),
  [model,project,center[0],center[1],deckHeight,measuredRuns]);
 const walls=measuredRuns??wallPlan?.eliteRuns??[];
 const names=measuredWallLabels(model,wallPlan?.measuredRuns??walls);
 const name=(id:CoverWallSide)=>displayWall?.(id)??names[id]??wallLabel(id);
 const side=walls.some(w=>w.id===selectedSide)?selectedSide:(walls[0]?.id??'front');
 const selectedSettings=eliteWallSettings(settings,side);
 const insetKey=side==='left'?'roomLeftInsetFt':side==='right'?'roomRightInsetFt':side==='front'?'roomFrontInsetFt':undefined;
 const wall=walls.find(w=>w.id===side);
 const configured=wall?eliteWallSections(project,wall):[];
 const duplicateTargets=roomWallSections(walls.filter(candidate=>candidate.id!==side&&eliteWallSections(project,candidate).length===1),name);
 const availableWalls=addWalls?.targets??(wallPlan&&isSolidEnclosureRoof(project)?roomWallSections(wallPlan.measuredRuns.filter(candidate=>
   candidate.widthFt>=2&&wallSystem(project,candidate.id)==='open'&&!Number(project.coverPrivacyWallGaps?.[candidate.id]??0)),name):[]);
 const first=configured[0];
 const summary=configured.length===1?`${Number(first.width.toFixed(2))} × ${Number(first.height.toFixed(2))} ft · ${first.uprights} ${first.uprights===1?'upright':'uprights'} · ${first.uprightMode==='all'?'Main + kick + transom':first.uprightMode.replace(/-/g,' + ')}`:
   configured.length?`${configured.length} saved sections`:'No measured opening';
 const mismatch=wall?eliteWallDimensionWarnings(wall,configured):[];
 const estimate=eliteSunroomTakeoff(project,walls.filter(w=>
   ![2,4,6].includes(Number(project.coverPrivacyWallGaps?.[w.id]??0))));
 const changeSettings=(key:string,value:string|number|boolean)=>{
  if(key==='roomSystem')onChange({eliteSunroom:{...settings,roomSystem:value as EliteSunroomSettings['roomSystem']}});
  else if(key==='framingColor'||key==='panelColor'||key==='windowColor')onChange({eliteSunroom:{...settings,
   wallFinishes:{...settings.wallFinishes,[side]:{...settings.wallFinishes?.[side],[key]:value}}}});
 };
 const editWall=(updater:(current:Record<string,string|number|boolean>)=>
   Record<string,string|number|boolean>)=>{
  if(!wall)return;
  const next=updater({sunroomSections:JSON.stringify(configured)});
  onChange({eliteSunroom:{...settings,walls:{...settings.walls,
    [side]:String(next.sunroomSections??'[]')}}});
 };
 const matchMeasuredWidth=()=>{
  if(!wall||configured.length!==1)return;
  const section={...configured[0],width:Math.round(wall.widthFt*1000)/1000,widthSource:'measured' as const};
  onChange({eliteSunroom:{...settings,walls:{...settings.walls,[side]:JSON.stringify([section])}}});
 };
 const copyRoomStyle=(targetOnly?:CoverWallSide)=>{
  if(configured.length!==1)return;
  const source=configured[0],copy={...settings.walls};
  const wallFinishes={...settings.wallFinishes};
  for(const target of walls){
   if(target.id===side||(targetOnly&&target.id!==targetOnly))continue;
   const sections=eliteWallSections(project,target);
   if(sections.length!==1)continue; // preserve legacy multi-section configurations
   copy[target.id]=JSON.stringify([copyEliteSectionStyle(source,sections[0],target)]);
   wallFinishes[target.id]={framingColor:selectedSettings.framingColor,panelColor:selectedSettings.panelColor,windowColor:selectedSettings.windowColor};
  }
  onChange({eliteSunroom:{...settings,walls:copy,wallFinishes}});
 };
 const pickTarget=(target:CoverWallSide)=>{
   if(targetAction==='duplicate')copyRoomStyle(target);
   else if(addWalls)addWalls.onAdd(target);
   else onChange({coverWallSections:{...project.coverWallSections,[target]:{...project.coverWallSections?.[target],system:'sunroom'}}});
   setSelectedSide(target);
   setTargetAction(null);
 };
 return <article className="elite-studio-options room-config room-config--reference">
   <RoomHeader title="Sunrooms" subtitle="Configure layouts, walls, and openings" icon="enclosure" summary={summary}
     selector={<RoomSectionPicker label="Select sunroom wall side" selected={side} onSelect={setSelectedSide}
       sections={roomWallSections(walls,name)}/>} addLabel="Add section" onAdd={availableWalls.length?()=>setTargetAction('add'):undefined} roomSwitch={roomSwitch}/>
   {targetAction&&<RoomTargetPicker key={targetAction} title={targetAction==='duplicate'?'Duplicate wall style':'Add a sunroom wall'}
     action={targetAction==='duplicate'?'Copy style':'Add wall'} targets={targetAction==='duplicate'?duplicateTargets:availableWalls}
     onCancel={()=>setTargetAction(null)} onChoose={pickTarget}/>}
   {wall ? <div className="elite-wall-workbench">
     {!!mismatch.length&&<div className="consultation-handoff-warnings" role="alert">
       <strong>Verify the wall dimensions</strong>
       {mismatch.map((issue,index)=><p key={index}>{issue}</p>)}
     </div>}
     {[2,4,6].includes(Number(project.coverPrivacyWallGaps?.[side]??0))&&
       <p className="consultation-visual-note" role="alert">A privacy wall replaces the glass on this side.</p>}
     <SunroomSectionEditor key={side} transformSectionPatch={(section,patch)=>{
       const next={...section,...patch,...(patch.width!==undefined?{widthSource:'custom' as const}:{})};
       if(patch.leftTransomHeight!==undefined)return fitEliteTransom(wall,next,'left',patch.leftTransomHeight);
       if(patch.rightTransomHeight!==undefined)return fitEliteTransom(wall,next,'right',patch.rightTransomHeight);
       return next;
     }} values={{sunroomSections:JSON.stringify(configured)}}
       onValuesChange={editWall} onePhysicalOpening
       projectGroups={<><SunroomProjectSettings values={{roomSystem:settings.roomSystem,framingColor:selectedSettings.framingColor,panelColor:selectedSettings.panelColor,windowColor:selectedSettings.windowColor}} onChange={changeSettings}/>
         {insetKey&&<RoomSettingsGroup title="Enclosure span" summary={`${Number(project[insetKey]??0)} ft open on ${side}`}>
           <label>Open space before this wall (ft)<DraftNumberInput min={0} step={.25}
             value={Number(project[insetKey]??0)} onValueChange={value=>onChange({[insetKey]:Math.max(0,value)})}/></label>
           <small>Zero follows the full cover width. The roof dimensions stay fixed.</small>
         </RoomSettingsGroup>}</>}
       settingsCards={settingsCards}
       supplementalGroups={<>{projectGroups}
         {configured.length===1&&first.widthSource==='custom'&&<button type="button" className="ghost-btn" onClick={matchMeasuredWidth}>Match width between current posts</button>}
         <details className="elite-studio-wall-status">
           <summary>Takeoff and review notes</summary>
           <p>{estimate.sections.length} measured sections across {walls.length} walls · {estimate.estimate.materials.length} material rows.</p>
           <p>Each opening can contain several windows, divided by uprights. The transom follows the measured roof slope above the level window head.</p>
           <p>Verify glass thickness, tempering and Low-E specification before ordering.</p>
           {!!estimate.dimensionWarnings.length&&<p role="alert">Resolve measured wall or roof warnings before client approval.</p>}
         </details></>}
       fixedAttachments={!!wall.receiverSurfaces}
       actions={<>{onRemoveWall&&<button type="button" className="ghost-btn room-remove-action" onClick={()=>onRemoveWall(side)}>Remove wall side</button>}
         <RoomActions onDuplicate={configured.length===1&&duplicateTargets.length?()=>setTargetAction('duplicate'):undefined}
           onApply={configured.length===1&&duplicateTargets.length?()=>copyRoomStyle():undefined} save={roomSave}/></>}
       transomEndLabels={['left','right'].includes(wallBaseId(side))
         ?['Rear end','Front end']:['Left end','Right end']}/>
   </div> : <p>No measured sunroom wall openings are available.</p>}
 </article>;
}
