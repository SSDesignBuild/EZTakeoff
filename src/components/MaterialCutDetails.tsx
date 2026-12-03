import type { MaterialItem } from '../lib/types';
import { materialCutGroups } from '../lib/materialCutPlan';
import { cadFeet } from '../lib/constructionCadScene';

export function MaterialCutDetails({ item }: { item: MaterialItem }) {
  const plan = item.cutPlan;
  if (!plan?.boards.length) return null;
  const count = plan.boards.reduce((sum, board) => sum + board.cuts.length, 0);
  const groups = materialCutGroups(plan);
  const mixedAllowances = plan.boards.some(board => (board.kerfIn ?? plan.kerfIn) !== plan.kerfIn || (board.trimIn ?? plan.trimIn) !== plan.trimIn);
  return <>
    {item.unit === 'boards' && item.quantity !== plan.boards.length && <p className="material-cut-adjustment" role="note">Cut plan: {plan.boards.length} stock boards. Order: {item.quantity}. Check the adjustment before cutting.</p>}
    <details className="material-cut-details">
    <summary>Cutting list · {count} cuts / {plan.boards.length} stock boards</summary>
    <p>{mixedAllowances ? 'Combined plans have different trim and kerf settings; each stock assignment retains its own values.' : `End trim ${plan.trimIn} in per stock board; saw kerf ${plan.kerfIn} in per cut.`} Lengths below are finished cuts.</p>
    <div className="material-cut-scroll" tabIndex={0} aria-label={`${item.name} grouped cuts; scroll for all cuts`}>
    <table aria-label={`${item.name} cutting list`}>
      <caption className="order-review-sr-only">Grouped finished cuts for {item.name}</caption>
      <thead><tr><th scope="col" className="material-number">Qty</th><th scope="col" className="material-number">Cut length</th><th scope="col">Use / location</th></tr></thead>
      <tbody>{groups.map((cut, i) => <tr key={i}>
        <td className="material-number">{cut.count}</td>
        <td className="material-number" title={`${(cut.lengthFt * 12).toFixed(4)} in`}>{cadFeet(cut.lengthFt * 12)}</td>
        <td>{cut.location}<details className="material-piece-references"><summary>Piece references ({cut.ids.length})</summary>{cut.ids.join(', ')}</details></td>
      </tr>)}</tbody>
    </table>
    </div>
    <details className="material-stock-assignments"><summary>Stock board assignments ({plan.boards.length})</summary>
      <div className="material-cut-scroll" tabIndex={0} aria-label={`${item.name} stock assignments; scroll for all boards`}>
      <table aria-label={`${item.name} stock assignments`}>
        <caption className="order-review-sr-only">Every stock board, cut, allowance and offcut for {item.name}</caption>
        <thead><tr><th scope="col" className="material-number">Board</th><th scope="col" className="material-number">Stock</th><th scope="col">Cuts in sequence</th><th scope="col" className="material-number">Trim / kerf</th><th scope="col" className="material-number">Offcut</th></tr></thead>
        <tbody>{plan.boards.map((board, i) => <tr key={i}><th scope="row" className="material-number">{i + 1}</th><td className="material-number">{board.stockLengthFt} ft</td>
          <td className="material-cut-sequence">{board.cuts.map(cut => <div key={cut.id}>{cut.location} · {cadFeet(cut.lengthFt * 12)} · {cut.id}</div>)}</td>
          <td className="material-number">{board.trimIn ?? plan.trimIn} / {board.kerfIn ?? plan.kerfIn} in</td>
          <td className="material-number">{cadFeet(board.remainderIn)}</td></tr>)}</tbody>
      </table>
      </div>
    </details>
  </details></>;
}
