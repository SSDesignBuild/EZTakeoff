import { Component, lazy, Suspense, useId, useMemo, useState, type ReactNode } from 'react';
import { makeConsultationProject, type ConsultationProject } from '../lib/consultationProject';

const LiveDeck = lazy(() => import('./Consultation3D').then(module => ({ default: module.Consultation3D })));

export function TakeoffPreview({ id, children }: { id?: string; children: ReactNode | ((expanded: boolean) => ReactNode) }) {
  const regionId = useId();
  const [expanded, setExpanded] = useState(false);
  const contentId = id ?? regionId;
  return <section className="takeoff-preview" aria-label="Project preview" data-expanded={expanded}>
    <div id={contentId} className="takeoff-preview-content">{typeof children === 'function' ? children(expanded) : children}</div>
    <button type="button" className="takeoff-preview-action" aria-expanded={expanded}
      aria-controls={contentId} aria-label={expanded ? 'Reduce preview' : 'Expand preview'}
      onClick={() => setExpanded(value => !value)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={expanded ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5' : 'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5'}/>
      </svg>
    </button>
  </section>;
}

class DeckPreviewBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function DeckTakeoffPreview({ project, values, onOpenDrawing }: {
  project?: ConsultationProject;
  values: ConsultationProject['values'];
  onOpenDrawing: () => void;
}) {
  const [localProject] = useState(() => makeConsultationProject('local-deck-preview'));
  const model = useMemo(() => ({ ...(project ?? localProject), values }), [project, localProject, values]);
  const fallback = <div className="takeoff-preview-status">
    <button type="button" className="secondary-btn" onClick={onOpenDrawing}>Open deck drawing</button>
  </div>;
  return <TakeoffPreview>
    <DeckPreviewBoundary fallback={fallback}>
      <Suspense fallback={<p className="takeoff-preview-status" role="status">Loading deck preview…</p>}>
        <LiveDeck project={model} photoUrl={null} viewportHeight={280}/>
      </Suspense>
    </DeckPreviewBoundary>
  </TakeoffPreview>;
}
