import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './RoomConfiguration.css';
export { RoomSettingsCarousel } from './RoomSettingsCarousel';

export interface RoomSaveState { dirty: boolean; save: () => void }
export interface RoomAddTargets<Id extends string> {
  targets: readonly { id: Id; label: string }[];
  onAdd: (id: Id) => void;
}

const iconPaths = {
  enclosure: 'M2 20V10l10-6 10 5v11H2Zm0-10 10-1 10 0M7 10v10m5-16v16m5-11v11',
  layers: 'm12 3 10 5-10 5L2 8l10-5Zm10 9-10 5-10-5m20 4-10 5-10-5',
  sliders: 'M4 5h4m4 0h8M4 12h9m4 0h3M4 19h3m4 0h9M8 3h4v4H8zm5 7h4v4h-4zm-6 7h4v4H7z',
  palette: 'M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-3.7 1 1 0 0 1 .5-1.8H17A4 4 0 0 0 21 12a9 9 0 0 0-9-9ZM7 12h.01M9 8h.01M13 7h.01M17 9h.01',
  layout: 'M3 4h18v16H3zM9 4v16m0-9h12m-6 0v9',
  panel: 'M3 4h18v16H3zm0 9h18M9 4v9m6-9v9',
  door: 'M4 21h16M6 21V3h12v18m-4-9h.01',
  link: 'm10 14 4-4m-6 6-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m4 4a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-2 2',
  measure: 'm4 16 12-12 4 4L8 20l-4 1 1-5Zm8-8 4 4',
  basics: 'M5 5h14v14H5zM3 3h4v4H3zm14 0h4v4h-4zM3 17h4v4H3zm14 0h4v4h-4z',
  rail: 'M3 5h18M3 19h18M5 5v14m5-14v14m4-14v14m5-14v14',
  plus: 'M12 4v16M4 12h16',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  check: 'm4 12 5 5L20 6',
};
export type RoomIconName = keyof typeof iconPaths;

export function RoomIcon({ name }: { name: RoomIconName }) {
  return <svg className="room-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={iconPaths[name]}/>
  </svg>;
}

export function RoomHeader({ title, subtitle, icon, selector, summary, addLabel, onAdd, roomSwitch }: {
  title: string;
  subtitle?: string;
  icon: RoomIconName;
  selector: ReactNode;
  summary?: ReactNode;
  addLabel?: string;
  onAdd?: () => void;
  roomSwitch?: ReactNode;
}) {
  return <header className="room-workbench-header">
    <div className="room-heading"><RoomIcon name={icon}/><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
      {roomSwitch&&<div className="room-switch">{roomSwitch}</div>}</div>
    <div className="room-wall-picker">{selector}</div>
    {summary && <RoomMeasuredSummary>{summary}</RoomMeasuredSummary>}
    {addLabel && <button type="button" className="room-add-action secondary-btn" onClick={onAdd} disabled={!onAdd}>
      <RoomIcon name="plus"/><span>{addLabel}</span>
    </button>}
  </header>;
}

export function RoomMeasuredSummary({ children }: { children: ReactNode }) {
  return <p className="room-config-summary"><RoomIcon name="measure"/><span>{children}</span></p>;
}

export function RoomActions({ onDuplicate, onApply, save }: {
  onDuplicate?: () => void;
  onApply?: () => void;
  save?: RoomSaveState;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const saved = confirmed && !save?.dirty;
  return <div className="room-config-actions room-reference-actions">
    <button type="button" className="ghost-btn" onClick={onDuplicate} disabled={!onDuplicate}>
      <RoomIcon name="duplicate"/><span>Duplicate</span>
    </button>
    <button type="button" className="ghost-btn" onClick={onApply} disabled={!onApply} title="Apply this wall’s style to other measured walls">
      <RoomIcon name="layers"/><span>Apply to all</span>
    </button>
    {save ? <button type="button" className="primary-btn room-save-action" onClick={() => { save.save(); setConfirmed(true); }} disabled={saved}>
      <RoomIcon name="check"/><span aria-live="polite">{saved ? 'Changes saved' : 'Save changes'}</span>
    </button> : <small className="room-save-action" role="status">Changes save as you edit.</small>}
  </div>;
}

export function RoomTargetPicker<Id extends string>({ title, action, targets, onCancel, onChoose }: {
  title: string;
  action: string;
  targets: readonly { id: Id; label: string }[];
  onCancel: () => void;
  onChoose: (id: Id) => void;
}) {
  const id=useId();
  const [selected,setSelected]=useState<Id | ''>('');
  return <section className="room-target-picker" aria-labelledby={id}>
    <h4 id={id}>{title}</h4>
    <label>Destination wall<select value={selected} onChange={event=>setSelected(event.target.value as Id)}>
      <option value="" disabled>Choose a wall</option>
      {targets.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <div><button type="button" className="ghost-btn" onClick={onCancel}>Cancel</button>
      <button type="button" className="secondary-btn" disabled={!selected} onClick={()=>{if(selected)onChoose(selected);}}>{action}</button></div>
  </section>;
}

export function RoomSectionPicker<Id extends string | number>({ label, sections, selected, onSelect }: {
  label: string;
  sections: readonly { id: Id; label: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
}) {
  const picker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = picker.current;
    const item = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!strip || !item) return;
    function reveal() {
      const owner = strip!.getBoundingClientRect();
      const button = item!.getBoundingClientRect();
      strip!.scrollLeft += Math.min(0, button.left - owner.left) + Math.max(0, button.right - owner.right);
    }
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(strip);
    return () => resize.disconnect();
  }, [selected, sections.length]);
  if (sections.length < 2) return null;
  return (
    <div className="room-section-picker" ref={picker} role="group" aria-label={label}>
      {sections.map(section => (
        <button key={section.id} type="button" data-room-section={section.id} aria-pressed={section.id === selected}
          onClick={() => onSelect(section.id)}>{section.label}</button>
      ))}
    </div>
  );
}

export function roomWallSections<Id extends string>(runs: readonly { id: Id }[], label: (id: Id) => string) {
  const directions = ['left', 'front', 'right', 'rear'];
  const order = (name: string) => {
    const index = directions.indexOf(name.toLowerCase().split(' ')[0]);
    return index < 0 ? directions.length : index;
  };
  return runs.map(run => ({ id: run.id, label: label(run.id).replace(/ wall(?= ·|$)/, '') }))
    .sort((a, b) => order(a.label) - order(b.label) || a.label.localeCompare(b.label, undefined, { numeric: true }));
}

const groupIcons: Record<string, RoomIconName> = {
  system: 'sliders', colors: 'palette', structure: 'layers', layout: 'layout',
  'kick panel': 'panel', door: 'door', attachments: 'link', mounting: 'layers',
  basics: 'basics', rail: 'rail', railing: 'rail', advanced: 'sliders',
};

export function RoomSettingsGroup({ title, summary, children, wide = false, advanced = false, icon, slot }: {
  title: string;
  summary?: string;
  children: ReactNode;
  wide?: boolean;
  advanced?: boolean;
  icon?: RoomIconName;
  slot?: string;
}) {
  return (
    <section className={'room-settings-group' + (wide ? ' room-settings-group--wide' : '') + (advanced ? ' room-settings-group--advanced' : '')} data-card-title={title} data-room-slot={slot} data-room-group={title.toLowerCase()}>
      <div className="room-card-content">
        <h4 className="room-settings-group-title" title={summary}><RoomIcon name={icon??groupIcons[title.toLowerCase()]??'sliders'}/>{title}</h4>
        <div className="room-settings-fields">{children}</div>
      </div>
    </section>
  );
}
