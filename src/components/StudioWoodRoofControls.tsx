import { StudioScreenRoomEditor } from './StudioScreenRoomEditor';
import { EliteSunroomStudioOptions } from './EliteSunroomStudioOptions';
import { wallBaseId, wallLabel } from '../lib/enclosurePerimeter';
import { selectStudioWoodRoof } from '../lib/consultationFinishDock';
import type { ConsultationProject } from '../lib/consultationProject';
import type { ScreenDoorWall } from '../lib/pcaScreenDoorGeometry';
import { buildDeckModel } from '../lib/deckModel';
import { planSiteConcrete } from '../lib/siteConcrete';
import { readWoodRoof } from '../lib/woodRoofModel';
import { studioWoodEnabled, planStudioWoodRoof } from '../lib/studioWoodRoof';
import { WoodRoofControls } from './WoodRoofControls';
import { measuredWoodWallRuns, readWoodCoordination } from '../lib/woodRoofCoordination';
import { RoomActions, RoomHeader, type RoomSaveState } from './RoomConfiguration';

const roomWallName = (id: ScreenDoorWall) => wallLabel(id).replace(/ wall(?: · bay)?/, '');

export function StudioWoodRoofControls({ project, onChange, view = 'roof', onEditRailing, roomSave }: {
  view?: 'roof' | 'room' | 'lighting';
  project: ConsultationProject;
  onChange: (patch: Partial<ConsultationProject>) => void;
  onEditRailing?: () => void;
  roomSave?: RoomSaveState;
}) {
  const values = project.values;
  const enabled = studioWoodEnabled(values);
  const review = planStudioWoodRoof(project);
  const model = review?.model;
  const config = model?.config ?? readWoodRoof(values);
  const coord = model?.coordination;
  const set = (key: string, value: string | number | boolean) => onChange({ values: { ...values, [key]: value } });
  const changeScreen = (patch: Partial<ConsultationProject>) => {
    onChange({ values: {
      ...values,
      ...(patch.coverWallDoors ? { woodScreenEntries: JSON.stringify(patch.coverWallDoors) } : {}),
      ...(patch.coverWallSections ? { woodScreenWallOptions: JSON.stringify(patch.coverWallSections) } : {}),
      ...(patch.coverScreenColor && patch.coverScreenColor !== 'match' ? { woodEnclosureColor: patch.coverScreenColor } : {}),
    } });
  };
  if (view==='room'&&enabled) {
    const roomSwitch=<label><span>Enclosure</span><select data-wood-field="woodEnclosure" value={config.enclosure}
      onChange={event=>set('woodEnclosure',event.target.value)}>
      <option value="none">None</option><option value="screen">Screen room</option><option value="sunroom">Sunroom</option>
    </select></label>;
    const projectGroups=<><WoodRoofControls values={review?.values??values} model={model}
      onValuesChange={update=>onChange({values:update(review?.values??values)})} studio studioView="room" hideEnclosureChoice/>
      {config.base==='deck'&&onEditRailing&&<button type="button" className="ghost-btn" onClick={onEditRailing}>Edit deck railing sides</button>}</>;
    const sides=readWoodCoordination(values).sides;
    const free=new Map<string,ScreenDoorWall>();
    if(model)for(const run of measuredWoodWallRuns(values,model).runs){
      const side=wallBaseId(run.id);
      if(!sides.some(active=>active===side)&&!free.has(side))free.set(side,run.id);
    }
    const addWalls={targets:[...free].map(([side,id])=>({id,label:wallLabel(side as ScreenDoorWall)})),
      onAdd:(id:ScreenDoorWall)=>set('woodEnclosureSides',[...sides,wallBaseId(id)].join(','))};
    if(config.enclosure==='sunroom'&&coord?.editorRuns.length)return <EliteSunroomStudioOptions
      project={coord.project} model={buildDeckModel(values)} measuredRuns={coord.editorRuns}
      onChange={patch=>{if(patch.eliteSunroom)set('woodEliteSettings',JSON.stringify(patch.eliteSunroom));}}
      displayWall={roomWallName} projectGroups={projectGroups} roomSave={roomSave} roomSwitch={roomSwitch} addWalls={addWalls}/>;
    if(config.enclosure==='screen'&&coord?.screenRuns.length)return <StudioScreenRoomEditor
      project={coord.project} rawRuns={coord.screenRuns} screenRuns={coord.screenRuns} bottom={config.baseY}
      displayWall={roomWallName} onChange={changeScreen} wood projectGroups={projectGroups}
      roomSave={roomSave} roomSwitch={roomSwitch} addWalls={addWalls}/>;
    return <section className="room-config room-config--reference">
      <RoomHeader title={config.enclosure==='sunroom'?'Sunrooms':'Screen rooms'} icon="enclosure" selector={null} roomSwitch={roomSwitch}/>
      {config.enclosure!=='none'&&<p>Select a measured wall with clearance for the room.</p>}
      {config.enclosure!=='none'&&projectGroups}
      <RoomActions save={roomSave}/>
    </section>;
  }
  const concrete = view === 'roof' && config.base === 'concrete' ? planSiteConcrete(values) : null;
  return <article className="consultation-option-card">
    {view === 'lighting' && <h4>Roof lighting & outlets</h4>}
    {!enabled
      ? <button type="button" className="ghost-btn" onClick={() => onChange(selectStudioWoodRoof(project))}>Add wood structure review</button>
      : <>
        <WoodRoofControls values={review?.values ?? values} model={model}
          onValuesChange={update => onChange({ values: update(review?.values ?? values) })} studio studioView={view}/>
        {view === 'roof' && config.base === 'deck' && <label>Deck level<select value={String(values.woodDeckTier ?? 'main')}
          onChange={event => set('woodDeckTier', event.target.value)}><option value="main">Main deck</option><option value="lower">Lower deck</option></select></label>}
        {concrete && <label>Drawn concrete area<select value={String(values.woodConcreteId ?? '')}
          onChange={event => set('woodConcreteId', event.target.value)}><option value="">Select area</option>
          {concrete.areas.map(area => <option key={area.id} value={area.id}>{area.name} · {area.elevationFt} ft</option>)}</select></label>}
        {view === 'roof' && config.mount !== 'freestanding' && model && !model.parts.length &&
          <p role="status" className="consultation-visual-note">Attachment preview. Enter the measured bearing under Review &amp; export → Wood engineering settings.</p>}
        {view === 'roof' && !model && review?.issues[0] && <p role="status" className="consultation-visual-note">{review.issues[0]}</p>}
        {view === 'roof' && <button type="button" className="ghost-btn" onClick={() => set('woodRoofEnabled', false)}>Remove wood structure</button>}
      </>}
  </article>;
}
