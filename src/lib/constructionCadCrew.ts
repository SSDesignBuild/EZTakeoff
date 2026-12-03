import { screenEntriesForRun,screenRunPieces,screenWallClearanceOffset } from './screenWallScope';
import { wallTreatment,wallUprights,wallOpenView } from './enclosurePerimeter';
import { postPrismProjection } from './postBearing';
/** Compact field drawings. Every installed outline and contact anchor is a
 * projection of ConstructionAssembly; this module does not plan physical work. */
import type { ConstructionAssembly, ConstructionPart, ConstructionConnection, ConstructionTier } from './constructionAssembly';
import type { ConsultationProject } from './consultationProject';
import type { MaterialItem } from './types';
import { planRenaissanceCoverWalls } from './renaissanceCoverWallLayout';
import { currentEliteSunroomSettings, eliteWallSections, eliteWallBlockingIssues, eliteWallDimensionWarnings } from './eliteSunroomStudio';
import { sunroomDoorRect } from './sunroomSectionGeometry';
import { ELITE_CATALOG_PROFILES } from './eliteAddARoomExtrusions';
import { getCoverVisualProduct } from '../data/visualCatalog';
import { planLightingAddons } from './lightingAddons';
import { tagConstructionParts, clipConstructionPolygon } from './constructionCadInstaller';
import { planConstructionStair } from './constructionStairs';
import { planIntermediateStairProposal } from './stairIntermediateProposal';
import { cadFeet, line, poly, text, wrapped, dimension, dimensionGeometry,
  type CadPoint, type CadLayer, type CadText, type CadView, type ConstructionDrawingSet, type ConstructionSheet, type ConstructionSheetPurpose } from './constructionCadScene';

type Part = ConstructionPart;
type Connection = ConstructionConnection;
type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
type Box = { x: number; y: number; width: number; height: number };
type Point3 = { x: number; y: number; z: number };
interface CrewContext { set: ConstructionDrawingSet; newSheet: (title: string, scale: number, id?: string) => ConstructionSheet }
const SCALES = [8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768];
const fitScale = (n: number) => SCALES.find(v => v >= n) ?? Math.ceil(n / 96) * 96;
const bounds = (points: CadPoint[]): Bounds => points.length ? { minX: Math.min(...points.map(p => p.x)), minY: Math.min(...points.map(p => p.y)), maxX: Math.max(...points.map(p => p.x)), maxY: Math.max(...points.map(p => p.y)) } : { minX: 0, minY: 0, maxX: 1, maxY: 1 };
const center = (points: CadPoint[]): CadPoint => ({ x: points.reduce((a, p) => a + p.x, 0) / points.length, y: points.reduce((a, p) => a + p.y, 0) / points.length });
const unique = (values: number[]) => [...values].sort((a, b) => a - b).filter((v, i, a) => !i || Math.abs(v - a[i - 1]) > 1e-7);
const ft = (value: number) => cadFeet(value * 12);
const inches = (value: number) => `${Number(value.toFixed(3))} in`;
const kindName = (kind: string) => kind.replace(/-/g, ' ');
const layerFor = (part: Part): CadLayer => ({ footing: 'FOOTINGS', post: 'POSTS', beam: 'BEAMS', joist: 'JOISTS', rim: 'RIMS', 'flat-nailer': 'FINISH_SUPPORT',
  'nailer-carrier': 'JOISTS', 'support-carrier': 'JOISTS', 'field-board': 'DECKING', subfloor: 'DECKING', 'picture-frame': 'DECK_JOINT', breaker: 'DECK_JOINT', fascia: 'RIMS',
  'stair-header': 'RIMS', 'stair-stringer': 'STAIRS', tread: 'DECKING', riser: 'RIMS', 'stair-fascia': 'RIMS', landing: 'LANDING', 'rail-post': 'RAILING', rail: 'RAILING',
  picket: 'RAILING', glass: 'RAILING', cable: 'RAILING', 'drink-rail': 'RAILING', 'skirt-board': 'DECKING', 'skirt-support': 'JOISTS', gate: 'RAILING' } as Record<string, CadLayer>)[part.kind] ?? 'OUTLINE';
const isFinish = (p: Part) => ['field-board', 'picture-frame', 'breaker', 'subfloor', 'fascia'].includes(p.kind);
const isFraming = (p: Part) => ['joist', 'rim', 'beam', 'flat-nailer', 'nailer-carrier', 'nailer-support', 'support-carrier'].includes(p.kind);
const isStair = (p: Part) => ['stair-stringer', 'stair-header', 'tread', 'riser', 'stair-fascia', 'landing'].includes(p.kind);
const isRail = (p: Part) => ['rail-post', 'rail', 'picket', 'glass', 'cable', 'drink-rail', 'gate'].includes(p.kind);
const isSkirt = (p: Part) => ['skirt-board', 'skirt-support'].includes(p.kind);
const connectionPurpose = (c: Connection): ConstructionSheetPurpose =>
  c.kind === 'post-base' ? 'footings' : /skirt/.test(c.kind) ? 'elevation' : /rail|gate/.test(c.kind) ? 'railing' : /stringer|tread|riser/.test(c.kind) ? 'stairs' :
    /board/.test(c.kind) ? 'decking' : 'framing';
const connectionTitle = (kind: string) => ({ 'post-base': 'POST BASE / ANCHOR', 'post-to-beam': 'POST / BEAM', 'joist-end': 'JOIST ENDS',
  'joist-to-beam': 'JOIST / BEAM', 'deck-board-bearing': 'BOARD / SUPPORT', 'board-fastener-allowance': 'BOARD FASTENERS',
  'flat-nailer-direct': 'NAILER / JOIST OR RIM', 'flat-support-bearing': 'NAILER / CARRIER', 'support-carrier-end': 'CARRIER ENDS',
  'stringer-to-rim': 'STRINGER TOP', 'tread-to-stringer': 'TREAD / STRINGER', 'riser-to-support': 'RISER / SUPPORT',
  'rail-post-mount': 'RAIL POST BASE', 'rail-to-post': 'RAIL / POST' } as Record<string, string>)[kind] ?? kindName(kind).toUpperCase();

function panels(count: number, y = 157, height = 434): Box[] {
  const gap = 72, total = 798, width = (total - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: 91 + i * (width + gap), y, width, height }));
}
function tierBounds(tier: ConstructionTier, parts: Part[]) { return bounds([...tier.deck.points, ...parts.flatMap(p => p.footprint)]); }
function fittedScale(extents: Bounds[], boxes: Box[], min = 16) {
  return fitScale(Math.max(min, ...extents.flatMap((b, i) => [(b.maxX - b.minX) * 864 / boxes[i].width, (b.maxY - b.minY) * 864 / boxes[i].height])));
}
function planView(sheet: ConstructionSheet, id: string, extent: Bounds, box: Box, parts: Part[], connections: Connection[] = []) {
  const f = 864 / sheet.scale, origin = { x: box.x + (box.width - (extent.maxX - extent.minX) * f) / 2, y: box.y + (box.height - (extent.maxY - extent.minY) * f) / 2 };
  const view: CadView = { id, projection: 'plan', originPaper: origin, modelOrigin: { x: extent.minX, y: extent.minY }, pointsPerFt: f,
    partIds: parts.map(p => p.id), connectionIds: connections.map(c => c.id) };
  sheet.views = [...(sheet.views ?? []), view];
  return { view, at: (p: CadPoint): CadPoint => ({ x: origin.x + (p.x - extent.minX) * f, y: origin.y + (p.y - extent.minY) * f }) };
}
function outline(sheet: ConstructionSheet, part: Part, at: (p: CadPoint) => CadPoint, hidden = false, width?: number, clip?: Bounds) {
  const points = clip ? clipConstructionPolygon(part.footprint, clip) : part.footprint;
  if (points.length < 3) return;
  sheet.entities.push({ type: 'polyline', points: points.map(at), closed: true, layer: hidden ? 'HIDDEN' : layerFor(part), width,
    sourcePartId: part.id, graphicRole: clip ? 'part-fragment' : 'part-outline' });
}
function hatch(sheet: ConstructionSheet, points: CadPoint[], sourcePartId?: string, gap = 9) {
  const sums = points.map(p => p.x + p.y), min = Math.min(...sums), max = Math.max(...sums), step = Math.min(gap, Math.max(.1, (max - min) / 3));
  for (let c = min + step / 2; c < max; c += step) {
    const hits: CadPoint[] = [];
    points.forEach((p, i) => { const q = points[(i + 1) % points.length], a = p.x + p.y - c, z = q.x + q.y - c;
      if ((a < 0 && z >= 0) || (z < 0 && a >= 0)) { const t = a / (a - z); hits.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }); } });
    hits.sort((a, b) => a.x - b.x);
    for (let i = 0; i + 1 < hits.length; i += 2) sheet.entities.push({ type: 'line', a: hits[i], b: hits[i + 1], layer: 'HATCH', sourcePartId, graphicRole: 'section' });
  }
}
function cross(sheet: ConstructionSheet, at: CadPoint, radius = 6) {
  line(sheet, { x: at.x - radius, y: at.y }, { x: at.x + radius, y: at.y }, 'CENTER');
  line(sheet, { x: at.x, y: at.y - radius }, { x: at.x, y: at.y + radius }, 'CENTER');
}
function overall(sheet: ConstructionSheet, extent: Bounds, at: (p: CadPoint) => CadPoint) {
  dimension(sheet, at({ x: extent.minX, y: extent.minY }), at({ x: extent.maxX, y: extent.minY }), -29);
  dimension(sheet, at({ x: extent.minX, y: extent.minY }), at({ x: extent.minX, y: extent.maxY }), 31);
}
function partDimension(sheet: ConstructionSheet, part: Part, a: CadPoint, b: CadPoint, offset: number, label?: string) {
  const count = sheet.entities.length; dimension(sheet, a, b, offset, label);
  const entity = sheet.entities[count]; if (entity?.type === 'dimension') entity.sourcePartId = part.id;
}
function signedArea(points: CadPoint[]) { return points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p.x * q.y - p.y * q.x; }, 0) / 2; }
function deckEdges(sheet: ConstructionSheet, tier: ConstructionTier, at: (p: CadPoint) => CadPoint) {
  poly(sheet, tier.deck.points.map(at), 'OUTLINE', true);
  for (const i of tier.deck.houseEdgeIndices) { const edge = tier.deck.edgeSegments[i]; if (edge) line(sheet, at(edge.start), at(edge.end), 'OUTLINE', 1.8); }
}
function caption(sheet: ConstructionSheet, box: Box, value: string) { text(sheet, box.x, 112, value, 9, 'NOTES', true); }
function noteList(sheet: ConstructionSheet, notes: string[], y = 134, title = 'FIELD NOTES') {
  text(sheet, 927, y - 18, title, 10, 'NOTES', true);
  for (const note of notes) y = wrapped(sheet, 927, y, note, 244, 8, 11) + 10;
  return y;
}
function noteFooter(sheet: ConstructionSheet, value: string) { wrapped(sheet, 64, 635, value, 820, 7.5, 10); }

/** One entry per real connection kind, not one printed row per board contact. */
function hardwareRows(sheet: ConstructionSheet, connections: Connection[], prefix: string, y: number, materials: MaterialItem[]) {
  const groups = new Map<string, Connection[]>();
  for (const c of connections) { const rows = groups.get(c.kind) ?? []; rows.push(c); groups.set(c.kind, rows); }
  sheet.hardware = [...groups].map(([kind, rows], index) => {
    const sums = new Map<string, { name: string; quantity: number; unit: string }>();
    for (const c of rows) for (const h of c.hardware) { const id = h.name + '\0' + h.unit, old = sums.get(id); if (old) old.quantity += h.quantity; else sums.set(id, { name: h.name, quantity: h.quantity, unit: h.unit }); }
    return { key: prefix + (index + 1), kind, connectionIds: rows.map(c => c.id), items: [...sums.values()] };
  });
  if (!sheet.hardware.length) return y;
  text(sheet, 927, y, 'CONNECTIONS / HARDWARE', 10, 'NOTES', true); y += 19;
  const maxY = 616;
  for (const row of sheet.hardware) {
    // Typical sets have at most four kinds on a work sheet. If custom data
    // exceeds the text area, keep all quantities in metadata/CSV and say so.
    const hardware = row.items.map(h => `${Number(h.quantity.toFixed(3))} ${h.unit} ${h.name}`).join('; ');
    const needed = Math.ceil((row.key.length + row.kind.length + hardware.length + 6) / 48) * 10 + 18;
    if (y + needed > maxY) { wrapped(sheet, 927, y, 'Additional connection allowances: Deck parts CSV / detailed mode.', 244, 7.5, 10); break; }
    text(sheet, 927, y, `${row.key}  ${connectionTitle(row.kind)}`, 8.5, 'NOTES', true); y += 13;
    y = wrapped(sheet, 927, y, hardware || 'Refer to the connection detail.', 244, 8, 10.5) + 9;
  }
  if (y < maxY - 25) wrapped(sheet, 927, y, 'Quantities above are installed allowances. Saved purchasing edits stay in the material order.', 244, 7.5, 10);
  // Purchase overrides are reported without assigning a stock package to a
  // guessed physical connection. The complete current order remains unchanged.
  if (materials.some(m => !Number.isFinite(m.quantity))) wrapped(sheet, 927, maxY - 12, 'Review nonnumeric purchasing quantities.', 244, 7.5, 10);
  return y;
}
function textBounds(e: CadText): Bounds {
  const width = e.text.length * e.height * .6, left = e.align === 'center' ? -width / 2 : e.align === 'right' ? -width : 0;
  const angle = (e.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  return bounds([{ x: left, y: -e.height }, { x: left + width, y: -e.height }, { x: left + width, y: e.height * .25 }, { x: left, y: e.height * .25 }]
    .map(p => ({ x: e.at.x + p.x * c - p.y * s, y: e.at.y + p.x * s + p.y * c })));
}
function contactSymbols(sheet: ConstructionSheet, connections: Connection[], at: (p: Point3) => CadPoint, box: Box, labels = true, labelBandX?: number) {
  const groups = new Map<string, Connection[]>();
  for (const c of connections) { const g = groups.get(c.kind) ?? []; g.push(c); groups.set(c.kind, g); }
  for (const c of connections) {
    const dense = /board|tread|riser|skirt|rail-to/.test(c.kind);
    sheet.entities.push({ type: 'circle', center: at(c.point), radius: dense ? .68 : 2.1, width: dense ? .25 : .45,
      layer: 'HARDWARE', sourceConnectionId: c.id, graphicRole: 'connection-location' });
  }
  if (!labels) return;
  const occupied = sheet.entities.flatMap(e => e.type === 'text' ? [textBounds(e)] : e.type === 'dimension' ? dimensionGeometry(e).filter((p): p is CadText => p.type === 'text').map(textBounds) : []);
  for (const [kind, rows] of groups) {
    const key = sheet.hardware?.find(r => r.kind === kind)?.key; if (!key) continue;
    const first = [...rows].sort((a, b) => at(b.point).x - at(a.point).x || at(a.point).y - at(b.point).y)[0], p = at(first.point);
    const x = labelBandX ?? Math.min(box.x + box.width + 9, p.x + 33);
    const clamp = (value: number) => Math.max(box.y + 10, Math.min(box.y + box.height - 5, value));
    const target = clamp(p.y - 10), candidates = [target, ...Array.from({ length: 48 }, (_, i) => clamp(target + Math.ceil((i + 1) / 2) * (i % 2 ? -11 : 11)))];
    const clear = (y: number) => {
      const b = textBounds({ type: 'text', at: { x, y }, text: key, height: 8, layer: 'TAGS' });
      return occupied.every(o => b.maxX + 4 <= o.minX || b.minX - 4 >= o.maxX || b.maxY + 4 <= o.minY || b.minY - 4 >= o.maxY);
    };
    const y = candidates.find(clear) ?? target;
    occupied.push(textBounds({ type: 'text', at: { x, y }, text: key, height: 8, layer: 'TAGS' }));
    sheet.entities.push({ type: 'line', a: p, b: { x: x - 8, y: y - 3 }, layer: 'TAGS', width: .3, sourceConnectionId: first.id, graphicRole: 'connection-tag' });
    sheet.entities.push({ type: 'text', at: { x, y }, text: key, height: 8, layer: 'TAGS', bold: true, sourceConnectionId: first.id, graphicRole: 'connection-tag' });
  }
}
function setoutChains(sheet: ConstructionSheet, parts: Part[], extent: Bounds, at: (p: CadPoint) => CadPoint, includeEdges = false) {
  const xs = unique([...parts.map(p => p.axis.from.x), ...(includeEdges ? [extent.minX, extent.maxX] : [])]), ys = unique([...parts.map(p => p.axis.from.y), ...(includeEdges ? [extent.minY, extent.maxY] : [])]);
  for (const [axis, stations] of [['x', xs], ['y', ys]] as const) {
    // A dense axis is fully specified by the matching coordinate note; avoid
    // a partial chain that could run through an adjoining stair flight.
    if (includeEdges && stations.slice(1).some((v, i) => (v - stations[i]) * 864 / sheet.scale < ft(v - stations[i]).length * 8.2 * .6 + 8)) continue;
    for (let i = 1; i < stations.length; i++) {
      const a = axis === 'x' ? { x: stations[i - 1], y: extent.maxY } : { x: extent.maxX, y: stations[i - 1] };
      const b = axis === 'x' ? { x: stations[i], y: extent.maxY } : { x: extent.maxX, y: stations[i] };
      if (Math.hypot(at(b).x - at(a).x, at(b).y - at(a).y) >= (includeEdges ? ft(stations[i] - stations[i - 1]).length * 8.2 * .6 + 8 : 48)) dimension(sheet, at(a), at(b), axis === 'x' ? 25 : -25);
    }
  }
}

function postSetoutNotes(assembly: ConstructionAssembly, scale: number): string[] {
  const notes: string[] = [];
  for (const tier of assembly.tiers) {
    const posts = assembly.parts.filter(p => p.tierId === tier.id && p.kind === 'post'), b = bounds(tier.deck.points);
    for (const axis of ['x', 'y'] as const) {
      const minimum = axis === 'x' ? b.minX : b.minY, maximum = axis === 'x' ? b.maxX : b.maxY, centers = unique(posts.map(p => p.axis.from[axis]));
      const stations = unique([minimum, ...centers, maximum]);
      if (stations.slice(1).some((s, i) => (s - stations[i]) * 864 / scale < ft(s - stations[i]).length * 8.2 * .6 + 8))
        notes.push(`${tier.id} POST C/L ${axis.toUpperCase()} from plan MIN ${axis.toUpperCase()}: ${centers.map(v => ft(v - minimum)).join('; ')}.`);
    }
  }
  return notes;
}

interface ContextShape { id: string; points: CadPoint[]; layer: CadLayer; width?: number; closed?: boolean; label?: string }
function projectContext(assembly: ConstructionAssembly, source?: ConsultationProject) {
  const shapes: ContextShape[] = [], notes: string[] = [], issues: string[] = [], warnings: string[] = [];
  if (!source || source.coverFamily === 'none' || !assembly.tiers.length) return { shapes, notes, issues, warnings };
  if (!['solid-studio', 'solid-truss-ends', 'full-trusses', 'translucent', 'lattice', 'louvered'].includes(getCoverVisualProduct(source.coverFamily).family)) {
    warnings.push('Selected cover has no verified crew-plan envelope.'); return { shapes, notes, issues, warnings };
  }
  const tier = assembly.tiers[0], project = { ...source, values: tier.values }, cover = planRenaissanceCoverWalls(tier.deck, project, [0, 0], tier.heightFt), plan = cover.plan;
  const left = cover.xMid - plan.roofWidthFt / 2, right = cover.xMid + plan.roofWidthFt / 2, rear = cover.theoreticalBack - plan.rearOverhangFt, front = cover.theoreticalFront + plan.frontOverhangFt;
  shapes.push({ id: 'E-ROOF', points: [{ x: left, y: rear }, { x: right, y: rear }, { x: right, y: front }, { x: left, y: front }], layer: 'HIDDEN', closed: true, width: 1.2 });
  const half = cover.profile.postOutsideIn / 24;
  [...cover.frontPosts, ...cover.rearPosts].forEach(([x, y], i) => shapes.push({ id: `E-CP${String(i + 1).padStart(2, '0')}`, label: `CP${i + 1}`,
    points: [{ x: x - half, y: y - half }, { x: x + half, y: y - half }, { x: x + half, y: y + half }, { x: x - half, y: y + half }], layer: 'POSTS', closed: true }));
  if (cover.eliteRuns.length) {
    const settings = currentEliteSunroomSettings(project), depth = ELITE_CATALOG_PROFILES[settings.roomSystem].depthIn / 24;
    for (const run of cover.eliteRuns) {
      const dx = (run.to[0] - run.from[0]) / run.widthFt, dy = (run.to[1] - run.from[1]) / run.widthFt, nx = -dy * depth, ny = dx * depth;
      const id = 'E-WALL-' + run.id.toUpperCase();
      shapes.push({ id, layer: 'RIMS', closed: true, width: 1.4, points: [{ x: run.from[0] + nx, y: run.from[1] + ny }, { x: run.to[0] + nx, y: run.to[1] + ny }, { x: run.to[0] - nx, y: run.to[1] - ny }, { x: run.from[0] - nx, y: run.from[1] - ny }] });
      const sections = eliteWallSections(project, run); issues.push(...eliteWallBlockingIssues(run, sections)); warnings.push(...eliteWallDimensionWarnings(run, sections));
      let cursor = 0;
      sections.forEach((section, index) => { const door = sunroomDoorRect(section); if (door) shapes.push({ id: `${id}-DOOR${index + 1}`, layer: 'STAIRS', width: 2, label: 'ENTRY', points: [
        { x: run.from[0] + dx * (cursor + door.start), y: run.from[1] + dy * (cursor + door.start) },
        { x: run.from[0] + dx * (cursor + door.end), y: run.from[1] + dy * (cursor + door.end) }] }); cursor += section.width; });
    }
    notes.push('Heavy wall lines show configured Elite clear-wall envelopes and saved entries. Proprietary cuts remain in optional detailed mode.');
  }
  issues.push(...cover.issues);
  for(const run of cover.screenRuns){
    const [ox,oy]=screenWallClearanceOffset(run,[cover.xMid,(cover.back+cover.frameFront)/2],wallTreatment(project,run.id));
    const pt=(p:[number,number])=>({x:p[0]+ox,y:p[1]+oy});
    const layout=screenRunPieces(run,tier.heightFt,wallOpenView(project,run.id),wallUprights(project,run.id),screenEntriesForRun(project,run,cover.screenRuns));
    layout.pieces.forEach((piece,i)=>shapes.push({id:`E-SCREEN-${run.id}-${i+1}`,points:[pt(piece.from),pt(piece.to)],layer:'RIMS',width:1.6}));
    for(const opening of layout.entries)shapes.push({id:`E-ENTRY-${run.id}-${opening.index+1}`,points:opening.jambs.map(j=>pt(j.point)),layer:'STAIRS',width:2,label:opening.widthFt===6?'FRENCH PAIR':'ENTRY'});
    if(layout.doorBlocked)issues.push(run.id+': screen door does not fit.');
  }
  for(const corner of cover.corners)shapes.push({id:corner.id,points:corner.footprint.map(([x,y])=>({x,y})),layer:'POSTS',closed:true});
  if(cover.screenRuns.length)notes.push('Screen runs follow selected deck edges. Paired 2 x 2-7/8 corner framing at unposted turns; confirm receiver and guard specifications.');
  planLightingAddons(project).fixtures.filter(f => f.mounting === 'ceiling').forEach((fixture, i) => {
    const [x, , y] = fixture.position, r = Math.max(.02, fixture.sizeFt[0] / 2);
    shapes.push({ id: `E-L${String(i + 1).padStart(2, '0')}`, label: `L${i + 1}`, layer: 'HARDWARE', closed: true,
      points: Array.from({ length: 24 }, (_, k) => ({ x: x + r * Math.cos(k * Math.PI / 12), y: y + r * Math.sin(k * Math.PI / 12) })) });
  });
  notes.push('Dashed outline is the roof envelope above; CP = cover post, L = ceiling fixture. Roof is unfilled so deck work stays visible.');
  return { shapes, notes, issues, warnings };
}

function overview(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[], project?: ConsultationProject) {
  const context = projectContext(assembly, project), boxes = panels(assembly.tiers.length), extents = assembly.tiers.map((tier, i) =>
    bounds([...tier.deck.points, ...assembly.parts.filter(p => p.tierId === tier.id).flatMap(p => p.footprint), ...(i ? [] : context.shapes.flatMap(s => s.points))]));
  const sheet = ctx.newSheet('Overview', fittedScale(extents, boxes), 'C101'); sheet.purpose = 'overview';
  const orphan = assembly.connections.filter(c => ['footings', 'elevation'].includes(connectionPurpose(c)));
  hardwareRows(sheet, orphan, 'O', noteList(sheet, [
    'All configured deck parts are shown in top view. Heavy edges identify saved house attachment; small circles are connection locations, not drilled holes.',
    'Post-center chains include outside X/Y datum offsets. Dense stations use coordinate notes from the plan minimum X/Y bounds.',
    ...postSetoutNotes(assembly, sheet.scale),
    ...context.notes,
    'Use Deck parts CSV for every part, cut, endpoint and contact coordinate. Detailed mode includes full member and connection registers.',
  ]), materials);
  assembly.tiers.forEach((tier, i) => {
    const parts = assembly.parts.filter(p => p.tierId === tier.id), connections = orphan.filter(c => c.tierId === tier.id), box = boxes[i], extent = extents[i];
    const { at, view } = planView(sheet, `${sheet.id}-${tier.id}`, extent, box, parts, connections); caption(sheet, box, `${tier.label.toUpperCase()} / TOP PLAN`);
    [...parts].sort((a, b) => Number(isFinish(a)) - Number(isFinish(b))).forEach(p => outline(sheet, p, at, ['joist', 'beam', 'flat-nailer', 'skirt-support'].includes(p.kind), isFinish(p) ? .25 : undefined));
    deckEdges(sheet, tier, at); overall(sheet, bounds(tier.deck.points), at);
    const posts = parts.filter(p => p.kind === 'post'); posts.forEach(p => {
      const name = `SNS_POST_${tier.deck.postSize.toUpperCase()}_F${tier.deck.footingDiameterIn}`.replace(/\./g, '_');
      sheet.entities.push({ type: 'insert', name, at: at(p.axis.from), scale: 72 / sheet.scale, layer: 'POSTS', sourcePartId: p.id, graphicRole: 'part-fragment' });
      cross(sheet, at(p.axis.from));
    }); setoutChains(sheet, posts, bounds(tier.deck.points), at, true);
    tagConstructionParts(sheet, posts, at, { ...box, y: box.y - 20, height: box.height + 40 }, false);
    contactSymbols(sheet, connections, at, box, false);
    if (!i) for (const shape of context.shapes) {
      sheet.entities.push({ type: 'polyline', points: shape.points.map(at), closed: shape.closed, layer: shape.layer, width: shape.width, sourcePartId: shape.id, graphicRole: 'part-outline' });
      view.partIds.push(shape.id);
      if (shape.label) { const q = at(center(shape.points)); sheet.entities.push({ type: 'text', at: { x: q.x + 6, y: q.y - 7 }, text: shape.label, height: 7.5, layer: 'TAGS', sourcePartId: shape.id, graphicRole: 'part-tag' }); }
    }
  });
  ctx.set.assemblyPartIds = [...(ctx.set.assemblyPartIds ?? []), ...context.shapes.map(s => s.id)];
  ctx.set.issues.push(...context.issues); ctx.set.warnings.push(...context.warnings);
  noteFooter(sheet, 'PLAN DATUM: X RIGHT / Y DOWN. Dashed members are below or above this view. Refer to labeled work sheets for installation dimensions.');
}

function finishSheet(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[]) {
  const boxes = panels(assembly.tiers.length, 151, 448), parts = assembly.parts.filter(isFinish), extents = assembly.tiers.map(t => tierBounds(t, parts.filter(p => p.tierId === t.id)));
  const sheet = ctx.newSheet('Deck board layout', fittedScale(extents, boxes), 'C102'); sheet.purpose = 'decking';
  const connections = assembly.connections.filter(c => connectionPurpose(c) === 'decking');
  const notes = assembly.tiers.map(t => t.deck.deckingSurface === 'subfloor'
    ? `${t.label}: ${parts.filter(p => p.tierId === t.id && p.kind === 'subfloor').length} subfloor panel cuts / ${inches(t.deck.deckBoardThicknessFt * 12)} thick. 4 x 8 ft stock sheets.`
    : `${t.label}: ${inches(t.deck.deckBoardFaceFt * 12)} face x ${inches(t.deck.deckBoardThicknessFt * 12)} thick. ${parts.filter(p => p.tierId === t.id && p.kind === 'field-board').length} field cuts; ${parts.filter(p => p.tierId === t.id && p.kind === 'picture-frame').length} frame cuts; ${parts.filter(p => p.tierId === t.id && p.kind === 'breaker').length} breaker cuts.`);
  const cutStart = hardwareRows(sheet, connections, 'D', noteList(sheet, [...notes,
    'Outlines show actual cuts and seams. Tags give part ID / long-point cut length.',
    'Untagged cuts are grouped below: L = cut length, W = maximum cut width. Follow outlines for miters/tapers.',
    ...(parts.some(p => p.kind === 'subfloor') ? ['Subfloor uses staggered 4 x 8 sheet cuts. Approved panel edge support and fastening schedule are required.'] : []),
    ...(connections.some(c => c.kind === 'board-fastener-allowance') ? ['Unequal board thickness: resolve leveling/rebate before installation; allowance points are not verified bearing.'] : []),
  ]), materials) + 36;
  const tagged = new Set<string>();
  assembly.tiers.forEach((tier, i) => {
    const selected = parts.filter(p => p.tierId === tier.id), contacts = connections.filter(c => c.tierId === tier.id), box = boxes[i];
    const { at } = planView(sheet, `${sheet.id}-${tier.id}`, extents[i], box, selected, contacts); caption(sheet, box, `${tier.label.toUpperCase()} / FINISHED CUTS`);
    selected.forEach(p => outline(sheet, p, at)); deckEdges(sheet, tier, at); overall(sheet, bounds(tier.deck.points), at);
    tagConstructionParts(sheet, selected, at, { ...box, y: box.y - 20, height: box.height + 40 }, true, undefined, { containFootprint: true }).forEach(id => tagged.add(id));
    contactSymbols(sheet, contacts, at, box);
    const first = contacts[0], key = sheet.hardware?.find(h => h.kind === first?.kind)?.key;
    if (first && key) text(sheet, box.x, 615, `${key}: small contact circles = selected fastening allowance`, 7.5);
  });
  const groups = new Map<string, { partIds: string[]; tierId: string; kind: string; quantity: number; lengthFt: number; maxWidthIn: number }>();
  for (const part of parts.filter(p => !tagged.has(p.id) || p.kind === 'fascia')) {
    const dx = part.axis.to.x - part.axis.from.x, dy = part.axis.to.y - part.axis.from.y, len = Math.hypot(dx, dy);
    const across = part.footprint.map(q => len ? (-dy * q.x + dx * q.y) / len : q.x);
    const maxWidthIn = part.kind === 'fascia' ? part.dressed.widthIn : (Math.max(...across) - Math.min(...across)) * 12;
    const key = [part.tierId, part.kind, part.cutLengthFt.toFixed(6), maxWidthIn.toFixed(6)].join('/'), previous = groups.get(key);
    if (previous) { previous.quantity++; previous.partIds.push(part.id); }
    else groups.set(key, { partIds: [part.id], tierId: part.tierId, kind: part.kind, quantity: 1, lengthFt: part.cutLengthFt, maxWidthIn });
  }
  const codes: Record<string, string> = { 'field-board': 'D', 'picture-frame': 'PF', breaker: 'B', fascia: 'FA', subfloor: 'SUB' };
  sheet.cutGroups = [...groups.entries()].map(([key, g]) => ({ key, ...g, printed: false }));
  if (sheet.cutGroups.length) {
    text(sheet, 927, cutStart, 'UNTAGGED / FASCIA CUT GROUPS', 8.5, 'NOTES', true);
    text(sheet, 927, cutStart + 13, 'QTY TIER:TYPE   CUT L / MAX W(in)', 7.5);
    text(sheet, 927, cutStart + 25, 'D=field PF=frame B=breaker FA=fascia', 7.5);
    const top = cutStart + 40, rows = Math.max(1, Math.floor((607 - top) / 11)), capacity = rows * 2;
    sheet.cutGroups.slice(0, capacity).forEach((g, i) => {
      text(sheet, 927 + Math.floor(i / rows) * 126, top + (i % rows) * 11,
        `${g.quantity} ${g.tierId}:${codes[g.kind] ?? g.kind} ${ft(g.lengthFt)} /${Number(g.maxWidthIn.toFixed(3))}`, 7.5);
      g.printed = true;
    });
    if (sheet.cutGroups.length > capacity) {
      text(sheet, 927, 619, `+${sheet.cutGroups.length - capacity} cut groups: detailed mode / CSV`, 7.5);
      ctx.set.warnings.push('Some unusually numerous finish cut groups exceed the compact sheet: use detailed mode / CSV for the complete cut register.');
    }
  }
  noteFooter(sheet, 'BOARD CUTS / SEAMS ARE ACTUAL MODEL FOOTPRINTS. The supplier installation guide governs fastening, edge distances and thermal gaps.');
}

type CrewSupport = { tierId: string; flightId: string; id: string; role:'beam-ply'|'saddle'; vertices: Point3[] };

function visibleStairSupports(assembly: ConstructionAssembly): CrewSupport[] {
  return assembly.tiers.flatMap(tier => {
    if (tier.values.stairProposalVisible === false) return [];
    return tier.deck.stairPlacements.flatMap((placement, index) => {
      const stair = planConstructionStair(tier.deck, placement, tier.heightFt, tier.values);
      if (!stair) return [];
      const proposal = planIntermediateStairProposal(tier.deck, placement, stair, tier.heightFt, tier.values, tier.id === 'L');
      const flightId = `${tier.id}-ST${(placement.sourceIndex ?? index) + 1}`;
      // The stringer profile collapses equal saddle outlines at each station into one representative section.
      const saddleStations=new Set<number>();
      return proposal.parts.flatMap(p => {
        if(p.role==='saddle'){
          if(saddleStations.has(p.stationFt))return [];
          saddleStations.add(p.stationFt);
        }else if(p.role!=='beam-ply')return [];
        return [{
        tierId: tier.id, flightId, role:p.role,id: `${flightId}-${p.id}`,
        vertices: p.vertices.map(([cross, z, station]) => ({ ...stair.at(cross, station), z })),
        }];
      });
    });
  });
}

// The same proposal that is visible in Studio is drawing context. Its geometry
// has its own review layer and never enters the installed assembly or order.
function drawStairSupportViews(sheets: ConstructionSheet[], supports: CrewSupport[]) {
  for (const sheet of sheets) {
    if (!['overview', 'framing', 'elevation', 'stairs'].includes(sheet.purpose ?? '')) continue;
    let visible = false;
    for (const view of sheet.views ?? []) {
      if (view.clip) continue;
      for (const p of supports) {
        if(p.role==='saddle'&&(sheet.purpose!=='stairs'||view.projection!=='profile'))continue;
        const viewId = sheet.purpose === 'stairs'
          ? `${sheet.id}-${p.flightId}-${view.projection === 'plan' ? 'PLAN' : 'PROFILE'}`
          : `${sheet.id}-${p.tierId}`;
        if (view.id !== viewId) continue;
        const projected = p.vertices.map(point => {
          const axis = view.stationAxis;
          const station = axis ? (point.x - axis.origin.x) * axis.direction.x + (point.y - axis.origin.y) * axis.direction.y
            : view.axis === 'y' ? point.y : point.x;
          const y = view.projection === 'plan' ? point.y - view.modelOrigin.y : view.modelOrigin.y - point.z;
          return { x: view.originPaper.x + (station - view.modelOrigin.x) * view.pointsPerFt, y: view.originPaper.y + y * view.pointsPerFt };
        });
        sheet.entities.push({type: 'polyline', points: hull(projected), closed: true, layer: 'PROPOSED', sourcePartId: p.id, graphicRole: 'part-outline'});
        view.partIds.push(p.id);
        visible = true;
      }
    }
    if (visible) text(sheet, 64, 657, sheet.purpose==='stairs'
      ?'PROPOSED SUPPORT BEAM + STRINGER BEARING SADDLE (DASHED) / SEE INTERMEDIATE SUPPORT DETAIL FOR ENGINEERING REVIEW'
      :'DASHED HEAVY LINE UNDER STAIRS = PROPOSED SUPPORT BEAM  /  ENGINEERING REVIEW REQUIRED', 8, 'NOTES', true);
  }
}

function framingSheet(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[], supports: CrewSupport[]) {
  const boxes = assembly.tiers.length === 1 ? [{ x: 91, y: 151, width: 688, height: 438 }] : panels(assembly.tiers.length, 151, 438);
  const parts = assembly.parts.filter(p => isFraming(p) || p.kind === 'stair-header');
  const extents = assembly.tiers.map(t => bounds([...t.deck.points, ...parts.filter(p => p.tierId === t.id).flatMap(p => p.footprint),
    ...supports.filter(p => p.tierId === t.id).flatMap(p => p.vertices)]));
  const sheet = ctx.newSheet('Framing layout', fittedScale(extents, boxes), 'C103'); sheet.purpose = 'framing';
  const connections = assembly.connections.filter(c => connectionPurpose(c) === 'framing');
  const nailers = parts.filter(p => p.kind === 'flat-nailer');
  hardwareRows(sheet, connections, 'F', noteList(sheet, [
    ...assembly.tiers.map(t => `${t.label}: ${t.deck.joistSize} joists; double ${t.deck.beamMemberSize} beams. Outlines are actual dressed cuts.`),
    `${nailers.length} flat nailer cuts: hatched wide face HORIZONTAL, top flush with joists. Dashed transverse carriers sit below the flat face. See actual sizes below plan.`,
    'Rim corner seams are staggered. Post / beam cuts: field verify bearing, notch and cap specifications.',
  ]), materials);
  assembly.tiers.forEach((tier, i) => {
    const selected = parts.filter(p => p.tierId === tier.id), contacts = connections.filter(c => c.tierId === tier.id), box = boxes[i], posts = assembly.parts.filter(p => p.tierId === tier.id && p.kind === 'post');
    const { at, view } = planView(sheet, `${sheet.id}-${tier.id}`, extents[i], box, [...selected, ...posts], contacts); caption(sheet, box, `${tier.label.toUpperCase()} / DRESSED FACES + FLAT NAILERS`);
    selected.filter(p => p.kind === 'beam').forEach(p => outline(sheet, p, at, true));
    posts.forEach(p => outline(sheet, p, at, true));
    selected.filter(p => p.kind !== 'beam').forEach(p => { outline(sheet, p, at, String(p.kind) === 'support-carrier', p.kind === 'flat-nailer' ? 1.05 : undefined); if (p.kind === 'flat-nailer') hatch(sheet, p.footprint.map(at), p.id, 7); });
    deckEdges(sheet, tier, at); overall(sheet, bounds(tier.deck.points), at);
    tagConstructionParts(sheet, selected.filter(p => p.kind !== 'beam'), at, { ...box, y: box.y - 18, height: box.height + 32 }, true, undefined, { avoidFootprints: true, offsets: [11, -11, 22, -22, 36, -36] });
    contactSymbols(sheet, contacts, at, box);
    const tierNailers = nailers.filter(p => p.tierId === tier.id), maxChars = Math.floor((box.width + 28) / (7.5 * .6));
    const range = (values: number[]) => { const a = Math.min(...values), b = Math.max(...values); return Math.abs(a - b) < 1e-7 ? inches(a) : `${Number(a.toFixed(3))}-${inches(b)}`; };
    const dimensions = [...new Set(tierNailers.map(p => `${p.nominalSize} / ${inches(p.dressed.widthIn)} W x ${inches(p.dressed.depthIn)} T`))];
    let flatNote = dimensions.length ? `FLAT: ${dimensions.join('; ')}` : 'No picture-frame/breaker flat nailers in this configuration.';
    if (flatNote.length > maxChars) flatNote = `FLAT: ${tierNailers.length} cuts / W ${range(tierNailers.map(p => p.dressed.widthIn))} / T ${range(tierNailers.map(p => p.dressed.depthIn))}. Cut sizes: CSV.`;
    text(sheet, box.x - 14, 614, flatNote, 7.5);
    const carriers = selected.filter(p => p.kind === 'support-carrier'), joistTop = selected.find(p => p.kind === 'joist')?.zTop;
    if (carriers.length) {
      const sizes = [...new Set(carriers.map(p => `${p.nominalSize} (${inches(p.dressed.widthIn)} x ${inches(p.dressed.depthIn)})`))];
      const offset = joistTop == null ? '' : ` / top ${range(carriers.map(p => (joistTop - p.zTop) * 12))} below joists`;
      let carrierNote = `CARRIERS: ${sizes.join('; ')}${offset}`;
      if (carrierNote.length > maxChars) carrierNote = `CARRIERS: ${carriers.length} / depth ${range(carriers.map(p => p.dressed.depthIn))}${offset}. Sizes: CSV.`;
      text(sheet, box.x - 14, 624, carrierNote, 7.5);
    }
    // A truthful same-scale corner crop clarifies ply termination without an
    // unannounced enlarged inset or a second DXF model scale.
    const corner = tier.deck.points[0], extent = { minX: corner.x - .15, maxX: corner.x + 1.7, minY: corner.y - .15, maxY: corner.y + 1.7 };
    const cornerParts = selected.filter(p => ['rim', 'flat-nailer'].includes(p.kind) && clipConstructionPolygon(p.footprint, extent).length >= 3);
    view.partIds = [...new Set(view.partIds)];
    if (assembly.tiers.length === 1 && cornerParts.length && (extents[i].maxX - extents[i].minX) * view.pointsPerFt < 600) {
      const detailBox = { x: 798, y: 466, width: 90, height: 104 }, detail = planView(sheet, `${sheet.id}-CORNER`, extent, detailBox, cornerParts); detail.view.clip = extent;
      text(sheet, 798, 449, 'CORNER / SAME SCALE', 7.5, 'NOTES', true);
      cornerParts.forEach(p => { outline(sheet, p, detail.at, false, undefined, extent); if (p.kind === 'flat-nailer') hatch(sheet, clipConstructionPolygon(p.footprint, extent).map(detail.at), p.id, 7); });
    }
  });
  noteFooter(sheet, 'HATCH = FLAT WIDE-FACE NAILER. Fine circles = connection locations; F keys list installed allowances. Verify supplier connectors and required nail/screw schedules.');
}

function hull(points: CadPoint[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y), crossProduct = (a: CadPoint, b: CadPoint, c: CadPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const low: CadPoint[] = [], high: CadPoint[] = [];
  for (const p of sorted) { while (low.length > 1 && crossProduct(low[low.length - 2], low[low.length - 1], p) <= 1e-9) low.pop(); low.push(p); }
  for (const p of sorted.reverse()) { while (high.length > 1 && crossProduct(high[high.length - 2], high[high.length - 1], p) <= 1e-9) high.pop(); high.push(p); }
  low.pop(); high.pop(); return [...low, ...high];
}
function elevationView(sheet: ConstructionSheet, id: string, parts: Part[], box: Box, station: (p: CadPoint) => number, axis: 'x' | 'y' | 'station', stationAxis?: CadView['stationAxis']) {
  const all = parts.flatMap(p => p.vertices?.length ? p.vertices : p.footprint.flatMap(q => [{ ...q, z: p.zBottom }, { ...q, z: p.zTop }]));
  const extent = bounds(all.map(p => ({ x: station(p), y: p.z }))), f = 864 / sheet.scale;
  const origin = { x: box.x + (box.width - (extent.maxX - extent.minX) * f) / 2, y: box.y + (box.height + (extent.maxY - extent.minY) * f) / 2 };
  const view: CadView = { id, projection: axis === 'station' ? 'profile' : 'elevation', axis, stationAxis, modelOrigin: { x: extent.minX, y: extent.minY }, originPaper: origin, pointsPerFt: f, partIds: parts.map(p => p.id), connectionIds: [] };
  sheet.views = [...(sheet.views ?? []), view];
  const at = (s: number, z: number): CadPoint => ({ x: origin.x + (s - extent.minX) * f, y: origin.y - (z - extent.minY) * f });
  return { view, at, extent };
}
function elevationPart(sheet: ConstructionSheet, p: Part, at: (s: number, z: number) => CadPoint, station: (p: CadPoint) => number, hidden = false) {
  if (p.postNotch) {
    for (const [fp,lo,hi] of [[p.footprint,p.zBottom,p.postNotch.seatZ],[p.postNotch.upperFootprint,p.postNotch.seatZ,p.zTop]] as const) {
      if(hi<=lo)continue;
      sheet.entities.push({type:'polyline',points:postPrismProjection(fp,lo,hi,station).map(([s,z])=>at(s,z)),closed:true,layer:layerFor(p),sourcePartId:p.id,graphicRole:'part-outline'});
    } return;
  }
  if (isSkirt(p) && p.profile && p.vertices?.length === p.profile.length * 2) {
    // Ordered skirt profile keeps real gate and stair-top concavities intact.
    const n = p.profile.length;
    let drawn = false;
    for (let face = 0; face < 2; face++) { const points = p.vertices.slice(face * n, (face + 1) * n).map(q => at(station(q), q.z));
      if (Math.abs(signedArea(points)) > 1e-7) {
        sheet.entities.push({ type: 'polyline', points, closed: true, layer: hidden || face ? 'HIDDEN' : layerFor(p), width: .35, sourcePartId: p.id, graphicRole: 'part-outline' }); drawn = true; } }
    if (drawn) return;
    // End-on ordered faces collapse to lines. The full-prism hull below then
    // retains the real thickness face rather than omitting the whole member.
  }
  if (['stair-stringer', 'stair-fascia'].includes(p.kind) && p.profile) {
    const dx = p.axis.to.x - p.axis.from.x, dy = p.axis.to.y - p.axis.from.y, len = Math.hypot(dx, dy);
    // Fascia stock pieces retain flight-relative stations while axis.from is
    // already at that piece's first station. Stringer axes start at station0.
    const start = p.kind === 'stair-fascia' ? Math.min(...p.profile.map(q => q.stationFt)) : 0;
    const thickness = (p.kind === 'stair-fascia' ? p.dressed.depthIn : p.dressed.widthIn) / 12;
    const faces = [-.5, .5].map(side => p.profile!.map(q => ({
      x: p.axis.from.x + dx / len * (q.stationFt - start) - dy / len * thickness * side,
      y: p.axis.from.y + dy / len * (q.stationFt - start) + dx / len * thickness * side, z: q.elevationFt,
    })));
    let drawn = false;
    faces.forEach((face, index) => { const points = face.map(q => at(station(q), q.z));
      if (Math.abs(signedArea(points)) < 1e-7) return;
      sheet.entities.push({ type: 'polyline', points, closed: true, layer: hidden || index ? 'HIDDEN' : layerFor(p), sourcePartId: p.id, graphicRole: 'part-outline' }); drawn = true;
    });
    if (!drawn) {
      const points = hull(faces.flatMap(face => face.map(q => at(station(q), q.z))));
      if (points.length >= 3) sheet.entities.push({ type: 'polyline', points, closed: true, layer: hidden ? 'HIDDEN' : layerFor(p), sourcePartId: p.id, graphicRole: 'part-outline' });
    }
    return;
  }
  const horizontal = Math.hypot(p.axis.to.x - p.axis.from.x, p.axis.to.y - p.axis.from.y);
  if (!p.vertices?.length && isRail(p) && horizontal > .01 && Math.abs(p.axis.to.z - p.axis.from.z) > .01) {
    const ux = (p.axis.to.x - p.axis.from.x) / horizontal, uy = (p.axis.to.y - p.axis.from.y) / horizontal;
    const profile = p.profile?.map(q => ({ x: p.axis.from.x + ux * q.stationFt, y: p.axis.from.y + uy * q.stationFt, z: q.elevationFt })) ?? [p.axis.from, p.axis.to];
    const half = p.dressed.depthIn / 24, width = p.dressed.widthIn / 24;
    const faces = [-1, 1].map(side => [...profile.map(q => ({ x: q.x - uy * width * side, y: q.y + ux * width * side, z: q.z - half })),
      ...profile.slice().reverse().map(q => ({ x: q.x - uy * width * side, y: q.y + ux * width * side, z: q.z + half }))]);
    let drawn = false;
    faces.forEach((face, i) => { const points = face.map(q => at(station(q), q.z)); if (Math.abs(signedArea(points)) < 1e-7) return;
      sheet.entities.push({ type: 'polyline', points, closed: true, layer: hidden || i ? 'HIDDEN' : layerFor(p), width: .4, sourcePartId: p.id, graphicRole: 'part-outline' }); drawn = true; });
    if (!drawn) sheet.entities.push({ type: 'polyline', points: hull(faces.flatMap(face => face.map(q => at(station(q), q.z)))), closed: true, layer: hidden ? 'HIDDEN' : layerFor(p), width: .4, sourcePartId: p.id, graphicRole: 'part-outline' });
    return;
  }
  const points = hull(p.vertices?.length ? p.vertices.map(q => at(station(q), q.z)) : p.footprint.flatMap(q => [at(station(q), p.zBottom), at(station(q), p.zTop)]));
  if (points.length < 3) return;
  sheet.entities.push({ type: 'polyline', points, closed: true, layer: hidden ? 'HIDDEN' : layerFor(p), width: isFinish(p) || isRail(p) ? .4 : undefined, sourcePartId: p.id, graphicRole: 'part-outline' });
  if (p.kind === 'footing') hatch(sheet, points, p.id);
}
function sideElevation(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[]) {
  const boxes = panels(assembly.tiers.length, 163, 410).map(b => ({ ...b, width: b.width - (assembly.tiers.length === 1 ? 82 : 0) })), allParts = assembly.parts;
  const descriptors = assembly.tiers.map(t => { const parts = allParts.filter(p => p.tierId === t.id), axis = t.deck.joistDirection === 'vertical' ? 'y' : 'x';
    return { tier: t, parts, axis, extent: bounds(parts.flatMap(p => p.footprint.flatMap(q => [{ x: q[axis], y: p.zBottom }, { x: q[axis], y: p.zTop }]))) } as const; });
  const sheet = ctx.newSheet('Side elevation', fittedScale(descriptors.map(d => d.extent), boxes), 'C104'); sheet.purpose = 'elevation';
  const contacts = assembly.connections.filter(c => connectionPurpose(c) === 'elevation' || c.kind === 'post-to-beam');
  hardwareRows(sheet, contacts, 'E', noteList(sheet, [
    'Orthographic projection through the selected deck. Members at different plan depths can coincide; match post locations to C101.',
    ...assembly.tiers.map(t => `${t.label}: finished top ${ft(t.heightFt)} above grade. Footing bottom ${ft(-t.deck.footingDepthIn / 12)}. All member tops/bottoms are from the shared assembly.`),
    'Concrete is hatched. Solid lumber and board faces show actual thickness. Dashed skirting is context so footings, posts and beams stay visible.',
    'One-sided post notch: full 3-in pack against one outside face; remaining shoulder 2.5 in (dressed 6x6) or 4.5 in (dressed 8x8). See N101/N102 in Detailed drawings. FIELD VERIFY.',
  ]), materials);
  descriptors.forEach(({ tier, parts, axis }, i) => {
    const box = boxes[i], station = (p: CadPoint) => p[axis], { at, extent, view } = elevationView(sheet, `${sheet.id}-${tier.id}`, parts, box, station, axis);
    caption(sheet, box, `${tier.label.toUpperCase()} / ${axis.toUpperCase()} PROJECTION`);
    const order = ['footing', 'post', 'beam', 'joist', 'rim', 'flat-nailer'];
    [...parts].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).forEach(p => elevationPart(sheet, p, at, station, isSkirt(p)));
    line(sheet, at(extent.minX - .2, 0), at(extent.maxX + .2, 0), 'CENTER');
    text(sheet, at(extent.minX, 0).x + 5, at(extent.minX, 0).y - 7, 'GRADE Z=0', 7.5);
    dimension(sheet, at(extent.minX, 0), at(extent.minX, tier.heightFt), -34, `${ft(tier.heightFt)} DECK TOP`);
    const beam = parts.find(p => p.kind === 'beam'), joist = parts.find(p => p.kind === 'joist'), footing = parts.find(p => p.kind === 'footing');
    if (beam) {
      dimension(sheet, at(extent.maxX, 0), at(extent.maxX, beam.zBottom), 29, `${ft(beam.zBottom)} BEARING`);
      if (assembly.tiers.length === 1) {
        dimension(sheet, at(extent.maxX, 0), at(extent.maxX, beam.zTop), 57, `${ft(beam.zTop)} BEAM TOP`);
        dimension(sheet, at(extent.maxX, beam.zBottom), at(extent.maxX, beam.zTop), 85, inches((beam.zTop - beam.zBottom) * 12));
        if (joist) dimension(sheet, at(extent.maxX, joist.zBottom), at(extent.maxX, joist.zTop), 111, inches((joist.zTop - joist.zBottom) * 12));
      }
    }
    if (footing) dimension(sheet, at(extent.maxX, footing.zBottom), at(extent.maxX, 0), 29, `${footing.dressed.depthIn} in`);
    dimension(sheet, at(extent.minX, extent.minY), at(extent.maxX, extent.minY), 28);
    const used = new Set<string>(), labelBoxes: Bounds[] = [], labelY = at(extent.minX, extent.minY).y + 11;
    // A projection can stack many posts. Keep selected references outside the
    // concrete outline, with leaders; C101/CSV retain every installed post ID.
    for (const p of parts.filter(p => p.kind === 'post').sort((a, b) => station(a.axis.from) - station(b.axis.from))) {
      const k = station(p.axis.from).toFixed(6); if (used.has(k)) continue; used.add(k);
      const q = at(station(p.axis.from), p.zBottom + .35), value = `${p.id} / FV`, width = value.length * 7.5 * .6;
      const x = Math.max(at(extent.minX, extent.minY).x + 7, Math.min(q.x + 10, at(extent.maxX, extent.minY).x - width - 7));
      const label: CadText = { type: 'text', at: { x, y: labelY }, text: value, height: 7.5, layer: 'TAGS', sourcePartId: p.id, graphicRole: 'part-tag' }, b = textBounds(label);
      if (labelBoxes.some(o => b.minX < o.maxX + 8 && b.maxX > o.minX - 8)) continue;
      labelBoxes.push(b);
      sheet.entities.push({ type: 'line', a: q, b: { x: x - 3, y: labelY - 3 }, layer: 'TAGS', width: .3, sourcePartId: p.id, graphicRole: 'part-tag' }, label);
    }
    const connections = contacts.filter(c => c.tierId === tier.id); view.connectionIds = connections.map(c => c.id);
    contactSymbols(sheet, connections, p => at(station(p), p.z), box, false);
  });
  noteFooter(sheet, 'ELEVATION DATUM IS THE SAVED GRADE PLANE. Field verify grade slopes, footing embedment and post connection cuts.');
}

function footingSheet(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[]) {
  const footings = assembly.parts.filter(p => p.kind === 'footing'), landings = assembly.parts.filter(p => p.kind === 'landing');
  const allTypes = [...new Map(footings.map(p => [[p.dressed.widthIn, p.dressed.depthIn].join('/'), p])).values()];
  const padKey = (p: Part) => [p.dressed.widthIn, p.cutLengthFt * 12, (p.zTop - p.zBottom) * 12].map(v => v.toFixed(6)).join('/');
  const allPads = [...new Map(landings.map(p => [padKey(p), p])).values()];
  const pages = Math.max(1, Math.ceil(allTypes.length / 2), Math.ceil(allPads.length / 2));
  if (pages > 1) ctx.set.warnings.push(`Footing details use ${pages} sheets to keep distinct concrete specifications readable.`);
  for (let page = 0; page < pages; page++) {
  const types = allTypes.slice(page * 2, page * 2 + 2), pads = allPads.slice(page * 2, page * 2 + 2);
  const leftBox = { x: 80, y: 150, width: 360, height: 440 }, rightBox = { x: 510, y: 150, width: 340, height: 440 };
  const rows = Math.max(1, types.length), padRows = Math.max(1, pads.length);
  const required = Math.max(12, ...types.flatMap(p => [p.dressed.widthIn * 72 / 180, (p.dressed.depthIn / 12 + 1.3) * 864 / (leftBox.height / rows - 64)]),
    ...pads.flatMap(p => { const b = bounds(p.footprint); return [(b.maxX - b.minX) * 864 / 270, (b.maxY - b.minY) * 864 / (rightBox.height / padRows - 120)]; }));
  const sheet = ctx.newSheet(page ? `Footing details / continuation ${page + 1}` : 'Footing details', fitScale(required), page ? `C105-${page + 1}` : 'C105'); sheet.purpose = 'footings';
  const connections = assembly.connections.filter(c => connectionPurpose(c) === 'footings');
  const landingNotes = ctx.set.modelFacts.flatMap(t => {
    const grouped = new Map<string, { pad: typeof t.landings[number]; count: number }>();
    for (const p of t.landings) {
      const key = [p.widthFt, p.depthFt, p.thicknessIn, p.bags80lb].join('/'), group = grouped.get(key);
      if (group) group.count++; else grouped.set(key, { pad: p, count: 1 });
    }
    return [...grouped.values()].filter(({ pad: p }) => pads.some(q => Math.abs(q.dressed.widthIn - p.widthFt * 12) < 1e-7 && Math.abs(q.cutLengthFt - p.depthFt) < 1e-7 && Math.abs((q.zTop - q.zBottom) * 12 - p.thicknessIn) < 1e-7)).map(({ pad: p, count }) =>
      `${t.tier}: ${count} landing(s) ${ft(p.widthFt)} x ${ft(p.depthFt)} x ${p.thicknessIn} in. ${p.volumeCuFt?.toFixed(4) ?? '-'} cu ft net each; order ${p.bags80lb} x 80 lb bags each${p.volumeCuFt && p.wasteAdjustedCuFt ? ` (${Math.round((p.wasteAdjustedCuFt / p.volumeCuFt - 1) * 100)}% configured allowance)` : ''}.`);
  });
  hardwareRows(sheet, connections, 'B', noteList(sheet, [
    ...ctx.set.modelFacts.map(t => `${t.tier}: ${t.postCount} round footings, ${t.footingDiameterIn} in diameter x ${t.footingDepthIn} in deep; ${t.concreteBags} x 80 lb bags.`),
    ...landingNotes,
    'Exact saved dimensions are shown. Verify site soil, frost, base preparation and reinforcement.',
    'Base / anchor symbols locate a connection. Refer to product details for embedment, edge distances and drilling.',
  ]), materials);
  const f = 864 / sheet.scale;
  types.forEach((p, i) => {
    const top = leftBox.y + i * leftBox.height / rows, origin = { x: 220, y: top + 1.25 * f + 35 }, centerPoint = p.axis.from;
    const at = (s: number, z: number): CadPoint => ({ x: origin.x + (s - centerPoint.x) * f, y: origin.y - z * f });
    const radius = p.dressed.widthIn / 24, points = [at(centerPoint.x - radius, 0), at(centerPoint.x + radius, 0), at(centerPoint.x + radius, p.zBottom), at(centerPoint.x - radius, p.zBottom)];
    sheet.entities.push({ type: 'polyline', points, closed: true, layer: 'FOOTINGS', sourcePartId: p.id, graphicRole: 'section' }); hatch(sheet, points, p.id);
    const post = assembly.parts.find(q => q.kind === 'post' && q.tierId === p.tierId && Math.hypot(q.axis.from.x - centerPoint.x, q.axis.from.y - centerPoint.y) < 1e-7);
    if (post) { const half = post.dressed.widthIn / 24, z = Math.min(1.15, post.zTop);
      sheet.entities.push({ type: 'polyline', points: [at(centerPoint.x - half, 0), at(centerPoint.x + half, 0), at(centerPoint.x + half, z), at(centerPoint.x - half, z)], closed: true, layer: 'POSTS', sourcePartId: post.id, graphicRole: 'part-fragment' });
      text(sheet, origin.x, at(centerPoint.x, z).y - 13, `${post.nominalSize} POST CONTINUES`, 8, 'TAGS', true, 'center'); }
    text(sheet, leftBox.x, top - 24, `F${page * 2 + i + 1} / ROUND FOOTING SECTION`, 9, 'NOTES', true);
    line(sheet, at(centerPoint.x - radius - .35, 0), at(centerPoint.x + radius + .35, 0), 'CENTER');
    dimension(sheet, at(centerPoint.x - radius, p.zBottom), at(centerPoint.x + radius, p.zBottom), 27, `${p.dressed.widthIn} in DIA`);
    dimension(sheet, at(centerPoint.x + radius, 0), at(centerPoint.x + radius, p.zBottom), -31, `${p.dressed.depthIn} in DEEP`);
    const c = connections.find(c => c.partIds.includes(p.id)); if (c) contactSymbols(sheet, [c], q => at(q.x, q.z), leftBox);
  });
  if (!allPads.length) {
    text(sheet, rightBox.x, rightBox.y, 'NO NEW STAIR LANDING SLAB', 10, 'NOTES', true);
    wrapped(sheet, rightBox.x, rightBox.y + 24, 'Existing, site-plan and unconfirmed landing selections do not create a new concrete slab or order.', 340, 8.5, 12);
  }
  pads.forEach((p, i) => {
    const b = bounds(p.footprint), rowHeight = rightBox.height / padRows, box = { x: rightBox.x, y: rightBox.y + i * rowHeight + 18, width: rightBox.width, height: rowHeight - 100 };
    const matching = landings.filter(q => padKey(q) === padKey(p));
    const { at } = planView(sheet, `${sheet.id}-PAD${i + 1}`, b, box, [p]); outline(sheet, p, at); text(sheet, rightBox.x, rightBox.y + i * rowHeight - 24, `LP${page * 2 + i + 1} / ${matching.length} LANDING(S) / PLAN + SECTION`, 9, 'NOTES', true);
    const outward = signedArea(p.footprint) >= 0 ? -27 : 27;
    partDimension(sheet, p, at(p.footprint[0]), at(p.footprint[1]), outward);
    partDimension(sheet, p, at(p.footprint[1]), at(p.footprint[2]), outward);
    const y = box.y + box.height + 56, depth = p.cutLengthFt, x = rightBox.x + (rightBox.width - depth * f) / 2, thickness = p.zTop - p.zBottom;
    const pts = [{ x, y }, { x: x + depth * f, y }, { x: x + depth * f, y: y + thickness * f }, { x, y: y + thickness * f }];
    sheet.entities.push({ type: 'polyline', points: pts, closed: true, layer: 'LANDING', sourcePartId: p.id, graphicRole: 'section' }); hatch(sheet, pts, p.id);
    partDimension(sheet, p, pts[1], pts[2], -27, `${Number((thickness * 12).toFixed(3))} in THICK`);
  });
  noteFooter(sheet, 'FOOTING CENTERS ARE SET OUT ON C101. Concrete quantities follow the shared model and configured yield / allowance; purchased bags are whole bags.');
  }
}

function stairSheet(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[]) {
  const stairParts = assembly.parts.filter(isStair); if (!stairParts.some(p => p.kind === 'stair-stringer')) return;
  const allFlights = [...new Set(stairParts.filter(p => p.kind === 'stair-stringer').map(p => p.assemblyId))].map(id => {
    const parts = stairParts.filter(p => p.assemblyId === id), stringer = parts.find(p => p.kind === 'stair-stringer')!, dx = stringer.axis.to.x - stringer.axis.from.x, dy = stringer.axis.to.y - stringer.axis.from.y, len = Math.hypot(dx, dy);
    const stationAxis = { origin: { x: stringer.axis.from.x, y: stringer.axis.from.y }, direction: { x: dx / len, y: dy / len } };
    const station = (p: CadPoint) => (p.x - stationAxis.origin.x) * stationAxis.direction.x + (p.y - stationAxis.origin.y) * stationAxis.direction.y;
    return { id, parts, stringer, stationAxis, station, extent: bounds(parts.flatMap(p => p.footprint)), profile: bounds(parts.flatMap(p => p.footprint.flatMap(q => [{ x: station(q), y: p.zBottom }, { x: station(q), y: p.zTop }]))) };
  });
  if (allFlights.length > 2) ctx.set.warnings.push(`Stair layout uses ${Math.ceil(allFlights.length / 2)} sheets to retain readable plans/profiles for ${allFlights.length} distinct flights.`);
  for (let offset = 0; offset < allFlights.length; offset += 2) {
  const flights = allFlights.slice(offset, offset + 2), page = offset / 2;
  const rowHeight = 470 / Math.max(1, flights.length), planBoxes = flights.map((_, i) => ({ x: 90, y: 147 + i * rowHeight, width: 330, height: rowHeight - 64 })), elevationBoxes = flights.map((_, i) => ({ x: 500, y: 147 + i * rowHeight, width: 390, height: rowHeight - 64 }));
  const scale = Math.max(fittedScale(flights.map(f => f.extent), planBoxes, 12), fittedScale(flights.map(f => f.profile), elevationBoxes, 12));
  const sheet = ctx.newSheet(page ? `Stair layout / continuation ${page + 1}` : 'Stair layout', scale, page ? `C106-${page + 1}` : 'C106'); sheet.purpose = 'stairs';
  const partIds = new Set(flights.flatMap(f => f.parts.map(p => p.id)));
  const contacts = assembly.connections.filter(c => connectionPurpose(c) === 'stairs' && c.partIds.some(id => partIds.has(id)));
  hardwareRows(sheet, contacts, 'S', noteList(sheet, [
    'Plan shows individual tread boards, risers, side skins, stringer spacing and selected landing. Profile follows the actual cut stringer, not a schematic stair slope.',
    ...flights.map(f => `${f.id}: ${f.parts.filter(p => p.kind === 'stair-stringer').length} stringers; cut stock length ${ft(f.stringer.cutLengthFt)}. Verify top and bottom bearing details.`),
    'Dimensions label actual run/rise and tread width. Tread support, nosing, guard and landing requirements follow the project detail.',
  ]), materials);
  flights.forEach((flight, i) => {
    const { parts, stringer, station, stationAxis } = flight, box = planBoxes[i], profileBox = elevationBoxes[i], connections = contacts.filter(c => c.partIds.some(id => parts.some(p => p.id === id)));
    const { at } = planView(sheet, `${sheet.id}-${flight.id}-PLAN`, flight.extent, box, parts, connections);
    parts.forEach(p => outline(sheet, p, at, p.kind === 'stair-stringer'));
    const u = stationAxis.direction, normal = { x: -u.y, y: u.x }, origin = stationAxis.origin;
    const cross = (q: CadPoint) => (q.x - origin.x) * normal.x + (q.y - origin.y) * normal.y;
    const minCross = Math.min(...parts.flatMap(p => p.footprint.map(cross))), minStation = Math.min(...parts.flatMap(p => p.footprint.map(station))), maxStation = Math.max(...parts.flatMap(p => p.footprint.map(station)));
    const local = (s: number, c: number): CadPoint => ({ x: origin.x + u.x * s + normal.x * c, y: origin.y + u.y * s + normal.y * c });
    dimension(sheet, at(local(minStation, minCross)), at(local(maxStation, minCross)), -28, `${ft(maxStation - minStation)} OUTSIDE RUN`);
    const tread = parts.find(p => p.kind === 'tread');
    if (tread) {
      const dx = tread.axis.to.x - tread.axis.from.x, dy = tread.axis.to.y - tread.axis.from.y, sign = Math.sign(-dy * u.x + dx * u.y) || 1;
      partDimension(sheet, tread, at(tread.axis.from), at(tread.axis.to), -sign * 44, `${ft(tread.cutLengthFt)} TREAD WIDTH`);
    }
    text(sheet, box.x, box.y - 31, `${flight.id} / PLAN`, 9, 'NOTES', true);
    tagConstructionParts(sheet, parts.filter(p => p.kind === 'stair-stringer'), at, { ...box, y: box.y - 8, height: box.height + 16 }, false, undefined, { avoidFootprints: true, offsets: [11, -11, 22, -22] });
    // Keep the key band outside the plan and its aligned dimension labels.
    // The bounded placement search also avoids earlier tags/rotated text.
    contactSymbols(sheet, connections, at, box, true, box.x + box.width + 12);
    const elevation = elevationView(sheet, `${sheet.id}-${flight.id}-PROFILE`, parts, profileBox, station, 'station', stationAxis);
    parts.filter(p => p.kind !== 'stair-fascia').forEach(p => elevationPart(sheet, p, elevation.at, station));
    text(sheet, profileBox.x, profileBox.y - 31, `${flight.id} / STRINGER PROFILE`, 9, 'NOTES', true);
    const profile = stringer.profile!, run = Math.hypot(stringer.axis.to.x - stringer.axis.from.x, stringer.axis.to.y - stringer.axis.from.y), rise = Math.max(...profile.map(p => p.elevationFt));
    dimension(sheet, elevation.at(0, 0), elevation.at(run, 0), 29, `${ft(run)} RUN`);
    dimension(sheet, elevation.at(0, 0), elevation.at(0, rise), -31, `${ft(rise)} TOP CUT`);
    const going = profile.findIndex((p, j) => j + 1 < profile.length && Math.abs(p.elevationFt - profile[j + 1].elevationFt) < 1e-7 && Math.abs(p.stationFt - profile[j + 1].stationFt) > .3 && Math.abs(p.stationFt - profile[j + 1].stationFt) < 2);
    if (going >= 0) partDimension(sheet, stringer, elevation.at(profile[going].stationFt, profile[going].elevationFt), elevation.at(profile[going + 1].stationFt, profile[going + 1].elevationFt), -25);
    const heights = unique(parts.filter(p => p.kind === 'tread').map(p => p.zTop));
    const riseFt = heights.length > 1 ? heights[1] - heights[0] : 0;
    text(sheet, profileBox.x, profileBox.y + profileBox.height + 48, `${heights.length} tread levels${riseFt ? ` / ${inches(riseFt * 12)} rise` : ''} / cut ${ft(stringer.cutLengthFt)}`, 7.5);
  });
  noteFooter(sheet, 'STRINGER TOP HARDWARE IS A CONNECTION ALLOWANCE, NOT AN APPROVED SKU OR HOLE PATTERN. Full source profiles and every contact ID remain in detailed mode / CSV.');
  }
}

function railingSheet(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[]) {
  const parts = assembly.parts.filter(isRail); if (!parts.length) return;
  const boxes = assembly.tiers.length === 1 ? [{ x: 89, y: 125, width: 515, height: 512 }] : panels(assembly.tiers.length);
  const extents = assembly.tiers.map(t => tierBounds(t, parts.filter(p => p.tierId === t.id)));
  const bays = [...new Set(parts.filter(p => p.kind === 'rail').map(p => p.assemblyId))].map(id => parts.filter(p => p.assemblyId === id));
  const level = bays.find(ps => ps.some(p => p.kind === 'rail' && Math.abs(p.axis.from.z - p.axis.to.z) < .01));
  const pitched = bays.find(ps => ps.some(p => p.kind === 'rail' && Math.abs(p.axis.from.z - p.axis.to.z) >= .01));
  const examples = assembly.tiers.length === 1 ? [level, pitched].filter((ps): ps is Part[] => !!ps) : [];
  const sheet = ctx.newSheet('Railing layout', fittedScale(extents, boxes, 24), 'C107'); sheet.purpose = 'railing';
  const contacts = assembly.connections.filter(c => connectionPurpose(c) === 'railing');
  hardwareRows(sheet, contacts, 'R', noteList(sheet, [
    'Plan shows the configured guard runs, actual post centers, gates and stair rails. Enclosed wall edges suppress replaced level guard runs.',
    `${parts.filter(p => p.kind === 'rail-post'&&!p.existingCoverSupport).length} new rail posts; ${parts.filter(p => p.existingCoverSupport).length} existing cover supports; ${parts.filter(p => p.kind === 'rail').length} rail members. Post-center chains reference the saved plan datum.`,
    'Elevation examples retain selected kit envelope and pitch. Kit caps, sleeves and brackets are representative; use supplier shop details for cuts/holes.',
    'Guard height is a configured model value. Verify guard, attachment and stair handrail specifications.',
  ]), materials);
  assembly.tiers.forEach((tier, i) => {
    const selected = parts.filter(p => p.tierId === tier.id), connections = contacts.filter(c => c.tierId === tier.id), box = boxes[i], extent = extents[i];
    const { at } = planView(sheet, `${sheet.id}-${tier.id}-PLAN`, extent, box, selected, connections);
    deckEdges(sheet, tier, at); selected.forEach(p => outline(sheet, p, at)); overall(sheet, extent, at);
    const posts = selected.filter(p => p.kind === 'rail-post'); posts.forEach(p => cross(sheet, at(p.axis.from), 4));
    tagConstructionParts(sheet, posts, at, { ...box, y: box.y - 22, height: box.height + 44 }, false, undefined, { avoidFootprints: true, offsets: [11, -11, 24, -24] }); setoutChains(sheet, posts, extent, at);
    contactSymbols(sheet, connections, at, box);
    // The sheet title names a single-tier view. Keep tier captions only when
    // needed to distinguish multiple plans, clear of the enlarged top chain.
    if (assembly.tiers.length > 1) text(sheet, box.x, 112, `${tier.label.toUpperCase()} / GUARD RUNS`, 9, 'NOTES', true);
  });
  examples.forEach((ps, i) => {
    const rail = ps.find(p => p.kind === 'rail')!, dx = rail.axis.to.x - rail.axis.from.x, dy = rail.axis.to.y - rail.axis.from.y, len = Math.hypot(dx, dy), stationAxis = { origin: { x: rail.axis.from.x, y: rail.axis.from.y }, direction: { x: dx / len, y: dy / len } };
    const station = (p: CadPoint) => (p.x - stationAxis.origin.x) * stationAxis.direction.x + (p.y - stationAxis.origin.y) * stationAxis.direction.y;
    const ids = new Set(ps.map(p => p.id)), attached = contacts.filter(c => c.partIds.some(id => ids.has(id))).flatMap(c => c.partIds), linked = parts.filter(p => ids.has(p.id) || p.kind === 'rail-post' && attached.includes(p.id));
    const detailBox: Box = { x: 668, y: 160 + i * 233, width: 215, height: 173 }, { at: elev, extent: eb } = elevationView(sheet, `${sheet.id}-BAY${i + 1}`, linked, detailBox, station, 'station', stationAxis);
    text(sheet, detailBox.x, detailBox.y - 25, `${Math.abs(rail.axis.to.z - rail.axis.from.z) >= .01 ? 'STAIR' : 'LEVEL'} BAY / SAME SCALE`, 8, 'NOTES', true);
    linked.forEach(p => elevationPart(sheet, p, elev, station));
    dimension(sheet, elev(0, eb.minY), elev(len, eb.minY), 25, ft(len));
    dimension(sheet, elev(eb.minX, eb.minY), elev(eb.minX, eb.maxY), -22, `${ft(eb.maxY - eb.minY)} ENVELOPE`);
  });
  if (assembly.tiers.length > 1) noteFooter(sheet, 'KIT PROFILES ARE REPRESENTATIVE ENVELOPES. Refer to rail/post connection hardware and selected supplier details.');
}

export function addCrewAssemblySheets(ctx: CrewContext, assembly: ConstructionAssembly, materials: MaterialItem[], project?: ConsultationProject) {
  ctx.set.assemblyPartIds = assembly.parts.map(p => p.id); ctx.set.assemblyConnectionIds = assembly.connections.map(c => c.id);
  overview(ctx, assembly, materials, project);
  finishSheet(ctx, assembly, materials);
  const supports = visibleStairSupports(assembly);
  framingSheet(ctx, assembly, materials, supports);
  sideElevation(ctx, assembly, materials);
  footingSheet(ctx, assembly, materials);
  stairSheet(ctx, assembly, materials);
  railingSheet(ctx, assembly, materials);
  drawStairSupportViews(ctx.set.sheets, supports);
}
