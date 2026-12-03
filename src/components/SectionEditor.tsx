import { useState } from 'react';
import { RoomSectionPicker, RoomSettingsGroup } from './RoomConfiguration';
import { createGableSection, createSection, parseGableSections, parseSections } from '../lib/sectioning';
import { GableSectionConfig, SectionConfig } from '../lib/types';


function splitFeetInches(value: number) {
  const totalInches = Math.max(0, Math.round(Number(value || 0) * 12));
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

function combineFeetInches(feet: number, inches: number) {
  return Math.max(0, feet + (inches / 12));
}

interface SectionEditorProps {
  renaissance?: boolean;
  values: Record<string, string | number | boolean>;
  onValuesChange: (updater: (current: Record<string, string | number | boolean>) => Record<string, string | number | boolean>) => void;
}

export function SectionEditor({ renaissance = false, values, onValuesChange }: SectionEditorProps) {
  const [preferredIndex, setSelected] = useState(0);
  const sections = parseSections(values.sections, 3);
  const selected = Math.min(preferredIndex, sections.length - 1);
  const section = sections[selected];
  const gableSections = parseGableSections(values.gableSections, 0);

  const updateSections = (next: SectionConfig[]) => {
    onValuesChange((current) => ({ ...current, sections: JSON.stringify(next.map((section, index) => ({ ...section, label: `Section ${index + 1}` }))) }));
  };
  const updateGables = (next: GableSectionConfig[]) => {
    onValuesChange((current) => ({ ...current, gableSections: JSON.stringify(next.map((gable, index) => ({ ...gable, label: `Gable ${index + 1}` }))) }));
  };

  const updateSection = (patch: Partial<SectionConfig>) =>
    updateSections(sections.map((item, index) => index === selected ? { ...item, ...patch } : item));
  const updateGable = (id: string, patch: Partial<GableSectionConfig>) => updateGables(gableSections.map((gable) => gable.id === id ? { ...gable, ...patch } : gable));
  const addSection = (source?: SectionConfig) => {
    const { id: _id, label: _label, ...template } = source ?? sections[0] ?? createSection(0);
    updateSections([...sections, createSection(sections.length, template)]);
    setSelected(sections.length);
  };
  const applyStyle = () => {
    const { chairRail, chairRailCount, pickets, kickPanel, doorSwing } = section;
    updateSections(sections.map(item => ({ ...item, chairRail, chairRailCount, pickets, kickPanel, doorSwing })));
  };
  const addGable = () => {
    const { id: _id, label: _label, ...template } = gableSections[0] ?? createGableSection(0);
    updateGables([...gableSections, createGableSection(gableSections.length, template)]);
  };

  const removeSection = () => {
    if (sections.length < 2) return;
    updateSections(sections.filter((_, index) => index !== selected));
    setSelected(Math.max(0, selected - 1));
  };
  const removeGable = (id: string) => updateGables(gableSections.filter((gable) => gable.id !== id));

  return (
    <>
      <section className="content-card room-config">
        <div className="room-config-toolbar">
          <h3>{renaissance ? 'Renaissance wall sections' : 'Screen room wall sections'}</h3>
          <button type="button" className="secondary-btn" onClick={() => addSection()}>Add section</button>
        </div>
        <div className="room-config-toolbar">
          <RoomSectionPicker label="Select screen wall section" selected={selected} onSelect={setSelected}
            sections={sections.map((item, index) => ({ id: index, label: item.label }))} />
          <p className="room-config-summary">{section.width} × {section.height} ft · {section.uprights} uprights</p>
        </div>
        <div className="room-settings-grid room-settings-grid--screen">
          <RoomSettingsGroup title="Basics" summary={section.width + ' × ' + section.height + ' ft'}>
            <label className="form-field"><span>Width (ft)</span><input type="number" step="0.1" value={section.width} onChange={(event) => updateSection({ width: Number(event.target.value) })} /></label>
            <label className="form-field"><span>Height (ft)</span><input type="number" step="0.1" value={section.height} onChange={(event) => updateSection({ height: Number(event.target.value) })} /></label>
            <label className="form-field"><span>Uprights</span><input type="number" step="1" min="0" value={section.uprights} onChange={(event) => { const nextCount = Math.max(0, Number(event.target.value) || 0); const current = Array.isArray(section.uprightOffsets) ? section.uprightOffsets.slice(0, nextCount) : []; while (current.length < nextCount) current.push(Number((((current.length + 1) * section.width) / (nextCount + 1)).toFixed(2))); updateSection({ uprights: nextCount, uprightOffsets: current }); }} /></label>
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Door" summary={section.doorType === 'none' ? 'No door' : section.doorType === 'french' ? 'French pair' : 'Single door'}>
            <label className="form-field"><span>Door type</span><select value={section.doorType} onChange={(event) => updateSection({ doorType: event.target.value as SectionConfig['doorType'] })}><option value="none">No door</option><option value="single">Single door</option><option value="french">French doors</option></select></label>
            {section.doorType !== 'none' && <>
            <label className="form-field"><span>Door placement</span><select value={section.doorPlacement} onChange={(event) => updateSection({ doorPlacement: event.target.value as SectionConfig['doorPlacement'] })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="custom">Custom by inch</option></select></label>
            <label className="form-field"><span>Door offset from left (in)</span><input type="number" step="1" min="0" value={section.doorOffsetInches} onChange={(event) => updateSection({ doorOffsetInches: Number(event.target.value) })} /></label>
            <div className="form-field nested-field"><span>Door width</span><div className="inline-field-pair"><label><small>Feet</small><input type="number" min="0" step="1" value={splitFeetInches(section.doorWidth).feet} onChange={(event) => updateSection({ doorWidth: combineFeetInches(Number(event.target.value) || 0, splitFeetInches(section.doorWidth).inches) })} /></label><label><small>Inches</small><input type="number" min="0" max="11" step="1" value={splitFeetInches(section.doorWidth).inches} onChange={(event) => updateSection({ doorWidth: combineFeetInches(splitFeetInches(section.doorWidth).feet, Math.max(0, Math.min(11, Number(event.target.value) || 0))) })} /></label></div></div>
            <div className="form-field nested-field"><span>Door height</span><div className="inline-field-pair"><label><small>Feet</small><input type="number" min="0" step="1" value={splitFeetInches(section.doorHeight).feet} onChange={(event) => updateSection({ doorHeight: combineFeetInches(Number(event.target.value) || 0, splitFeetInches(section.doorHeight).inches) })} /></label><label><small>Inches</small><input type="number" min="0" max="11" step="1" value={splitFeetInches(section.doorHeight).inches} onChange={(event) => updateSection({ doorHeight: combineFeetInches(splitFeetInches(section.doorHeight).feet, Math.max(0, Math.min(11, Number(event.target.value) || 0))) })} /></label></div></div>
            <label className="form-field"><span>Door swing</span><select value={section.doorSwing} onChange={(event) => updateSection({ doorSwing: event.target.value as SectionConfig['doorSwing'] })}><option value="outswing">Outswing</option><option value="inswing">Inswing</option></select></label>
            <label className="form-field"><span>Dog door</span><select value={section.dogDoor} onChange={(event) => updateSection({ dogDoor: event.target.value as SectionConfig['dogDoor'] })}><option value="none">None</option><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
            </>}
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Mounting" summary={section.floorMount + ' floor · ' + section.wallMount + ' wall'}>
            <label className="form-field"><span>Floor mount</span><select value={section.floorMount} onChange={(event) => updateSection({ floorMount: event.target.value as SectionConfig['floorMount'] })}><option value="concrete">Concrete</option><option value="wood">Wood</option><option value="metal">Metal</option></select></label>
            <label className="form-field"><span>Column / wall mount</span><select value={section.wallMount} onChange={(event) => updateSection({ wallMount: event.target.value as SectionConfig['wallMount'] })}><option value="wood">Wood</option><option value="concrete">Masonry</option><option value="metal">Metal</option></select></label>
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Kick panel" summary={section.kickPanel === 'none' ? 'None' : section.kickPanelHeight + ' ft · ' + section.kickPanel.replace(/-/g, ' ')}>
            <label className="form-field"><span>Kick panel</span><select value={section.kickPanel} onChange={(event) => updateSection({ kickPanel: event.target.value as SectionConfig['kickPanel'] })}><option value="none">None</option>{!renaissance && <option value="trim-coil">Trim coil kick panel</option>}<option value="insulated">Insulated kick panel</option></select></label>
            <label className="form-field"><span>Kick panel height (ft)</span><input type="number" step="0.1" min="0" max={section.kickPanel === 'trim-coil' ? 2 : 4} value={section.kickPanelHeight} onChange={(event) => updateSection({ kickPanelHeight: Number(event.target.value) })} /></label>
          </RoomSettingsGroup>
          <RoomSettingsGroup title="Rail" summary={section.chairRail ? 'Chair rail' + (section.pickets ? ' and pickets' : '') : 'None'}>
            <div className="toggle-cluster">
            <label className="toggle-field"><input type="checkbox" checked={section.chairRail} onChange={(event) => updateSection({ chairRail: event.target.checked, chairRailCount: event.target.checked ? Math.max(1, section.chairRailCount || 1) : 0 })} /><div><span>Chair rail</span></div></label>
            <label className="toggle-field"><input type="checkbox" checked={section.pickets} onChange={(event) => updateSection({ pickets: event.target.checked, chairRail: event.target.checked ? true : section.chairRail, chairRailCount: event.target.checked ? Math.max(1, section.chairRailCount || 1) : section.chairRailCount })} /><div><span>Pickets with chair rail</span></div></label>
            </div>
            {section.chairRail && <div className="room-settings-fields"><label className="form-field"><span>Horizontal chair rails</span><input type="number" min="1" step="1" value={Math.max(1, section.chairRailCount || 1)} onChange={(event) => updateSection({ chairRail: true, chairRailCount: Math.max(1, Number(event.target.value) || 1) })} /></label><label className="form-field"><span>First chair rail height (ft)</span><input type="number" min="0.5" step="0.1" value={section.chairRailHeight} onChange={(event) => updateSection({ chairRailHeight: Number(event.target.value) })} /></label></div>}
          </RoomSettingsGroup>
          {section.uprights > 0 && <RoomSettingsGroup title="Advanced" summary="Upright placement" advanced>
            {Math.max(0, section.uprights) > 0 && <div className="room-settings-fields">{Array.from({ length: section.uprights }, (_, index) => (<label key={`upright-${index}`} className="form-field"><span>{`Upright ${index + 1} from left (ft)`}</span><input type="number" min="0" max={section.width} step="0.1" value={Array.isArray(section.uprightOffsets) && section.uprightOffsets[index] !== undefined ? section.uprightOffsets[index] : Number((((index + 1) * section.width) / (section.uprights + 1)).toFixed(2))} onChange={(event) => { const next = Array.isArray(section.uprightOffsets) ? section.uprightOffsets.slice() : []; next[index] = Math.max(0, Math.min(section.width, Number(event.target.value) || 0)); updateSection({ uprightOffsets: next }); }} /></label>))}</div>}
          </RoomSettingsGroup>}
        </div>
        <div className="room-config-actions">
          <div className="tag-row">
            <button type="button" className="ghost-btn" onClick={() => addSection(section)}>Duplicate</button>
            <button type="button" className="ghost-btn" disabled={sections.length < 2} onClick={applyStyle}>Apply style to all</button>
            <button type="button" className="ghost-btn" disabled={sections.length < 2} onClick={removeSection}>Remove section</button>
          </div>
          <small>Changes save on this device as you edit.</small>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading inline-heading">
          <div>
            <p className="eyebrow">Gable sections</p>
            <h3>{renaissance ? 'Renaissance gables' : 'Screen room gables'}</h3>
          </div>
          <div className="tag-row"><button type="button" className="secondary-btn" onClick={addGable}>Add gable</button></div>
        </div>
        {gableSections.length === 0 ? <p className="muted">No gable sections added.</p> : <div className="section-card-grid">{gableSections.map((gable) => (
          <div key={gable.id} className="section-card">
            <div className="inline-heading"><h4>{gable.label}</h4><button type="button" className="ghost-btn small-btn" onClick={() => removeGable(gable.id)}>Remove</button></div>
            <div className="form-grid section-input-grid">
              <label className="form-field"><span>Width (ft)</span><input type="number" step="0.1" value={gable.width} onChange={(event) => updateGable(gable.id, { width: Number(event.target.value) })} /></label>
              <label className="form-field"><span>Rise (ft)</span><input type="number" step="0.1" value={gable.height} onChange={(event) => updateGable(gable.id, { height: Number(event.target.value) })} /></label>
              <label className="form-field"><span>Style</span><select value={gable.style} onChange={(event) => updateGable(gable.id, { style: event.target.value as GableSectionConfig['style'] })}><option value="none">None</option><option value="king-post">King post</option><option value="tied-king-post">Tied king post</option><option value="braced-king-post">Braced king post</option><option value="queen-king-post">Queen and king post</option></select></label>
              <label className="form-field"><span>Uprights</span><input type="number" min="0" step="1" value={gable.uprights} onChange={(event) => updateGable(gable.id, { uprights: Number(event.target.value) })} /></label>
              <label className="form-field"><span>Mounting surface</span><select value={gable.mountingSurface} onChange={(event) => updateGable(gable.id, { mountingSurface: event.target.value as GableSectionConfig['mountingSurface'] })}><option value="wood">Wood</option><option value="concrete">Masonry</option><option value="metal">Metal</option></select></label>
              <label className="form-field"><span>Mounting to sides</span><select value={gable.sideMount} onChange={(event) => updateGable(gable.id, { sideMount: event.target.value as GableSectionConfig['sideMount'] })}><option value="wood">Wood</option><option value="concrete">Masonry</option><option value="metal">Metal</option></select></label>
            </div>
          </div>
        ))}</div>}
      </section>
    </>
  );
}
