import { useEffect, useMemo, useState } from 'react';
import type { ConsultationProject } from '../lib/consultationProject';
import { createEstimateHandoff, downloadJson } from '../lib/estimatingBridge';
import { calculateSubPay, createSubPayHandoff, SUB_PAY_RATES, SUB_PAY_SCHEDULE_REVISION, type SubPayResult, type SubPaySchedule } from '../lib/subPay';
import { getSubPaySchedule, saveSubPaySnapshot } from '../lib/staffLibrary';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const qty = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function errorText(error: unknown) {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
}

export function SubPayPanel({ project }: { project: ConsultationProject }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [schedule, setSchedule] = useState<SubPaySchedule|null>(null);
  useEffect(() => {
    let active = true;
    void getSubPaySchedule().then(value => { if (active) setSchedule(value); }).catch(() => {
      if (active) setStatus('Private schedule service is unavailable; showing the bundled paysheet until the database migration is deployed.');
    });
    return () => { active = false; };
  }, []);
  const calculation = useMemo(() => {
    try {
      const estimate = createEstimateHandoff(project);
      return { result: calculateSubPay(project, estimate, schedule ?? { revision: SUB_PAY_SCHEDULE_REVISION, rates: SUB_PAY_RATES }), error: '' };
    } catch (error) {
      return { result: null, error: errorText(error) };
    }
  }, [project, schedule]);

  const result = calculation.result;
  if (!result) {
    return <section className="sub-pay-panel" aria-label="Internal subcontractor pay">
      <div className="sub-pay-panel-heading">
        <div><p className="eyebrow">Staff only</p><h3>Subcontractor pay</h3></div>
      </div>
      <p className="sub-pay-warning" role="alert">Could not calculate this design's private pay schedule: {calculation.error}</p>
    </section>;
  }

  const handoff = createSubPayHandoff(project, result);
  const download = () => downloadJson(
    `EZTakeoff-${project.id}-revision-${project.revision}-sub-pay.json`,
    handoff,
  );
  const save = async () => {
    setBusy(true); setStatus('');
    try {
      await saveSubPaySnapshot(project.id, project.revision, result);
      setStatus('Private sub-pay snapshot saved for this design revision.');
    } catch (error) {
      const message = errorText(error);
      setStatus(message.toLowerCase().includes('function') || message.toLowerCase().includes('rpc')
        ? 'The private snapshot migration is not deployed on the connected EZTakeoff database yet. Download the staff handoff and apply the migration before assigning the job.'
        : `Private snapshot was not saved: ${message}`);
    } finally { setBusy(false); }
  };

  return <details className="sub-pay-panel" open>
    <summary className="sub-pay-panel-heading">
      <div><p className="eyebrow">Staff only · never shown in client review</p><h3>Subcontractor pay</h3></div>
      <strong className="sub-pay-total">{money.format(result.total)}</strong>
    </summary>
    <div className="sub-pay-panel-body">
      <div className="sub-pay-meta">
        <span>Design revision {result.designRevision}</span>
        <span>Pay schedule v{result.scheduleRevision}</span>
        <span>{result.lines.length} payable line{result.lines.length === 1 ? '' : 's'}</span>
      </div>
      <p className="sub-pay-warning">Internal labor/install pay only. This amount is separate from the client sale price, commission, materials and tax.</p>
      {result.lines.length > 0 ? <div className="sub-pay-table-wrap">
        <table className="sub-pay-table">
          <caption className="sr-only">Itemized subcontractor pay for the current design</caption>
          <thead><tr><th>Category</th><th>Item</th><th>Qty</th><th>Rate</th><th>Pay</th><th>Source</th></tr></thead>
          <tbody>{result.lines.map((line, index) => <tr key={`${line.rateKey}-${line.source}-${index}`}>
            <td>{line.category}</td><td>{line.item}<small>{line.unit}</small></td>
            <td className="sub-pay-number">{qty.format(line.quantity)}</td>
            <td className="sub-pay-number">{money.format(line.unitPay)}</td>
            <td className="sub-pay-number"><strong>{money.format(line.total)}</strong></td>
            <td><small>{line.source}</small></td>
          </tr>)}</tbody>
          <tfoot><tr><th colSpan={4}>Expected subcontractor pay</th><th className="sub-pay-number">{money.format(result.total)}</th><th /></tr></tfoot>
        </table>
      </div> : <p className="muted">No paysheet row matched this design yet.</p>}
      {result.unmapped.length > 0 && <div className="sub-pay-unmapped" role="status">
        <strong>Staff confirmation required</strong>
        <ul>{result.unmapped.map(item => <li key={item}>{item}</li>)}</ul>
      </div>}
      {result.unpricedItems.length > 0 && <details className="sub-pay-unpriced" open>
        <summary>Needs owner pricing ({result.unpricedItems.length})</summary>
        <p className="muted">These design items were detected but have no exact active paysheet row. Reply with the category, item and rate and they can be added to the next schedule revision.</p>
        <ul>{result.unpricedItems.map(item => <li key={`${item.category}-${item.item}-${item.reason}`}><strong>{item.item}</strong> · {item.category} · {item.quantity>0?`${item.quantity} ${item.unit}`:`Quantity TBD · ${item.unit}`}<small>{item.reason}</small></li>)}</ul>
      </details>}
      <details className="sub-pay-assumptions"><summary>Calculation assumptions</summary><ul>{result.assumptions.map(item => <li key={item}>{item}</li>)}</ul></details>
      <div className="sub-pay-actions">
        <button type="button" className="secondary-btn" onClick={download}>Download Estimator handoff</button>
        <button type="button" className="primary-btn" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save private snapshot'}</button>
      </div>
      {status && <p className="sub-pay-status" role="status">{status}</p>}
      <p className="sub-pay-hidden-note">Clients receive neither this table nor this JSON. Estimator assignment visibility remains staff-controlled until the matching Mac mini integration is installed.</p>
    </div>
  </details>;
}

export type { SubPayResult };
