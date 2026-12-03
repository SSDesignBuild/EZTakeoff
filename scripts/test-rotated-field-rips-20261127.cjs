/* A real rotated-deck failure: triangular field rips must remain triangles in
 * the shared plan, actual Three geometry, CAD and complete stock cut plan. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const THREE = require('three');
const ts = require('typescript');
const { load, renderedMeshes } = require('./lib/three-mesh-test.cjs');
const { buildDeckModel } = load('src/lib/deckModel');
const { surfaceStrips } = load('src/lib/deckSurfaceLayout');
const { planPhysicalDeckBoards } = load('src/lib/deckPhysicalFinish');
const { buildConstructionAssembly } = load('src/lib/constructionAssembly');
const { buildConstructionDrawingSet } = load('src/lib/constructionCad');
const { calculateEstimate } = load('src/lib/estimate');
const defaults = load('src/data/services').SERVICES.find(s => s.slug === 'decks').defaults;
const root = path.resolve(__dirname, '..');
const near = (a, b, label, epsilon = 1e-7) => assert.ok(Math.abs(a - b) <= epsilon, `${label}: ${a} vs ${b}`);
const area = points => Math.abs(points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length]; return sum + p.x * q.y - q.x * p.y;
}, 0)) / 2;
const rect = [{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 16, y: 12 }, { x: 0, y: 12 }];
const values = (angle, boardRun) => ({ ...defaults, attachment: 'freestanding', deckHeight: 5,
  stairCount: 0, stairEdgeIndex: -1, additionalStairs: '[]', manualRailingEdges: '[]', railCoverage: '[]',
  pictureFrameCount: 3, breakerBoardCount: 2, pictureFrameHouseSide: true, borderSameBoard: true,
  deckingMaterial: 'TimberTech Legacy - Ashwood', boardRun,
  deckShape: JSON.stringify(rect.map(p => ({ x: 4 + p.x * Math.cos(angle) - p.y * Math.sin(angle),
    y: 3 + p.x * Math.sin(angle) + p.y * Math.cos(angle) }))) });

// Use Three's independent triangulation and a test-local convex intersection;
// neither can hide a face by applying the production rectangle shortcut.
const triangles = poly => THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p.x, p.y)), [])
  .map(indices => indices.map(i => poly[i]));
function intersection(subject, clip) {
  if (clip.reduce((sum, p, i) => { const q = clip[(i + 1) % clip.length]; return sum + p.x * q.y - q.x * p.y; }, 0) < 0) clip = [...clip].reverse();
  let result = subject;
  for (let i = 0; i < clip.length && result.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    const next = [];
    for (let j = 0; j < result.length; j++) {
      const p = result[j], q = result[(j + 1) % result.length], dp = side(p), dq = side(q);
      if (dp >= -1e-10) next.push(p);
      if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
        const t = dp / (dp - dq); next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      }
    }
    result = next;
  }
  return result.length >= 3 ? area(result) : 0;
}
function overlap(a, b) {
  return triangles(a).reduce((total, x) => total + triangles(b).reduce((sum, y) => sum + intersection(x, y), 0), 0);
}

// Expose the existing private renderer only inside this test module. Its real
// geometry construction runs; browser texture loading/lifecycle is suppressed.
const rendererPath = path.join(root, 'src/components/visual3d/ManufacturerDeck3D.tsx');
const rendererCode = ts.transpileModule(fs.readFileSync(rendererPath, 'utf8') + '\nexport { VisibleDeckBoards };\n', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const renderer = { exports: {} };
new Function('require', 'module', 'exports', rendererCode)(request => request === 'react'
  ? { ...React, useMemo: fn => fn(), useEffect: () => {}, useRef: value => ({ current: value }),
    useState: value => [typeof value === 'function' ? value() : value, () => {}] }
  : request === '@react-three/fiber' ? {useThree:selector=>selector({invalidate:()=>{}})}
  : request.startsWith('.') ? load(path.resolve(path.dirname(rendererPath), request)) : require(request), renderer, renderer.exports);
const { VisibleDeckBoards } = renderer.exports;

let cases = 0, cutMeshes = 0, checkedPairs = 0;
let exact;
for (const angle of [0, Math.PI / 6]) for (const boardRun of ['width', 'projection']) {
  const input = values(angle, boardRun), deck = buildDeckModel(input), strips = surfaceStrips(deck);
  const boards = planPhysicalDeckBoards(deck), field = boards.filter(b => b.kind === 'field-board');
  assert.equal(field.length, strips.length, 'Every surviving row piece remains a physical board');
  for (const [i, board] of boards.entries()) for (const other of boards.slice(i + 1)) {
    near(overlap(board.footprint, other.footprint), 0, `${angle}/${boardRun}: ${board.id} overlaps ${other.id}`);
    checkedPairs++;
  }
  const center = [(deck.minX + deck.maxX) / 2, (deck.minY + deck.maxY) / 2];
  const element = VisibleDeckBoards({ model: deck, center, height: 5, boardName: input.deckingMaterial });
  const meshes = renderedMeshes(element), cutStrips = strips.filter(s => s.outline);
  const rectangularCount = [element.props.children].flat(Infinity)
    .filter(n => n?.type === 'instancedMesh').reduce((sum, node) => sum + node.props.args[2], 0);
  assert.equal(meshes.length, cutStrips.length, 'Every nonrectangular cut has an actual extruded mesh');
  assert.equal(rectangularCount + meshes.length, field.length, 'No whole board disappears from rendering');
  meshes.forEach((mesh, i) => {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const position = geometry.getAttribute('position');
    const face = cutStrips[i].outline.map(p => ({ x: p[0], y: p[1] }));
    let topArea = 0;
    for (let j = 0; j < position.count; j += 3) {
      if (![0, 1, 2].every(k => Math.abs(position.getY(j + k) - 5) < 2e-6)) continue;
      const triangle = [0, 1, 2].map(k => ({ x: position.getX(j + k) + center[0], y: position.getZ(j + k) + center[1] }));
      topArea += area(triangle);
      for (const trim of boards.filter(b => b.kind !== 'field-board')) near(overlap(triangle, trim.footprint), 0, 'Actual top mesh clears trim', 1e-6);
    }
    near(topArea, area(face), 'Mesh top retains exact clipped face area', 2e-6);
    near(mesh.geometry.boundingBox.min.y, 5 - deck.deckBoardThicknessFt, 'Cut mesh has real board thickness', 2e-6);
    cutMeshes++;
    geometry.dispose(); mesh.geometry.dispose(); mesh.material.dispose();
  });
  if (!angle) assert.ok(strips.every(s => !s.outline), 'Standard rectangular cuts retain the ordinary rectangular mesh path');
  if (angle && boardRun === 'projection') exact = { input, deck, boards };
  cases++;
}

const targets = [['D-R006-1', .5508439650988706, .3180299115313142], ['D-R039-2', .11906736028150533, .06874357251022545]];
for (const [id, length, width] of targets) {
  const board = exact.boards.find(b => b.id === id);
  assert.ok(board, `${id}: small real rip was not deleted`);
  assert.equal(board.footprint.length, 3, `${id}: a right triangle cannot become a rectangle`);
  near(board.lengthFt, length, 'Physical cut length preserved'); near(board.widthFt, width, 'Rip width preserved');
  near(area(board.footprint), length * width / 2, 'Only the triangular area is installed');
}
assert.deepEqual(['field-board', 'picture-frame', 'breaker'].map(kind => exact.boards.filter(b => b.kind === kind).length), [75, 12, 2]);
const materials = calculateEstimate('decks', exact.input).materials;
const boardIds=new Set(exact.boards.map(board=>'M-'+board.id));
const stock = materials.filter(m => m.cutPlan?.boards.some(b => b.cuts.some(c => boardIds.has(c.id))));
assert.deepEqual(stock.map(m => [m.quantity, m.stockRecommendation]), [[23, '20 ft stock'], [1, '16 ft stock']], 'Triangle clipping must not change purchasable stock');
const allCuts=stock.flatMap(m=>m.cutPlan.boards.flatMap(b=>b.cuts));
assert.deepEqual(allCuts.map(c=>c.id).sort(),[...boardIds].sort(),'The stock cut register contains every installed board exactly once');
const cuts=allCuts.filter(c=>c.id.startsWith('M-D-R'));
assert.ok(cuts.every(c=>c.location.startsWith('Main deck field decking')));
const physicalLengths = exact.boards.filter(b => b.kind === 'field-board').map(b => b.lengthFt).sort((a, b) => a - b);
const orderedLengths = cuts.map(c => c.lengthFt).sort((a, b) => a - b);
assert.equal(orderedLengths.length, physicalLengths.length, 'Every field piece, including both triangles, stays in the stock cut plan');
orderedLengths.forEach((length,i)=>near(length,physicalLengths[i],'Scheduled field cuts retain the exact long points'));

const assembly = buildConstructionAssembly(exact.input);
const drawing = buildConstructionDrawingSet(exact.input, materials, { mode: 'crew', computedItems: materials });
for (const [id] of targets) {
  const part = assembly.parts.find(p => p.id === 'M-' + id);
  assert.deepEqual(part.footprint, exact.boards.find(b => b.id === id).footprint, 'Assembly uses the exact triangular footprint');
  const sheet = drawing.sheets.find(s => s.purpose === 'decking');
  const view = sheet.views.find(v => v.projection === 'plan' && v.partIds.includes(part.id));
  const outline = sheet.entities.find(e => e.type === 'polyline' && e.sourcePartId === part.id && e.graphicRole === 'part-outline');
  assert.equal(outline.points.length, 3, 'CAD must not restore the missing fourth corner');
  outline.points.forEach((p, i) => {
    near((p.x - view.originPaper.x) / view.pointsPerFt + view.modelOrigin.x, part.footprint[i].x, 'CAD triangle X');
    near((p.y - view.originPaper.y) / view.pointsPerFt + view.modelOrigin.y, part.footprint[i].y, 'CAD triangle Y');
  });
}
if (process.env.FIELD_RIP_QA_DIR) {
  const output = path.resolve(process.env.FIELD_RIP_QA_DIR); fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'rotated-field-rip-assembly.json'), JSON.stringify(assembly, null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'rotated-field-rip-result.json'), JSON.stringify({ cases, cutMeshes, checkedPairs,
    physicalFieldPieces: physicalLengths.length, stock: stock.map(m => ({ name: m.name, quantity: m.quantity, stock: m.stockRecommendation })),
    triangleIds: targets.map(t => 'M-' + t[0]), status: 'passed' }, null, 2) + '\n');
}
console.log(`PASS rotated triangular field rips: ${cases} layouts, ${checkedPairs} independent overlap pairs, ${cutMeshes} actual clipped meshes, exact CAD and unchanged complete stock cuts`);
