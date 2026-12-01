import { createSunroomSection, parseSunroomSections } from '../lib/sectioning';
import { SunroomSectionConfig } from '../lib/types';
import { sunroomDoorWidthFeet } from '../lib/sunroomSectionGeometry';

interface Props {
  values: Record<string, string | number | boolean>;
  onValuesChange: (updater: (current: Record<string, string | number | boolean>) => Record<string, string | number | boolean>) => void;
  /** Admin retains multi-opening editing; Sales one section is one complete wall bay. */
  onePhysicalOpening?: boolean;
  transomEndLabels?: readonly [string,string];
  transformSectionPatch?: (section:SunroomSectionConfig,patch:Partial<SunroomSectionConfig>)=>SunroomSectionConfig;
}

const attachOptions: { label: string; value: SunroomSectionConfig['bottomAttach'] }[] = [
  { label: 'Wood - 1 1/8 in wood screws', value: 'wood' },
  { label: 'Metal - 3/4 in tek screws', value: 'metal' },
  { label: 'Concrete - 1 1/2 in Tapcon screws', value: 'concrete' },
];

export function SunroomSectionEditor({ values, onValuesChange,onePhysicalOpening=false,
 transomEndLabels=['Left end','Right end'],transformSectionPatch }: Props) {
  const sections = parseSunroomSections(values.sunroomSections, 3);
  const updateSections = (next: SunroomSectionConfig[]) => {
    onValuesChange((current) => ({ ...current, sunroomSections: JSON.stringify(next.map((section, index) => ({ ...section, label: `Section ${index + 1}` }))) }));
  };
  const updateSection = (id: string, patch: Partial<SunroomSectionConfig>) => updateSections(sections.map((section) => section.id === id ? (transformSectionPatch?transformSectionPatch(section,patch):{ ...section, ...patch }) : section));
  const addSection = () => {
    const template = sections[0] ?? createSunroomSection(0);
    const { id: _id, label: _label, ...copyable } = template;
    updateSections([...sections, createSunroomSection(sections.length, copyable)]);
  };
  const removeSection = (id: string) => sections.length > 1 && updateSections(sections.filter((section) => section.id !== id));

  return <section className="content-card"><div className="section-heading inline-heading"><div><p className="eyebrow">Section editor</p><h3>{onePhysicalOpening?'One physical wall opening':'Sunroom wall sections'}</h3>
    {onePhysicalOpening&&<p className="consultation-visual-note">
      One section covers the entire opening between Renaissance posts. Add UP-RIGHTS
      to divide that section into window bays. For example, 11′6″ with 2 uprights
      is ONE section containing THREE windows; it does not need three sections.
      Height is the TALLER measured end. Set the separate left/right transom
      rises above the common level main-window head; a 9′ to 8′ roof creates
      a 1′–0′ triangular transom, not sloped main windows.
    </p>}
  </div><div className="tag-row"><span className="tag">24 ft stock logic: continuous opening, split by uprights</span>
  {!onePhysicalOpening&&<button type="button" className="secondary-btn" onClick={addSection}>Add section</button>}</div></div><div className="section-card-grid">{sections.map((section)=>{
    const doorWidth = sunroomDoorWidthFeet(section);
    const maxDoorOffset = Math.max(0, section.width * 12 - doorWidth * 12);
    return <div key={section.id} className="section-card"><div className="inline-heading"><h4>{onePhysicalOpening?'Complete opening '+(sections.length>1?'('+section.label+')':''):section.label}</h4>
    {!onePhysicalOpening&&<button type="button" className="ghost-btn small-btn" onClick={()=>removeSection(section.id)}>Remove</button>}</div><div className="form-grid section-input-grid">
    <label className="form-field"><span>{onePhysicalOpening?'Whole opening width between posts (ft)':'Width (ft)'}</span><input type="number" step="0.1" value={section.width} onChange={(e)=>updateSection(section.id,{width:Number(e.target.value)})} /></label>
    <label className="form-field"><span>{onePhysicalOpening?'Maximum opening height at high roof end (ft)':'Height (ft)'}</span><input type="number" step="0.1" value={section.height} onChange={(e)=>updateSection(section.id,{height:Number(e.target.value)})} /></label>
    <label className="form-field"><span>{onePhysicalOpening?'Internal uprights (create additional windows)':'Uprights'}</span><input type="number" step="1" min="0" value={section.uprights} onChange={(e)=>updateSection(section.id,{uprights:Number(e.target.value)})} /></label>
    <label className="form-field"><span>Upright coverage</span><select value={section.uprightMode} onChange={(e)=>updateSection(section.id,{uprightMode:e.target.value as SunroomSectionConfig['uprightMode']})}><option value="main-only">Main only</option><option value="main-kick">Main + kick</option><option value="main-transom">Main + transom</option><option value="all">Main + kick + transom</option></select></label>
    <label className="form-field"><span>Main section</span><select value={section.mainSection} onChange={(e)=>updateSection(section.id,{mainSection:e.target.value as SunroomSectionConfig['mainSection']})}><option value="horizontal-sliders">Horizontal sliders (standard)</option><option value="double-horizontal-sliders">Double horizontal sliders · 4 panels</option><option value="vertical-sliders">Vertical sliders</option><option value="casement">Casement windows</option><option value="picture-window">Picture window · fixed</option><option value="panel">Solid panel</option></select></label>
    <label className="form-field"><span>Kick section</span><select value={section.kickSection} onChange={(e)=>updateSection(section.id,{kickSection:e.target.value as SunroomSectionConfig['kickSection']})}><option value="none">None</option><option value="insulated">Insulated panel</option><option value="panel">Panel</option><option value="window">Picture window (legacy)</option><option value="picture-window">Picture window · fixed</option><option value="horizontal-sliders">Horizontal slider</option><option value="double-horizontal-sliders">Double horizontal slider</option><option value="vertical-sliders">Vertical slider</option><option value="casement">Casement</option></select></label>
    <label className="form-field"><span>Kick panel height (ft)</span><input type="number" step="0.1" min="0" value={section.kickHeight} onChange={(e)=>updateSection(section.id,{kickHeight:Number(e.target.value)})} /></label>
    <label className="form-field"><span>Transom</span><select value={section.transomType} onChange={(e)=>updateSection(section.id,{transomType:e.target.value as SunroomSectionConfig['transomType']})}><option value="auto">Auto based on existing layout</option><option value="none">None</option><option value="panel">Panel</option><option value="picture-window">Picture window · fixed</option><option value="horizontal-sliders">Horizontal slider</option><option value="double-horizontal-sliders">Double horizontal slider</option><option value="vertical-sliders">Vertical slider</option><option value="casement">Casement</option></select></label>
    <label className="form-field"><span>{onePhysicalOpening?transomEndLabels[0]+' transom rise (ft)':'Left transom height (ft)'}</span><input type="number" step="0.01" min="0" value={section.leftTransomHeight} onChange={(e)=>updateSection(section.id,{leftTransomHeight:Number(e.target.value)})} /></label>
    <label className="form-field"><span>{onePhysicalOpening?transomEndLabels[1]+' transom rise (ft)':'Right transom height (ft)'}</span><input type="number" step="0.01" min="0" value={section.rightTransomHeight} onChange={(e)=>updateSection(section.id,{rightTransomHeight:Number(e.target.value)})} /></label>
    <label className="form-field"><span>Electric chase</span><select value={section.electricChase ? 'yes' : 'no'} onChange={(e)=>updateSection(section.id,{electricChase:e.target.value === 'yes'})}><option value="no">No</option><option value="yes">Yes</option></select></label>
    <label className="form-field"><span>Door</span><select value={section.doorType} onChange={(e)=>updateSection(section.id,{doorType:e.target.value as SunroomSectionConfig['doorType']})}><option value="none">None</option><option value="single">Elite Prime Full View entry · outswing</option><option value="slider">Legacy sliding glass door 6' x 6'8" · verify unit</option></select></label>
    {section.doorType === 'single' && <>
      <label className="form-field"><span>Elite Prime Full View width</span>
        <select value={section.doorWidthIn??36}
          onChange={(e)=>updateSection(section.id,{doorWidthIn:Number(e.target.value) as 32|36})}>
          <option value={36}>36″ × 80″ (standard)</option><option value={32}>32″ × 80″</option>
        </select></label>
      <label className="form-field"><span>Prime door hinge · viewed from outside (outswing)</span>
        <select value={section.doorHinge??'left'}
          onChange={(e)=>updateSection(section.id,{doorHinge:e.target.value as 'left'|'right'})}>
          <option value="left">Left hinge</option><option value="right">Right hinge</option>
        </select></label>
    </>}
    {section.doorType !== 'none' && <><label className="form-field"><span>Door placement</span><select value={section.doorPlacement} onChange={(e)=>updateSection(section.id,{doorPlacement:e.target.value as SunroomSectionConfig['doorPlacement']})}><option value="left">Left edge</option><option value="center">Center</option><option value="right">Right edge</option><option value="custom">Custom offset</option></select></label><label className="form-field"><span>Door left offset (in)</span><input type="number" min="0" max={maxDoorOffset} step="1" value={section.doorPlacement === 'custom' ? section.doorOffsetInches : section.doorPlacement === 'right' ? maxDoorOffset : section.doorPlacement === 'center' ? Math.round(maxDoorOffset / 2) : 0} onChange={(e)=>updateSection(section.id,{doorPlacement:'custom',doorOffsetInches:Math.max(0, Math.min(maxDoorOffset, Number(e.target.value) || 0))})} /></label><label className="form-field"><span>Above-door section</span><select value={section.doorAboveSection} onChange={(e)=>updateSection(section.id,{doorAboveSection:e.target.value as SunroomSectionConfig['doorAboveSection']})}><option value="window">Window</option><option value="panel">Panel</option><option value="none">Open / no fill</option></select></label></>}
    <label className="form-field"><span>Bottom attaches to</span><select value={section.bottomAttach} onChange={(e)=>updateSection(section.id,{bottomAttach:e.target.value as SunroomSectionConfig['bottomAttach']})}>{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <label className="form-field"><span>Top attaches to</span><select value={section.topAttach} onChange={(e)=>updateSection(section.id,{topAttach:e.target.value as SunroomSectionConfig['topAttach']})}>{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <label className="form-field"><span>Left side attaches to</span><select value={section.leftAttach} onChange={(e)=>updateSection(section.id,{leftAttach:e.target.value as SunroomSectionConfig['leftAttach']})}>{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <label className="form-field"><span>Right side attaches to</span><select value={section.rightAttach} onChange={(e)=>updateSection(section.id,{rightAttach:e.target.value as SunroomSectionConfig['rightAttach']})}>{attachOptions.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
  </div></div>})}</div></section>;
}
