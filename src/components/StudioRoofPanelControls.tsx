import type { ConsultationProject } from '../lib/consultationProject';
import { serializeFanSelections } from '../lib/patioLayout';
import { studioRoofPanelLayout, type RoofPanelFrame } from '../lib/studioOverheadLayout';

export function StudioRoofPanelControls({project, frame, onChange}: {
  project: ConsultationProject;
  frame: RoofPanelFrame;
  onChange: (changes: Partial<ConsultationProject>) => void;
}) {
  const values = project.values;
  const {plan} = frame;
  const layout = studioRoofPanelLayout(project, plan.gable ? plan.roofProjectionFt : plan.roofWidthFt, 0, frame);
  const {fixtureCount,count} = layout;
  const roofPlanes = plan.gable ? 2 : 1;
  const save = (patch: ConsultationProject['values']) => onChange({values: {...values, ...patch}});
  return <fieldset className="consultation-skirting-finish">
    <legend>Roof panels and fan beams</legend>
    <label>Preferred stock width<select value={Number(values.panelWidth ?? values.patioPanelWidthFt ?? 4)}
      onChange={e => save({panelWidth: Number(e.target.value), fanBeamSelections: '[]'})}>
      <option value={4}>4 feet</option><option value={2}>2 feet</option>
    </select></label>
    <label>Fan beams<select value={count} onChange={e => save({fanBeamCount: Number(e.target.value), fanBeamSelections: '[]'})}>
      {[0,1,2,3,4].map(n => <option key={n} value={n} disabled={n < fixtureCount}>{n}</option>)}
    </select></label>
    {fixtureCount > 0 && <small>{fixtureCount} ceiling fan{fixtureCount === 1 ? '' : 's'} selected in Lighting.</small>}
    {project.coverRoofStyle==='gable'&&count>0&&<label>Gable plane for beams without a placed fan<select value={String(values.gableSpareFanPlane??'unassigned')}
      onChange={e=>save({gableSpareFanPlane:e.target.value})}><option value="unassigned">Choose before installation</option><option value="left">Left roof plane</option><option value="right">Right roof plane</option></select></label>}
    {layout.supported ? layout.selectedFanOptions.map((beam, index) =>
      <label key={index}>Fan beam {index + 1}<select value={beam.centerIn} onChange={e => {
        const selected = layout.fanOptions.find(slot => slot.centerIn === Number(e.target.value));
        if (selected) save({fanBeamSelections: serializeFanSelections(layout.selectedFanOptions.map((slot,i) => i === index ? selected : slot))});
      }}>
        {layout.fanOptions.filter(slot => !layout.selectedFanOptions.some((other,i) => i !== index && other.pieceIndex === slot.pieceIndex))
          .sort((a,b) => a.centerIn - b.centerIn).map(slot =>
            <option key={slot.centerIn} value={slot.centerIn}>{slot.label} · {slot.centerIn}″ from start</option>)}
      </select></label>) : <small role="status">Set the roof panel span to a whole inch between 2 and 120 feet.</small>}
    {layout.supported && layout.selectedFanOptions.length * roofPlanes < count && <small role="status">
      The selected stations can support up to {layout.selectedFanOptions.length * roofPlanes} separate fan-beam panels. Adjust roof size or fan count.
    </small>}
    {count > 0 && <button type="button" className="ghost-btn small-btn" onClick={() => save({fanBeamSelections: '[]'})}>Center fan beams automatically</button>}
  </fieldset>;
}
