import { useState, type ReactNode } from 'react';
import { RoomSectionPicker, RoomSettingsGroup, roomWallSections } from './RoomConfiguration';
import type { ConsultationProject, ScreenWallDoorChoice } from '../lib/consultationProject';
import type { RenaissanceWallMeasure, RenaissanceWallRun } from '../lib/renaissanceCoverWallLayout';
import { effectivePcaKickPlateIn, type ScreenDoorWall } from '../lib/pcaScreenDoorGeometry';
import {
  wallBaseId, wallSystem, wallTreatment, wallUprights, wallChairRail, wallOpenView,
  isSolidEnclosureRoof, type WallSectionChoice,
} from '../lib/enclosurePerimeter';
import { screenDoorChoicesForEditing, screenEntriesForRun, screenRunPieces, nextScreenEntryStation } from '../lib/screenWallScope';

const treatments = [
  { value: 'screens-only', label: 'Full-height screen' },
  { value: 'integrated-kick', label: '24″ kick panel + chair rail' },
  { value: 'integrated-picket', label: 'Integrated pickets' },
  { value: 'inside', label: 'Screen inside independent guard' },
  { value: 'outside', label: 'Screen outside independent guard' },
] as const;

export function StudioScreenRoomEditor({ project, rawRuns, screenRuns, bottom, displayWall, onChange, wood = false, projectGroups }: {
  project: ConsultationProject;
  rawRuns: RenaissanceWallRun[];
  screenRuns: RenaissanceWallMeasure[];
  bottom: number;
  displayWall: (id: ScreenDoorWall) => string;
  onChange: (patch: Partial<ConsultationProject>) => void;
  wood?: boolean;
  projectGroups?: ReactNode;
}) {
  const [selectedWall, setSelectedWall] = useState<ScreenDoorWall | undefined>();
  const [selectedBay, setSelectedBay] = useState<ScreenDoorWall | undefined>();
  const wallOptions = roomWallSections(rawRuns, displayWall);
  const wall = rawRuns.find(run => run.id === (selectedWall ?? wallOptions[0]?.id)) ?? rawRuns[0];
  if (!wall) return <p>No measured screen room walls are available.</p>;
  const bays = wood ? screenRuns.filter(run => run.id === wall.id) : screenRuns.filter(run => wallBaseId(run.id) === wall.id);
  const bay = bays.find(item => item.id === selectedBay) ?? bays[0];
  const run = bay ?? wall;
  const id = run.id;
  const screen = wood || wallSystem(project, wall.id) === 'screen';
  const width = Math.hypot(run.to[0] - run.from[0], run.to[1] - run.from[1]);
  const height = Math.max(0, Math.max(run.topFrom, run.topTo) - bottom);
  const uprights = wallOpenView(project, id) ? 0 : wallUprights(project, id);
  const treatment = wallTreatment(project, id);
  const integrated = treatment === 'integrated-kick' || treatment === 'integrated-picket';
  const chairRail = wallChairRail(project, id) ?? !wallOpenView(project, id);
  const choice = screenDoorChoicesForEditing(project, screenRuns)[id];
  const finish = project.coverScreenColor ?? 'match';
  const setWall = (key: ScreenDoorWall, patch: WallSectionChoice) => onChange({
    coverWallSections: { ...project.coverWallSections, [key]: { ...project.coverWallSections?.[key], ...patch } },
  });
  const copyStyle = () => {
    const patch: WallSectionChoice = { treatment, uprights, chairRail };
    const next = { ...project.coverWallSections };
    const targets = [...screenRuns, ...rawRuns.filter(item => !wood && wallSystem(project, item.id) === 'screen')];
    for (const target of targets) next[target.id] = { ...next[target.id], ...patch };
    onChange({ coverWallSections: next });
  };
  return (
    <section className="room-config room-config--studio-screen">
      <div className="room-config-toolbar">
        <h3>Screen walls</h3>
        <RoomSectionPicker label="Select screen wall" selected={wall.id} onSelect={setSelectedWall}
          sections={wallOptions} />
      </div>
      {!!bay && <RoomSectionPicker label="Select screen bay" selected={bay.id} onSelect={setSelectedBay}
        sections={bays.map((item, index) => ({ id: item.id, label: 'Bay ' + (index + 1) }))} />}
      <div className="room-config-toolbar">
        <p className="room-config-summary">{width.toFixed(2)} × {height.toFixed(2)} ft clear · {uprights} uprights</p>
      </div>
      <div className="room-settings-grid">
        {projectGroups}
        <RoomSettingsGroup title="Sections" summary={displayWall(id)}>
          {!wood && <label>Wall system<select value={project.coverWallSections?.[wall.id]?.system ?? 'inherit'}
            onChange={e => setWall(wall.id, { system: e.target.value as WallSectionChoice['system'] })}>
            <option value="inherit">Use room default</option>
            <option value="open">Leave open</option>
            <option value="screen">Screen room</option>
            {isSolidEnclosureRoof(project) && <option value="sunroom">Elite sunroom</option>}
          </select></label>}
          {screen && <label>Intermediate uprights<input type="number" min={0} max={24} value={uprights}
            onChange={e => setWall(id, { uprights: Math.max(0, Math.min(24, Math.round(Number(e.target.value) || 0))) })} /></label>}
          {screen && !bay && <p>No clear screen bay fits this wall.</p>}
          {!screen && wallSystem(project, wall.id) === 'sunroom' && <p>Open the Sunroom tab to configure windows and entry.</p>}
        </RoomSettingsGroup>
        <RoomSettingsGroup title="Colors" summary={finish === 'match' ? 'Match cover frame' : finish}>
          <label>Screen frame color<select value={finish}
            onChange={e => onChange({ coverScreenColor: e.target.value as NonNullable<ConsultationProject['coverScreenColor']> })}>
            {!wood && <option value="match">Match cover frame</option>}
            {['White', 'Bronze', 'Black', 'Sandstone'].map(color => <option key={color} value={color}>{color}</option>)}
          </select></label>
        </RoomSettingsGroup>
        {screen && <RoomSettingsGroup title="Style" summary={treatments.find(option => option.value === treatment)?.label}>
          <label>Screen / railing arrangement<select value={treatment}
            onChange={e => setWall(id, { treatment: e.target.value as WallSectionChoice['treatment'] })}>
            {treatments.filter(option => !wood || !['inside', 'outside'].includes(option.value))
              .map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select></label>
          <label className="consultation-checkbox"><input type="checkbox" checked={integrated || chairRail} disabled={integrated}
            onChange={e => setWall(id, { chairRail: e.target.checked })} /> Intermediate chair rail</label>
          {wood && <small>Retain required deck guards until the project’s connection and replacement are approved.</small>}
        </RoomSettingsGroup>}
        {!wood && <RoomSettingsGroup title="Default screen style" summary="Unconfigured walls" advanced>
          <label>Default screen / railing arrangement<select value={project.coverScreenRailTreatment ?? 'integrated-kick'}
            onChange={e => onChange({ coverScreenRailTreatment: e.target.value as NonNullable<ConsultationProject['coverScreenRailTreatment']> })}>
            {treatments.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select></label>
        </RoomSettingsGroup>}
        {!!bay && <>
          <RoomSettingsGroup title="Door" summary={choice?.enabled ? choice.kind === 'french' ? 'French pair' : 'Single entry' : 'No door'} wide>
            <ScreenWallEntryControls project={project} runs={screenRuns} active={bay.id} bottom={bottom} displayWall={displayWall} onChange={onChange} />
            <small>Keep required deck guards at screen doors. Add an approved guard gate where access crosses a guardrail.</small>
          </RoomSettingsGroup>
          {bay.receiverSurfaces && <RoomSettingsGroup title="Attachments" summary="Measured supports" wide>
            {Object.entries(bay.receiverSurfaces).map(([key, surface]) =>
              <div className="room-measured-surface" key={key}><strong>{{ bottomAttach: 'Floor', topAttach: 'Head', leftAttach: 'Left jamb', rightAttach: 'Right jamb' }[key]}</strong><span>{surface}</span></div>)}
          </RoomSettingsGroup>}
        </>}
      </div>
      <div className="room-config-actions">
        <button type="button" className="ghost-btn" disabled={!bay || screenRuns.length < 2} onClick={copyStyle}>Apply style to all walls</button>
        <small>Changes save as you edit.</small>
      </div>
    </section>
  );
}

function ScreenWallEntryControls({project,runs,active,bottom,displayWall,onChange}:{
  project:ConsultationProject;runs:RenaissanceWallMeasure[];active:ScreenDoorWall;bottom:number;
  displayWall:(id:ScreenDoorWall)=>string;onChange:(changes:Partial<ConsultationProject>)=>void;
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
                <strong>{displayWall(run.id)} · {length.toFixed(2)} ft clear</strong>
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
                    :<label>Door center from wall start (in)<input type="text" inputMode="decimal"
                      key={stationIn} defaultValue={Number(stationIn.toFixed(2))} disabled={length*12<doorHalfIn*2+4.2}
                      onFocus={e=>e.currentTarget.select()}
                      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
                      onBlur={e=>{const raw=e.currentTarget.value.trim(),n=Number(raw);
                        const committed=Math.min(max,Math.max(min,raw!==''&&Number.isFinite(n)?n:stationIn));
                        e.currentTarget.value=String(Number(committed.toFixed(2)));
                        update({positionInches:committed});}}/>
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
                  {planned.doorBlocked&&<p role="alert">An entry overlaps another opening or exceeds the wall clearance. Adjust its type or center.</p>}
                  <button type="button" className="ghost-btn small-btn" disabled={nextStation===null||planned.doorBlocked}
                    onClick={()=>{if(nextStation!==null)updateScreenDoor(run.id,{additionalEntries:[...extraEntries,{enabled:true,kind:'single',positionInches:nextStation*12}]});}}>Add another entry</button>
                </>}
              </div>;
  })}</>;
}
