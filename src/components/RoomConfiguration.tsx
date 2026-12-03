import { useId, useState, type ReactNode } from 'react';
import './RoomConfiguration.css';

export function RoomSectionPicker<Id extends string | number>({ label, sections, selected, onSelect }: {
  label: string;
  sections: readonly { id: Id; label: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
}) {
  if (sections.length < 2) return null;
  return (
    <div className="room-section-picker" role="group" aria-label={label}>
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

export function RoomSettingsGroup({ title, summary, children, wide = false, advanced = false }: {
  title: string;
  summary?: string;
  children: ReactNode;
  wide?: boolean;
  advanced?: boolean;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  return (
    <section className={'room-settings-group' + (wide ? ' room-settings-group--wide' : '') + (advanced ? ' room-settings-group--advanced' : '')}>
      <h4 className="room-settings-group-title">{title}</h4>
      <button className="room-settings-group-toggle" type="button" aria-expanded={open} aria-controls={panelId}
        onClick={() => setOpen(value => !value)}>
        <span><strong>{title}</strong>{summary && <small>{summary}</small>}</span>
        <span className="room-settings-chevron" aria-hidden="true" />
      </button>
      <div id={panelId} className="room-settings-fields" data-expanded={open ? 'true' : 'false'}>{children}</div>
    </section>
  );
}
