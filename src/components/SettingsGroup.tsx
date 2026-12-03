import { useState, useSyncExternalStore, type ReactNode } from 'react';

const tabletQuery = '(min-width: 700px)';
const isWide = () => window.matchMedia(tabletQuery).matches;

function observeWidth(onChange: () => void) {
  const query = window.matchMedia(tabletQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function SettingsGroup({title, description, children, primary = false, wide = false}: {
  title: string;
  description?: string;
  children: ReactNode;
  primary?: boolean;
  wide?: boolean;
}) {
  const isTablet = useSyncExternalStore(observeWidth, isWide, () => false);
  const [expanded, setExpanded] = useState<boolean>();
  const open = expanded ?? (primary || isTablet);
  return <details className={'settings-group' + (wide ? ' settings-group--wide' : '')} open={open}>
    <summary onClick={event => { event.preventDefault(); setExpanded(!open); }}>
      <strong>{title}</strong>
      {description && <span>{description}</span>}
    </summary>
    <div className="settings-group-body">{children}</div>
  </details>;
}
