/** R4 crew-set behavior and numerical geometry regression. Optional CAD_QA_DIR
 * writes synthetic PDF/DXF/assembly fixtures for independent round-trip QA. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-project-ts.cjs');
const { SERVICES } = load('src/data/services');
const { calculateEstimate } = load('src/lib/estimate');
const { buildConstructionAssembly } = load('src/lib/constructionAssembly');
const { buildConstructionDrawingSet } = load('src/lib/constructionCad');
const { buildProjectConstructionDrawingSet } = load('src/lib/constructionProjectCad');
const { constructionVectorPdf, constructionDxf, selectConstructionSheets } = load('src/lib/constructionCadExport');
const { sheetPrimitives, constructionSheetSvg, cadText, cadFeet, dimensionGeometry } = load('src/lib/constructionCadScene');
const { makeConsultationProject } = load('src/lib/consultationProject');
const { createEstimateHandoff } = load('src/lib/estimatingBridge');
const { planRenaissanceCoverWalls } = load('src/lib/renaissanceCoverWallLayout');
const defaults = SERVICES.find(s => s.slug === 'decks').defaults;
const rectangle = (w, d) => JSON.stringify([{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }]);
const base = { ...defaults, deckShape: rectangle(16, 12), deckHeight: 5, boardRun: 'width', pictureFrameCount: 2, breakerBoardCount: 1,
  stairCount: 1, stairEdgeIndex: 2, stairOffset: 6, stairWidth: 4, stairRailingLeft: true, stairRailingRight: true,
  stairLandingSurface: 'bare-ground', stairLandingDepthFt: 4, stairLandingThicknessIn: 4, footingDiameterIn: 18, footingDepthIn: 12,
  railCoverage: JSON.stringify([{ edgeIndex: 1, start: 0, end: 12 }, { edgeIndex: 2, start: 0, end: 16 }, { edgeIndex: 3, start: 0, end: 12 }]),
  poJobName: 'Crew plan verification example', jobAddress: 'Synthetic geometry fixture', customerPhone: '' };
const quiet = { ...base, stairCount: 0, stairEdgeIndex: -1, additionalStairs: '[]', railCoverage: '[]', railingEdges: '[]', stairRailingLeft: false, stairRailingRight: false };
const complex = { ...base, deckShape: JSON.stringify([{ x: 4, y: 3 }, { x: 4, y: 15 }, { x: 12, y: 15 }, { x: 12, y: 11 }, { x: 20, y: 11 }, { x: 20, y: 3 }]),
  stairEdgeIndex: 1, stairOffset: 2, additionalStairs: JSON.stringify([{ edgeIndex: 4, offset: 2, width: 4, left: false, right: true }]),
  railCoverage: JSON.stringify([{ edgeIndex: 0, start: 0, end: 12 }, { edgeIndex: 1, start: 0, end: 8 }]),
  multiTierEnabled: true, lowerDeckShape: rectangle(10, 8), lowerDeckHeight: 2, lowerStairEdgeIndex: -1, lowerAdditionalStairs: '[]' };
const rotated = { ...base, deckShape: JSON.stringify(JSON.parse(rectangle(16, 12)).map(p => ({ x: p.x * Math.cos(.3) - p.y * Math.sin(.3) + 2, y: p.x * Math.sin(.3) + p.y * Math.cos(.3) - 3 }))) };
const initial = makeConsultationProject('crew-synthetic-fixture');
const enclosureValues = { ...base, deckingMaterial: 'TimberTech Legacy - Ashwood', patioCanLightCount: 4, patioFanCount: 1, patioFanLight: true };
const project = { ...initial, kind: 'covered-deck', values: enclosureValues, coverFamily: 'Moderno', coverScreenStyle: 'elite-add-a-room', coverWidthFt: 16, coverProjectionFt: 12, coverHeightFt: 9 };
const skirt = { ...base, skirtingEnabled: true, skirtingStairsEnabled: true, skirtingGradeConfirmed: true, skirtingMaterial: 'kdat', skirtingOrientation: 'horizontal',
  skirtingEdges: JSON.stringify([1, 2, 3]), skirtingGrades: JSON.stringify([{ edgeIndex: 1, startFt: 3.75, endFt: 4.25 }, { edgeIndex: 2, startFt: 4.25, endFt: 3.75 }, { edgeIndex: 3, startFt: 3.75, endFt: 3.75 }]) };
const many = { ...quiet, deckShape: rectangle(24, 24), deckAttachment: 'freestanding', stairCount: 8, stairEdgeIndex: 0, stairOffset: 3,
  additionalStairs: JSON.stringify([{ edgeIndex: 0, offset: 14, width: 4 }, ...[1, 2, 3].flatMap(edgeIndex => [3, 14].map(offset => ({ edgeIndex, offset, width: 4 })))]), stairLandingSurface: 'bare-ground' };
const cases = [['sample', base], ['complex', complex], ['rotated', rotated], ['subfloor', { ...quiet, deckingSurface: 'subfloor' }], ['enclosure', enclosureValues, project], ['skirting', skirt], ['many-stairs', many], ['fascia-splice', { ...base, deckHeight: 9 }]];
const approx = (a, b, message, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, `${message}: ${a} != ${b}`);
const unplan = (p, v) => ({ x: (p.x - v.originPaper.x) / v.pointsPerFt + v.modelOrigin.x, y: (p.y - v.originPaper.y) / v.pointsPerFt + v.modelOrigin.y });
const same = (a, b) => a.length === b.length && a.every((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y) < 1e-7);
const area = points => Math.abs(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p.x * q.y - p.y * q.x; }, 0) / 2);
const projected = (point, view) => { const station = view.axis === 'station' ? (point.x - view.stationAxis.origin.x) * view.stationAxis.direction.x + (point.y - view.stationAxis.origin.y) * view.stationAxis.direction.y : point[view.axis];
  return { x: view.originPaper.x + (station - view.modelOrigin.x) * view.pointsPerFt, y: view.originPaper.y - (point.z - view.modelOrigin.y) * view.pointsPerFt }; };
function profileVertices(p) {
  const length = Math.hypot(p.axis.to.x - p.axis.from.x, p.axis.to.y - p.axis.from.y), ux = (p.axis.to.x - p.axis.from.x) / length, uy = (p.axis.to.y - p.axis.from.y) / length;
  const start = p.kind === 'stair-fascia' ? Math.min(...p.profile.map(q => q.stationFt)) : 0, thickness = (p.kind === 'stair-fascia' ? p.dressed.depthIn : p.dressed.widthIn) / 12;
  return [-.5, .5].map(side => p.profile.map(q => ({ x: p.axis.from.x + ux * (q.stationFt - start) - uy * thickness * side, y: p.axis.from.y + uy * (q.stationFt - start) + ux * thickness * side, z: q.elevationFt })));
}
const report = [];
for (const [name, values, project] of cases) {
  const materials = project ? createEstimateHandoff(project).materials : calculateEstimate('decks', values).materials;
  const before = JSON.stringify({ values, materials, project });
  const assembly = buildConstructionAssembly(values, { project });
  const drawing = buildProjectConstructionDrawingSet(values, materials, { project, computedItems: materials, revision: 'R4-QA' });
  assert.equal(JSON.stringify({ values, materials, project }), before, `${name}: drawing changed saved input/order`);
  assert.equal(drawing.documentMode, 'crew');
  if (name !== 'many-stairs') assert.ok(drawing.sheets.length <= (project ? 10 : 7), `${name}: default crew set expanded into registers`);
  if (name !== 'many-stairs') {
    const physicalPurposes = drawing.sheets.map(s => s.purpose).filter(p => p !== 'cover');
    assert.equal(new Set(physicalPurposes).size, physicalPurposes.length, 'One sheet per physical drawing purpose');
  }
  const expected = ['overview', ...(project ? ['cover'] : []), 'decking', 'framing', 'elevation', 'footings', ...(assembly.parts.some(p => p.kind === 'stair-stringer') ? ['stairs'] : []), ...(assembly.parts.some(p => ['rail-post', 'rail', 'gate', 'picket', 'glass', 'cable', 'drink-rail'].includes(p.kind)) ? ['railing'] : [])];
  assert.deepEqual([...new Set(drawing.sheets.map(s => s.purpose))].sort(), expected.sort());
  if (name === 'sample') assert.equal(drawing.sheets.length, 7);
  if (name === 'sample') {
    const proposedSupportLines = drawing.sheets.flatMap(s => s.entities).filter(e => e.layer === 'PROPOSED' && e.sourcePartId);
    assert.ok(proposedSupportLines.length > 0, 'Studio intermediate stair support is visible on the crew drawing set');
    assert.ok(drawing.sheets.filter(s => ['overview', 'framing', 'elevation', 'stairs'].includes(s.purpose)).some(s =>
      s.entities.some(e => e.layer === 'PROPOSED')), 'Support beam reaches an applicable overall, framing, elevation or stair view');
  }
  if (name === 'enclosure') assert.equal(drawing.sheets.filter(s => s.purpose === 'cover').length, 3, 'Crew planbook includes cover overview and elevations');
  assert.ok(!drawing.sheets.some(s => /REGISTER|INDEX|MATRIX|SCHEDULE|ELITE.*WALL/i.test(s.title)), 'No default appendix or enclosure booklet');
  assert.ok(assembly.parts.every(p => drawing.assemblyPartIds.includes(p.id)));
  assert.deepEqual(drawing.assemblyConnectionIds, assembly.connections.map(c => c.id));
  for (const part of assembly.parts) {
    let exact = false;
    for (const sheet of drawing.sheets) for (const view of sheet.views ?? []) {
      if (view.projection !== 'plan' || !view.partIds.includes(part.id) || view.clip) continue;
      exact ||= sheet.entities.some(e => e.type === 'polyline' && e.sourcePartId === part.id && e.graphicRole === 'part-outline' && same(e.points.map(p => unplan(p, view)), part.footprint));
    }
    assert.ok(exact, `${name}: no exact full physical footprint for ${part.id}`);
  }
  for (const connection of assembly.connections) {
    let exact = false;
    for (const sheet of drawing.sheets) for (const view of sheet.views ?? []) {
      if (view.projection !== 'plan' || !view.connectionIds.includes(connection.id)) continue;
      exact ||= sheet.entities.some(e => e.type === 'circle' && e.sourceConnectionId === connection.id && e.graphicRole === 'connection-location' &&
        Math.hypot(unplan(e.center, view).x - connection.point.x, unplan(e.center, view).y - connection.point.y) < 1e-7);
    }
    assert.ok(exact, `${name}: connection anchor moved or disappeared: ${connection.id}`);
    assert.ok(drawing.sheets.some(s => s.hardware?.some(h => h.connectionIds.includes(connection.id))), 'Every connection has inline hardware allowance metadata');
  }
  for (const sheet of drawing.sheets) {
    assert.equal(sheet.width, 1224); assert.equal(sheet.height, 792);
    for (const view of sheet.views ?? []) approx(view.pointsPerFt, 864 / sheet.scale, 'No unannounced inset scale');
    for (const row of sheet.hardware ?? []) {
      const connections = assembly.connections.filter(c => row.connectionIds.includes(c.id));
      for (const item of row.items) approx(item.quantity, connections.flatMap(c => c.hardware).filter(h => h.name === item.name && h.unit === item.unit).reduce((sum, h) => sum + h.quantity, 0), 'On-sheet installed hardware quantity');
      const printed = sheet.entities.filter(e => e.type === 'text').map(e => e.text).join(' ').replace(/\s+/g, ' ');
      assert.ok(printed.includes(row.key + '  ' + row.kind) || sheet.entities.some(e => e.type === 'text' && e.text.startsWith(row.key + '  ')), `${name}/${sheet.id}: inline hardware key was dropped`);
      for (const item of row.items) assert.ok(printed.includes(cadText(`${Number(item.quantity.toFixed(3))} ${item.unit} ${item.name}`).replace(/\s+/g, ' ')), `${name}/${sheet.id}: hardware quantity/name not printed`);
    }
    for (const e of sheetPrimitives(sheet, drawing.blocks)) {
      if (e.type === 'text') assert.ok(e.height >= 7.5, `${name}/${sheet.id}: text below print minimum`);
      const points = e.type === 'line' ? [e.a, e.b] : e.type === 'polyline' ? e.points : e.type === 'circle' ? [e.center] : [e.at];
      assert.ok(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), 'Finite scene geometry');
    }
  }
  // Courier text has a fixed .6em advance. Rotate its conservative ascent /
  // descent box into paper coordinates, then check the actual dimension text
  // against every stair hardware key (the former continuation-page collision).
  const textBox = e => {
    const width = e.text.length * e.height * .6, left = e.align === 'center' ? -width / 2 : e.align === 'right' ? -width : 0;
    const angle = (e.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const corners = [[left, -e.height], [left + width, -e.height], [left + width, e.height * .25], [left, e.height * .25]].map(([x, y]) => ({ x: e.at.x + x * c - y * s, y: e.at.y + x * s + y * c }));
    return { x0: Math.min(...corners.map(p => p.x)), x1: Math.max(...corners.map(p => p.x)), y0: Math.min(...corners.map(p => p.y)), y1: Math.max(...corners.map(p => p.y)) };
  };
  for (const sheet of drawing.sheets.filter(s => s.purpose === 'stairs')) {
    const dimensions = sheet.entities.filter(e => e.type === 'dimension').flatMap(dimensionGeometry).filter(e => e.type === 'text');
    for (const key of sheet.entities.filter(e => e.type === 'text' && e.graphicRole === 'connection-tag')) for (const label of dimensions) {
      const a = textBox(key), b = textBox(label);
      assert.ok(a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1, `${name}/${sheet.id}: ${key.text} overlaps dimension ${label.text}`);
    }
  }
  for (const sheet of drawing.sheets.filter(s => s.purpose === 'railing')) {
    const captions = sheet.entities.filter(e => e.type === 'text' && /GUARD RUNS/.test(e.text));
    const lines = sheet.entities.filter(e => e.type === 'dimension').flatMap(dimensionGeometry).filter(e => e.type === 'line');
    for (const caption of captions) for (const line of lines) {
      const b = textBox(caption), horizontal = Math.abs(line.a.y - line.b.y) < 1e-7 && line.a.y > b.y0 && line.a.y < b.y1 && Math.max(line.a.x, line.b.x) > b.x0 && Math.min(line.a.x, line.b.x) < b.x1;
      const vertical = Math.abs(line.a.x - line.b.x) < 1e-7 && line.a.x > b.x0 && line.a.x < b.x1 && Math.max(line.a.y, line.b.y) > b.y0 && Math.min(line.a.y, line.b.y) < b.y1;
      assert.ok(!horizontal && !vertical, `${name}/${sheet.id}: dimension crosses the guard-run caption`);
    }
  }
  for (const sheet of drawing.sheets.filter(s => ['framing', 'elevation'].includes(s.purpose))) {
    const selected = sheet.entities.filter(e => e.type === 'text' && (sheet.purpose === 'framing' ? /^(FLAT:|CARRIERS:|HATCH =)/.test(e.text) : e.graphicRole === 'part-tag'));
    for (let a = 0; a < selected.length; a++) for (let b = a + 1; b < selected.length; b++) {
      const p = textBox(selected[a]), q = textBox(selected[b]);
      assert.ok(p.x1 <= q.x0 || p.x0 >= q.x1 || p.y1 <= q.y0 || p.y0 >= q.y1, `${name}/${sheet.id}: support notes or projected post tags overlap`);
    }
  }
  const elevation = drawing.sheets.find(s => s.purpose === 'elevation');
  let elevationParts = 0, orderedProfiles = 0, endOnProfiles = 0;
  for (const part of assembly.parts) {
    const view = elevation.views.find(v => v.partIds.includes(part.id)), outlines = elevation.entities.filter(e => e.type === 'polyline' && e.sourcePartId === part.id && e.graphicRole === 'part-outline');
    assert.ok(view, 'Elevation retains the source part association');
    assert.ok(outlines.some(e => area(e.points) > 1e-7), `${name}: omitted/collapsed elevation part ${part.id}`); elevationParts++;
    if (part.profile && ['stair-stringer', 'stair-fascia'].includes(part.kind)) {
      const faces = profileVertices(part).map(face => face.map(p => projected(p, view)));
      for (const face of faces.filter(f => area(f) > 1e-7)) { assert.ok(outlines.some(e => same(e.points, face)), `${name}: stepped profile replaced/moved for ${part.id}`); orderedProfiles++; }
    }
    if (part.profile && part.kind.startsWith('skirt-') && part.vertices?.length === part.profile.length * 2) {
      const faces = [part.vertices.slice(0, part.profile.length), part.vertices.slice(part.profile.length)].map(face => face.map(p => projected(p, view)));
      const visible = faces.filter(f => area(f) > 1e-7);
      if (visible.length) for (const face of visible) { assert.ok(outlines.some(e => same(e.points, face)), `${name}: concave skirt profile was convexified`); orderedProfiles++; }
      else { const expected = part.vertices.map(p => projected(p, view)), actual = outlines.flatMap(e => e.points);
        for (const axis of ['x', 'y']) { approx(Math.min(...actual.map(p => p[axis])), Math.min(...expected.map(p => p[axis])), 'End-on skirt min extent'); approx(Math.max(...actual.map(p => p[axis])), Math.max(...expected.map(p => p[axis])), 'End-on skirt max extent'); }
        endOnProfiles++;
      }
    }
  }
  const finish = drawing.sheets.find(s => s.purpose === 'decking');
  let checkedFinishTags = 0;
  for (const tag of finish.entities.filter(e => e.type === 'text' && e.graphicRole === 'part-tag')) {
    const part = assembly.parts.find(p => p.id === tag.sourcePartId);
    if (!part || part.kind === 'fascia') continue; // fascia uses external leaders
    const view = finish.views.find(v => v.partIds.includes(part.id)), angle = (tag.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle), half = tag.text.length * tag.height * .6 / 2;
    const printed = [[-half, -tag.height * 1.01], [half, -tag.height * 1.01], [half, tag.height * .4], [-half, tag.height * .4]]
      .map(([x, y]) => unplan({ x: tag.at.x + c * x - s * y, y: tag.at.y + s * x + c * y }, view));
    const contains = q => { let inside = false; for (let i = 0, j = part.footprint.length - 1; i < part.footprint.length; j = i++) { const a = part.footprint[i], b = part.footprint[j];
      if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    } return inside; };
    assert.ok(printed.every(contains), `${name}: selected finish tag crosses actual clipped edge ${part.id}`);
    assert.ok(tag.text.endsWith(cadFeet(part.cutLengthFt * 12)), `${name}: readable finish tag must retain its actual cut length`); checkedFinishTags++;
  }
  if (name === 'sample' || name === 'rotated') assert.ok(checkedFinishTags > 15, 'Keep meaningful selected board identification');
  if (name === 'rotated') {
    const triangular = assembly.parts.filter(p => p.kind === 'field-board' && p.footprint.length === 3);
    assert.ok(triangular.length >= 2, 'Regression must retain actual triangular board ends');
    assert.ok(triangular.some(p => !finish.entities.some(e => e.type === 'text' && e.sourcePartId === p.id)), 'Tiny triangular pieces remain identified in source/CSV instead of overprinting an edge');
  }
  const finishTags = new Set(finish.entities.filter(e => e.type === 'text' && e.graphicRole === 'part-tag').map(e => e.sourcePartId));
  for (const part of assembly.parts.filter(p => ['field-board', 'picture-frame', 'breaker', 'subfloor', 'fascia'].includes(p.kind))) {
    if (finishTags.has(part.id) && part.kind !== 'fascia') continue;
    const group = finish.cutGroups.find(g => g.partIds.includes(part.id));
    assert.ok(group?.printed, `${name}: untagged/fascia cut dimensions must remain on the sheet: ${part.id}`);
    approx(group.lengthFt, part.cutLengthFt, 'On-sheet grouped length uses source cut');
    assert.equal(group.quantity, group.partIds.length);
    assert.ok(finish.entities.some(e => e.type === 'text' && e.text.includes(cadFeet(part.cutLengthFt * 12))), 'Grouped cut length visibly printed');
  }
  if (name === 'sample') {
    const overview = drawing.sheets.find(s => s.purpose === 'overview'), view = overview.views.find(v => v.id === 'C101-M');
    const dimensions = overview.entities.filter(e => e.type === 'dimension').map(e => ({ a: unplan(e.a, view), b: unplan(e.b, view), measuredIn: e.measuredIn }));
    const postY=assembly.parts.find(p=>p.kind==='post').axis.from.y;
    for (const [axis, from, to] of [['x', 0, 2], ['x', 14, 16], ['y', 0, postY], ['y', postY, 12]]) {
      const explicit=overview.entities.filter(e=>e.type==='text').map(e=>e.text).join(' ');
      const note=axis==='y'&&explicit.includes('POST C/L Y from plan MIN Y')&&explicit.includes(cadFeet(postY*12));
      assert.ok(note||dimensions.some(d => Math.abs(d.a[axis] - from) < 1e-7 && Math.abs(d.b[axis] - to) < 1e-7 && Math.abs(d.measuredIn - (to - from) * 12) < 1e-7), `Physical post setout from outside datum ${axis}: ${from} to ${to}`);
    }
  }
  if (name === 'rotated') {
    const printed = drawing.sheets.find(s => s.purpose === 'overview').entities.filter(e => e.type === 'text').map(e => e.text).join(' ');
    assert.ok(printed.includes('POST C/L X from plan MIN X') && printed.includes('POST C/L Y from plan MIN Y'), 'Dense post centers retain explicit relative X/Y coordinates');
  }
  const framing = drawing.sheets.find(s => s.purpose === 'framing');
  const framingTags = framing.entities.filter(e => e.type === 'text' && e.graphicRole === 'part-tag');
  for (const tag of framingTags) {
    const part = assembly.parts.find(p => p.id === tag.sourcePartId);
    if (part && ['joist', 'rim'].includes(part.kind)) assert.ok(tag.text.endsWith(cadFeet(part.cutLengthFt * 12)), 'Joist/rim tags include actual cut lengths');
  }
  if (name === 'sample') assert.ok(framingTags.filter(t => assembly.parts.some(p => p.id === t.sourcePartId && p.kind === 'joist')).length >= 5, 'Framing retains meaningful cut labels');
  for (const p of assembly.parts.filter(p => p.kind === 'flat-nailer')) {
    assert.ok(framing.entities.some(e => e.type === 'polyline' && e.sourcePartId === p.id && e.layer === 'FINISH_SUPPORT' && e.graphicRole === 'part-outline'), 'Nailer visible on the framing sheet');
    assert.ok(framing.entities.some(e => e.layer === 'HATCH' && e.sourcePartId === p.id), 'Flat face is distinguished from upright framing');
  }
  for (const p of assembly.parts.filter(p => p.kind === 'support-carrier')) assert.ok(framing.entities.some(e => e.type === 'polyline' && e.sourcePartId === p.id && e.layer === 'HIDDEN'), 'Lowered carrier visible beneath flat support');
  const footingSheet = drawing.sheets.find(s => s.purpose === 'footings');
  for (const value of [18, 12]) assert.ok(footingSheet.entities.some(e => e.type === 'dimension' && Math.abs(e.measuredIn - value) < 1e-7), `Native ${value}-in footing dimension`);
  if (name === 'sample') for (const value of [48, 4]) assert.ok(footingSheet.entities.some(e => e.type === 'dimension' && Math.abs(e.measuredIn - value) < 1e-7), `Native ${value}-in landing dimension`);
  if (name === 'sample') assert.ok(footingSheet.entities.some(e => e.type === 'text' && /5\.3333/.test(e.text)), 'Net volume is distinct from ordered bags');
  for (const part of assembly.parts.filter(p => p.kind === 'landing')) {
    const sameType = assembly.parts.filter(p => p.kind === 'landing' && Math.abs(p.dressed.widthIn - part.dressed.widthIn) < 1e-7 && Math.abs(p.cutLengthFt - part.cutLengthFt) < 1e-7);
    const dimensions = drawing.sheets.filter(s => s.purpose === 'footings').flatMap(s => s.entities.filter(e => e.type === 'dimension' && sameType.some(p => p.id === e.sourcePartId)));
    for (const value of [part.dressed.widthIn, part.cutLengthFt * 12]) assert.ok(dimensions.some(d => Math.abs(d.measuredIn - value) < 1e-7), 'Aligned pad edge dimension, including rotated landings');
  }
  for (const id of new Set(assembly.parts.filter(p => p.kind === 'tread').map(p => p.assemblyId))) {
    const tread = assembly.parts.find(p => p.kind === 'tread' && p.assemblyId === id);
    assert.ok(drawing.sheets.filter(s => s.purpose === 'stairs').some(s => s.entities.some(e => e.type === 'dimension' && e.sourcePartId === tread.id && Math.abs(e.measuredIn - tread.cutLengthFt * 12) < 1e-7)), 'Actual tread width is dimensioned');
  }
  if (name === 'skirting') assert.ok(endOnProfiles > 0, 'Skirt regression must exercise actual end-on thickness faces');
  if (name === 'fascia-splice') assert.ok(assembly.parts.filter(p => p.kind === 'stair-fascia').length >= 4, 'Fascia projection exercises multiple stock segments');
  if (name === 'many-stairs') {
    assert.equal(new Set(assembly.parts.filter(p => p.kind === 'stair-stringer').map(p => p.assemblyId)).size, 8);
    assert.equal(drawing.sheets.filter(s => s.purpose === 'stairs').length, 4, 'At most two readable flight panels per continuation');
    assert.equal(drawing.sheets.filter(s => s.purpose === 'footings').length, 1, 'Same-size pads are grouped across orientations');
    for (const s of drawing.sheets.filter(s => s.purpose === 'stairs')) for (const v of s.views) assert.ok(v.pointsPerFt > 0 && v.pointsPerFt <= 864 / 8);
  }
  const dxf = constructionDxf(drawing), pdf = constructionVectorPdf(drawing);
  assert.ok(!/NaN|Infinity/.test(dxf)); assert.ok(!Buffer.from(pdf).toString('latin1').includes('/Subtype /Image'));
  const snapshot = JSON.stringify(drawing), current = selectConstructionSheets(drawing, [framing.id]);
  assert.equal(JSON.stringify(drawing), snapshot, 'Current-sheet selection mutated the all-sheet scene');
  assert.equal(current.sheets.length, 1); assert.equal(current.sheets[0], framing, 'Current export must use the reviewed scene');
  assert.equal((constructionDxf(current).match(/\nLAYOUT\n/g) || []).length, 2, 'Current DXF has one print layout plus Model');
  if (name === 'enclosure') {
    const overview = drawing.sheets.find(s => s.purpose === 'overview');
    const cover = planRenaissanceCoverWalls(assembly.tiers[0].deck, project, [0, 0], Number(values.deckHeight));
    const roof = overview.entities.find(e => e.sourcePartId === 'E-ROOF' && e.type === 'polyline');
    assert.ok(roof && roof.layer === 'HIDDEN', 'Open roof envelope retains deck visibility');
    const view = overview.views.find(v => v.partIds.includes('E-ROOF')), model = roof.points.map(p => unplan(p, view));
    approx(Math.max(...model.map(p => p.x)) - Math.min(...model.map(p => p.x)), cover.plan.roofWidthFt, 'Cover actual roof width');
    assert.equal(overview.entities.filter(e => /^E-L\d+$/.test(e.sourcePartId ?? '') && e.graphicRole === 'part-outline').length, 5);
    assert.ok(!assembly.parts.some(p => p.kind === 'rail' && /^M-RL/.test(p.assemblyId)), 'No ghost enclosure-edge level rails');
  }
  if (process.env.CAD_QA_DIR) {
    const dir = path.resolve(process.env.CAD_QA_DIR); fs.mkdirSync(dir, { recursive: true }); const stem = 'construction-crew-' + name;
    fs.writeFileSync(path.join(dir, stem + '.pdf'), pdf); fs.writeFileSync(path.join(dir, stem + '.dxf'), dxf);
    fs.writeFileSync(path.join(dir, stem + '-manifest.json'), JSON.stringify({ mode: drawing.documentMode, sheets: drawing.sheets.map(s => ({ id: s.id, title: s.title, purpose: s.purpose, scale: s.scale })),
      parts: assembly.parts.length, contacts: assembly.connections.length, hardware: drawing.sheets.map(s => ({ sheet: s.id, rows: s.hardware ?? [] })), issues: drawing.issues, warnings: drawing.warnings }, null, 2));
    fs.writeFileSync(path.join(dir, stem + '-assembly.json'), JSON.stringify(assembly)); fs.writeFileSync(path.join(dir, stem + '-values.json'), JSON.stringify(values));
    drawing.sheets.forEach(s => fs.writeFileSync(path.join(dir, stem + '-' + s.id + '.svg'), constructionSheetSvg(s, drawing.blocks)));
    if (name === 'sample') { fs.writeFileSync(path.join(dir, 'construction-crew-current.pdf'), constructionVectorPdf(current)); fs.writeFileSync(path.join(dir, 'construction-crew-current.dxf'), constructionDxf(current)); }
  }
  report.push({ fixture: name, mode: drawing.documentMode, sheets: drawing.sheets.length, purposes: drawing.sheets.map(s => s.purpose), parts: assembly.parts.length, contacts: assembly.connections.length,
    exactPlanFootprints: assembly.parts.length, exactPlanContactAnchors: assembly.connections.length, elevationParts, orderedProfileFaces: orderedProfiles, endOnProfileFallbacks: endOnProfiles,
    nativeDimensions: drawing.sheets.reduce((n, s) => n + s.entities.filter(e => e.type === 'dimension').length, 0), allInlineHardwarePrinted: true, unchangedSavedInputs: true });
}
const bare = buildConstructionDrawingSet(quiet, calculateEstimate('decks', quiet).materials);
assert.deepEqual(bare.sheets.map(s => s.purpose), ['overview', 'decking', 'framing', 'elevation', 'footings'], 'Nonapplicable stairs and rails are omitted');
const detail = buildConstructionDrawingSet(quiet, calculateEstimate('decks', quiet).materials, { mode: 'detail' });
assert.equal(detail.documentMode, 'detail'); assert.ok(detail.sheets.length > bare.sheets.length); assert.ok(detail.sheets.some(s => /CUT \+ ENDPOINT INDEX/.test(s.title)), 'Detailed register remains available');
const handoffMaterials = calculateEstimate('decks', base).materials;
const savedOrder = handoffMaterials.map(m => /Post brackets/.test(m.name) ? { ...m, quantity: 77 } : m);
const saved = buildConstructionDrawingSet(base, savedOrder, { computedItems: handoffMaterials });
assert.ok(saved.warnings.some(s => /saved edits/.test(s))); assert.equal(saved.modelFacts[0].postCount, bare.modelFacts[0].postCount, 'Saved purchasing edit does not change installed posts');
console.log('PASS compact crew CAD: seven requested purposes, precise physical footprints/contact anchors, inline hardware, native dimensions, current/all export and optional detail');
console.log(JSON.stringify(report));
if (process.env.CAD_QA_DIR) fs.writeFileSync(path.join(path.resolve(process.env.CAD_QA_DIR), 'crew-geometry-audit.json'), JSON.stringify({ fixtures: report, optionalDetailPreserved: true, currentSheetExportPreservesScene: true }, null, 2));
