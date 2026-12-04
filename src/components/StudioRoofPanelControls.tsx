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
    <p role="status">{count} fan-beam station{count===1?'':'s'} derived from {fixtureCount} selected ceiling fan{fixtureCount===1?'':'s'}.
      {plan.gable&&fixtureCount>1?' The two roof planes can share a station.':''}</p>
    {layout.supported ? layout.selectedFanOptions.map((beam, index) =>
      <label key={index}>Fan beam {index + 1}<select value={beam.centerIn} onChange={e => {
        const selected = layout.fanOptions.find(slot => slot.centerIn === Number(e.target.value));
        if (selected) save({fanBeamSelections: serializeFanSelections(layout.selectedFanOptions.map((slot,i) => i === index ? selected : slot))});
      }}>
        {layout.fanOptions.filter(slot => !layout.selectedFanOptions.some((other,i) => i !== index && other.pieceIndex === slot.pieceIndex))
          .sort((a,b) => a.centerIn - b.centerIn).map(slot =>
            <option key={slot.centerIn} value={slot.centerIn}>{slot.label} · {slot.centerIn}″ from start</option>)}
      </select></label>) : <small role="status">Set the roof panel span to a whole inch between 2 and 120 feet.</small>}
    {layout.supported && layout.selectedFanOptions.length * roofPlanes < fixtureCount && <small role="status">
      The selected stations can support up to {layout.selectedFanOptions.length * roofPlanes} separate fan-beam panels. Adjust roof size or fan count.
    </small>}
    {count > 0 && <button type="button" className="ghost-btn small-btn" onClick={() => save({fanBeamSelections: '[]'})}>Center fan beams automatically</button>}
  </fieldset>;
}
