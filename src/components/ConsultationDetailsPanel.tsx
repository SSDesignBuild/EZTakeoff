import { StudioWoodRoofControls } from './StudioWoodRoofControls';
import { HouseContextControls } from './HouseContextControls';
import { hasSunroomWalls } from '../lib/enclosurePerimeter';
import { useMemo } from 'react';
import type { ConsultationProject } from '../lib/consultationProject';
import { buildDeckModel,buildLowerTierDeckModel } from '../lib/deckModel';
import { ManufacturerBoardPicker, ManufacturerRailPicker, ManufacturerCoverPicker,
  LowerTierBoardPicker,LowerTierRailPicker } from './ConsultationVisualPickers';
import { ConsultationDeckFinishes, StairFasciaFinishSelect } from './ConsultationDeckFinishes';
import { ConsultationSkirtingOptions } from './ConsultationSkirtingOptions';
import { EliteSunroomStudioOptions } from './EliteSunroomStudioOptions';
import { DeckGateEditor } from './DeckGateEditor';
import { deckVisualProducts } from '../data/visualCatalog';
import { RoomIcon, RoomSettingsCarousel, RoomSettingsGroup, type RoomSaveState } from './RoomConfiguration';

export type ConsultationDetailSection='deck'|'railing'|'stairs'|'skirting'|'cover'|'sunroom'|'gates'|'house'|'wood'|'privacy'|'screen'|'notes';
const sections:{id:ConsultationDetailSection;label:string}[]=[
  {id:'deck',label:'Deck & trim'},{id:'railing',label:'Railing'},
  {id:'stairs',label:'Stairs'},{id:'skirting',label:'Skirting'},
  {id:'cover',label:'Cover & screens'},{id:'sunroom',label:'Sunroom'},
  {id:'gates',label:'Gates'},{id:'house',label:'House'},{id:'wood',label:'Wood roof'},{id:'privacy',label:'Privacy walls'},{id:'screen',label:'Screen room'},{id:'notes',label:'Project notes'},
];
const number=(value:unknown,fall:number)=>Number.isFinite(Number(value))?Number(value):fall;
export function ConsultationDetailsPanel({project,onChange,section,onEditLayout,photoUrl=null,roomSave}:{
  project:ConsultationProject;
  onChange:(patch:Partial<ConsultationProject>)=>void;
  section:ConsultationDetailSection;
  onEditLayout:(mode:'stairs'|'railing')=>void;
  photoUrl?:string|null;
  roomSave?:RoomSaveState;
}){
  const woodRoom=project.coverFamily==='none'&&(project.values.woodRoofEnabled===true||project.values.woodRoofEnabled==='true');
  const model=useMemo(()=>buildDeckModel(project.values),[project.values]);
  const lowerModel=useMemo(()=>buildLowerTierDeckModel(project.values),[project.values]);
  const setValue=(key:string,value:string|number|boolean)=>onChange({values:{...project.values,[key]:value}});
  const updateValues=(updater:(current:ConsultationProject['values'])=>ConsultationProject['values'])=>onChange({values:updater(project.values)});
  const sectionLabel=sections.find(item=>item.id===section)?.label ?? 'Design';
  return <aside id="studio-detail-options" tabIndex={-1} className="studio-inspector" aria-label={sectionLabel+' settings'}>
    {!['wood','screen','sunroom'].includes(section)&&<header className="studio-inspector-heading workspace-section-heading">
      <RoomIcon name={section==='cover'?'enclosure':section==='railing'?'rail':section==='gates'?'door':'layers'}/>
      <h3>{sectionLabel}</h3>
    </header>}
    <div className="studio-inspector-body">
      {section==='notes'&&<article className="consultation-option-card">
        <label>Job notes<textarea value={String(project.values.jobNotes??'')}
          onChange={event=>setValue('jobNotes',event.target.value)} rows={5}/></label>
      </article>}
      {section==='deck'&&<><ManufacturerBoardPicker values={project.values} onValues={values=>onChange({values})}/>
        <LowerTierBoardPicker values={project.values} onValues={values=>onChange({values})}/>
        <ConsultationDeckFinishes values={project.values} onValues={values=>onChange({values})}/></>}
      {section==='railing'&&<><button type="button" className="studio-draw-link" onClick={()=>onEditLayout('railing')}>Edit railing sides on the plan →</button>
        <ManufacturerRailPicker values={project.values} onValues={values=>onChange({values})}/>
        <LowerTierRailPicker values={project.values} onValues={values=>onChange({values})}/></>}
      {section==='stairs'&&<><button type="button" className="studio-draw-link" onClick={()=>onEditLayout('stairs')}>Edit stair locations & railing sides →</button>
        <div className="room-config room-config--reference"><RoomSettingsCarousel label="Stair settings">
          <RoomSettingsGroup title="Basics" icon="basics" summary={number(project.values.stairWidth,4)+' ft wide'}>
          <label>Stair width (ft)<input type="number" min={2} step={.5}
            value={number(project.values.stairWidth,4)} onChange={(e)=>setValue('stairWidth',Number(e.target.value))}/></label>
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Landing" icon="layout" summary="Surface and concrete pad">
          <label>Stair landing at grade
            <select value={String(project.values.stairLandingSurface??'unknown')}
              onChange={e=>setValue('stairLandingSurface',e.target.value)}>
              <option value="unknown">Not verified — no pad added</option>
              <option value="existing">Existing suitable concrete landing</option>
              <option value="site-plan">Included in drawn concrete area</option>
              <option value="bare-ground">No existing concrete — include landing pad</option>
            </select>
          </label>
          {model.stairCount>0&&<label>Main-deck intermediate landing area (sq ft)
            <input type="number" min={0} step={0.25}
              value={number(project.values.intermediateLandingSqFt,0)}
              onChange={e=>setValue('intermediateLandingSqFt',Math.max(0,Number(e.target.value)||0))}/>
            <small>Priced with the main deck surface. Enter only the area of a separate stair landing; the grade-level concrete pad is counted from the drawn stair flights.</small>
          </label>}
          {!!lowerModel?.stairCount&&<label>Lower-deck intermediate landing area (sq ft)
            <input type="number" min={0} step={0.25}
              value={number(project.values.lowerIntermediateLandingSqFt,0)}
              onChange={e=>setValue('lowerIntermediateLandingSqFt',Math.max(0,Number(e.target.value)||0))}/>
            <small>Priced with the selected lower deck surface.</small>
          </label>}
          {project.values.stairLandingSurface==='bare-ground'&&<>
            <label>Concrete pad width (ft)<input type="number" min={4} max={30} step={.5}
              value={number(project.values.stairLandingWidthFt,4)}
              onChange={e=>setValue('stairLandingWidthFt',Number(e.target.value))}/></label>
            <label>Concrete pad depth (ft)
              <input type="number" min={3} max={20} step={.5}
                value={number(project.values.stairLandingDepthFt,4)}
                onChange={e=>setValue('stairLandingDepthFt',Number(e.target.value))}/>
            </label>
            <label>Concrete pad thickness (in)
              <input type="number" min={4} max={12} step={1}
                value={number(project.values.stairLandingThicknessIn,4)}
                onChange={e=>setValue('stairLandingThicknessIn',Number(e.target.value))}/>
            </label>
            <label>Concrete ordering allowance (%)<input type="number" min={0} max={100} step={1}
              value={number(project.values.stairLandingAllowancePercent,25)}
              onChange={e=>setValue('stairLandingAllowancePercent',Number(e.target.value))}/></label>
            <label>80-lb bag yield (cu ft)<input type="number" min={.1} max={1} step={.01}
              value={number(project.values.concreteBag80lbYieldCuFt,.6)}
              onChange={e=>setValue('concreteBag80lbYieldCuFt',Number(e.target.value))}/></label>
            <small className="consultation-visual-note">S&amp;S standard: 4′ × 4′ × 4″ per stair flight, enlarged for wider stairs. Pad width cannot be narrower than the stair. The 25% ordering allowance gives 12 bags at the standard size. Quantities use the configured volume, allowance and bag yield; verify site requirements.</small>
          </>}
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Finishes" icon="palette" summary="Treads, fascia and risers">
          <label>Tread material<select value={String(project.values.stairTreadStyle??'match')}
            onChange={(e)=>setValue('stairTreadStyle',e.target.value)}>
            <option value="match">Match deck board style</option>
            {deckVisualProducts.map(board=><option key={board.id} value={board.label}>
              {board.collection} · {board.color}
            </option>)}
          </select></label>
          <label>Stair fascia edge<select value={String(project.values.stairFasciaStyle??'profiled')}
            onChange={(e)=>setValue('stairFasciaStyle',e.target.value)}>
            <option value="profiled">Cut to follow the stringer</option>
            <option value="straight">Straight clean fascia</option>
          </select></label>
          <StairFasciaFinishSelect values={project.values} onValues={(values)=>onChange({values})}/>
          <label>Riser material<select value={String(project.values.stairRiserStyle??'auto')}
            onChange={(e)=>setValue('stairRiserStyle',e.target.value)}>
            <option value="auto">Standard coordinated riser</option>
            <option value="match">Match deck board</option>
            <option value="fascia">Match fascia trim</option>
            <option value="open">Open risers (subject to approved code)</option>
            {deckVisualProducts.map(board=><option key={board.id} value={board.label}>
              {board.collection} · {board.color}
            </option>)}
          </select></label>
          </RoomSettingsGroup>
        </RoomSettingsCarousel></div>
      </>}
      {section==='skirting'&&<ConsultationSkirtingOptions values={project.values} onValuesChange={updateValues}/>}
      {woodRoom&&(section==='screen'||section==='sunroom')&&<StudioWoodRoofControls project={project} onChange={onChange}
        view="room" roomSave={roomSave} onEditRailing={()=>onEditLayout('railing')}/>}
      {(section==='cover'||section==='privacy'||(section==='screen'&&!woodRoom))&&<ManufacturerCoverPicker project={project} onChange={onChange} section={section} roomSave={roomSave}/>}
      {section==='sunroom'&&!woodRoom&&hasSunroomWalls(project)&&<EliteSunroomStudioOptions project={project} model={model} onChange={onChange} roomSave={roomSave}/>}
      {section==='wood'&&<StudioWoodRoofControls project={project} onChange={onChange}/>}
      {section==='house'&&<HouseContextControls photoUrl={photoUrl} model={model} values={project.values} onChange={values=>onChange({values})}/>}
      {section==='gates'&&<DeckGateEditor values={project.values} onValuesChange={updateValues}/>}
    </div>
  </aside>;
}
