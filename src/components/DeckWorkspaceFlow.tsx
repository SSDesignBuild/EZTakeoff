import { DeckFastenerScheduleFields } from './DeckFastenerScheduleFields';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import { FieldRenderer } from './FieldRenderer';
import { SettingsGroup } from './SettingsGroup';
import { RoomIcon, RoomSettingsCarousel, RoomSettingsGroup, type RoomIconName } from './RoomConfiguration';
import { DeckTakeoffPreview } from './TakeoffPreview';
import { TakeoffServiceTabs } from './TakeoffServiceTabs';
import { DeckDesigner } from './DeckDesigner';
import { DeckSkirtingEditor } from './DeckSkirtingEditor';
import { DeckRailingElevation } from './DeckRailingElevation';
import { DeckGateEditor } from './DeckGateEditor';
import { LayoutPreview } from './LayoutPreview';
import { MaterialTable } from './MaterialTable';
import { MetricCard } from './MetricCard';
import { SiteConcretePlanSheet } from './SiteConcretePlanSheet';
import type { ServiceField } from '../data/services';
import type { EstimateResult } from '../lib/types';
import type { ConsultationProject } from '../lib/consultationProject';

type Values = Record<string, string | number | boolean>;
type ChangeValues = Dispatch<SetStateAction<Values>>;
type StepId = 'structure' | 'layout' | 'finishes' | 'stairs-railing' | 'review';
interface Props {
  values: Values;
  onValuesChange: ChangeValues;
  estimate: EstimateResult;
  visibleFields: ServiceField[];
  initialStep?:StepId;
  project?: ConsultationProject;
  studioContext?:{title:string;revision:number;returnHref:string;coverFamily:string};
}

const steps: { id: StepId; label: string; title: string; subtitle: string; icon: RoomIconName }[] = [
  { id: 'structure', label: 'Structure', title: 'Structure & site', subtitle: 'Joists, beams, posts, footings & attachment', icon: 'layers' },
  { id: 'layout', label: 'Drawing', title: 'Draw & position', subtitle: 'Footprint, beam and post placement', icon: 'layout' },
  { id: 'finishes', label: 'Finishes', title: 'Deck boards & trim', subtitle: 'Decking, borders, fascia & skirting', icon: 'palette' },
  { id: 'stairs-railing', label: 'Stairs & railing', title: 'Stairs & railing', subtitle: 'Stairs, rail system, drink rail & hardware', icon: 'rail' },
  { id: 'review', label: 'Takeoff', title: 'Plans & materials', subtitle: 'Client information, drawings & order', icon: 'panel' },
];

const sections: Record<Exclude<StepId, 'layout' | 'review'>, { title: string; summary: string; icon: RoomIconName; note: string; keys: string[] }[]> = {
  structure: [
    { title: 'Framing members', summary: 'Joists · posts · beams', icon: 'layers', note: 'Verify automatic sizes before ordering.',
      keys: ['joistSizeChoice', 'postSizeChoice', 'beamSizeChoice', 'framingWoodGrade', 'beamCantilever'] },
    { title: 'Footings & fasteners', summary: 'Pier dimensions · connectors', icon: 'link', note: 'Concrete quantities follow the chosen pier width and depth. Use approved connector nails or rated screws.',
      keys: ['footingDiameterIn', 'footingDepthIn', 'connectorFastenerChoice', 'frameFastenerChoice'] },
    { title: 'Site, attachment & elevation', summary: 'House connection · deck tiers', icon: 'measure', note: 'A masonry or brick wall requires independent gravity support. Choose how the joists run before drawing.',
      keys: ['attachment', 'boardRun', 'deckHeight', 'multiTierEnabled', 'lowerDeckHeight', 'lowerDeckWidth', 'lowerDeckProjection', 'lowerUseCustomSettings'] },
  ],
  finishes: [
    { title: 'Decking selection', summary: 'Board profile · surface finish', icon: 'palette', note: 'Choose stock family, profile and surface before laying out decorative boards.',
      keys: ['deckingSurface', 'deckingType', 'deckingMaterial', 'deckBoardFaceIn', 'deckBoardThicknessIn', 'lowerDeckingType'] },
    { title: 'Border and breaker boards', summary: 'Picture frame · divider courses', icon: 'layout', note: 'Picture framing can include the house edge. Composite and PVC use 16 or 20 ft stock.',
      keys: ['pictureFrameCount', 'pictureFrameHouseSide', 'pictureFrameMaterial', 'pictureFrameMaterial2', 'pictureFrameMaterial3', 'borderSameBoard', 'lowerPictureFrameCount', 'lowerPictureFrameHouseSide', 'breakerBoardCount', 'breakerBoardMaterial', 'breakerBoardMaterial2', 'breakerBoardMaterial3'] },
    { title: 'Fascia, trim & skirting', summary: 'Trim stock · under-deck finish', icon: 'panel', note: 'Configure skirting side elevations below.',
      keys: ['fasciaMaterial', 'fasciaThicknessIn', 'trimFastenerChoice',
        'skirtingEnabled', 'skirtingStairsEnabled', 'skirtingMaterial', 'skirtingColor', 'skirtingOrientation', 'skirtingFaceIn', 'skirtingGapIn', 'skirtingKerfIn', 'skirtingTrimIn', 'skirtingGradeConfirmed',
        'lowerSkirtingEnabled', 'lowerSkirtingStairsEnabled', 'lowerSkirtingMaterial', 'lowerSkirtingColor', 'lowerSkirtingOrientation', 'lowerSkirtingFaceIn', 'lowerSkirtingGapIn', 'lowerSkirtingGradeConfirmed'] },
  ],
  'stairs-railing': [
    { title: 'Stair geometry and railing', summary: 'Stair dimensions · tread and riser', icon: 'measure', note: 'Place stairs in the Drawing step, then set widths, rises and left or right railing.',
      keys: ['stairCount', 'stairWidth', 'stairRise', 'stairTreadStyle', 'stairTreadThicknessIn', 'stairRiserStyle', 'stairFasciaStyle', 'stairFasciaMaterial', 'stairRailingLeft', 'stairRailingRight', 'lowerStairRailingLeft', 'lowerStairRailingRight'] },
    { title: 'Railing system', summary: 'Posts · finish · infill', icon: 'rail', note: 'Choose standard or TimberTech and configure compatible profiles, infill and posts.',
      keys: ['railingType', 'lowerRailingType', 'spindleType', 'railingSystem', 'railingMaxPanelFt', 'railingTopProfile', 'railingColor', 'railingInfill', 'railingHeightIn', 'railingPostSize', 'railingPostTermination', 'railingPostCap'] },
    { title: 'Drink rail and railing lumber', summary: 'Rail profiles · lumber grade', icon: 'layers', note: 'Pressure-treated wood drink rails can use 5/4×6, 2×6, 2×8, 2×10 or 2×12 stock.',
      keys: ['drinkRail', 'woodDrinkRailSize', 'drinkRailMaterial', 'railingWoodGrade',
        'graspableHandrailEnabled', 'graspableHandrailSide', 'graspableHandrailColor'] },
  ],
};

const knownKeys = new Set(Object.values(sections).flatMap((sectionsForStep) => sectionsForStep.flatMap((section) => section.keys)));
export function DeckWorkspaceFlow({ values, onValuesChange, estimate, visibleFields,initialStep,studioContext,project }: Props) {
  const [step, setStep] = useState<StepId>(initialStep??'structure');
  const stepsRef = useRef<HTMLElement>(null);
  const stepIndex = steps.findIndex((item) => item.id === step);
  const active = steps[stepIndex];
  const available = new Map(visibleFields.map((field) => [field.key, field]));
  useEffect(() => {
    const nav = stepsRef.current;
    const selected = nav?.querySelector('button[aria-current="step"]');
    if (nav && selected && nav.scrollWidth > nav.clientWidth) {
      const tab = selected.getBoundingClientRect();
      const track = nav.getBoundingClientRect();
      nav.scrollLeft += tab.left + tab.width / 2 - track.left - track.width / 2;
    }
  }, [step]);
  const select = (id: StepId) => { setStep(id); window.scrollTo({ top: 0 }); };
  const update = (key: string, value: string | number | boolean) => onValuesChange((current) => ({
    ...current,
    [key]: value,
    ...(key === 'railingPostTermination'
      ? { railingPostCap: value === 'flush-top' || value === 'flush-drink'
          ? 'none' : current.railingPostCap === 'none' ? 'standard' : current.railingPostCap }
      : {}),
  }));
  const renderInputs = (keys: string[]) => keys.map((key) => available.get(key))
    .filter((field): field is ServiceField => Boolean(field))
    .map((field) => <FieldRenderer key={field.key} field={field} value={values[field.key]} onChange={update}/>);
  const otherFields = visibleFields.filter((field) => !knownKeys.has(field.key));
  const hasSkirting = values.skirtingEnabled === true || String(values.skirtingEnabled) === 'true'
    || values.lowerSkirtingEnabled === true || String(values.lowerSkirtingEnabled) === 'true';

  return <div className="page-stack deck-workflow-shell takeoff-workspace">
    {step !== 'review' && <DeckTakeoffPreview project={project} values={values} onOpenDrawing={() => select('layout')}/>}
    <TakeoffServiceTabs/>
    <nav className="deck-workflow-steps" ref={stepsRef} aria-label="Deck takeoff workflow">
      {steps.map(item => <button key={item.id} type="button"
        aria-current={step === item.id ? 'step' : undefined}
        className={'deck-workflow-step' + (step === item.id ? ' is-active' : '')}
        onClick={() => select(item.id)}>
        {item.label}
      </button>)}
    </nav>

    <section className="deck-workflow-panel" aria-labelledby="deck-current-step">
      <div className="deck-workflow-panel-heading">
        <div className="takeoff-heading">
          <RoomIcon name={active.icon}/>
          <div>
          <h3 id="deck-current-step">{active.title}</h3>
          <p className="muted">{active.subtitle}</p>
          </div>
        </div>
      </div>
      <div className="takeoff-project-summary">
        <span className="takeoff-measurements">
          <RoomIcon name="measure"/>
          {estimate.summary.find(metric => metric.label === 'Deck area')?.value ?? 'Draw a footprint'}
        </span>
        {studioContext && <span className="takeoff-copy-context">{studioContext.title} · Edit copy · Rev {studioContext.revision}</span>}
        {studioContext && <Link className="secondary-btn small-btn" to={studioContext.returnHref}>Return to Studio</Link>}
        {step !== 'review' && <button type="button" className="secondary-btn small-btn" onClick={() => select('review')}>Review takeoff</button>}
      </div>
      {step === 'layout' && <div className="deck-workflow-canvas-stage">
        <DeckDesigner values={values} onValuesChange={onValuesChange}/>
      </div>}

      {(step === 'structure' || step === 'finishes' || step === 'stairs-railing') &&
        <RoomSettingsCarousel label="Deck settings">
          {sections[step].filter(section => section.keys.some(key => available.has(key))).map(section =>
            <RoomSettingsGroup key={section.title} title={section.title} icon={section.icon} summary={section.summary}>
              {renderInputs(section.keys)}
              {section.note && <p className="takeoff-card-help">{section.note}</p>}
            </RoomSettingsGroup>
          )}
        </RoomSettingsCarousel>}
      {step === 'structure' && <DeckFastenerScheduleFields values={values} onChange={(key,value)=>onValuesChange(current=>({...current,[key]:value}))}/>}
      {step === 'finishes' && hasSkirting && <DeckSkirtingEditor values={values} onValuesChange={onValuesChange}/>}
      {step === 'stairs-railing' && <>
        <DeckRailingElevation values={values} project={project}/>
        <DeckGateEditor values={values} onValuesChange={onValuesChange}/>
      </>}

      {step === 'review' && <div className="deck-workflow-review" id="service-export-root">
        {studioContext&&studioContext.coverFamily!=='none'&&<p className="muted">
          Open {studioContext.coverFamily} cover and enclosure settings in Studio. This takeoff copy includes deck, stair, railing and concrete sheets.
        </p>}
        <MaterialTable items={estimate.materials} values={values} onValuesChange={onValuesChange} validationIssues={estimate.validationIssues ?? []} orderNotes={estimate.orderNotes} project={project}/>
        <div className="deck-workflow-metrics metrics-grid">{estimate.summary.map((metric) => <MetricCard key={metric.label} label={metric.label} value={metric.value}/>)}</div>
        {otherFields.length > 0 && <SettingsGroup title="Additional project settings" icon="sliders" wide advanced>
          <div className="deck-workflow-form-grid">{renderInputs(otherFields.map(field => field.key))}</div>
        </SettingsGroup>}
        <details className="content-card"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Interactive framing editor</summary>
          <p className="muted">Use this editing view to adjust the layout. Export scaled installation sheets from Installer CAD drawings above.</p>
          <LayoutPreview serviceSlug="decks" values={values} onValuesChange={onValuesChange} project={project}/>
        </details>
        <SiteConcretePlanSheet values={values}/>
        <div className="deck-workflow-export-elevations">
          {hasSkirting && <DeckSkirtingEditor values={values} onValuesChange={onValuesChange}/>}
          <DeckRailingElevation values={values} project={project}/>
        </div>
        {!!estimate.orderNotes.length && <article className="content-card order-notes-card">
          <div className="section-heading"><p className="eyebrow">Scope output</p><h3>Assumptions and engineer notes</h3></div>
          <ul className="order-notes-list">{estimate.orderNotes.map((note, index) => <li key={index}>{note}</li>)}</ul>
        </article>}
      </div>}
    </section>

    <footer className="takeoff-actions">
      <button type="button" className="secondary-btn" disabled={stepIndex === 0} onClick={() => select(steps[stepIndex - 1].id)}>Previous</button>
      {stepIndex < steps.length - 1
        ? <button type="button" className="primary-btn" onClick={() => select(steps[stepIndex + 1].id)}>Next: {steps[stepIndex + 1].label}</button>
        : <button type="button" className="primary-btn" onClick={() => select('structure')}>Back to structure</button>}
    </footer>
  </div>;
}
