import {accountStorageKey} from '../lib/workspaceAccount';
import {companyConstructionDefaults} from '../lib/companyConstructionDefaults';
import { lazy,Suspense,useEffect,useMemo,useState,type Dispatch,type SetStateAction } from 'react';
import { Link,useParams,useSearchParams } from 'react-router-dom';
import { FieldRenderer } from '../components/FieldRenderer';
import { LayoutPreview } from '../components/LayoutPreview';
import { MaterialTable } from '../components/MaterialTable';
import { MetricCard } from '../components/MetricCard';
import { DeckWorkspaceFlow } from '../components/DeckWorkspaceFlow';
import { SectionEditor } from '../components/SectionEditor';
import { SunroomProjectSettings, SunroomSectionEditor } from '../components/SunroomSectionEditor';
import { WoodenStructureEditor } from '../components/WoodenStructureEditor';
import { getServiceBySlug,type ServiceDefinition,type ServiceField } from '../data/services';
import { RoomIcon, RoomSettingsCarousel, RoomSettingsGroup, type RoomIconName } from '../components/RoomConfiguration';
import { TakeoffPreview } from '../components/TakeoffPreview';
import { TakeoffServiceTabs } from '../components/TakeoffServiceTabs';
import { useLocalProjectState } from '../hooks/useLocalProjectState';
import { calculateEstimate } from '../lib/estimate';
import { readConsultationTakeoff,saveConsultationTakeoffValues,consultationTakeoffEstimate,
  consultationTakeoffReturnHref,type ConsultationTakeoffSnapshot } from '../lib/consultationTakeoffBridge';
import './TakeoffWorkspace.css';

const WoodRoofReview=lazy(()=>import('../components/WoodRoofReview').then(m=>({default:m.WoodRoofReview})));

type Values=Record<string,string|number|boolean>;

export function ServiceWorkspacePage() {
  const { serviceSlug } = useParams();
  const [search]=useSearchParams();
  const service = getServiceBySlug(serviceSlug);
  const copyId=service.slug==='decks'?search.get('studioTakeoff'):null;
  return copyId?<StudioTakeoffWorkspace key={'copy-'+copyId} service={service} copyId={copyId}/>:
    <LocalServiceWorkspace key={service.slug} service={service}/>;
}

function LocalServiceWorkspace({service}:{service:ServiceDefinition}){
  const [needsDefaults] = useState(() => ['decks','wooden-structures'].includes(service.slug) && !window.localStorage.getItem(accountStorageKey('sns-takeoff:'+service.slug)));
  const [defaults,setDefaults]=useState<Values|null|undefined>(needsDefaults?undefined:null);
  const [error,setError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!needsDefaults)return;
    let current=true;
    companyConstructionDefaults()
      .then(result=>{if(current)setDefaults(result?.preferences??null);})
      .catch(()=>{if(current)setError(true);});
    return ()=>{current=false;};
  },[attempt,needsDefaults]);
  if(defaults===undefined)return <section className="content-card" aria-live="polite">{error?
    <><p>Could not load company settings for this job.</p><button onClick={()=>{setError(false);setAttempt(n=>n+1);}}>Try again</button></>:
    <p>Loading construction settings…</p>}</section>;
  return <ReadyLocalServiceWorkspace service={service} defaults={defaults??undefined}/>;
}
function ReadyLocalServiceWorkspace({service,defaults}:{service:ServiceDefinition;defaults?:Values}){
  const { values, setValues } = useLocalProjectState(service,defaults);
  return <ServiceWorkspaceContent service={service} values={values} setValues={setValues}/>;
}

function StudioTakeoffWorkspace({service,copyId}:{service:ServiceDefinition;copyId:string}){
  const [snapshot]=useState(()=>readConsultationTakeoff(copyId));
  const [values,setValues]=useState<Values>(()=>snapshot?{...snapshot.values}:{});
  const [saveError,setSaveError]=useState('');
  useEffect(()=>{
    if(!snapshot)return;
    try{saveConsultationTakeoffValues(snapshot,values);setSaveError('');}
    catch{setSaveError('This takeoff copy could not be saved on this device. Keep the page open and free browser storage before leaving.');}
  },[snapshot,values]);
  if(!snapshot)return <section className="content-card page-stack" role="alert">
    <h2>Studio takeoff copy is unavailable</h2>
    <p>Open the current design in Studio and choose its takeoff button again.</p>
    <div><Link className="secondary-btn" to="/consultation">Open Studio</Link>{' '}
      <Link className="ghost-btn" to="/service/decks">Open saved Admin deck</Link></div>
  </section>;
  return <>{saveError&&<div className="content-card" role="alert">{saveError}</div>}
    <ServiceWorkspaceContent service={service} values={values} setValues={setValues} snapshot={snapshot}/>
  </>;
}

const settings: {title:string; icon:RoomIconName; keys:string[]}[] = [
  {title:'Dimensions', icon:'measure', keys:['width','projection','postHeight','overallHeight','attachmentHeight','lowSideHeight','roofPitch','frontOverhang','projectionOverhang','eaveOverhang','gableOverhang']},
  {title:'Structure', icon:'layers', keys:['structureType','roofType','buildMode','supportLayout','postCount','beamType','postType','extraBeamCount','supportBeamPostCount','joistSpacing','screenUnderneath']},
  {title:'Roof panels', icon:'panel', keys:['panelWidth','panelThickness','metalGauge','foamDensity','fanBeamCount']},
  {title:'System', icon:'sliders', keys:['roomSystem','receiverSize','screenType']},
  {title:'Colors', icon:'palette', keys:['framingColor','panelColor','screenColor','windowColor','panColor']},
  {title:'Attachments', icon:'link', keys:['attachmentType','attachmentSide','postAttachmentPoint','houseAttachmentMaterial','attachedCondition']},
];
const organizedFieldKeys = new Set(settings.flatMap(group => group.keys));
function groupSummary(fields: ServiceField[], values: Values) {
  return fields.flatMap(field => {
    const value = values[field.key];
    if (field.type === 'select') return field.options?.find(option => option.value === String(value))?.label ?? [];
    if (field.type === 'number' && value !== '' && Number.isFinite(Number(value))) {
      const unit = field.label.match(/\((ft|in)\)/)?.[1];
      return unit ? String(value) + ' ' + unit : [];
    }
    if (field.type === 'boolean' && value === true) return field.label;
    return [];
  }).slice(0,2).join(' · ');
}

function ServiceWorkspaceContent({service,values,setValues,snapshot}:{service:ServiceDefinition;
  values:Values;setValues:Dispatch<SetStateAction<Values>>;snapshot?:ConsultationTakeoffSnapshot}){
  const [previewSection,setPreviewSection]=useState(0);
  const estimate = useMemo(() => snapshot?consultationTakeoffEstimate(snapshot,values):
    calculateEstimate(service.slug, values), [service.slug, values,snapshot]);
  const visibleFields = service.fields.filter((field) => {
    if (service.slug === 'decks') {
      const lowerEnabled = values.multiTierEnabled === true || String(values.multiTierEnabled ?? 'false') === 'true';
      if (field.key.startsWith('lower') && field.key !== 'lowerDeckShape' && !lowerEnabled) return false;

      const breakerCount = Math.max(0, Math.round(Number(values.breakerBoardCount ?? 0)));
      if (field.key === 'breakerBoardMaterial' && breakerCount < 1) return false;
      if (field.key === 'breakerBoardMaterial2' && breakerCount < 2) return false;
      if (field.key === 'breakerBoardMaterial3' && breakerCount < 3) return false;

      const pictureFrameCount = Math.max(0, Math.round(Number(values.pictureFrameCount ?? 0)));
      if (field.key === 'pictureFrameMaterial' && pictureFrameCount < 1) return false;
      if (field.key === 'pictureFrameMaterial2' && pictureFrameCount < 2) return false;
      if (field.key === 'pictureFrameMaterial3' && pictureFrameCount < 3) return false;
      if (field.key === 'borderSameBoard' && pictureFrameCount < 1) return false;

      const stairCount = Math.max(0, Math.round(Number(values.stairCount ?? 0)));
      if (['stairWidth', 'stairRise', 'stairRailingLeft', 'stairRailingRight'].includes(field.key) && stairCount < 1) return false;

      const drinkRailEnabled = values.drinkRail === true || String(values.drinkRail ?? 'false') === 'true';
      if (field.key === 'drinkRailMaterial' && !drinkRailEnabled) return false;
      if (field.key === 'woodDrinkRailSize' && (!drinkRailEnabled || String(values.railingSystem ?? 'standard') !== 'standard' || String(values.railingType ?? 'aluminum') !== 'wood')) return false;
      if (field.key === 'pictureFrameHouseSide' && Number(values.pictureFrameCount ?? 0) <= 0) return false;
    }
    if (!field.showIf) return true;
    const actual = values[field.showIf.key];
    const expected = field.showIf.equals;
    if (expected === undefined) return Boolean(actual);
    if (typeof expected === 'boolean') return Boolean(actual) === expected || String(actual) === String(expected);
    return String(actual) === String(expected);
  });

  if (service.slug === 'decks') return (
    <DeckWorkspaceFlow values={values} onValuesChange={setValues} estimate={estimate} visibleFields={visibleFields}
      project={snapshot ? { ...snapshot.project, values } : undefined}
      initialStep={snapshot?'review':undefined}
      studioContext={snapshot?{title:snapshot.title,revision:snapshot.sourceRevision,
        returnHref:consultationTakeoffReturnHref(snapshot),coverFamily:snapshot.project.coverFamily}:undefined}/>
  );

  if(service.slug==='wooden-structures'&&(values.woodRoofEnabled===true||values.woodRoofEnabled==='true'))return <div className="page-stack service-workspace takeoff-workspace">
    <Suspense fallback={<p role="status">Loading wood roof review…</p>}>
      <WoodRoofReview values={values} onValuesChange={setValues}/>
    </Suspense>
    <footer className="takeoff-actions">
      <button type="button" className="secondary-btn" onClick={()=>setValues(v=>({...v,woodRoofEnabled:false}))}>Return to wood estimate</button>
      <a href="#wood-roof-materials" className="primary-btn">Review materials</a>
    </footer>
  </div>;
  const screenRoom=service.slug==='screen-rooms'||service.slug==='renaissance-screen-rooms';
  const sunroom=service.slug==='sunrooms';
  const room=screenRoom||sunroom;
  const groupCards=settings.map(({ title, icon, keys }) => ({
    title, icon, fields: visibleFields.filter(field => keys.includes(field.key)),
  })).filter(group => group.fields.length);
  const additionalFields=visibleFields.filter(field => !organizedFieldKeys.has(field.key));
  return (
    <div className={'page-stack service-workspace takeoff-workspace' + (room ? ' takeoff-room-workspace' : '')}>
      <TakeoffPreview id="service-layout-export">
        {expanded => <LayoutPreview serviceSlug={service.slug} values={values} onValuesChange={setValues}
          previewSectionIndex={room&&!expanded?previewSection:undefined}/>}
      </TakeoffPreview>
      <TakeoffServiceTabs/>
      <div id="takeoff-settings" className="takeoff-configuration">
        {screenRoom && <SectionEditor renaissance={service.slug === 'renaissance-screen-rooms'} values={values}
          onValuesChange={setValues} onSectionSelect={setPreviewSection}/>}
        {sunroom && <SunroomSectionEditor values={values} onValuesChange={setValues} onSectionSelect={setPreviewSection}
          projectGroups={<SunroomProjectSettings values={values}
            onChange={(key, value) => setValues(current => ({ ...current, [key]: value }))}/>}/>}
        {!sunroom && <section className="service-settings" aria-labelledby="project-settings-heading">
          <div className="takeoff-heading">
            <RoomIcon name="enclosure"/>
            <div><h2 id="project-settings-heading">{screenRoom?'Room defaults':service.label}</h2></div>
          </div>
          <RoomSettingsCarousel label={service.label + " settings"}>
            {groupCards.map(({ title, icon, fields }) =>
              <RoomSettingsGroup key={title} title={title} icon={icon} summary={groupSummary(fields, values)}>
                {fields.map(field => <FieldRenderer key={field.key} field={field} value={values[field.key]}
                  onChange={(key, value) => setValues(current => ({ ...current, [key]: value }))}/>)}
              </RoomSettingsGroup>
            )}
            {!!additionalFields.length && <RoomSettingsGroup title="Job details" icon="basics" wide advanced>
              {additionalFields.map(field => <FieldRenderer key={field.key} field={field} value={values[field.key]}
                onChange={(key, value) => setValues(current => ({ ...current, [key]: value }))}/>)}
            </RoomSettingsGroup>}
          </RoomSettingsCarousel>
        </section>}
        {service.slug === 'wooden-structures' && <>
          <button type="button" className="secondary-btn" onClick={()=>setValues(v=>({...v,woodRoofEnabled:true}))}>Open wood roof dimensional review</button>
          <WoodenStructureEditor values={values} onValuesChange={setValues}/>
        </>}
      </div>
      <section className="workspace-right-col" id="service-export-root" aria-label="Takeoff results">
          <div className="metrics-grid">
            {estimate.summary.map((metric) => <MetricCard key={metric.label} label={metric.label} value={metric.value} />)}
          </div>
          <MaterialTable items={estimate.materials} values={values} onValuesChange={setValues} validationIssues={estimate.validationIssues ?? []} orderNotes={estimate.orderNotes} />
          {estimate.orderNotes.length > 0 && (
            <article className="content-card order-notes-card">
              <div className="section-heading">
                <p className="eyebrow">Scope output</p>
                <h3>Assumptions & engineer notes</h3>
              </div>
              <ul className="order-notes-list">
                {estimate.orderNotes.map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}
              </ul>
            </article>
          )}
      </section>
      <footer className="takeoff-actions">
        <a href="#takeoff-settings" className="secondary-btn"><RoomIcon name="sliders"/>Settings</a>
        <a href="#service-export-root" className="primary-btn"><RoomIcon name="layers"/>Review materials</a>
      </footer>
    </div>
  );
}
