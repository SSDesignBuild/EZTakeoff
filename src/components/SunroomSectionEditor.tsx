import { useState, type ReactNode } from 'react';
import { createSunroomSection, parseSunroomSections } from '../lib/sectioning';
import type { SunroomSectionConfig } from '../lib/types';
import { sunroomDoorWidthFeet,sunroomHasTransom } from '../lib/sunroomSectionGeometry';
import { RoomActions, RoomHeader, RoomMeasuredSummary, RoomSectionPicker, RoomSettingsCarousel, RoomSettingsGroup } from './RoomConfiguration';
import { SERVICES } from '../data/services';
import { FieldRenderer } from './FieldRenderer';

type Values = Record<string, string | number | boolean>;
interface Props {
  values: Values;
  onValuesChange: (updater: (current: Values) => Values) => void;
  onePhysicalOpening?: boolean;
  transomEndLabels?: readonly [string, string];
  transformSectionPatch?: (section: SunroomSectionConfig, patch: Partial<SunroomSectionConfig>) => SunroomSectionConfig;
  projectGroups?: ReactNode;
  settingsCards?: ReactNode;
  supplementalGroups?: ReactNode;
  actions?: ReactNode;
  fixedAttachments?: boolean;
  onSectionSelect?: (index: number) => void;
}

const attachOptions: { label: string; value: SunroomSectionConfig['bottomAttach'] }[] = [
  { label: 'Wood - 1 1/8 in wood screws', value: 'wood' },
  { label: 'Metal - 3/4 in tek screws', value: 'metal' },
  { label: 'Concrete - 1 1/2 in Tapcon screws', value: 'concrete' },
];

const sunroomFields = SERVICES.find(item => item.slug === 'sunrooms')?.fields ?? [];
export function SunroomProjectSettings({ values, onChange }: {
  values: Values;
  onChange: (key: string, value: string | number | boolean) => void;
}) {
  const fields = (keys: string[]) => sunroomFields.filter(field => keys.includes(field.key))
    .map(field => <FieldRenderer key={field.key} field={field} value={values[field.key]} onChange={onChange} />);
  const system = sunroomFields.find(field => field.key === 'roomSystem');
  const systemName = system?.options?.find(option => option.value === values.roomSystem)?.label;
  return <>
    <RoomSettingsGroup title="System" summary={systemName}>
      {fields(['roomSystem'])}
    </RoomSettingsGroup>
    <RoomSettingsGroup title="Colors" summary={[values.framingColor,values.panelColor,values.windowColor]
      .filter(Boolean).map(value=>String(value).replace(/^./,letter=>letter.toUpperCase())).join(' · ')}>
      {fields(['framingColor', 'panelColor', 'windowColor'])}
    </RoomSettingsGroup>
  </>;
}

export function SunroomSectionEditor({
  values, onValuesChange, onePhysicalOpening = false, transomEndLabels = ['Left end', 'Right end'],
  transformSectionPatch, projectGroups, settingsCards, supplementalGroups, actions, fixedAttachments, onSectionSelect,
}: Props) {
  const [preferredIndex, setPreferredIndex] = useState(0);
  const setSelected = (index: number) => { setPreferredIndex(index); onSectionSelect?.(index); };
  const sections = parseSunroomSections(values.sunroomSections, onePhysicalOpening ? 1 : 3);
  const selected = Math.min(preferredIndex, sections.length - 1);
  const section = sections[selected];
  const hasKick=section.kickSection!=='none'&&Number(section.kickHeight)>0;
  const hasTransom=sunroomHasTransom(section);
  const uprightModeDisplay=section.uprightMode==='all'
    ?hasKick&&hasTransom?'all':hasKick?'main-kick':hasTransom?'main-transom':'main-only'
    :section.uprightMode==='main-kick'&&!hasKick||section.uprightMode==='main-transom'&&!hasTransom
      ?'main-only':section.uprightMode;
  const maxDoorOffset = Math.max(0, (section.width - sunroomDoorWidthFeet(section)) * 12);
  const updateSections = (next: SunroomSectionConfig[]) => {
    onValuesChange(current => ({
      ...current, sunroomSections: JSON.stringify(next.map((item, index) => ({ ...item, label: `Section ${index + 1}` }))),
    }));
  };
  const updateSection = (patch: Partial<SunroomSectionConfig>) => {
    const next = transformSectionPatch ? transformSectionPatch(section, patch) : { ...section, ...patch };
    updateSections(sections.map((item, index) => index === selected ? next : item));
  };
  const addSection = (source?: SunroomSectionConfig) => {
    const { id: _id, label: _label, ...copyable } = source ?? sections[0];
    updateSections([...sections, createSunroomSection(sections.length, copyable)]);
    setSelected(sections.length);
  };
  const applyStyle = () => {
    const { uprightMode, electricChase, mainSection, kickSection, transomType } = section;
    updateSections(sections.map(item => ({ ...item, uprightMode, electricChase, mainSection, kickSection, transomType })));
  };
  const removeSection = () => {
    if (sections.length < 2) return;
    updateSections(sections.filter((_, index) => index !== selected));
    setSelected(Math.max(0, selected - 1));
  };

  const summary = `${Number(section.width.toFixed(2))} × ${Number(section.height.toFixed(2))} ft · ${section.uprights} ${section.uprights===1?'upright':'uprights'} · ${uprightModeDisplay==='all'?'Main + kick + transom':uprightModeDisplay.replace(/-/g,' + ')}`;
  const selector=<RoomSectionPicker label="Select sunroom section" selected={selected} onSelect={setSelected}
    sections={sections.map((item, index) => ({ id: index, label: item.label }))} />;
  const dimensions=<>
    <label className="form-field"><span>{onePhysicalOpening?'Clear width between posts (ft)':'Width (ft)'}</span><input type="number" step="0.1" value={section.width} onChange={e=>updateSection({width:Number(e.target.value)})}/></label>
    <label className="form-field"><span>{onePhysicalOpening?'Height at high roof end (ft)':'Height (ft)'}</span><input type="number" step="0.1" value={section.height} onChange={e=>updateSection({height:Number(e.target.value)})}/></label>
  </>;
  return (
    <section className={'room-config room-config--reference'+(onePhysicalOpening?'':' content-card')}>
      {onePhysicalOpening ? sections.length>1&&<div className="room-config-toolbar">{selector}<RoomMeasuredSummary>{summary}</RoomMeasuredSummary></div>
        : <RoomHeader title="Sunrooms" subtitle="Configure wall layouts and openings" icon="enclosure" selector={selector}
          summary={summary} addLabel="Add section" onAdd={()=>addSection()}/>}
      <RoomSettingsCarousel label="Sunroom settings">
        {projectGroups}
        <RoomSettingsGroup title="Layout" slot="layout" summary={section.uprights + (section.uprights===1?' upright · ':' uprights · ') + section.mainSection.replace(/-/g, ' ')}>
          {!onePhysicalOpening&&dimensions}
          <label className="form-field"><span>Uprights</span><input type="number" step="1" min="0" value={section.uprights} onChange={(e)=>updateSection({uprights:Number(e.target.value)})} /></label>
          {(hasKick||hasTransom)&&<label className="form-field"><span>Upright coverage</span><select value={uprightModeDisplay} onChange={(e)=>updateSection({uprightMode:e.target.value as SunroomSectionConfig['uprightMode']})}><option value="main-only">Main only</option>{hasKick&&<option value="main-kick">Main + kick</option>}{hasTransom&&<option value="main-transom">Main + transom</option>}{hasKick&&hasTransom&&<option value="all">Main + kick + transom</option>}</select></label>}
          <label className="form-field"><span>Main section</span><select value={section.mainSection} onChange={(e)=>updateSection({mainSection:e.target.value as SunroomSectionConfig['mainSection']})}><option value="horizontal-sliders">Horizontal sliders (standard)</option><option value="double-horizontal-sliders">Double horizontal sliders · 4 panels</option><option value="vertical-sliders">Vertical sliders</option><option value="casement">Casement windows</option><option value="picture-window">Picture window · fixed</option><option value="panel">Solid panel</option></select></label>
          <label className="form-field"><span>Transom</span><select value={section.transomType} onChange={(e)=>updateSection({transomType:e.target.value as SunroomSectionConfig['transomType']})}><option value="auto">Auto based on existing layout</option><option value="none">None</option><option value="panel">Panel</option><option value="picture-window">Picture window · fixed</option><option value="horizontal-sliders">Horizontal slider</option><option value="double-horizontal-sliders">Double horizontal slider</option><option value="vertical-sliders">Vertical slider</option><option value="casement">Casement</option></select></label>
          {hasTransom&&<div className="room-transom-pair">
            <label className="form-field"><span>{onePhysicalOpening?transomEndLabels[0].replace(' end','')+' rise (ft)':'Left transom height (ft)'}</span><input type="number" aria-label={onePhysicalOpening?transomEndLabels[0]+' transom rise (ft)':undefined} step="0.01" min="0" value={Math.round(section.leftTransomHeight*100)/100} onChange={(e)=>updateSection({leftTransomHeight:Number(e.target.value)})} /></label>
            <label className="form-field"><span>{onePhysicalOpening?transomEndLabels[1].replace(' end','')+' rise (ft)':'Right transom height (ft)'}</span><input type="number" aria-label={onePhysicalOpening?transomEndLabels[1]+' transom rise (ft)':undefined} step="0.01" min="0" value={Math.round(section.rightTransomHeight*100)/100} onChange={(e)=>updateSection({rightTransomHeight:Number(e.target.value)})} /></label>
          </div>}
        </RoomSettingsGroup>
        <RoomSettingsGroup title="Kick panel" slot="kick" summary={section.kickSection === 'none' ? 'None' : section.kickHeight + ' ft · ' + section.kickSection.replace(/-/g, ' ')}>
          <label className="form-field"><span>Kick section</span><select value={section.kickSection==='window'?'picture-window':section.kickSection==='panel'?'insulated':section.kickSection} onChange={(e)=>updateSection({kickSection:e.target.value as SunroomSectionConfig['kickSection']})}><option value="none">None</option><option value="insulated">Insulated panel</option><option value="picture-window">Picture window · fixed</option><option value="horizontal-sliders">Horizontal slider</option><option value="double-horizontal-sliders">Double horizontal slider</option><option value="vertical-sliders">Vertical slider</option><option value="casement">Casement</option></select></label>
          {section.kickSection!=='none'&&<label className="form-field"><span>Kick panel height (ft)</span><input type="number" step="0.1" min="0" value={section.kickHeight} onChange={(e)=>updateSection({kickHeight:Number(e.target.value)})} /></label>}
        </RoomSettingsGroup>
        <RoomSettingsGroup title="Door" slot="door" summary={section.doorType === 'none' ? 'None' : section.doorType === 'single' ? 'Prime full-view entry' : 'Sliding glass'}>
          <label className="form-field"><span>Door</span><select value={section.doorType} onChange={(e)=>updateSection({doorType:e.target.value as SunroomSectionConfig['doorType']})}><option value="none">None</option><option value="single">Elite Prime Full View entry · outswing</option><option value="slider">Legacy sliding glass door 6' x 6'8" · verify unit</option></select></label>
    {section.doorType === 'single' && <>
          <label className="form-field"><span>Elite Prime Full View width</span>
        <select value={section.doorWidthIn??36}
          onChange={(e)=>updateSection({doorWidthIn:Number(e.target.value) as 32|36})}>
          <option value={36}>36″ × 80″ (standard)</option><option value={32}>32″ × 80″</option>
        </select></label>
          <label className="form-field"><span>Prime door hinge · viewed from outside (outswing)</span>
        <select value={section.doorHinge??'left'}
          onChange={(e)=>updateSection({doorHinge:e.target.value as 'left'|'right'})}>
          <option value="left">Left hinge</option><option value="right">Right hinge</option>
        </select></label>
    </>}
    {section.doorType !== 'none' && <><label className="form-field"><span>Door placement</span><select value={section.doorPlacement} onChange={(e)=>updateSection({doorPlacement:e.target.value as SunroomSectionConfig['doorPlacement']})}><option value="left">Left edge</option><option value="center">Center</option><option value="right">Right edge</option><option value="custom">Custom offset</option></select></label><label className="form-field"><span>Door left offset (in)</span><input type="number" min="0" max={maxDoorOffset} step="1" value={section.doorPlacement === 'custom' ? section.doorOffsetInches : section.doorPlacement === 'right' ? maxDoorOffset : section.doorPlacement === 'center' ? Math.round(maxDoorOffset / 2) : 0} onChange={(e)=>updateSection({doorPlacement:'custom',doorOffsetInches:Math.max(0, Math.min(maxDoorOffset, Number(e.target.value) || 0))})} /></label><label className="form-field"><span>Above-door section</span><select value={section.doorAboveSection} onChange={(e)=>updateSection({doorAboveSection:e.target.value as SunroomSectionConfig['doorAboveSection']})}><option value="window">Window</option><option value="panel">Panel</option><option value="none">Open / no fill</option></select></label></>}
        </RoomSettingsGroup>
        <RoomSettingsGroup title="Attachments" wide summary={[section.bottomAttach, section.topAttach, section.leftAttach, section.rightAttach].join(' · ')}>
          <label className="form-field"><span>Bottom attaches to</span><select disabled={fixedAttachments} value={section.bottomAttach} onChange={(e)=>updateSection({bottomAttach:e.target.value as SunroomSectionConfig['bottomAttach']})}>{section.bottomAttach === 'unverified' && <option value="unverified">Unverified surface</option>}{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="form-field"><span>Top attaches to</span><select disabled={fixedAttachments} value={section.topAttach} onChange={(e)=>updateSection({topAttach:e.target.value as SunroomSectionConfig['topAttach']})}>{section.topAttach === 'unverified' && <option value="unverified">Unverified surface</option>}{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="form-field"><span>Left side attaches to</span><select disabled={fixedAttachments} value={section.leftAttach} onChange={(e)=>updateSection({leftAttach:e.target.value as SunroomSectionConfig['leftAttach']})}>{section.leftAttach === 'unverified' && <option value="unverified">Unverified surface</option>}{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="form-field"><span>Right side attaches to</span><select disabled={fixedAttachments} value={section.rightAttach} onChange={(e)=>updateSection({rightAttach:e.target.value as SunroomSectionConfig['rightAttach']})}>{section.rightAttach === 'unverified' && <option value="unverified">Unverified surface</option>}{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        </RoomSettingsGroup>
        <RoomSettingsGroup title="Advanced" summary={section.electricChase ? 'Electric chase on' : 'Electric chase off'} advanced>
          {onePhysicalOpening&&<details className="room-measured-dimensions"><summary>Measured dimensions</summary>
            <div className="room-dimension-fields">{dimensions}</div>
          </details>}
          <label className="form-field"><span>Electric chase</span><select value={section.electricChase ? 'yes' : 'no'} onChange={(e)=>updateSection({electricChase:e.target.value === 'yes'})}><option value="no">No</option><option value="yes">Yes</option></select></label>
          {supplementalGroups}
        </RoomSettingsGroup>
        {settingsCards}
      </RoomSettingsCarousel>
      {onePhysicalOpening ? actions : <>
        <RoomActions onDuplicate={()=>addSection(section)} onApply={sections.length>=2?applyStyle:undefined}/>
        {sections.length>=2&&<button type="button" className="ghost-btn room-remove-action" onClick={removeSection}>Remove section</button>}
      </>}
    </section>
  );
}
