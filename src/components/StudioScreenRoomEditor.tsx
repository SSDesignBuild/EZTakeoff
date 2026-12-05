import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RoomActions, RoomHeader, RoomSectionPicker, RoomSettingsCarousel, RoomSettingsGroup, RoomTargetPicker, roomWallSections, type RoomAddTargets, type RoomSaveState } from './RoomConfiguration';
import type { ConsultationProject, ScreenWallDoorChoice } from '../lib/consultationProject';
import type { RenaissanceWallMeasure, RenaissanceWallRun } from '../lib/renaissanceCoverWallLayout';
import { effectivePcaKickPlateIn, type ScreenDoorWall } from '../lib/pcaScreenDoorGeometry';
import {
  wallBaseId, wallSystem, wallTreatment, wallKickHeightFt, wallUprights, wallChairRail, wallOpenView,
  wallScreenFrameColor, wallKickPanelColor, wallScreenFabric,
  isSolidEnclosureRoof, type WallSectionChoice,
} from '../lib/enclosurePerimeter';
import { screenDoorChoicesForEditing, screenEntriesForRun, screenRunPieces, nextScreenEntryStation } from '../lib/screenWallScope';
import { DraftNumberInput } from './DraftNumberInput';

const treatments = [
  { value: 'screens-only', label: 'Full-height screen' },
  { value: 'integrated-kick', label: 'Kick panel + chair rail' },
  { value: 'integrated-picket', label: 'Integrated pickets' },
  { value: 'inside', label: 'Screen inside independent guard' },
  { value: 'outside', label: 'Screen outside independent guard' },
] as const;

function ScreenDoorCenterInput({value,min,max,disabled,onCommit}:{
  value:number;min:number;max:number;disabled:boolean;onCommit:(inches:number)=>void;
}){
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(input.current&&document.activeElement!==input.current)
      input.current.value=String(Number(value.toFixed(2)));
  },[value]);
  return <input ref={input} type="text" inputMode="decimal" disabled={disabled}
    defaultValue={Number(value.toFixed(2))}
    onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
    onBlur={event=>{
      const raw=event.currentTarget.value.trim(),number=Number(raw);
      if(raw===''){
        event.currentTarget.value=String(Number(value.toFixed(2)));
        return;
      }
      const committed=Math.min(max,Math.max(min,Number.isFinite(number)?number:value));
      event.currentTarget.value=String(Number(committed.toFixed(2)));
      onCommit(committed);
    }}/>
}

export function StudioScreenRoomEditor({ project, rawRuns, screenRuns, bottom, displayWall, onChange, wood = false, projectGroups, settingsCards, roomSave, roomSwitch, addWalls, onRemoveWall }: {
  project: ConsultationProject;
  rawRuns: RenaissanceWallRun[];
  screenRuns: RenaissanceWallMeasure[];
  bottom: number;
  displayWall: (id: ScreenDoorWall) => string;
  onChange: (patch: Partial<ConsultationProject>) => void;
  wood?: boolean;
  projectGroups?: ReactNode;
  settingsCards?: ReactNode;
  roomSave?: RoomSaveState;
  roomSwitch?: ReactNode;
  addWalls?: RoomAddTargets<ScreenDoorWall>;
  onRemoveWall?: (id:ScreenDoorWall) => void;
}) {
  const [selectedWall, setSelectedWall] = useState<ScreenDoorWall | undefined>();
  const [selectedBay, setSelectedBay] = useState<ScreenDoorWall | undefined>();
  const [targetAction, setTargetAction] = useState<'add'|'duplicate'|null>(null);
  const wallOptions = roomWallSections(rawRuns, displayWall);
  const wall = rawRuns.find(run => run.id === (selectedWall ?? wallOptions[0]?.id)) ?? rawRuns[0];
  if (!wall) return <p>No measured screen room walls are available.</p>;
  const bays = wood ? screenRuns.filter(run => run.id === wall.id) : screenRuns.filter(run => wallBaseId(run.id) === wall.id);
  const bay = bays.find(item => item.id === selectedBay) ?? bays.reduce<RenaissanceWallMeasure|undefined>(
    (largest,item)=>!largest||item.widthFt>largest.widthFt?item:largest,undefined);
  const run = bay ?? wall;
  const id = run.id;
  const insetKey=wall.id==='left'?'roomLeftInsetFt':wall.id==='right'?'roomRightInsetFt':wall.id==='front'?'roomFrontInsetFt':undefined;
  const screen = wood || wallSystem(project, wall.id) === 'screen';
  const width = Math.hypot(run.to[0] - run.from[0], run.to[1] - run.from[1]);
  const height = Math.max(0, Math.max(run.topFrom, run.topTo) - bottom);
  const uprights = wallOpenView(project, id) ? 0 : wallUprights(project, id);
  const treatment = wallTreatment(project, id);
  const kickHeightFt = wallKickHeightFt(project,id);
  const maxKickIn = Math.max(6,Math.min(48,Math.floor((Math.min(run.topFrom,run.topTo)-bottom-.25)*12)));
  const integrated = treatment === 'integrated-kick' || treatment === 'integrated-picket';
  const chairRail = wallChairRail(project, id) ?? !wallOpenView(project, id);
  const choice = screenDoorChoicesForEditing(project, screenRuns)[id];
  const finish = wallScreenFrameColor(project,id);
  const kickFinish = wallKickPanelColor(project,id);
  const fabric = wallScreenFabric(project,id);
  const openView=wallOpenView(project,id);
  const furnishings = bay?.receiverSurfaces;
  const doorLabel = choice?.enabled ? choice.kind === 'french' ? 'French pair' : 'Single entry' : 'No door';
  const dimensionLabel = `${Number(width.toFixed(2))} × ${Number(height.toFixed(2))} ft`;
  const setWall = (key: ScreenDoorWall, patch: WallSectionChoice) => onChange({
    coverWallSections: { ...project.coverWallSections, [key]: { ...project.coverWallSections?.[key], ...patch } },
  });
  const screenStyle: WallSectionChoice = { treatment, uprights, chairRail,openView,
    frameColor:finish,kickColor:kickFinish,fabric,
    kickHeightFt:treatment==='integrated-kick'?kickHeightFt:undefined };
  const duplicateTargets = roomWallSections(screenRuns.filter(item=>item.id!==id), displayWall);
  const availableWalls = addWalls?.targets ?? (wood ? [] : wallOptions.filter(item=>wallSystem(project,item.id)==='open'&&
    !Number(project.coverPrivacyWallGaps?.[item.id]??0)));
  const copyStyle = () => {
    const next = { ...project.coverWallSections };
    const targets = [...screenRuns, ...rawRuns.filter(item => !wood && wallSystem(project, item.id) === 'screen')];
    for (const target of targets) next[target.id] = { ...next[target.id], ...screenStyle };
    onChange({ coverWallSections: next });
  };
  const pickTarget=(target:ScreenDoorWall)=>{
    if (targetAction==='duplicate') {
      setWall(target, screenStyle);
      setSelectedWall(wood ? target : wallBaseId(target));
      setSelectedBay(target);
    } else {
      if(addWalls)addWalls.onAdd(target);
      else setWall(target, {system:'screen'});
      setSelectedWall(target);
      setSelectedBay(undefined);
    }
    setTargetAction(null);
  };
  return (
    <section className="room-config room-config--reference room-config--studio-screen" data-room-editing={id}>
      <RoomHeader title="Screen rooms" subtitle="Configure wall layouts and openings" icon="layers"
        selector={<RoomSectionPicker label="Select screen wall" selected={wall.id} onSelect={key=>{setSelectedWall(key);setSelectedBay(undefined);}}
          sections={wallOptions}/>}
        summary={`${dimensionLabel} · ${uprights} ${uprights===1?'upright':'uprights'} · ${doorLabel.toLowerCase()}`}
        addLabel="Add screen room" onAdd={availableWalls.length ? ()=>setTargetAction('add') : undefined} roomSwitch={roomSwitch}/>
      {targetAction&&<RoomTargetPicker key={targetAction} title={targetAction==='duplicate'?'Duplicate wall style':'Add a screen wall'}
        action={targetAction==='duplicate'?'Copy style':'Add wall'} targets={targetAction==='duplicate'?duplicateTargets:availableWalls}
        onCancel={()=>setTargetAction(null)} onChoose={pickTarget}/>}
      <RoomSettingsCarousel label="Screen room settings">
        <RoomSettingsGroup title="Basics" summary={`${dimensionLabel} · ${uprights} ${uprights===1?'upright':'uprights'}`}>
          {!!bay&&bays.length>1&&<RoomSectionPicker label="Select screen bay" selected={bay.id} onSelect={setSelectedBay}
            sections={bays.map((item,index)=>({id:item.id,label:'Bay '+(index+1)}))}/>}
          <label>Width<output>{Number(width.toFixed(2))} ft</output></label>
          <label>Height<output>{Number(height.toFixed(2))} ft</output></label>
          {!wood&&insetKey&&<label>Open space before this wall (ft)<DraftNumberInput min={0} step={.25}
            value={Number(project[insetKey]??0)} onValueChange={value=>onChange({[insetKey]:Math.max(0,value)})}/></label>}
          {screen && <label>Uprights<DraftNumberInput min={0} max={24} value={uprights}
            onValueChange={value => setWall(id, { uprights: Math.max(0, Math.min(24, Math.round(value))) })} /></label>}
          {!wood && <label>Wall system<select value={project.coverWallSections?.[wall.id]?.system ?? 'inherit'}
            onChange={e => setWall(wall.id, { system: e.target.value as WallSectionChoice['system'] })}>
            <option value="inherit">Default</option>
            <option value="open">Leave open</option>
            <option value="screen">Screen room</option>
            {isSolidEnclosureRoof(project) && <option value="sunroom">Elite sunroom</option>}
          </select></label>}
          {screen && !bay && <p>No clear screen bay fits this wall.</p>}
          {!screen && wallSystem(project, wall.id) === 'sunroom' && <p>Open the Sunroom tab to configure windows and entry.</p>}
        </RoomSettingsGroup>
        {!!bay && <RoomSettingsGroup title="Door" summary={doorLabel}>
          <ScreenWallEntryControls project={project} runs={screenRuns} active={bay.id} bottom={bottom} onChange={onChange} />
          {choice?.enabled&&<small>Keep required deck guards at screen doors. Add an approved guard gate where access crosses a guardrail.</small>}
        </RoomSettingsGroup>}
        {!!bay && <RoomSettingsGroup title="Mounting" summary={furnishings?Object.values(furnishings).join(' · '):'Measured wall supports'}>
          {furnishings ? <>{(['bottomAttach','topAttach','leftAttach','rightAttach'] as const).map(key=>
            <label key={key}>{({bottomAttach:'Floor',topAttach:'Top',leftAttach:'Wall',rightAttach:'Column'})[key]}
              <output>{furnishings[key]}</output></label>)}</> : <small>Confirm the floor, head and jamb surfaces.</small>}
        </RoomSettingsGroup>}
        {screen && <RoomSettingsGroup title="Wall infill & rail" summary={treatment==='integrated-kick'?`${Number((kickHeightFt*12).toFixed(1))} in kick panel`:treatments.find(option => option.value === treatment)?.label} wide>
          <label>Screen layout<select value={openView?'open-view':'standard'} onChange={e=>setWall(id,{openView:e.target.value==='open-view'})}>
            <option value="standard">Dolce standard</option><option value="open-view">Dolce open view</option>
          </select></label>
          <label>Screen / railing arrangement<select value={treatment}
            onChange={e => setWall(id, { treatment: e.target.value as WallSectionChoice['treatment'] })}>
            {treatments.filter(option => !wood || !['inside', 'outside'].includes(option.value))
              .map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select></label>
          {treatment==='integrated-kick'&&<>
            <label>Kick panel height (in)<DraftNumberInput min={6} max={maxKickIn} step={1}
              value={Number((kickHeightFt*12).toFixed(1))}
              onValueChange={inches=>setWall(id,{kickHeightFt:Math.max(6,Math.min(maxKickIn,inches))/12})}/></label>
            <label>Kick panel color<select value={kickFinish} onChange={e=>setWall(id,{kickColor:e.target.value as WallSectionChoice['kickColor']})}>
              <option value="match">Match cover frame</option>
              {['White','Bronze','Black','Sandstone'].map(color=><option key={color} value={color}>{color}</option>)}
            </select></label>
            {kickHeightFt*12>maxKickIn+.01&&<small role="alert">This saved panel height exceeds the clear wall. Lower it before quoting.</small>}
            <small>Estimator counts panel width × selected height ÷ 24 in against the 24 in kick-panel service. Confirm taller panels with the supplier before ordering.</small>
          </>}
          <label className="consultation-checkbox"><input type="checkbox" checked={integrated || chairRail} disabled={integrated}
            onChange={e => setWall(id, { chairRail: e.target.checked })} /> Intermediate chair rail</label>
          {wood && <small>Retain required deck guards until the project’s connection and replacement are approved.</small>}
        </RoomSettingsGroup>}
        <RoomSettingsGroup title="Advanced" summary="Selected wall finish and fabric" advanced>
          <label>Selected wall frame color<select value={finish}
            onChange={e => setWall(id,{frameColor:e.target.value as WallSectionChoice['frameColor']})}>
            {!wood && <option value="match">Match cover frame</option>}
            {['White', 'Bronze', 'Black', 'Sandstone'].map(color => <option key={color} value={color}>{color}</option>)}
          </select></label>
          <label>Selected wall screen fabric<select value={fabric}
            onChange={e=>setWall(id,{fabric:e.target.value as WallSectionChoice['fabric']})}>
            <option value="tuff">Tuff screen · included</option>
            <option value="suntex-80">SunTex 80 · Estimator upgrade</option>
            <option value="suntex-90">SunTex 90 · Estimator upgrade</option>
          </select></label>
          {!wood&&
          <label>Default screen / railing arrangement<select value={project.coverScreenRailTreatment ?? 'integrated-kick'}
            onChange={e => onChange({ coverScreenRailTreatment: e.target.value as NonNullable<ConsultationProject['coverScreenRailTreatment']> })}>
            {treatments.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select></label>}
          {projectGroups}
        </RoomSettingsGroup>
        {settingsCards}
      </RoomSettingsCarousel>
      {bay&&onRemoveWall&&<button type="button" className="ghost-btn room-remove-action" onClick={()=>onRemoveWall(id)}>Remove wall side</button>}
      <RoomActions onDuplicate={bay&&duplicateTargets.length?()=>setTargetAction('duplicate'):undefined}
        onApply={bay&&screenRuns.length>1?copyStyle:undefined} save={roomSave}/>
    </section>
  );
}

function ScreenWallEntryControls({project,runs,active,bottom,onChange}:{
  project:ConsultationProject;runs:RenaissanceWallMeasure[];active:ScreenDoorWall;bottom:number;
  onChange:(changes:Partial<ConsultationProject>)=>void;
}){
  const doorChoices=screenDoorChoicesForEditing(project,runs);
  const updateScreenDoor=(id:ScreenDoorWall,patch:Partial<ScreenWallDoorChoice>)=>{
    const current=screenDoorChoicesForEditing(project,runs);
    const run=runs.find(item=>item.id===id);
    if(!run)return;
    const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
    const before=current[id]??{enabled:false,positionInches:length*6,positionPercent:50,
      model:project.coverDoorModel??'A-100',finish:project.coverDoorFinish??'match',
      hinge:project.coverDoorHinge??'left',swing:project.coverDoorSwing??'out',
      pet:project.coverDoorPet??'none',kickPlateIn:project.coverDoorKickPlateIn??8};
    const next:Partial<Record<ScreenDoorWall,ScreenWallDoorChoice>>={...current,[id]:{...before,...patch}};
    const primaryRun=runs.find(item=>next[item.id]?.enabled);
    const primary=primaryRun?next[primaryRun.id]:undefined;
    const primaryLength=primaryRun?Math.hypot(primaryRun.to[0]-primaryRun.from[0],primaryRun.to[1]-primaryRun.from[1]):0;
    const primaryPercent=primary?.positionInches!==undefined&&primaryLength>0
      ?primary.positionInches/(primaryLength*12)*100:primary?.positionPercent??50;
    onChange({coverWallDoors:next,coverDoorEnabled:!!primary,
      ...(primary&&primaryRun?{
        coverDoorSide:primaryRun.id,coverDoorPositionPercent:primaryPercent,
        coverDoorModel:primary.model??'A-100',coverDoorFinish:primary.finish??'match',
        coverDoorHinge:primary.hinge??'left',coverDoorSwing:primary.swing??'out',
        coverDoorPet:primary.pet??'none',coverDoorKickPlateIn:primary.kickPlateIn??8,
      }:{})});
  };
  return <>{runs.filter(run=>run.id===active).map(run=>{
              const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
              const choice=doorChoices[run.id]??{enabled:false,positionInches:length*6,
                model:project.coverDoorModel??'A-100',finish:project.coverDoorFinish??'match',
                hinge:project.coverDoorHinge??'left',swing:project.coverDoorSwing??'out',
                pet:project.coverDoorPet??'none',kickPlateIn:project.coverDoorKickPlateIn??8};
              const extraEntries=Array.isArray(choice.additionalEntries)?choice.additionalEntries.filter(entry=>entry?.enabled):[];
              const entries=[choice,...extraEntries];
              const selectedDoors=screenEntriesForRun(project,run,runs);
              const planned=screenRunPieces(run,bottom,false,0,selectedDoors);
              const nextStation=nextScreenEntryStation(planned.entries,length);
              return <div key={run.id} className="room-screen-entry" data-wall-id={run.id}>
                <label className="consultation-checkbox"><input type="checkbox" checked={choice.enabled}
                  onChange={e=>updateScreenDoor(run.id,{enabled:e.target.checked})}/>
                  Include a screen door
                </label>
                {choice.enabled&&<>
                  {entries.map((choice,entryIndex)=>{
                    const stair=run.stairCentersFt?.[entryIndex];
                    const stationIn=stair!==undefined?stair*12:choice.positionInches??length*(choice.positionPercent??50)*.12;
                    const doorHalfIn=choice.kind==='french'?36:18;
                    const min=doorHalfIn+1.44,max=Math.max(min,length*12-min);
                    const update=(patch:Partial<ScreenWallDoorChoice>)=>entryIndex===0?updateScreenDoor(run.id,patch):
                      updateScreenDoor(run.id,{additionalEntries:extraEntries.map((entry,i)=>i===entryIndex-1?{...entry,...patch}:entry)});
                    return <fieldset key={entryIndex} className="renaissance-door-config"><legend>Entry {entryIndex+1}</legend>
                  {stair!==undefined
                    ?<p className="consultation-visual-note">Entry center follows the measured stair station at {(stair*12).toFixed(1)} in from this wall's start. Review clear-width and column warnings.</p>
                    :<label>Door center from wall start (in)<ScreenDoorCenterInput
                      key={run.id+':'+entryIndex} value={stationIn} min={min} max={max}
                      disabled={length*12<doorHalfIn*2+4.2}
                      onCommit={positionInches=>update({positionInches})}/>
                    </label>}
                  <label>Door type<select value={choice.kind??'single'} onChange={e=>update({kind:e.target.value as 'single'|'french'})}>
                    <option value="single">Single · 36″ × 80″</option><option value="french">French pair · 72″ × 80″</option>
                  </select></label>
                  <label>{choice.kind==='french'?'Leaf style reference':'PCA single-leaf door model'}<select value={choice.model??'A-100'}
                    onChange={e=>update({model:e.target.value as 'A-100'|'A-500',pet:'none'})}>
                    <option value="A-100">Canoe Creek A-100 · 3068</option><option value="A-500">Westmore A-500 · 3068</option>
                  </select></label>
                  <label>Door finish<select value={choice.finish??'match'} onChange={e=>update({finish:e.target.value as NonNullable<ConsultationProject['coverDoorFinish']>})}>
                    {['match','White','Bronze','Black','Sandstone','Clay'].map(color=><option key={color} value={color}>{color==='match'?'Match wall finish':color}</option>)}
                  </select></label>
                  <label>Hinge side<select value={choice.hinge??'left'} onChange={e=>update({hinge:e.target.value as 'left'|'right'})}>
                    <option value="left">Left hand</option><option value="right">Right hand</option>
                  </select></label>
                  <label>Door swing<select value={choice.swing??'out'} onChange={e=>update({swing:e.target.value as 'in'|'out'})}>
                    <option value="out">Outswing</option><option value="in">Inswing</option>
                  </select></label>
                  <label>Integrated PCA pet door<select value={choice.pet??'none'} onChange={e=>update({pet:e.target.value as NonNullable<ConsultationProject['coverDoorPet']>})}>
                    <option value="none">No pet door</option><option value="small">Magnador small · 6″ × 8″ opening</option>
                    {choice.model!=='A-500'&&<><option value="medium">Magnador medium · 11″ × 13″ opening</option><option value="large">Magnador large · 13″ × 20″ opening</option></>}
                  </select></label>
                  {(choice.pet??'none')==='none'?<label>Kick plate height<select value={choice.kickPlateIn??8}
                    onChange={e=>update({kickPlateIn:Number(e.target.value)})}>
                    {[0,8,12,14,24].map(inches=><option value={inches} key={inches}>{inches===0?'No kick plate':inches+'″ kick plate'}</option>)}
                  </select></label>:<p className="consultation-visual-note" role="status">PCA solid kick panel: <strong>{effectivePcaKickPlateIn(choice.pet??'none',choice.kickPlateIn??8)}″ automatically</strong>. The modeled panel exceeds the manufacturer's pet-door frame.</p>}
                  {choice.kind==='french'&&<small>Confirm the French pair, astragal and inactive-leaf hardware with the supplier before ordering.</small>}
                      {entryIndex>0&&<button type="button" className="ghost-btn small-btn" onClick={()=>updateScreenDoor(run.id,{additionalEntries:extraEntries.filter((_,i)=>i!==entryIndex-1)})}>Remove entry {entryIndex+1}</button>}
                    </fieldset>;
                  })}
                  {planned.doorBlocked&&Math.min(run.topFrom,run.topTo)-bottom<80/12+.08&&
                    <p role="alert">This wall is only {((Math.min(run.topFrom,run.topTo)-bottom)*12).toFixed(1)} in clear at its low end. An 80 in PCA door needs at least 81 in clearance. Raise the cover or remove this door; the wall stays visible while you adjust it.</p>}
                  {planned.doorBlocked&&<p role="alert">An entry overlaps another opening or exceeds the wall clearance. Adjust its type or center.</p>}
                  <button type="button" className="ghost-btn small-btn" disabled={nextStation===null||planned.doorBlocked}
                    onClick={()=>{if(nextStation!==null)updateScreenDoor(run.id,{additionalEntries:[...extraEntries,{enabled:true,kind:'single',positionInches:nextStation*12}]});}}>Add another entry</button>
                </>}
              </div>;
  })}</>;
}
