import {Component, Suspense, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import type {ConsultationProject} from '../lib/consultationProject';
import {Consultation3D} from './Consultation3D';

class CaptureBoundary extends Component<{children: ReactNode; fail: () => void}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch() { this.props.fail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Render the exact saved cloud revision. Local house photos never enter this canvas. */
export async function renderQuoteDesign(project: ConsultationProject): Promise<Blob> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  Object.assign(host.style, {position:'fixed', left:'-2000px', top:'0', width:'960px', height:'540px', pointerEvents:'none'});
  document.body.append(host);
  const root = createRoot(host);
  let timer = 0;
  let frame = 0;
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = () => reject(new Error('The design image could not be rendered on this device.'));
      timer = window.setTimeout(fail, 30000);
      const ready = () => {
        // R3F calls onFirstFrame inside its render loop, before drawing the scene.
        frame = requestAnimationFrame(() => {
          try {
            const canvas = host.querySelector('canvas');
            if (!canvas?.width || !canvas.height) { fail(); return; }
            canvas.toBlob(image => image?.size ? resolve(image) : fail(), 'image/png');
          } catch { fail(); }
        });
      };
      root.render(<CaptureBoundary fail={fail}><Suspense fallback={null}>
        <Consultation3D project={project} photoUrl={null} presentation viewportHeight={540} onFirstFrame={ready}/>
      </Suspense></CaptureBoundary>);
    });
  } finally {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    root.unmount();
    host.remove();
  }
}
