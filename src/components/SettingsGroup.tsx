import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { RoomIcon, type RoomIconName } from './RoomConfiguration';

const tabletQuery = '(min-width: 700px)';
const isWide = () => window.matchMedia(tabletQuery).matches;

function observeWidth(onChange: () => void) {
  const query = window.matchMedia(tabletQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function SettingsGroup({title, icon, summary, description, children, wide = false, advanced = false}: {
  title: string;
  icon: RoomIconName;
  summary?: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  advanced?: boolean;
}) {
  const isTablet = useSyncExternalStore(observeWidth, isWide, () => false);
  const [expanded, setExpanded] = useState<boolean>();
  const open = expanded ?? (isTablet && !advanced);
  return <details className={'settings-group' + (wide ? ' settings-group--wide' : '') + (advanced ? ' settings-group--advanced' : '')} open={open}>
    <summary onClick={event => { event.preventDefault(); setExpanded(!open); }}>
      <RoomIcon name={icon}/>
      <span className="takeoff-card-label">
        <strong>{title}</strong>
        {summary && <small>{summary}</small>}
      </span>
    </summary>
    <div className="settings-group-body">
      {children}
      {description && <p className="takeoff-card-help">{description}</p>}
    </div>
  </details>;
}
