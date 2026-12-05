import {planRenaissanceGableTrusses} from './renaissanceGableGeometry';
import {PCA_3068} from './pcaScreenDoorGeometry';
import {dolceScreenStyleSetout,planDolceScreenProfile} from './renaissanceDetailGeometry';
import {studioRoofPanelLayout,studioPanelStock} from './studioOverheadLayout';
import {screenEntriesForRun,screenRunPieces,screenWallClearanceOffset} from './screenWallScope';
import { wallTreatment,wallKickHeightFt,wallUprights,wallOpenView,wallChairRail } from './enclosurePerimeter';
import type { ConsultationProject } from './consultationProject';
import { buildDeckModel } from './deckModel';
import { planRenaissanceCoverWalls } from './renaissanceCoverWallLayout';
import { currentEliteSunroomSettings, eliteWallSections, eliteWallDimensionWarnings, eliteWallBlockingIssues } from './eliteSunroomStudio';
import { sunroomRoofTopFtAt, sunroomUprightMembers,
  sunroomKickHeightFt, sunroomMainTopFt, sunroomHasTransom, sunroomDoorRect,
  sunroomWindowOpenings, sunroomSpansExcludingDoor } from './sunroomSectionGeometry';
import { ELITE_CATALOG_PROFILES, ELITE_ILLUSTRATIVE_SHEET_IN } from './eliteAddARoomExtrusions';
import { ELITE_PRIME_DOOR_HEIGHT_FT } from './elitePrimeDoorGeometry';
import { getCoverVisualProduct } from '../data/visualCatalog';
import { planLightingAddons } from './lightingAddons';
import { planWrapAroundGutter } from './renaissanceGutterGeometry';
import { ariaShadeTubeStations, RENAISSANCE_INSULATED_ROOF, RENAISSANCE_SHADE_TUBE, RENAISSANCE_TRUSS } from './renaissanceManufacturer';
import { planSideConnectedHeader, trussMountLiftFt } from './renaissanceTrussConnections';
import {
  offsetPrivacyWallRun, planRenaissancePrivacyInfill, privacyWallExtent,
  PRIVACY_RECEIVER_DEPTH_IN, PRIVACY_RECEIVER_OUTSIDE_IN,
} from './renaissancePrivacyWallGeometry';
import { CAD_SHEET_WIDTH, CAD_SHEET_HEIGHT, cadFeet, line, poly, text, wrapped, dimension,
  type ConstructionSheet, type CadPoint, type CadLayer } from './constructionCadScene';

type Values = Record<string, string | number | boolean>;
const scaleFor = (n: number) => [8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256].find(s => s >= n) ?? Math.ceil(n / 96) * 96;
const ft = (n: number) => cadFeet(n * 12);
const tag = (s: ConstructionSheet, at: CadPoint, id: string, label = id) =>
  s.entities.push({ type: 'text', at, text: label, height: 8, layer: 'TAGS', sourcePartId: id, graphicRole: 'part-tag' });
const outline = (s: ConstructionSheet, points: CadPoint[], id: string, layer: CadLayer = 'OUTLINE') =>
  s.entities.push({ type: 'polyline', points, closed: true, layer, sourcePartId: id, graphicRole: 'part-outline' });
const partLine = (s: ConstructionSheet, a: CadPoint, b: CadPoint, id: string, layer: CadLayer, width?: number) =>
  s.entities.push({ type: 'line', a, b, layer, width, sourcePartId: id, graphicRole: 'part-outline' });
const partTag = (s: ConstructionSheet, at: CadPoint, id: string, label: string, height = 7.5) =>
  s.entities.push({ type: 'text', at, text: label, height, layer: 'TAGS', bold: true, align: 'center', sourcePartId: id, graphicRole: 'part-tag' });

/** Project enclosure sheets consume the same seated wall endpoints, section
 * widths, sloped heads, glazing openings and light coordinates as Studio.
 * Window rectangles are gross configured openings, not factory glass cuts. */
export function buildEnclosureConstructionSheets(values: Values, source?: ConsultationProject) {
  const sheets: ConstructionSheet[] = [], issues: string[] = [], warnings: string[] = [];
  const partIds: string[] = [];
  if (!source || source.coverFamily === 'none') return { sheets, issues, warnings, partIds };
  const project = { ...source, values }, deck = buildDeckModel(values);
  const product = getCoverVisualProduct(project.coverFamily);
  const eligible = ['solid-studio', 'solid-truss-ends', 'full-trusses', 'translucent', 'lattice', 'louvered'].includes(product.family);
  if (!eligible) return { sheets, issues, warnings: ['This cover family has no verified enclosure drawing model.'], partIds };
  const height = Number(values.deckHeight ?? 0);
  const cover = planRenaissanceCoverWalls(deck, project, [0, 0], height), plan = cover.plan;
  const elite = cover.eliteRuns.length>0;
  const settings = currentEliteSunroomSettings(project), profile = ELITE_CATALOG_PROFILES[settings.roomSystem];
  const wallRuns = cover.eliteRuns;
  issues.push(...cover.issues);
  const newSheet = (id: string, title: string, scale: number): ConstructionSheet => {
    const sheet: ConstructionSheet = { id, title, scale, width: CAD_SHEET_WIDTH, height: CAD_SHEET_HEIGHT, entities: [] };
    sheets.push(sheet); return sheet;
  };
  const notes = (sheet: ConstructionSheet, title: string, lines: string[]) => {
    text(sheet, 914, 112, title, 10, 'NOTES', true);
    let y = 134;
    for (const note of lines) y = wrapped(sheet, 914, y, note, 260, 8.3, 12) + 10;
  };
  const roof = { left: cover.xMid - plan.roofWidthFt / 2, right: cover.xMid + plan.roofWidthFt / 2,
    rear: cover.theoreticalBack - plan.rearOverhangFt, front: cover.theoreticalFront + plan.frontOverhangFt };
  const insulatedPanelFamily = ['solid-studio', 'solid-truss-ends', 'full-trusses'].includes(product.family);
  const projectionTrusses = !plan.gable && ['full-trusses', 'translucent', 'lattice'].includes(product.family);
  const shadeTubeStations = product.family === 'lattice' ? ariaShadeTubeStations(plan.roofProjectionFt, project.coverShadePercent) : [];
  const trussLift = trussMountLiftFt(plan.family, project.coverTrussMount);
  const panelSpanFt = plan.gable ? plan.roofProjectionFt : plan.roofWidthFt;
  const panelLayout = insulatedPanelFamily ? studioRoofPanelLayout(project, panelSpanFt, 0, cover) : null;
  const lighting = planLightingAddons(project), ceiling = lighting.fixtures.filter(f => f.mounting === 'ceiling');
  const panels=panelLayout?studioPanelStock(project,plan,panelLayout,lighting.fixtures):[];
  if(panels.some(p=>p.plane==='unassigned'))issues.push('Choose a roof plane for each unassigned gable fan beam before installation.');
  if (panelLayout && !panelLayout.supported) warnings.push('Insulated roof panel setout is outside the inch-based 2/4-ft module range; obtain a supplier panel layout before installation.');
  const minX = Math.min(deck.minX, roof.left), maxX = Math.max(deck.maxX, roof.right);
  const minY = Math.min(deck.minY, roof.rear), maxY = Math.max(deck.maxY, roof.front);
  const scale = scaleFor(Math.max((maxX - minX) * 864 / 690, (maxY - minY) * 864 / 390));
  const factor = 864 / scale, ox = 108 + (690 - (maxX - minX) * factor) / 2 - minX * factor,
    oy = 178 + (390 - (maxY - minY) * factor) / 2 - minY * factor;
  const at = (x: number, y: number) => ({ x: ox + x * factor, y: oy + y * factor });
  const overview = newSheet('E101', 'COVER / PANEL + FAN-BEAM SETOUT + FIXTURES', scale); overview.purpose = 'cover';
  poly(overview, deck.points.map(p => at(p.x, p.y)), 'HIDDEN', true);
  outline(overview, [at(roof.left, roof.rear), at(roof.right, roof.rear), at(roof.right, roof.front), at(roof.left, roof.front)], 'E-ROOF');
  partIds.push('E-ROOF');
  if (plan.attached) {
    partLine(overview, at(roof.left, roof.rear), at(roof.right, roof.rear), 'E-RECEIVER', 'SECTION');
    partIds.push('E-RECEIVER');
  }
  if (plan.gable) {
    partLine(overview, at(cover.xMid, roof.rear), at(cover.xMid, roof.front), 'E-ROOF-RIDGE', 'CENTER');
    partIds.push('E-ROOF-RIDGE');
  }
  if (projectionTrusses) plan.projectionTrussStationsFt.forEach((offset, i) => {
    const x = cover.xMid + offset, id = 'E-TRUSS-' + (i + 1);
    partLine(overview, at(x, roof.rear), at(x, roof.front), id, 'BEAMS');
    partIds.push(id);
  });
  shadeTubeStations.forEach((offset, i) => {
    const y = roof.rear + offset, id = 'E-SHADE-TUBE-' + (i + 1);
    partLine(overview, at(roof.left, y), at(roof.right, y), id, 'JOISTS');
    partIds.push(id);
  });
  const gutterRuns = insulatedPanelFamily ? planWrapAroundGutter({
    leftFt: roof.left, rightFt: roof.right, rearFt: roof.rear, frontFt: roof.front,
    rearTopFt: plan.gable ? plan.frontTopFt : plan.backTopFt + plan.rearOverhangFt * plan.pitchInPerFt / 12,
    frontTopFt: plan.frontTopFt - plan.frontOverhangFt * plan.pitchInPerFt / 12,
    ...(plan.gable ? { ridgeTopFt: plan.ridgeTopFt } : {}),
  }) : [];
  gutterRuns.forEach(run => {
    const id = 'E-GUTTER-' + run.id.toUpperCase();
    partLine(overview, at(run.start[0], run.start[1]), at(run.end[0], run.end[1]), id, 'HARDWARE', 1.5);
    partIds.push(id);
  });
  const insetLaneEnds: number[] = [];
  if (panelLayout?.supported) {
    const centerCross = plan.gable ? (roof.left + roof.right) / 2 : (roof.rear + roof.front) / 2;
    panelLayout.pieces.forEach((piece, i) => {
      const index = String(i + 1).padStart(2, '0'), panelId = 'E-PANEL-' + index;
      const startFt = piece.positionIn / 12, endFt = (piece.positionIn + piece.widthIn) / 12;
      const panelStart = plan.gable ? at(roof.left, roof.rear + startFt) : at(roof.left + startFt, roof.rear);
      const panelEnd = plan.gable ? at(roof.right, roof.rear + startFt) : at(roof.left + startFt, roof.front);
      if (i > 0) {
        const seamId = 'E-PANEL-SEAM-' + index;
        partLine(overview, panelStart, panelEnd, seamId, 'HIDDEN', .7);
        partIds.push(seamId);
      }
      const selected = panelLayout.selectedFanOptions.find(slot => slot.pieceIndex === i);
      const mountedPanels=panels.filter(p=>p.pieceIndex===i&&p.fan&&p.plane!=='unassigned');
      const placement = selected?.placement;
      let labelStation = (startFt + endFt) / 2;
      if (selected && mountedPanels.length) {
        const beamIndex = String(panelLayout.selectedFanOptions.findIndex(slot => slot.pieceIndex === i) + 1).padStart(2, '0');
        const beamId = 'E-FAN-BEAM-' + beamIndex, beamStationFt = selected.centerIn / 12;
        for(const p of mountedPanels){
          const id=plan.gable?beamId+'-'+p.plane.toUpperCase():beamId;
          const beamStart=plan.gable?at(p.plane==='right'?cover.xMid:roof.left,roof.rear+beamStationFt):at(roof.left+beamStationFt,roof.rear);
          const beamEnd=plan.gable?at(p.plane==='left'?cover.xMid:roof.right,roof.rear+beamStationFt):at(roof.left+beamStationFt,roof.front);
          partLine(overview,beamStart,beamEnd,id,'BEAMS',1.8);partIds.push(id);
        }
        const referenceFt = placement === 'male-offset' ? endFt : startFt;
        const low=Math.min(referenceFt,beamStationFt),high=Math.max(referenceFt,beamStationFt);
        const a=plan.gable?at(roof.right,roof.rear+low):at(roof.left+low,roof.rear);
        const b=plan.gable?at(roof.right,roof.rear+high):at(roof.left+high,roof.rear);
        const label=ft(high-low)+' BEAM INSET';
        const labelCenter=plan.gable?(a.y+b.y)/2:(a.x+b.x)/2;
        const labelHalfWidth=label.length*2.6+2;
        const availableLane=insetLaneEnds.findIndex(end=>end<labelCenter-labelHalfWidth);
        const lane=availableLane<0?insetLaneEnds.length:availableLane;
        insetLaneEnds[lane]=labelCenter+labelHalfWidth;
        dimension(overview,a,b,-25-14*lane,label);
        labelStation = placement === 'female-offset' ? startFt + piece.widthIn / 12 * .72
          : placement === 'male-offset' ? startFt + piece.widthIn / 12 * .28
            : startFt + piece.widthIn / 12 * .25;
      }
      const labelAt = plan.gable
        ? at(centerCross, roof.rear + labelStation)
        : at(roof.left + labelStation, roof.rear + Math.min(1.6, Math.max(.55, (roof.front - roof.rear) * .12)));
      partTag(overview, labelAt, panelId, 'P' + index);
      partIds.push(panelId);
    });
  }
  const widthOffset=!plan.gable&&insetLaneEnds.length?-54-14*(insetLaneEnds.length-1):-34;
  dimension(overview, at(roof.left, roof.rear), at(roof.right, roof.rear), widthOffset, ft(plan.roofWidthFt) + ' ROOF');
  dimension(overview, at(roof.left, roof.rear), at(roof.left, roof.front), 38, ft(plan.roofProjectionFt) + ' ROOF');
  const columns = [...cover.frontPosts, ...cover.rearPosts], half = cover.profile.postOutsideIn / 24;
  const baseAt=(x:number,y:number)=>cover.groundPosts.some(([gx,gy])=>gx===x&&gy===y)?0:height;
  columns.forEach(([x, y], i) => {
    const id = 'E-CP' + String(i + 1).padStart(2, '0'); partIds.push(id);
    outline(overview, [at(x - half, y - half), at(x + half, y - half), at(x + half, y + half), at(x - half, y + half)], id, 'POSTS');
    const p = at(x, y); tag(overview, { x: p.x + 7, y: p.y - 9 }, id, id.slice(2)+(baseAt(x,y)===0?' · ground footing':''));
    line(overview, { x: p.x - 5, y: p.y }, { x: p.x + 5, y: p.y }, 'CENTER');
    line(overview, { x: p.x, y: p.y - 5 }, { x: p.x, y: p.y + 5 }, 'CENTER');
  });
  const gableTrusses=planRenaissanceGableTrusses(plan,cover.profile,cover.xMid,roof.rear,cover.frameLeft,cover.frameRight);
  for(const truss of gableTrusses){partIds.push(truss.id);line(overview,at(truss.rear[0],truss.rear[2]),at(truss.nose[0],truss.nose[2]),'BEAMS',1);}
  for (const [row, name] of [[cover.frontPosts, 'FRONT'], [cover.rearPosts, 'REAR']] as const) {
    const sorted = [...row].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < sorted.length; i++) {
      const a = at(...sorted[i - 1]), b = at(...sorted[i]);
      const offset = name === 'FRONT' ? 38 : at(roof.left, roof.rear).y + widthOffset - 26 - (a.y + b.y) / 2;
      dimension(overview, a, b, offset);
    }
  }
  wallRuns.forEach(run => {
    const id = 'E-WALL-' + run.id.toUpperCase(); partIds.push(id);
    const dx = run.to[0] - run.from[0], dy = run.to[1] - run.from[1], len = Math.hypot(dx, dy);
    const nx = -dy / len * profile.depthIn / 24, ny = dx / len * profile.depthIn / 24;
    outline(overview, [at(run.from[0] + nx, run.from[1] + ny), at(run.to[0] + nx, run.to[1] + ny),
      at(run.to[0] - nx, run.to[1] - ny), at(run.from[0] - nx, run.from[1] - ny)], id, 'RIMS');
    let cursor = 0;
    for (const section of eliteWallSections(project, run)) {
      const door = sunroomDoorRect(section);
      if (door) {
        const a = at(run.from[0] + dx / len * (cursor + door.start), run.from[1] + dy / len * (cursor + door.start));
        const b = at(run.from[0] + dx / len * (cursor + door.end), run.from[1] + dy / len * (cursor + door.end));
        line(overview, a, b, 'STAIRS', 2.2);
        text(overview, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, 'ENTRY ' + ft(door.end - door.start), 8, 'TAGS', true, 'center');
      }
      cursor += section.width;
    }
  });
  for(const run of cover.screenRuns){
    const [ox,oy]=screenWallClearanceOffset(run,[cover.xMid,(cover.back+cover.frameFront)/2],wallTreatment(project,run.id));
    const pt=(p:[number,number])=>at(p[0]+ox,p[1]+oy);
    const layout=screenRunPieces(run,height,wallOpenView(project,run.id),wallUprights(project,run.id),screenEntriesForRun(project,run,cover.screenRuns));
    const id='E-SCREEN-'+run.id.toUpperCase();partIds.push(id);
    layout.pieces.forEach(piece=>line(overview,pt(piece.from),pt(piece.to),'RIMS',2));
    for(const entry of layout.entries)line(overview,pt(entry.jambs[0].point),pt(entry.jambs[1].point),'STAIRS',2);
    if(layout.doorBlocked)issues.push(id+': screen entry does not fit.');
  }
  const privacyWalls = cover.wallRuns.flatMap(run => {
    const gap = project.coverPrivacyWallGaps?.[run.id] ?? 0;
    if (!gap || project.coverPrivacyMaterial?.[run.id] === 'wood-1x6') return [];
    const mount = project.coverPrivacyMount?.[run.id] ?? 'center';
    const mounted = offsetPrivacyWallRun(run, [cover.xMid, cover.zMid], mount, deck);
    const extent = privacyWallExtent(mounted, height, project.coverPrivacyWallExtents?.[run.id]);
    const infill = extent && planRenaissancePrivacyInfill(extent, gap);
    return extent && infill ? [{id: 'E-PRIVACY-' + run.id.toUpperCase(), run, extent, infill, gap, mount}] : [];
  });
  for (const {id, extent} of privacyWalls) {
    partLine(overview, at(...extent.from), at(...extent.to), id, 'RAILING', 2);
    partIds.push(id);
  }
  for(const corner of cover.corners){partIds.push(corner.id);outline(overview,corner.footprint.map(p=>at(...p)),corner.id,'POSTS');}
  ceiling.forEach((fixture, i) => {
    const [x, , y] = fixture.position, p = at(x, y), id = 'E-L' + String(i + 1).padStart(2, '0'); partIds.push(id);
    overview.entities.push({ type: 'circle', center: p, radius: Math.max(2.5, fixture.sizeFt[0] * factor / 2), layer: 'HARDWARE', sourcePartId: id, graphicRole: 'part-outline' });
    tag(overview, { x: p.x + 7, y: p.y - 8 }, id, id.slice(2));
  });
  const fanSweeps=[...new Set(ceiling.filter(f=>f.category==='fan').map(f=>Math.round(f.sizeFt[0]*12)+' IN'))];
  const panelNotes = panelLayout?.supported ? [
    'PANEL MODULE SCHEDULE: ' + panelLayout.pieces.map((piece, i) => {
      const id = 'P' + String(i + 1).padStart(2, '0');
      const selected = panelLayout.selectedFanOptions.find(slot => slot.pieceIndex === i);
      const fans=panels.filter(p=>p.pieceIndex===i&&p.fan);
      const kind = fans.length ? 'FAN BEAM'+(plan.gable?' ('+fans.map(p=>p.plane.toUpperCase()).join(' + ')+')':'') : piece.kind === 'cut' ? 'CUT CLOSURE' : 'REGULAR';
      const side = selected?.placement === 'female-offset' ? ' / FEMALE SIDE / 1 FT INSET'
        : selected?.placement === 'male-offset' ? ' / MALE SIDE / 1 FT INSET'
          : selected?.placement === 'centered' ? ' / CENTERED' : '';
      return id + ' ' + ft(piece.widthIn / 12) + ' ' + kind + (fans.length?side:'');
    }).join('; '),
    ...(plan.gable?['Each station has two separate ridge-to-eave panels. Fan supports end at the ridge on the stated roof plane. See the material setout for the complementary regular panels.']:[]),
    'Module widths use the shared Admin 2-ft / 4-ft panel rules; closure panels are cut to the shown width. Fan slots: 2-ft panels center only; 4-ft panels center or offset 12 in from the selected side.',
  ] : panelLayout ? ['Panel module setout requires a supplier layout because this span is outside the supported inch-based 2/4-ft rules.'] : [];
  notes(overview, 'ROOF AND FRAME PLAN', [
    product.name + ' / ' + (plan.gable ? 'gable' : 'lean-to') + ' / ' + (plan.attached ? 'wall attached' : 'freestanding'),
    ...(plan.attached ? ['Heavy rear line locates the proposed roof receiver. Verify the receiving structure at that station.'] : ['Rear posts form a separate freestanding support row.']),
    ...(projectionTrusses ? [plan.projectionTrussStationsFt.length + ' projection truss centerlines shown. ' + (product.family === 'translucent' ? 'Each bay between adjacent trusses receives a translucent panel.' : 'See elevations for the roof and support condition.')] : []),
    ...(shadeTubeStations.length ? [shadeTubeStations.length + ' transverse shade tubes, 2 x 2 in outside. Layout reflects the selected shade coverage.'] : []),
    ...panelNotes,
    ...(insulatedPanelFamily?['Renaissance front, left and right gutters follow the roof perimeter. Check outlets at the selected downspout posts.']:[]),
    'Coordinates use the deck model origin. Post squares show the selected outside envelope; center marks locate the anchors.',
    ...(privacyWalls.length ? ['The privacy panels follow their saved length and mounting offset. See the separate privacy elevations for the tube and receiver setout.'] : []),
    ...(elite ? ['Elite wall extents follow the clear opening between seated post faces. Door position follows the saved wall section.'] : []),
    ...(cover.screenRuns.length ? ['Screen lines follow the selected physical perimeter. Highlighted entries use the saved openings. Confirm frame and receiver cuts with the supplier.'] : []),
    'CP = cover post. L = ceiling fixture. Exact X/Y/Z coordinates are in the enclosure register.',
    ...(fanSweeps.length?['Fan circles show the selected blade sweep: '+fanSweeps.join(', ')+'.']:[]),
    'Roof outline is the outside roof envelope. Cover spans, fastener models and structural attachment remain manufacturer design items.',
  ]);
  // Cover envelope elevations use the same seated support stations and roof
  // elevations as Studio. They are installation setout, not profile machining.
  const frontScale=scaleFor(Math.max(plan.roofWidthFt*864/690,(plan.ridgeTopFt-height+2)*864/400));
  const frontElevation=newSheet('E102','PATIO COVER / FRONT ELEVATION + POST SETOUT',frontScale); frontElevation.purpose = 'cover';
  const ff=864/frontScale,fx=108+(690-plan.roofWidthFt*ff)/2,fy=566;
  const fpt=(x:number,z:number)=>({x:fx+(x-roof.left)*ff,y:fy-(z-height)*ff});
  const ht=cover.profile.headerHeightIn/12;
  const eaveRise = plan.ridgeTopFt - plan.backTopFt;
  const roofZ = (x: number) => plan.gable
    ? plan.frontTopFt + eaveRise * (1 - Math.abs(x - cover.xMid) / (plan.roofWidthFt / 2))
    : plan.frontTopFt - plan.frontOverhangFt * plan.pitchInPerFt / 12;
  const verticalSkinHalf = insulatedPanelFamily ? RENAISSANCE_INSULATED_ROOF.defaultThicknessIn / 24 *
    Math.hypot(1, plan.gable ? eaveRise / (plan.roofWidthFt / 2) : plan.pitchInPerFt / 12) : 0;
  line(frontElevation,fpt(roof.left,height),fpt(roof.right,height),'CENTER');
  const roofXs = [roof.left, cover.xMid, roof.right];
  if (verticalSkinHalf) {
    outline(frontElevation, [...roofXs.map(x => fpt(x, roofZ(x) + verticalSkinHalf)),
      ...[...roofXs].reverse().map(x => fpt(x, roofZ(x) - verticalSkinHalf))], 'E-ROOF');
  } else if (product.family !== 'lattice') {
    const soffit = roofZ(cover.xMid) + (product.family === 'translucent' ? .075 + trussLift : 0);
    partLine(frontElevation, fpt(roof.left, soffit), fpt(roof.right, soffit), 'E-ROOF', 'OUTLINE');
  }
  if (projectionTrusses) plan.projectionTrussStationsFt.forEach((offset, i) => {
    const x = cover.xMid + offset, trussHalf = RENAISSANCE_TRUSS.outsideWidthIn / 24;
    const top = roofZ(x) + trussLift + (product.family === 'translucent' ? .01 : product.family === 'full-trusses' ? -verticalSkinHalf : 0);
    const bottom = top - RENAISSANCE_TRUSS.outsideHeightIn / 12;
    outline(frontElevation, [fpt(x - trussHalf, bottom), fpt(x + trussHalf, bottom),
      fpt(x + trussHalf, top), fpt(x - trussHalf, top)], 'E-TRUSS-' + (i + 1), 'BEAMS');
  });
  if (shadeTubeStations.length) {
    const tubeBottom = roofZ(cover.xMid) + trussLift, tubeTop = tubeBottom + RENAISSANCE_SHADE_TUBE.outsideHeightIn / 12;
    outline(frontElevation, [fpt(roof.left, tubeBottom), fpt(roof.right, tubeBottom),
      fpt(roof.right, tubeTop), fpt(roof.left, tubeTop)], 'E-SHADE-TUBE-1', 'JOISTS');
  }
  const frontHeaderSpans = planSideConnectedHeader(Math.min(roof.left, cover.frameLeft), Math.max(roof.right, cover.frameRight),
    cover.frontPosts.map(([x]) => x), half * 2);
  frontHeaderSpans.forEach(({startFt, endFt}, index) => {
    const crown = cover.frontHeaderCrownFt, id = 'E-FRONT-HEADER-' + (index + 1);
    outline(frontElevation, [fpt(startFt, crown - ht), fpt(endFt, crown - ht), fpt(endFt, crown), fpt(startFt, crown)], id, 'BEAMS');
    partIds.push(id);
  });
  if (plan.gable) {
    const ridgeHalf = cover.profile.headerDepthIn / 24;
    const top = roofZ(cover.xMid + ridgeHalf) - verticalSkinHalf, bottom = top - ht;
    outline(frontElevation, [fpt(cover.xMid - ridgeHalf, bottom), fpt(cover.xMid + ridgeHalf, bottom),
      fpt(cover.xMid + ridgeHalf, top), fpt(cover.xMid - ridgeHalf, top)], 'E-ROOF-RIDGE', 'BEAMS');
    if (bottom > cover.frontHeaderCrownFt) {
      const id = 'E-FRONT-KING';
      outline(frontElevation, [fpt(cover.xMid - half, cover.frontHeaderCrownFt), fpt(cover.xMid + half, cover.frontHeaderCrownFt),
        fpt(cover.xMid + half, bottom), fpt(cover.xMid - half, bottom)], id, 'PROPOSED');
      partIds.push(id);
    }
    dimension(frontElevation, fpt(roof.right, height), fpt(roof.right, roofZ(cover.xMid)), 42, ft(roofZ(cover.xMid) - height) + ' RIDGE CL');
  }
  cover.frontPosts.forEach(([x,y],i)=>{const base=baseAt(x,y);const id='E-CP'+String(i+1).padStart(2,'0');outline(frontElevation,[fpt(x-half,base),fpt(x+half,base),fpt(x+half,cover.frontHeaderCrownFt),fpt(x-half,cover.frontHeaderCrownFt)],id,'POSTS');tag(frontElevation,fpt(x,height+.4),id,id.slice(2));});
  const fposts=[...cover.frontPosts].sort((a,b)=>a[0]-b[0]);for(let i=1;i<fposts.length;i++)dimension(frontElevation,fpt(fposts[i-1][0],height),fpt(fposts[i][0],height),23);
  dimension(frontElevation,fpt(roof.left,height),fpt(roof.right,height),52,ft(plan.roofWidthFt)+' ROOF WIDTH');
  dimension(frontElevation,fpt(roof.left,height),fpt(roof.left,cover.frontHeaderCrownFt),-35,ft(cover.frontHeaderCrownFt-height)+' HEADER CROWN');
  notes(frontElevation, 'FRONT FRAME ELEVATION', [
    product.name + ' / ' + (plan.gable ? 'gable' : 'lean-to') + ' / ' + String(project.coverFraming ?? 'standard'),
    'Post centers match E101. Side-clipped header spans terminate at the column faces. Header ' +
      cover.profile.headerHeightIn + ' x ' + cover.profile.headerDepthIn + ' in. Column ' + cover.profile.postOutsideIn + ' in outside.',
    ...(plan.gable ? ['Ridge section and front king support locate the proposed framing. Verify the manufacturer ridge and eave connection schedule.'] : []),
    ...(product.family === 'translucent' || product.family === 'lattice' ? ['Truss mounting: ' + (trussLift ? 'raised' : 'flush') + '. Obtain the matching manufacturer connection detail.'] : []),
    'Elevations use finished deck as the height datum. Confirm member cuts and supporting connection details before ordering.',
  ]);
  const sideScale=scaleFor(Math.max(plan.roofProjectionFt*864/690,(Math.max(plan.backTopFt,plan.ridgeTopFt)-height+2)*864/400));
  const side=newSheet('E103','PATIO COVER / SIDE ELEVATION + ROOF PITCH',sideScale); side.purpose = 'cover'; const sf=864/sideScale,sx=108+(690-plan.roofProjectionFt*sf)/2;
  const sp=(x:number,z:number)=>({x:sx+(x-roof.rear)*sf,y:566-(z-height)*sf});
  const rz=plan.gable?plan.frontTopFt:plan.backTopFt+plan.rearOverhangFt*plan.pitchInPerFt/12,fz=plan.gable?plan.frontTopFt:plan.frontTopFt-plan.frontOverhangFt*plan.pitchInPerFt/12;
  if (verticalSkinHalf) {
    const rearTop = (plan.gable ? roofZ(cover.xMid) : rz) + verticalSkinHalf;
    const frontTop = (plan.gable ? roofZ(cover.xMid) : fz) + verticalSkinHalf;
    outline(side, [sp(roof.rear, rz - verticalSkinHalf), sp(roof.front, fz - verticalSkinHalf),
      sp(roof.front, frontTop), sp(roof.rear, rearTop)], 'E-ROOF');
  } else if (product.family !== 'lattice') {
    const lift = product.family === 'translucent' ? .075 + trussLift : 0;
    partLine(side, sp(roof.rear, rz + lift), sp(roof.front, fz + lift), 'E-ROOF', 'OUTLINE');
  }
  if (plan.gable) partLine(side, sp(roof.rear, rz + verticalSkinHalf), sp(roof.front, fz + verticalSkinHalf), 'E-ROOF-EAVE', 'OUTLINE');
  if (projectionTrusses) {
    const top = trussLift + (product.family === 'translucent' ? .01 : product.family === 'full-trusses' ? -verticalSkinHalf : 0);
    const bottom = top - RENAISSANCE_TRUSS.outsideHeightIn / 12;
    outline(side, [sp(roof.rear, rz + bottom), sp(roof.front, fz + bottom),
      sp(roof.front, fz + top), sp(roof.rear, rz + top)], 'E-TRUSS-1', 'BEAMS');
  }
  shadeTubeStations.forEach((offset, index) => {
    const y = roof.rear + offset, half = RENAISSANCE_SHADE_TUBE.outsideWidthIn / 24;
    const bottom = fz + trussLift, top = bottom + RENAISSANCE_SHADE_TUBE.outsideHeightIn / 12;
    outline(side, [sp(y - half, bottom), sp(y + half, bottom), sp(y + half, top), sp(y - half, top)], 'E-SHADE-TUBE-' + (index + 1), 'JOISTS');
  });
  if (plan.attached) {
    partLine(side, sp(roof.rear, rz - .5), sp(roof.rear, rz + .5), 'E-RECEIVER', 'SECTION', 2.4);
  }
  if (roof.front - cover.frameFront > .005) {
    dimension(side, sp(cover.frameFront, height), sp(roof.front, height), 20, ft(roof.front - cover.frameFront) + ' EAVE TO POST CL');
  }
  line(side,sp(roof.rear,height),sp(roof.front,height),'CENTER');
  for (const [posts, top, firstColumn] of [[cover.frontPosts, cover.frontHeaderCrownFt, 0],
    [cover.rearPosts, cover.rearHeaderCrownFt, cover.frontPosts.length]] as const) {
    const seen = new Set<number>();
    posts.forEach(([x, y], index) => {
      if (seen.has(y)) return;
      seen.add(y);
      const id = 'E-CP' + String(firstColumn + index + 1).padStart(2, '0'), depth = cover.profile.headerDepthIn / 24;
      outline(side, [sp(y - half, baseAt(x,y)), sp(y + half, baseAt(x,y)), sp(y + half, top), sp(y - half, top)], id, 'POSTS');
      outline(side, [sp(y - depth, top - ht), sp(y + depth, top - ht), sp(y + depth, top), sp(y - depth, top)], id + '-HEADER', 'BEAMS');
    });
  }
  dimension(side,sp(roof.rear,height),sp(roof.front,height),42,ft(plan.roofProjectionFt)+' ROOF PROJECTION');
  dimension(side,sp(roof.rear,height),sp(roof.rear,rz),-38,ft(rz-height)+' REAR ENVELOPE');
  dimension(side,sp(roof.front,height),sp(roof.front,fz),38,ft(fz-height)+' FRONT ENVELOPE');
  notes(side, 'SIDE FRAME ELEVATION', [
    plan.gable ? 'Roof plane projects from the side eave to the ridge. See E102 for the gable section.'
      : plan.pitchInPerFt ? 'Pitch ' + plan.pitchInPerFt + ' in per foot.' : 'Level roof framing.',
    plan.attached ? 'Heavy mark locates the rear receiver. Confirm the measured substrate and matching connection detail.' : 'Front and rear post rows use their actual seated stations.',
    'Specified front overhang ' + ft(plan.frontOverhangFt) + '. Eave-to-post dimension uses the seated post center, which can shift inward near the deck edge.',
    'Confirm supplier panel lengths, support spacing, drainage and connections before fabrication.',
  ]);
  cover.screenRuns.forEach((run,i)=>{
    const layout=screenRunPieces(run,height,wallOpenView(project,run.id),wallUprights(project,run.id),screenEntriesForRun(project,run,cover.screenRuns));
    const len=layout.length,H=Math.max(run.topFrom,run.topTo)-height,scale=scaleFor(Math.max(len*864/690,H*864/400));
    const sheet=newSheet('E-S'+String(i+1).padStart(2,'0'),'SCREEN '+run.id.toUpperCase()+' / FRAME + ENTRY ELEVATION',scale),factor=864/scale,ox=108+(690-len*factor)/2;
    const pt=(u:number,z:number)=>({x:ox+u*factor,y:566-z*factor});const station=(p:[number,number])=>Math.hypot(p[0]-run.from[0],p[1]-run.from[1]);
    const treatment=wallTreatment(project,run.id),openView=wallOpenView(project,run.id);
    layout.pieces.forEach((p,j)=>{const start=station(p.from),end=station(p.to),id='E-SCREEN-'+run.id.toUpperCase()+'-'+(j+1);partIds.push(id);
      outline(sheet,[pt(start,0),pt(end,0),pt(end,p.topTo-height),pt(start,p.topFrom-height)],id,'RIMS');
      const style=dolceScreenStyleSetout(end-start,openView,treatment,wallChairRail(project,run.id),wallKickHeightFt(project,run.id));
      const profile=planDolceScreenProfile({...p,bottomFt:height,topFromFt:p.topFrom,topToFt:p.topTo,openView,interiorUprights:p.uprights,screenBottomOffsetFt:style.kickHeightFt});
      profile?.mullions.forEach(m=>line(sheet,pt(start+m.alongFt,0),pt(start+m.alongFt,m.topFt-height),'RIMS',1.2));
      const railHeight=treatment==='integrated-kick'?profile?.screenBottomOffsetFt??0:style.railHeightFt;
      if(railHeight>0)line(sheet,pt(start,railHeight),pt(end,railHeight),'RAILING');
      for(const s of style.picketStationsFt)line(sheet,pt(start+s,.11),pt(start+s,2.99),'RAILING');
    });
    for(const opening of layout.entries){
      const a=opening.startFt,b=opening.endFt,id='E-SCREEN-'+run.id.toUpperCase()+'-DOOR'+(opening.index+1);
      partIds.push(id);
      outline(sheet,[pt(a,0),pt(b,0),pt(b,PCA_3068.heightFt),pt(a,PCA_3068.heightFt)],id,'STAIRS');
      if(opening.widthFt===6)line(sheet,pt(opening.centerFt,0),pt(opening.centerFt,PCA_3068.heightFt),'STAIRS');
      dimension(sheet,pt(a,0),pt(b,0),24,ft(b-a)+' OPENING');
      dimension(sheet,pt(0,0),pt(a,0),30+opening.index*10);
    }
    dimension(sheet,pt(0,0),pt(len,0),50,ft(len)+' CLEAR RUN');dimension(sheet,pt(0,0),pt(0,run.topFrom-height),-32);dimension(sheet,pt(len,0),pt(len,run.topTo-height),32);
    notes(sheet,'SCREEN WALL BASIS',['Measured run '+run.id+' starts at X '+ft(run.from[0])+' / Y '+ft(run.from[1])+'.','Treatment: '+treatment+'. Elevations and mullions derive from the same clear opening as 3D and takeoff.','Confirm frame/channel deductions, door rough opening, kick or picket details and guard/wind approval with supplier.']);
  });
  const register: string[][] = columns.map(([x, y], i) => ['E-CP' + String(i + 1).padStart(2, '0'),
    'Cover post / base center', 'X ' + ft(x) + ' / Y ' + ft(y), cover.profile.postOutsideIn + ' in outside', 'Base at finished deck; refer to base/anchor detail.']);
  privacyWalls.forEach(({id, run, extent, infill, gap, mount}, index) => {
    const scale = scaleFor(Math.max(infill.length * 864 / 690, (extent.bottom - height + infill.height) * 864 / 400));
    const wall = newSheet('E-P' + String(index + 1).padStart(2, '0'), 'PRIVACY ' + run.id.toUpperCase() + ' / RECEIVERS + SHADE TUBES', scale);
    wall.purpose = 'cover';
    const f = 864 / scale, ox = 108 + (690 - infill.length * f) / 2;
    const at = (station: number, up: number) => ({ x: ox + station * f, y: 566 - (extent.bottom - height + up) * f });
    const receiver = PRIVACY_RECEIVER_DEPTH_IN / 12;
    [[0, receiver], [infill.length - receiver, infill.length]].forEach(([start, end], j) => {
      const receiverId = id + '-U' + (j + 1);
      outline(wall, [at(start, 0), at(end, 0), at(end, infill.height), at(start, infill.height)], receiverId, 'RIMS');
      partIds.push(receiverId);
    });
    for (const [j, course] of infill.courses.entries()) {
      const tubeId = id + '-T' + (j + 1), a = infill.setback, b = infill.length - a;
      outline(wall, [at(a, course.lowerAboveBaseFt), at(b, course.lowerAboveBaseFt),
        at(b, course.upperAboveBaseFt), at(a, course.upperAboveBaseFt)], tubeId, 'RAILING');
      partIds.push(tubeId);
    }
    dimension(wall, at(0, 0), at(infill.length, 0), 38, ft(infill.length) + ' RECEIVER TO RECEIVER');
    dimension(wall, at(0, 0), at(0, infill.height), -38, ft(infill.height) + ' RECEIVER HEIGHT');
    notes(wall, 'ALUMINUM PRIVACY SETOUT', [
      'Start X ' + ft(extent.from[0]) + ' / Y ' + ft(extent.from[1]) + '. End X ' + ft(extent.to[0]) + ' / Y ' + ft(extent.to[1]) + '.',
      'Mounting: ' + mount + '. Base ' + ft(extent.bottom - height) + ' above finished deck.',
      infill.courses.length + ' horizontal 2 x 2 in shade tubes with ' + gap + ' in clear gap. Receiver ' + PRIVACY_RECEIVER_OUTSIDE_IN + ' x ' + PRIVACY_RECEIVER_DEPTH_IN + ' in outside.',
      'See the Renaissance 2026 privacy wall connection details for spacer and receiver profiles. Confirm attachment, wind approval and any required guard separately.',
    ]);
    register.push([id, 'Aluminum privacy / ' + mount, run.id + ' wall',
      infill.courses.length + ' tubes / ' + gap + ' in clear gap', wall.id + ' shows the receiver setout and elevation.']);
  });
  if (projectionTrusses) plan.projectionTrussStationsFt.forEach((offset, index) => {
    register.push(['E-TRUSS-' + (index + 1), 'Projection truss', 'X ' + ft(cover.xMid + offset),
      '2 x 6 in outside', 'Modeled truss envelope. Confirm end cuts and attachment with supplier.']);
  });
  for(const truss of gableTrusses)register.push([truss.id,'Proposed ridge-to-eave 2 x 6 truss',ft(truss.lengthFt)+' slope length','Y '+ft(truss.rear[2]),'Manufacturer connection and cut schedule required.']);
  for(const c of cover.corners)register.push([c.id,c.kind==='screen'?'2 x 2-7/8 corner frame':c.sku?'Elite corner '+c.sku:'Custom Elite corner','X '+ft(c.center[0])+' / Y '+ft(c.center[1]),ft(c.topY-c.bottomY),c.sku?'90-degree factory corner':c.kind==='screen'?'Paired screen corner':'Custom return']);
  for(const r of cover.screenRuns)register.push(['E-SCREEN-'+r.id.toUpperCase(),'Screen wall / '+wallTreatment(project,r.id),ft(Math.hypot(r.to[0]-r.from[0],r.to[1]-r.from[1]))+' clear run',ft(r.topFrom-height)+' / '+ft(r.topTo-height),'Modeled setout; confirm manufacturer deductions.']);
  ceiling.forEach((f, i) => register.push(['E-L' + String(i + 1).padStart(2, '0'), f.category + (f.hasLight ? ' + light' : ''),
    'X ' + ft(f.position[0]) + ' / Y ' + ft(f.position[2]), 'Z ' + ft(f.position[1]), f.label]));
  wallRuns.forEach((run, wallIndex) => {
    const sections = eliteWallSections(project, run), wallPrefix = 'E-' + run.id.toUpperCase();
    issues.push(...eliteWallBlockingIssues(run, sections)); warnings.push(...eliteWallDimensionWarnings(run, sections));
    const maxHeight = Math.max(run.topFrom, run.topTo) - run.bottomY;
    const wallScale = scaleFor(Math.max(run.widthFt * 864 / 700, maxHeight * 864 / 400));
    const f = 864 / wallScale, x0 = 100 + (700 - run.widthFt * f) / 2, baseY = 574;
    const pt = (x: number, z: number) => ({ x: x0 + x * f, y: baseY - z * f });
    const s = newSheet('E' + (201 + wallIndex), 'ELITE ' + run.id.toUpperCase() + ' WALL / MEMBER + OPENING SETOUT', wallScale);
    dimension(s, pt(0, 0), pt(run.widthFt, 0), 40, ft(run.widthFt) + ' CLEAR WALL');
    dimension(s, pt(0, 0), pt(0, run.topFrom - run.bottomY), -36);
    dimension(s, pt(run.widthFt, 0), pt(run.widthFt, run.topTo - run.bottomY), 36);
    let cursor = 0, uprightNumber = 0, windowNumber = 0;
    for (const [sectionIndex, section] of sections.entries()) {
      const local = (x: number, z: number) => pt(cursor + x, z), prefix = wallPrefix + '-S' + (sectionIndex + 1);
      const topL = sunroomRoofTopFtAt(section, 0), topR = sunroomRoofTopFtAt(section, section.width);
      const wallId = prefix + '-FRAME'; partIds.push(wallId);
      outline(s, [local(0, 0), local(section.width, 0), local(section.width, topR), local(0, topL)], wallId);
      const slope = (topR - topL) / Math.max(.01, section.width);
      const capWeb = ELITE_ILLUSTRATIVE_SHEET_IN / 12;
      // Mirror the rendered outside envelopes, including the pitched cut
      // across each face. The cap web is illustrative, so this is setout and
      // a modeled envelope, not an approved extrusion fabrication schedule.
      const addUpright = (x: number, bottom: number, top: number, kind: string,
        reachesRoof = true, faceIn = profile.hFaceIn, flip = false, parentId?: string) => {
        const id = parentId ?? wallPrefix + '-U' + String(++uprightNumber).padStart(2, '0'); partIds.push(id);
        const face = faceIn / 12, openChannel = kind.includes('receiver') || kind.includes('DRC');
        const lo = openChannel ? (flip ? x - face : x) : x - face / 2;
        const cutTop = top - (reachesRoof ? capWeb : 0);
        const leftTop = cutTop + (reachesRoof ? (lo - x) * slope : 0);
        const rightTop = cutTop + (reachesRoof ? (lo + face - x) * slope : 0);
        outline(s, [local(lo, bottom), local(lo + face, bottom), local(lo + face, rightTop), local(lo, leftTop)], id, 'RIMS');
        if (!parentId) {
          const p = local(x, top); tag(s, { x: p.x + 3, y: p.y - 10 - (uprightNumber % 2) * 13 }, id, 'U' + String(uprightNumber).padStart(2, '0'));
          register.push([id, kind, 'Wall station ' + ft(cursor + x),
            'Bottom ' + ft(bottom) + '; top L/R ' + ft(leftTop) + ' / ' + ft(rightTop),
            'Modeled outside envelope; ' + settings.roomSystem + '. Final cuts follow supplier detail.']);
        }
        return id;
      };
      const addDrcPair = (id: string, station: number, bottom: number, top: number,
        offset: number, reachesRoof: boolean) => {
        [-1, 1].forEach((sign, j) => addUpright(station + sign * offset, bottom,
          top + (reachesRoof ? sign * offset * slope : 0), 'DRC', reachesRoof,
          profile.drcLipIn, j === 1, id + '-D' + (j + 1)));
        register.push([id + '-D1 / D2', 'DRC pair at ' + id, 'Stations ' + ft(cursor + station - offset) + ' / ' + ft(cursor + station + offset),
          '2 x ' + profile.drcLipIn + ' in outside lip', 'Follow adjoining upright end cuts; window frame deductions require supplier confirmation.']);
      };
      if (sectionIndex === 0) {
        const id = addUpright(0, 0, topL, 'end receiver', true, profile.receiverLipIn);
        const station = profile.receiverLipIn / 12;
        addUpright(station, 0, sunroomRoofTopFtAt(section, station), 'DRC', true,
          profile.drcLipIn, false, id + '-D1');
        register.push([id + '-D1', 'Receiver DRC', 'Wall station ' + ft(cursor + station), profile.drcLipIn + ' in outside lip', 'Roof-following modeled envelope; supplier end clearance applies.']);
      }
      if (sectionIndex === sections.length - 1) {
        const id = addUpright(section.width, 0, topR, 'end receiver', true, profile.receiverLipIn, true);
        const station = section.width - profile.receiverLipIn / 12;
        addUpright(station, 0, sunroomRoofTopFtAt(section, station), 'DRC', true,
          profile.drcLipIn, true, id + '-D1');
        register.push([id + '-D1', 'Receiver DRC', 'Wall station ' + ft(cursor + station), profile.drcLipIn + ' in outside lip', 'Roof-following modeled envelope; supplier end clearance applies.']);
      }
      if (sectionIndex > 0) {
        const id = addUpright(0, 0, topL, 'shared section H');
        addDrcPair(id, 0, 0, topL, profile.hFaceIn / 24, true);
      }
      sunroomUprightMembers(section).forEach(extent => {
        const x=extent.stationFt,reachesRoof=extent.reachesRoof;
        if (extent.lengthFt < .06) return;
        const id = addUpright(x, extent.bottomFt, extent.topFt, 'H upright', reachesRoof);
        addDrcPair(id, x, extent.bottomFt, extent.topFt,
          settings.roomSystem === '3-thermal' ? .088 : .046, reachesRoof);
      });
      let horizontalNumber = 0;
      const addHorizontal = (start: number, end: number, lowL: number, lowR: number,
        highL: number, highR: number, kind: string) => {
        const id = prefix + '-H' + String(++horizontalNumber).padStart(2, '0'); partIds.push(id);
        outline(s, [local(start, lowL), local(end, lowR), local(end, highR), local(start, highL)], id, 'RIMS');
        register.push([id, kind, 'Station ' + ft(cursor + start) + ' to ' + ft(cursor + end),
          'Top L/R ' + ft(highL) + ' / ' + ft(highR), 'Modeled envelope; length ' + ft(Math.hypot(end - start, highR - highL)) + '. Confirm end deductions.']);
      };
      const kick = sunroomKickHeightFt(section), head = sunroomMainTopFt(section);
      for (const span of sunroomSpansExcludingDoor(section)) {
        addHorizontal(span.start, span.end, 0, 0,
          Math.max(profile.bottomLeftLipIn, profile.bottomRightLipIn) / 12,
          Math.max(profile.bottomLeftLipIn, profile.bottomRightLipIn) / 12, 'Base channel');
        if (kick) addHorizontal(span.start, span.end, kick - profile.hFaceIn / 24,
          kick - profile.hFaceIn / 24, kick + profile.hFaceIn / 24,
          kick + profile.hFaceIn / 24, 'Kick H break');
      }
      addHorizontal(0, section.width, topL - profile.topLipIn / 12,
        topR - profile.topLipIn / 12, topL, topR, 'Sloped top cap');
      if (sunroomHasTransom(section)) addHorizontal(0, section.width,
        head - profile.hFaceIn / 12, head - profile.hFaceIn / 12, head, head, 'Transom H break');
      for (const opening of sunroomWindowOpenings(section)) {
        const id = wallPrefix + '-W' + String(++windowNumber).padStart(2, '0'); partIds.push(id);
        outline(s, [local(opening.start, opening.bottomFt), local(opening.end, opening.bottomFt),
          local(opening.end, opening.topRightFt), local(opening.start, opening.topLeftFt)], id, 'HIDDEN');
        const p = local((opening.start + opening.end) / 2, (opening.bottomFt + Math.min(opening.topLeftFt, opening.topRightFt)) / 2);
        if (opening.zone === 'transom' && (Math.min(opening.topLeftFt, opening.topRightFt) - opening.bottomFt) * f < 28) {
          const label = { x: p.x - 8, y: local((opening.start + opening.end) / 2, head).y + 19 };
          line(s, p, { x: p.x, y: label.y - 7 }, 'DIMENSIONS', .6);
          tag(s, label, id, 'W' + String(windowNumber).padStart(2, '0'));
        } else tag(s, { x: p.x - 8, y: p.y }, id, 'W' + String(windowNumber).padStart(2, '0'));
        register.push([id, opening.zone + ' / ' + opening.style, 'Station ' + ft(cursor + opening.start) + ' to ' + ft(cursor + opening.end),
          'Width ' + ft(opening.end - opening.start) + '; H L/R ' + ft(opening.topLeftFt - opening.bottomFt) + ' / ' + ft(opening.topRightFt - opening.bottomFt),
          'Gross opening; supplier deductions apply.']);
      }
      const door = sunroomDoorRect(section);
      if (door) {
        const id = prefix + '-DOOR'; partIds.push(id);
        outline(s, [local(door.start, 0), local(door.end, 0), local(door.end, ELITE_PRIME_DOOR_HEIGHT_FT), local(door.start, ELITE_PRIME_DOOR_HEIGHT_FT)], id, 'STAIRS');
        tag(s, local(door.start + .15, 3), id, section.doorType === 'slider' ? 'SLIDER' : 'ENTRY');
        dimension(s, local(door.start, 0), local(door.end, 0), 20);
        for (const x of [door.start, door.end]) if (x > .01 && x < section.width - .01) addUpright(x, 0, sunroomRoofTopFtAt(section, x), 'door H jamb');
        register.push([id, section.doorType + ' entry', 'Station ' + ft(cursor + door.start),
          ft(door.end - door.start) + ' W x ' + ft(ELITE_PRIME_DOOR_HEIGHT_FT) + ' H', (section.doorHinge ?? 'left') + ' hinge (outside); selected frame details govern.']);
      }
      const stations = [...new Set([0, section.width, ...sunroomUprightMembers(section).map(u=>u.stationFt), ...(door ? [door.start, door.end] : [])])].sort((a, b) => a - b);
      for (let i = 1; i < stations.length; i++) dimension(s, local(stations[i - 1], 0), local(stations[i], 0), 61);
      cursor += section.width;
    }
    notes(s, 'WALL ELEVATION BASIS', [
      'View follows the wall start-to-end direction shown by its setout coordinates. Wall stations begin at 0 at the first endpoint.',
      'Base track at Z ' + ft(run.bottomY) + '. Top at Z ' + ft(run.topFrom) + ' left / ' + ft(run.topTo) + ' right.',
      'U = receiver / H upright / jamb. W = configured opening. Refer to enclosure register for exact stations and heights.',
      'Published Elite outside profile: ' + profile.depthIn + ' in depth, ' + profile.hFaceIn + ' in H face. DRC members share the adjacent U reference. Internal screw bosses and hole patterns are not dimensioned here.',
      'These are modeled member envelopes. The cap web allowance is illustrative; final extrusion cuts and connection clearances require the supplier detail.',
      'Glazing outlines describe gross configured openings. Factory window/door deductions and installation tolerances remain the supplier schedule.',
    ]);
  });
  // Readable, complete register; each row has bounded cells and continues on
  // another sheet instead of shrinking type or truncating locations.
  let page: ConstructionSheet | undefined, rowY = 0, pageNumber = 0;
  const columnsX = [42, 214, 431, 671, 904], widths = [166, 211, 234, 227, 276];
  for (const row of register) {
    if (!page || rowY > 598) {
      page = newSheet('E' + (301 + pageNumber++), 'ENCLOSURE / CEILING MEMBER AND OPENING REGISTER', 1); rowY = 128;
      ['REFERENCE', 'COMPONENT', 'SETOUT', 'ENVELOPE / HEIGHT', 'INSTALLATION BASIS'].forEach((label, i) => text(page!, columnsX[i] + 4, 108, label, 8.2, 'NOTES', true));
      line(page, { x: 42, y: 116 }, { x: 1180, y: 116 }, 'TITLE');
      text(page, 48, 650, 'WINDOW ENVELOPES ARE GROSS OPENINGS. VERIFY SUPPLIER FRAME DEDUCTIONS BEFORE GLASS / WINDOW FABRICATION.', 7.8, 'NOTES');
    }
    const bottom = Math.max(...row.map((value, i) => wrapped(page!, columnsX[i] + 4, rowY, value, widths[i] - 8, 8, 11.5)));
    rowY = bottom + 3; line(page, { x: 42, y: rowY }, { x: 1180, y: rowY }, 'CENTER'); rowY += 10;
  }
  if (warnings.length) {
    let warningPage = newSheet('E401', 'SAVED ENCLOSURE DIMENSION REVIEW', 1), y = 114, number = 1;
    for (const warning of [...new Set(warnings)]) {
      if (y > 540) { warningPage = newSheet('E' + (401 + number++), 'SAVED ENCLOSURE DIMENSION REVIEW / CONTINUED', 1); y = 114; }
      y = wrapped(warningPage, 48, y, warning, 1120, 9, 13) + 16;
    }
  }
  return { sheets, issues: [...new Set(issues)], warnings: [...new Set(warnings)], partIds: [...new Set(partIds)] };
}
