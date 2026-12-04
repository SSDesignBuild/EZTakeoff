/* Actual React component markup and event handlers, without a browser/DOM.
 * Only routing, hooks/DOM focus and download boundaries are controlled here.
 * Production filtering, saved updates, CAD composition and vector output run. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ts = require('typescript'), React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..'), cache = new Map();
let active = null, orderExports = [], cadExports = [], downloads = [], blobs = [];
const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const hooks = { ...React,
  useState(initial) { const runner = active, i = runner.cursor++;
    if (!(i in runner.slots)) runner.slots[i] = typeof initial === 'function' ? initial() : initial;
    return [runner.slots[i], value => { runner.slots[i] = typeof value === 'function' ? value(runner.slots[i]) : value; }]; },
  useRef(value) { const runner = active, i = runner.cursor++; return runner.slots[i] ??= { current: value }; },
  useId() { const runner = active, i = runner.cursor++; return runner.slots[i] ??= 'review-test-' + i; },
  useMemo(fn, deps) { const runner = active, i = runner.cursor++, prev = runner.slots[i];
    if (!prev || !same(prev.deps, deps)) runner.slots[i] = { deps, value: fn() }; return runner.slots[i].value; },
  useEffect(fn, deps) { const runner = active, i = runner.cursor++, prev = runner.slots[i];
    if (!prev || !same(prev.deps, deps)) { runner.effects.push(fn); runner.slots[i] = { deps }; } },
};
function load(file) {
  let full = path.resolve(root, file);
  if (full.endsWith('.css')) return {};
  if (!fs.existsSync(full)) full += fs.existsSync(full + '.ts') ? '.ts' : '.tsx';
  if (full.endsWith('.json')) return JSON.parse(fs.readFileSync(full, 'utf8'));
  if (full === path.join(root, 'src/lib/export.ts')) return {
    exportCanvasesAsPdf: async () => {}, exportCanvasAsPng: async () => {},
    svgElementToCanvas: async () => null, svgElementToExportCanvases: async () => [],
  };
  if (full === path.join(root, 'src/lib/materialExport.ts')) return {
    renderMaterialExportPages: (_title, _values, groups) => { orderExports.push(groups); return [{}]; },
    stackMaterialExportPages: pages => pages[0],
  };
  if (cache.has(full)) return cache.get(full).exports;
  const m = { exports: {} }; cache.set(full, m);
  const js = ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
    resolveJsonModule: true, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  new Function('require', 'module', 'exports', js)(name => name === 'react' ? hooks
    : name === 'react-router-dom' ? { useParams: () => ({ serviceSlug: active?.serviceSlug ?? 'other' }) }
    : name.startsWith('.') ? load(path.resolve(path.dirname(full), name)) : require(name), m, m.exports);
  if (full === path.join(root, 'src/lib/constructionCadExport.ts')) for (const key of ['constructionVectorPdf', 'constructionDxf']) {
    const actual = m.exports[key]; m.exports[key] = set => { cadExports.push({ format: key, set }); return actual(set); };
  }
  return m.exports;
}
function nodes(tree, predicate = () => true) {
  if (Array.isArray(tree)) return tree.flatMap(node => nodes(node, predicate));
  if (!tree || typeof tree !== 'object' || !tree.props) return [];
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  return typeof node === 'object' ? text(node.props?.children) : String(node);
}
class Component {
  constructor(fn, props, serviceSlug = 'other') { this.fn = fn; this.props = props; this.serviceSlug = serviceSlug;
    this.slots = []; this.refs = []; this.focused = null; this.render(); }
  render() {
    this.cursor = 0; this.effects = []; active = this;
    this.tree = this.fn(this.props); active = null;
    this.refs.forEach(([ref]) => typeof ref === 'function' ? ref(null) : (ref.current = null)); this.refs = [];
    for (const el of nodes(this.tree)) {
      const ref = el.ref; if (!ref) continue;
      const node = { tagName: String(el.type).toUpperCase(), props: el.props,
        focus: () => { this.focused = node; },
        getAttribute: key => el.props[key] ?? null,
        closest: selector => selector === 'button[data-sheet-id]' && el.type === 'button' && el.props['data-sheet-id'] ? node : null };
      if (typeof ref === 'function') ref(node); else ref.current = node;
      this.refs.push([ref, node]);
    }
    this.effects.forEach(effect => effect()); return this;
  }
  one(predicate) { const found = nodes(this.tree, predicate); assert.equal(found.length, 1, 'Expected one matching control'); return found[0]; }
  button(label) { return this.one(n => n.type === 'button' && (n.props['aria-label'] || text(n)) === label); }
  control(label) { return this.one(n => ['input', 'select'].includes(n.type) && n.props['aria-label'] === label); }
  async click(label) { const button = this.button(label); assert.ok(!button.props.disabled, label + ' is enabled'); await button.props.onClick(); this.render(); }
  change(label, value) { this.control(label).props.onChange({ target: { value } }); return this.render(); }
  html() { return renderToStaticMarkup(this.tree); }
}
global.window = { setTimeout: (fn, delay) => { if (!delay) fn(); return 1; } };
global.document = { body: { appendChild() {} }, createElement: tag => ({ tagName: tag,
  click() { downloads.push({ href: this.href, filename: this.download }); }, remove() {} }), getElementById: () => null };
const originalCreateUrl = URL.createObjectURL, originalRevokeUrl = URL.revokeObjectURL;
URL.createObjectURL = blob => { blobs.push(blob); return 'blob:qa-' + blobs.length; }; URL.revokeObjectURL = () => {};

async function main() {
  const { MaterialTable } = load('src/components/MaterialTable');
  const { ConstructionCadPanel } = load('src/components/ConstructionCadPanel');
  const { MaterialCutDetails } = load('src/components/MaterialCutDetails');
  const { materialOrderRowKey, resetMaterialRowOverrides } = load('src/lib/materialOrderReview');
  const plan = (prefix, count, kerf = .125, trim = .25) => ({ label: 'Shared support cuts', kerfIn: kerf, trimIn: trim,
    boards: Array.from({ length: count }, (_, i) => ({ stockLengthFt: 16, remainderIn: 192 - 96 - kerf - trim,
      cuts: [{ id: prefix + (i + 1), lengthFt: 8, location: prefix.startsWith('L') ? 'Lower frame' : 'Main frame' }] })) });
  const items = [
    { name: 'Joist board', category: 'Framing', quantity: 2, unit: 'boards', stockRecommendation: '16 ft stock', color: 'PT', layoutLabel: 'J1–J2', notes: 'Main frame', cutPlan: plan('REF-J', 2) },
    { name: 'Joist board', category: 'Lower framing', quantity: 3, unit: 'boards', stockRecommendation: '16 ft stock', color: 'PT', layoutLabel: 'LJ1–LJ3', notes: 'Lower frame', cutPlan: plan('LOWER-J', 3, .25, .5) },
    { name: 'Deck board', category: 'Decking', quantity: 7, unit: 'boards', stockRecommendation: '20 ft stock', color: 'Brown', notes: 'Field decking' },
    { name: 'Joint screw', category: 'Hardware', quantity: 100, unit: 'ea', stockRecommendation: '100 pc box', color: 'Gray' },
    { name: 'Main finish cuts', category: 'Deck finish cut schedule (not order)', quantity: 8, unit: 'cuts', stockRecommendation: 'Cut reference only' },
  ];
  const originalItems = JSON.stringify(items), key = materialOrderRowKey(items[0]), screwKey = materialOrderRowKey(items[3]);
  assert.equal(key, 'estimate:Framing::Joist board::16 ft stock::boards::PT::J1–J2', 'Persisted identity is byte-for-byte unchanged');
  let values = { deckHeight: 5, drawingRevision: 'QA', materialQuantityOverrides: JSON.stringify({ [key]: 4, [screwKey]: 90 }),
    materialNoteOverrides: JSON.stringify({ [key]: 'Call supplier', [screwKey]: 'Keep this instruction' }),
    customMaterialItems: JSON.stringify([{ id: 'fixed-custom', name: 'Job clips', category: 'Extras', quantity: 5, unit: 'ea', stockRecommendation: 'Shop supply' }]) };
  const update = fn => { values = fn(values); material.props = { ...material.props, values }; };
  const material = new Component(MaterialTable, { items, values, onValuesChange: update });
  let html = material.html();
  assert.match(html, /Whole order PDF/); assert.match(html, /Calculated: 2 boards/);
  assert.match(html, /Order edited/); assert.match(html, /scope="col" class="material-number"/);
  assert.match(html, /scope="row" class="material-name"/); assert.match(html, /aria-live="polite"/);
  assert.equal(nodes(material.tree, n => n.type === 'details' && n.props.className === 'material-custom-details')[0].props.open, undefined);
  const beforeFilters = JSON.stringify(values);
  material.one(n => n.type === 'input' && n.props.type === 'search').props.onChange({ target: { value: 'REF-J1' } }); material.render();
  assert.equal(nodes(material.tree, n => !!n.props['data-material-row-key']).length, 1, 'Search finds the actual cut reference');
  assert.equal(JSON.stringify(values), beforeFilters, 'Review filters never write saved values');
  await material.click('Whole order PDF');
  let exported = Object.values(orderExports.at(-1)).flat();
  assert.equal(exported.length, 5, 'Filtered review exports every active purchase row, without duplicate cut-only rows');
  assert.equal(exported.find(row => row.rowKey === key).quantity, 4, 'Whole order retains saved quantity');
  await material.click('Clear filters');
  await material.click('Stock order view');
  const stockRow = nodes(material.tree, n => n.props['data-material-row-key'] === 'stock:joist board||boards||16 ft stock||pt')[0];
  assert.ok(stockRow); assert.match(text(stockRow), /Calculated: 5 boards/);
  assert.equal(nodes(stockRow, n => n.type === 'button').length, 0, 'Grouped supplier row cannot acquire independent edits');
  await material.click('Whole order PDF');
  const merged = Object.values(orderExports.at(-1)).flat().find(row => row.name === 'Joist board');
  assert.equal(merged.quantity, 7); assert.equal(merged.cutPlan.boards.length, 5);
  assert.deepEqual(merged.cutPlan.boards.map(board => [board.trimIn, board.kerfIn]), [[.25,.125],[.25,.125],[.5,.25],[.5,.25],[.5,.25]]);
  await material.click('Installer view');
  material.change('Material category', 'Framing');
  await material.click('Edit Joist board');
  assert.equal(material.focused.props['aria-label'], 'Material name for Joist board', 'Editing focuses its own first field');
  assert.ok(material.button('Stock order view').props.disabled, 'An unfinished edit cannot disappear when switching view');
  material.change('Order quantity for Joist board', '-2'); await material.click('Save order line');
  assert.equal(JSON.parse(values.materialQuantityOverrides)[key], 4, 'Invalid quantity cannot overwrite the saved order');
  assert.match(material.html(), /aria-invalid="true"/);
  material.change('Order quantity for Joist board', '6'); await material.click('Save order line');
  assert.equal(JSON.parse(values.materialQuantityOverrides)[key], 6);
  assert.equal(JSON.parse(values.materialQuantityOverrides)[screwKey], 90);
  assert.equal(material.focused.props['aria-label'], 'Edit Joist board', 'Save returns focus to the same row');
  assert.match(material.html(), /Saved to order/); assert.match(material.html(), /Calculated: 2 boards/);
  await material.click('Edit Joist board');
  material.change('Order quantity for Joist board', '25'); await material.click('Cancel');
  assert.equal(JSON.parse(values.materialQuantityOverrides)[key], 6, 'Cancelling leaves the saved order intact');
  assert.equal(material.focused.props['aria-label'], 'Edit Joist board');
  await material.click('Use calculated values for Joist board');
  assert.equal(JSON.parse(values.materialQuantityOverrides)[key], undefined);
  assert.equal(JSON.parse(values.materialQuantityOverrides)[screwKey], 90);
  assert.equal(JSON.parse(values.materialNoteOverrides)[screwKey], 'Keep this instruction');
  assert.equal(values.deckHeight, 5);
  assert.equal(resetMaterialRowOverrides(values, 'missing').deckHeight, 5);
  await material.click('Clear filters');
  await material.click('Remove Deck board from order');
  assert.ok(JSON.parse(values.deletedMaterialKeys).includes(materialOrderRowKey(items[2])));
  await material.click('Whole order PDF');
  assert.ok(orderExports.at(-1)['REMOVED / DO NOT ORDER (reference only)'].some(row => row.name === 'EXCLUDED: Deck board'));
  await material.click('Restore Deck board');
  assert.ok(!JSON.parse(values.deletedMaterialKeys).includes(materialOrderRowKey(items[2])));
  const saved = JSON.stringify(values);
  await material.click('Reset order to calculation'); assert.deepEqual(JSON.parse(values.customMaterialItems), []);
  values = { ...values, deckHeight: 6 }; material.props = { ...material.props, values }; material.render();
  await material.click('Undo reset');
  assert.equal(values.customMaterialItems, JSON.parse(saved).customMaterialItems);
  assert.equal(values.materialQuantityOverrides, JSON.parse(saved).materialQuantityOverrides);
  assert.equal(values.deckHeight, 6, 'Undo restores order data without reverting subsequent model edits');
  const customName = material.one(n => n.type === 'input' && n.props.placeholder === 'Custom order item');
  customName.props.onChange({ target: { value: 'Spare brackets' } }); material.render();
  const customQty = material.one(n => n.type === 'input' && n.props.type === 'number' && n.props.value === '1');
  customQty.props.onChange({ target: { value: '' } }); material.render();
  await material.click('Add custom item');
  assert.equal(JSON.parse(values.customMaterialItems).length, 1, 'Blank custom quantity does not silently become one');
  material.one(n => n.type === 'input' && n.props.type === 'number').props.onChange({ target: { value: '2.5' } }); material.render();
  await material.click('Add custom item');
  assert.equal(JSON.parse(values.customMaterialItems).find(row => row.name === 'Spare brackets').quantity, 2.5);
  assert.equal(material.focused.props.placeholder, 'Custom order item', 'Custom entry is ready for the next item');
  assert.equal(JSON.stringify(items), originalItems, 'Editing and stock grouping never mutate calculated items/cuts');
  const cutHtml = renderToStaticMarkup(React.createElement(MaterialCutDetails, { item: merged }));
  for (const id of ['REF-J1','REF-J2','LOWER-J1','LOWER-J2','LOWER-J3']) assert.ok(cutHtml.includes(id));
  assert.match(cutHtml, /Stock board assignments \(5\)/); assert.match(cutHtml, /Cut plan: 5 stock boards. Order: 7/);

  const { makeConsultationProject } = load('src/lib/consultationProject');
  const { calculateEstimate } = load('src/lib/estimate');
  const project = makeConsultationProject('anonymous-crew-review');
  project.values = { ...project.values, poJobName: 'Anonymous crew review', deckHeight: 4, attachment: 'freestanding',
    deckShape: JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}]),
    stairCount: 1, stairEdgeIndex: 2, stairOffset: 6, stairWidth: 4, manualRailingEdges: '[0,1,2,3]' };
  const estimate = calculateEstimate('decks', project.values);
  const cad = new Component(ConstructionCadPanel, { values: project.values, items: estimate.materials,
    computedItems: estimate.materials, issues: [], blocked: false, project });
  const sheetButtons = () => nodes(cad.tree, n => n.type === 'button' && !!n.props['data-sheet-id']);
  assert.ok(sheetButtons().length >= 5 && sheetButtons().length <= 7);
  assert.equal(nodes(cad.tree, n => n.props['data-testid'] === 'construction-cad-sheet').length, 1, 'Exactly one sheet preview is rendered');
  assert.match(cad.html(), /Crew planbook/);
  const nav = cad.one(n => n.type === 'nav');
  const third = sheetButtons()[2], fakeTarget = { closest: () => ({ getAttribute: () => third.props['data-sheet-id'] }) };
  nav.props.onKeyDown({ key: 'ArrowRight', target: fakeTarget, preventDefault() {} }); cad.render();
  assert.equal(sheetButtons()[3].props['aria-current'], 'page', 'Arrow key uses focused button even when selection is elsewhere');
  assert.equal(cad.focused.props['data-sheet-id'], sheetButtons()[3].props['data-sheet-id']);
  const currentId = sheetButtons()[3].props['data-sheet-id'];
  cad.one(n => n.type === 'input' && n.props.value === 'current').props.onChange(); cad.render();
  await cad.click('Download PDF'); await Promise.resolve(); cad.render();
  assert.equal(cadExports.at(-1).set.sheets.length, 1); assert.equal(cadExports.at(-1).set.sheets[0].id, currentId);
  assert.ok((await blobs.at(-1).text()).startsWith('%PDF'), 'Current-sheet control generates an actual vector PDF');
  cad.one(n => n.type === 'input' && n.props.value === 'all').props.onChange(); cad.render();
  await cad.click('Download DXF'); await Promise.resolve(); cad.render();
  assert.equal(cadExports.at(-1).set.sheets.length, sheetButtons().length, 'Whole-book export retains every crew sheet');
  assert.match(await blobs.at(-1).text(), /SECTION/);
  assert.match(downloads.at(-1).filename, /crew-planbook/);
  cad.change('Drawing set', 'detail');
  const allDetails = cad.one(n => n.type === 'input' && n.props.value === 'all');
  assert.ok(allDetails.props.checked);
  cad.change('Sheet group', 'schedules');
  const detailChoices = nodes(cad.control('Detailed construction sheet'), n => n.type === 'option');
  assert.ok(detailChoices.length > 0);
  cad.change('Detailed construction sheet', detailChoices.at(-1).props.value);
  assert.ok(text(cad.tree).includes(`Sheet ${detailChoices.length} of ${detailChoices.length}`), 'Filtered detail count uses visible position');
  cad.one(n => n.type === 'input' && n.props.value === 'current').props.onChange(); cad.render();
  await cad.click('Download DXF'); await Promise.resolve(); cad.render();
  assert.equal(cadExports.at(-1).set.sheets[0].id, detailChoices.at(-1).props.value, 'Filtered detail exports the actual chosen sheet');
  cad.props = { ...cad.props, blocked: true }; cad.render(); assert.equal(cad.button('Download PDF').props.disabled,false);
  const long={...project.values,deckHeight:5},longOrder=calculateEstimate('decks',long);
  cad.props={...cad.props,values:long,items:longOrder.materials,computedItems:longOrder.materials,project:{...project,values:long},blocked:false,issues:[]};cad.render();
  assert.equal(cad.button('Download PDF').props.disabled,false,'A support note stays in the project register without blocking drawing downloads');
  assert.equal(cad.button('Project drawings PDF').props.disabled,false,'Review export is independent of purchasing approval');
  await cad.click('Project drawings PDF'); await Promise.resolve(); cad.render();
  const engineering=cadExports.at(-1).set;
  assert.ok(engineering.issues.length); assert.ok(engineering.sheets.some(s=>s.id.startsWith('EP-'))); assert.ok(engineering.sheets.every(s=>!s.entities.some(e=>e.type==='text'&&/not for construction|engineering approval/i.test(e.text))));
  assert.match(downloads.at(-1).filename,/project-drawings-rev-/); assert.ok((await blobs.at(-1).text()).startsWith('%PDF'));
  await cad.click('Project status register PDF'); await Promise.resolve(); cad.render(); assert.ok(cadExports.at(-1).set.sheets.every(s=>s.id.startsWith('PR-'))); assert.match(downloads.at(-1).filename,/project-status-register-rev-/);
  assert.equal(cad.button('Download PDF').props.disabled,false); assert.equal(cad.button('Download DXF').props.disabled,false);
  cad.props={...cad.props,values:project.values,items:estimate.materials,computedItems:estimate.materials,project,blocked:false};cad.render();
  if (process.env.UI_QA_DIR) {
    const dir = path.resolve(process.env.UI_QA_DIR); fs.mkdirSync(dir, { recursive: true });
    const css = fs.readFileSync(path.join(root,'src/styles/global.css'),'utf8') + fs.readFileSync(path.join(root,'src/components/OrderReview.css'),'utf8');
    const write = (name, body) => fs.writeFileSync(path.join(dir,name), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Anonymous R4 component fixture</title><style>' + css + '</style><body style="padding:24px;max-width:1600px;margin:auto">' + body + '</body></html>');
    write('material-review-actual-react.html', material.html());
    cad.props = { ...cad.props, blocked: false }; cad.change('Drawing set','crew'); write('crew-planbook-actual-react.html',cad.html());
  }
  console.log('PASS actual React review: saved keys/edits/reset/undo, filtered whole-order export, stock/cut preservation, focus/validation, crew keyboard selection, exact current/all vector downloads and detail navigation');
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(() => {
  URL.createObjectURL = originalCreateUrl; URL.revokeObjectURL = originalRevokeUrl;
});
