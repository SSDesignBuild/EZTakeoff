import { DECK_FRAMING_STOCK_FT } from './constructionPreferences';
import { oneSidedPostSetout, reviewPostBearing, type NotchedPostSetout, type BearingRun } from './postBearing';
import { DeckEdgeSegment, DeckPoint, DeckRailCoverage, LockedPostPoint } from './types';
import { ExactSupportPost, parseExactPostLayouts, validateExactPostLayout } from './exactPostLayouts';
import { stockBoardSegments } from './finishStockGeometry';
import { surfaceStrips } from './deckSurfaceLayout';
import { layoutFinishSupportJoists,planDeckFinishSupport,type DeckFinishSupportPlan } from './deckFinishSupport';
import { resolveBoardDimensions,resolveFasciaDimensions } from './deckProductDimensions';
import { resolvePictureFrameMaterials,resolveBreakerBoardMaterials,resolveFasciaMaterial,hasDecorativeDeckFascia } from './deckTrimSelection';
import { planJoistCuts,planRimPlies } from './constructionFraming';
import { planDeckHardware,type DeckHardwarePlan } from './deckHardwareGeometry';
import { planConstructionStair } from './constructionStairs';
import {resolveStairDestinations,type StairDestination} from './stairDestinations';
import {lowerTierEffectiveValues} from './lowerTierSelection';
export { DECK_BOARD_FACE_FT, DECK_GAP_FT } from './deckBoardDimensions';

export interface DeckInputs {
  finishSupportMethod?: string | number | boolean;
  deckShape?: string | number | boolean;
  attachment?: string | number | boolean;
  boardRun?: string | number | boolean;
  deckHeight?: string | number | boolean;
  stairCount?: string | number | boolean;
  stairWidth?: string | number | boolean;
  stairRise?: string | number | boolean;
  stairRailingLeft?: string | number | boolean;
  stairRailingRight?: string | number | boolean;
  perimeterRailingFt?: string | number | boolean;
  railingType?: string | number | boolean;
  deckingType?: string | number | boolean;
  deckingMaterial?: string | number | boolean;
  deckBoardFaceIn?: string | number | boolean;
  deckBoardThicknessIn?: string | number | boolean;
  fasciaMaterial?: string | number | boolean;
  fasciaThicknessIn?: string | number | boolean;
  fasciaFaceIn?: string | number | boolean;
  breakerBoardCount?: string | number | boolean;
  breakerBoardMaterial?: string | number | boolean;
  breakerBoardMaterial2?: string | number | boolean;
  breakerBoardMaterial3?: string | number | boolean;
  pictureFrameCount?: string | number | boolean;
  pictureFrameHouseSide?: string | number | boolean;
  pictureFrameMaterial?: string | number | boolean;
  pictureFrameMaterial2?: string | number | boolean;
  pictureFrameMaterial3?: string | number | boolean;
  borderSameBoard?: string | number | boolean;
  customBeamYs?: string | number | boolean;
  stairEdgeIndex?: string | number | boolean;
  stairOffset?: string | number | boolean;
  manualRailingEdges?: string | number | boolean;
  railCoverage?: string | number | boolean;
  lockedPosts?: string | number | boolean;
  postLayouts?: string | number | boolean;
  joistSizeChoice?: string | number | boolean;
  beamSizeChoice?: string | number | boolean;
  postSizeChoice?: string | number | boolean;
  footingDiameterIn?: string | number | boolean;
  footingDepthIn?: string | number | boolean;
  concreteBag80lbYieldCuFt?: string | number | boolean;
  beamEdits?: string | number | boolean;
  beamCantilever?: string | number | boolean;
  multiTierEnabled?: string | number | boolean;
  lowerDeckHeight?: string | number | boolean;
  lowerDeckWidth?: string | number | boolean;
  lowerDeckProjection?: string | number | boolean;
  lowerDeckShape?: string | number | boolean;
  additionalStairs?: string | number | boolean;
  deckingSurface?: string | number | boolean;
  fasciaHouseSide?: string | number | boolean;

  lowerManualRailingEdges?: string | number | boolean;
  lowerRailCoverage?: string | number | boolean;
  lowerCustomBeamYs?: string | number | boolean;
  lowerStairEdgeIndex?: string | number | boolean;
  lowerStairOffset?: string | number | boolean;
  lowerAdditionalStairs?: string | number | boolean;
  lowerLockedPosts?: string | number | boolean;
  lowerPostLayouts?: string | number | boolean;
  lowerBeamEdits?: string | number | boolean;
  lowerUseCustomSettings?: string | number | boolean;
  lowerDeckingType?: string | number | boolean;
  lowerDeckingMaterial?: string | number | boolean;
  lowerPictureFrameCount?: string | number | boolean;
  lowerPictureFrameHouseSide?: string | number | boolean;
  lowerRailingType?: string | number | boolean;
  lowerRailingVisualId?: string | number | boolean;
  lowerRailingColor?: string | number | boolean;
  lowerRailingInfill?: string | number | boolean;
  lowerStairRailingLeft?: string | number | boolean;
  lowerStairRailingRight?: string | number | boolean;
  houseEdgeIndices?: string | number | boolean;
  lowerHouseEdgeIndices?: string | number | boolean;
  siteConcreteAreas?: string | number | boolean;
  stairLandingSurface?: string | number | boolean;
}


export interface BeamEdit { beamIndex: number; startTrim: number; endTrim: number; }

export interface BeamLine {
  y: number;
  offsetFromHouse: number;
  segments: { startX: number; endX: number; length: number }[];
  postXs: number[];
  lockedPostXs: number[];
  postMode: 'automatic' | 'manual';
  postSpecs: ExactSupportPost[];
  startTrim: number;
  endTrim: number;
}

export interface AngledBeamLine {
  edgeIndex: number;
  start: DeckPoint;
  end: DeckPoint;
  length: number;
  postPoints: DeckPoint[];
}

export interface BoardGroup { length: number; count: number; }

export interface StairPlacement {
  /** Stored flight identity: 0 is main; additional flights retain their input index. */
  sourceIndex?: number;
  edgeIndex: number | null;
  offset: number;
  width: number;
  landingProjection: number;
  start: DeckPoint | null;
  end: DeckPoint | null;
  /** Per-flight guard overrides, shared by actual takeoff and 3D. */
  left?: boolean;
  right?: boolean;
  destination?:StairDestination;
}

export interface DeckModel {
  /** Derived consultation geometry only; never parsed from saved input. */
  coverGuardColumns?: {id:string;x:number;y:number;widthFt:number}[];
  points: DeckPoint[];
  area: number;
  perimeter: number;
  width: number;
  depth: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  attachment: 'siding' | 'brick' | 'freestanding';
  isFreestanding: boolean;
  boardRun: 'width' | 'projection';
  joistDirection: 'vertical' | 'horizontal';
  deckingDirection: 'vertical' | 'horizontal';
  deckingSurface:'deck-boards'|'subfloor';
  deckBoardFaceFt:number;
  deckBoardThicknessFt:number;
  pictureFrameFaceFts:number[];
  pictureFrameThicknessFts:number[];
  breakerFaceFts:number[];
  breakerThicknessFts:number[];
  fasciaThicknessFt:number;
  fasciaFaceFt:number;
  boardGroups: BoardGroup[];
  borderGroups: BoardGroup[];
  exposedPerimeter: number;
  houseContactLength: number;
  joistSpacingFt: number;
  joistCount: number;
  joistPositions: number[];
  supportSpans: number[];
  joistSize: '2x8' | '2x10' | '2x12';
  automaticJoistSize: '2x8' | '2x10' | '2x12';
  joistStockLength: number;
  joistLengthGroups: BoardGroup[];
  beamLines: BeamLine[];
  angledBeamLines: AngledBeamLine[];
  beamMemberSize: '2x10' | '2x12' | 'PSL';
  automaticBeamSize: '2x10' | '2x12' | 'PSL';
  beamBoardGroups: BoardGroup[];
  beamSegmentsCount: number;
  postCount: number;
  postSize: '6x6' | '8x8';
  footingDiameterIn: number;
  footingDepthIn: number;
  footingTubeStockIn: number;
  footingTubeCount: number;
  footingBagsPerPost: number;
  footingVolumeCuFt: number;
  concreteBag80lbYieldCuFt: number;
  postLocations: ({ id: string; reference: string; beamIndex: number | null; locked: boolean } & NotchedPostSetout)[];
  postLayoutIssues: string[];
  postEngineeringNotes: string[];
  lockedPosts: LockedPostPoint[];
  beamEdits: BeamEdit[];
  postLength: number;
  doubleBandLf: number;
  doubleBandGroups: BoardGroup[];
  blockingRows: number;
  blockingCount: number;
  blockingLf: number;
  blockingBoardCount: number;
  finishSupport: DeckFinishSupportPlan;
  pictureFrameCount: number;
  pictureFrameHouseSide: boolean;
  pictureFrameSegments: DeckEdgeSegment[];
  breakerBoardCount: number;
  breakerBoardPositions: number[];
  requiredFieldBoardBreaks: number[];
  joistTapeLf: number;
  joistHangers: number;
  angledJoistHangers: number;
  rafterTies: number;
  structuralScrewAllowance: number;
  lateralLoadBrackets: number;
  sdsCorners: number;
  deckFastenerCount: number;
  fieldBoardFastenerCount:number;
  trimBoardFastenerCount:number;
  frameAssemblyFastenerAllowance:number;
  hardware:DeckHardwarePlan;
  deckFastenerBoxes: number;
  fastenerType: 'top screws' | 'hidden camo screws';
  concreteBags: number;
  postBases: number;
  concreteAnchors: number;
  fasciaHouseSide: boolean;
  fasciaSegments: DeckEdgeSegment[];
  fasciaLf: number;
  fasciaPieces: number;
  stairCount: number;
  stairRiseFt: number;
  stairRisers: number;
  stairTreadsPerRun: number;
  stairRunFt: number;
  stairTreadGroups: BoardGroup[];
  stairStringers: number;
  stairStringerBoardCount: number;
  stairStringerLength: number;
  stairStringerCutLength: number;
  stairRailingLeft: boolean;
  stairRailingRight: boolean;
  stairRailSideCount: number;
  railingRun: number;
  railingSections6: number;
  railingSections8: number;
  railingPosts: number;
  railCoverage: DeckRailCoverage[];
  edgeSegments: DeckEdgeSegment[];
  exposedSegments: DeckEdgeSegment[];
  manualRailingEdges: number[];
  houseEdgeIndices: number[];
  stairPlacement: StairPlacement;
  stairPlacements: StairPlacement[];
  stairDestinationIssues:string[];
  stairDestinationWarnings:string[];
}

const DEFAULT_SHAPE: DeckPoint[] = [
  { x: 0, y: 0 },
  { x: 16, y: 0 },
  { x: 16, y: 12 },
  { x: 0, y: 12 },
];
const STOCK_LENGTHS:number[] = [...DECK_FRAMING_STOCK_FT];
const BOARD_STOCK_LENGTHS = [8, 12, 16, 20];
const JOIST_SPACING = 1;
const BEAM_TARGET_SPACING = 10;
const POST_MAX_SPACING = 7.5;
const JOIST_SPAN_LIMITS = { '2x8': 12, '2x10': 14, '2x12': 16 } as const;
const BEAM_SPAN_LIMITS = { '2x10': 7, '2x12': 9, PSL: 13 } as const;

const round2 = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const chooseStockLength = (required: number, stock = STOCK_LENGTHS) => stock.find((item) => item >= required - 1e-6) ?? stock[stock.length - 1];

function maxPostSpacingForDouble2x10(joistSpanFt: number) {
  // IRC R507.5-style max beam spans for a double 2x10 Southern Pine beam.
  const table = [
    { span: 6, max: 10 + 4 / 12 },
    { span: 8, max: 9 },
    { span: 10, max: 8 },
    { span: 12, max: 7 + 4 / 12 },
    { span: 14, max: 6 + 9 / 12 },
  ];
  if (joistSpanFt <= table[0].span) return table[0].max;
  for (let i = 1; i < table.length; i += 1) {
    if (joistSpanFt <= table[i].span) {
      const prev = table[i - 1];
      const next = table[i];
      const t = (joistSpanFt - prev.span) / (next.span - prev.span);
      return prev.max + (next.max - prev.max) * t;
    }
  }
  return table[table.length - 1].max;
}

function generateJoistPositions(min: number, max: number, spacing = JOIST_SPACING) {
  const span = max - min;
  if (span <= spacing) return [round2(min + span / 2)];
  const positions: number[] = [];
  for (let value = min + spacing; value < max - 1e-6; value += spacing) positions.push(round2(value));
  if (!positions.length) return [round2(min + span / 2)];
  const last = positions[positions.length - 1];
  const lastGap = max - last;
  // First joist starts 12 in from the band. Add one extra only if the
  // remaining gap to the far band would exceed 12 in, splitting that gap.
  if (lastGap > spacing + 1e-6) positions.push(round2(last + lastGap / 2));
  return Array.from(new Set(positions)).sort((a, b) => a - b);
}

function parseNumberArray(raw: string | number | boolean | undefined) {
  if (typeof raw !== 'string' || !raw.trim()) return [] as number[];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((item) => round2(Number(item))).filter((item) => Number.isFinite(item)) : [];
  } catch { return []; }
}

function parseLockedPosts(raw: string | number | boolean | undefined) {
  if (typeof raw !== 'string' || !raw.trim()) return [] as LockedPostPoint[];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({ beamIndex: Math.max(0, Math.round(Number(item.beamIndex ?? 0))), x: round2(Number(item.x ?? 0)) }))
      .filter((item) => Number.isFinite(item.x));
  } catch { return []; }
}

function parseBeamEdits(raw: string | number | boolean | undefined) {
  if (typeof raw !== 'string' || !raw.trim()) return [] as BeamEdit[];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({ beamIndex: Math.max(0, Math.round(Number(item.beamIndex ?? 0))), startTrim: Math.max(0, round2(Number(item.startTrim ?? 0))), endTrim: Math.max(0, round2(Number(item.endTrim ?? 0))) }));
  } catch { return []; }
}

function parseIndexArray(raw: string | number | boolean | undefined) {
  return Array.from(new Set(parseNumberArray(raw).map((item) => Math.round(item)).filter((item) => item >= 0)));
}

function parseAdditionalStairs(raw: string | number | boolean | undefined) {
  if (typeof raw !== 'string' || !raw.trim()) return [] as { edgeIndex: number; offset: number; width: number; left?:boolean; right?:boolean }[];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      edgeIndex: Math.max(0, Math.round(Number(item.edgeIndex ?? 0))),
      offset: Math.max(0, round2(Number(item.offset ?? 0))),
      width: Math.max(0.1, round2(Number(item.width ?? 4))),
      // Preserve explicit per-stair choices; undefined inherits global
      // main-stair setting for old projects.
      left: typeof item.left==='boolean'?item.left:undefined,
      right:typeof item.right==='boolean'?item.right:undefined,
    })).filter((item) => Number.isFinite(item.edgeIndex) && Number.isFinite(item.offset) && Number.isFinite(item.width));
  } catch { return []; }
}
function parseRailCoverage(raw: string | number | boolean | undefined, segments: DeckEdgeSegment[]) {
  if (typeof raw !== 'string' || !raw.trim()) return [] as DeckRailCoverage[];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [] as DeckRailCoverage[];
    return parsed.map((item) => ({
      edgeIndex: Math.max(0, Math.round(Number(item.edgeIndex ?? 0))),
      start: round2(Math.max(0, Number(item.start ?? 0))),
      end: round2(Math.max(0, Number(item.end ?? 0))),
      kind: String(item.kind ?? 'level') === 'angled' ? 'angled' : 'level',
    })).filter((item) => segments[item.edgeIndex] && item.end > item.start + 0.01 && item.start < segments[item.edgeIndex].length + 0.01)
      .map((item) => ({ ...item, end: Math.min(item.end, segments[item.edgeIndex].length), kind: item.kind as 'level' | 'angled' }))
      .sort((a, b) => a.edgeIndex - b.edgeIndex || a.start - b.start) as DeckRailCoverage[];
  } catch {
    return [] as DeckRailCoverage[];
  }
}

function buildDefaultRailCoverage(segments: DeckEdgeSegment[], indices: number[]) {
  return indices.map((edgeIndex) => ({ edgeIndex, start: 0, end: round2(segments[edgeIndex].length), kind: 'level' as const }));
}

function deriveTopRailSegments(coverage: DeckRailCoverage[], stairPlacement: StairPlacement): DeckRailCoverage[] {
  const top: DeckRailCoverage[] = [];
  coverage.forEach((item) => {
    if (stairPlacement.edgeIndex === null || item.edgeIndex !== stairPlacement.edgeIndex || !stairPlacement.start || !stairPlacement.end) {
      top.push(item);
      return;
    }
    const stairStart = stairPlacement.offset;
    const stairEnd = stairPlacement.offset + stairPlacement.width;
    if (item.start < stairStart - 0.01) top.push({ ...item, end: Math.min(item.end, stairStart), kind: item.kind as 'level' | 'angled' });
    if (item.end > stairEnd + 0.01) top.push({ ...item, start: Math.max(item.start, stairEnd), kind: item.kind as 'level' | 'angled' });
  });
  return top.filter((item) => item.end - item.start > 0.05);
}

export function parseDeckShape(raw: string | number | boolean | undefined): DeckPoint[] {
  if (typeof raw !== 'string') return DEFAULT_SHAPE;
  try {
    const parsed = JSON.parse(raw) as DeckPoint[];
    if (Array.isArray(parsed) && parsed.length >= 3) {
      return parsed.map((point) => ({ x: Number(point.x), y: Number(point.y) }));
    }
  } catch {}
  return DEFAULT_SHAPE;
}

function polygonArea(points: DeckPoint[]) {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

function polygonPerimeter(points: DeckPoint[]) {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += Math.hypot(next.x - current.x, next.y - current.y);
  }
  return sum;
}

function getBounds(points: DeckPoint[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function edgeSegments(points: DeckPoint[]): DeckEdgeSegment[] {
  return points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const orientation = Math.abs(point.y - next.y) < 1e-6 ? 'horizontal' : Math.abs(point.x - next.x) < 1e-6 ? 'vertical' : 'angled';
    return { start: point, end: next, length: Math.hypot(next.x - point.x, next.y - point.y), orientation, index };
  });
}

export function scanlineIntersections(points: DeckPoint[], axis: 'horizontal' | 'vertical', position: number) {
  const intersections: number[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    if (axis === 'horizontal') {
      const y1 = current.y; const y2 = next.y; const minY = Math.min(y1, y2); const maxY = Math.max(y1, y2);
      if (position < minY || position >= maxY || Math.abs(y1 - y2) < 1e-9) continue;
      const t = (position - y1) / (y2 - y1);
      intersections.push(current.x + t * (next.x - current.x));
    } else {
      const x1 = current.x; const x2 = next.x; const minX = Math.min(x1, x2); const maxX = Math.max(x1, x2);
      if (position < minX || position >= maxX || Math.abs(x1 - x2) < 1e-9) continue;
      const t = (position - x1) / (x2 - x1);
      intersections.push(current.y + t * (next.y - current.y));
    }
  }
  intersections.sort((a, b) => a - b);
  const pairs: { start: number; end: number; length: number }[] = [];
  for (let index = 0; index < intersections.length; index += 2) {
    const start = intersections[index]; const end = intersections[index + 1];
    if (end !== undefined && end > start) pairs.push({ start: round2(start), end: round2(end), length: round2(end - start) });
  }
  return pairs;
}

function accumulateGroups(lengths: number[], stock = BOARD_STOCK_LENGTHS) {
  const grouped = new Map<number, number>();
  lengths.forEach((length) => {
    const chosen = chooseStockLength(length, stock);
    grouped.set(chosen, (grouped.get(chosen) ?? 0) + 1);
  });
  return Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]).map(([length, count]) => ({ length, count }));
}

function mergeGroups(...groups: BoardGroup[][]) {
  const map = new Map<number, number>();
  groups.flat().forEach((group) => map.set(group.length, (map.get(group.length) ?? 0) + group.count));
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0]).map(([length, count]) => ({ length, count }));
}

function groupRepeatedCutsIntoStock(pieceCount: number, cutLength: number, stock = BOARD_STOCK_LENGTHS): BoardGroup[] {
  if (pieceCount <= 0 || cutLength <= 0) return [];
  const chosen = chooseStockLength(cutLength, stock);
  const piecesPerStock = Math.max(1, Math.floor((chosen + 1e-6) / cutLength));
  return [{ length: chosen, count: Math.ceil(pieceCount / piecesPerStock) }];
}


export function boardStockSegments(totalLength:number,availableBreaks:number[]=[]):number[]{
  // The same stock-aware joints must drive takeoff and 3D. Even an exact 20ft
  // cut exceeds a 20ft purchased board once trim/kerf are reserved.
  return stockBoardSegments(totalLength,availableBreaks);
}

function uniqueSorted(values: number[]) {
  return Array.from(new Set(values.map((value) => round2(value)))).sort((a, b) => a - b);
}

function segmentPointAtOffset(segment: DeckEdgeSegment, offset: number) {
  const ratio = segment.length <= 0 ? 0 : clamp(offset / segment.length, 0, 1);
  return { x: round2(segment.start.x + (segment.end.x - segment.start.x) * ratio), y: round2(segment.start.y + (segment.end.y - segment.start.y) * ratio) };
}


function pointInDeck(points:DeckPoint[],point:DeckPoint){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>point.y)!==(b.y>point.y)&&
      point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}

function insetAngledBeamForSegment(segment: DeckEdgeSegment, points: DeckPoint[], maxSpacing: number, postWidthFt: number, cantileverFt: number): AngledBeamLine | null {
  if (segment.orientation !== 'angled' || segment.length < 1) return null;
  const dx = segment.end.x - segment.start.x;
  const dy = segment.end.y - segment.start.y;
  // A one-inch unsnapped endpoint is still supported by the existing 3-inch
  // double rim pack. It must not create a separate near-axis beam and posts.
  // Keep the exact drawn edge for decking, rails, area and rim quantities.
  if(Math.min(Math.abs(dx),Math.abs(dy))<=3/12+1e-6)return null;
  const len = Math.hypot(dx, dy) || 1;
  const winding=points.reduce((sum,p,i)=>{
    const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;
  },0)>=0?1:-1;
  // Centroid directions can point OUTSIDE a concave deck. Winding gives the
  // actual interior half-plane of this perimeter edge for either draw order.
  const inward={x:-dy/len*winding,y:dx/len*winding};
  const inset = 0.45;
  const trim = Math.min(0.25, Math.max(0.05, segment.length * 0.05));
  const ux = dx / len;
  const uy = dy / len;
  const first = { x: segment.start.x + ux * trim + inward.x * inset, y: segment.start.y + uy * trim + inward.y * inset };
  const last = { x: segment.end.x - ux * trim + inward.x * inset, y: segment.end.y - uy * trim + inward.y * inset };
  const vx=last.x-first.x,vy=last.y-first.y;
  const crossings=[0,1];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const ex=b.x-a.x,ey=b.y-a.y,den=vx*ey-vy*ex;
    if(Math.abs(den)<1e-9)continue;
    const ax=a.x-first.x,ay=a.y-first.y;
    const t=(ax*ey-ay*ex)/den,u=(ax*vy-ay*vx)/den;
    if(t>0&&t<1&&u>=0&&u<=1)crossings.push(t);
  }
  crossings.sort((a,b)=>a-b);
  const at=(t:number)=>({x:first.x+vx*t,y:first.y+vy*t});
  const intervals=crossings.slice(1).map((end,i)=>({start:crossings[i],end}))
    .filter(interval=>pointInDeck(points,at((interval.start+interval.end)/2)))
    .sort((a,b)=>(b.end-b.start)-(a.end-a.start));
  if(!intervals.length)return null;
  const chosen=intervals[0];
  const start=at(chosen.start),end=at(chosen.end);
  const run = Math.hypot(end.x - start.x, end.y - start.y);
  if (run < 0.5) return null;
  // A post centered at a beam end loses half its seat. Use the existing
  // automatic end-inset convention, with enough clearance for the whole
  // dressed post. Keep the exact projected station, never rounded X/Y.
  // A run too short to seat its posts is explicitly blocked by bearing QA.
  const postInset = Math.min(Math.max(cantileverFt, postWidthFt / 2), run / 4);
  const usable = Math.max(0,run - 2 * postInset);
  const postCount = Math.max(2, Math.ceil(round2(run) / Math.max(3,maxSpacing)) + 1);
  const postPoints = Array.from({ length: postCount }, (_, index) => {
    const ratio = (postInset + usable * index / (postCount - 1)) / run;
    return { x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio };
  });
  return { edgeIndex: segment.index, start, end, length: run, postPoints };
}

// Small value-keyed cache: all callers consume the shared model as read-only.
// A changed input (including any saved geometry) produces a new calculation.
const deckModelCache=new Map<string,DeckModel>();
export function buildDeckModel(inputs:DeckInputs,tier:'main'|'lower'='main'):DeckModel{
 const key=JSON.stringify([tier,Object.entries(inputs).sort(([a],[b])=>a.localeCompare(b))]);
 const hit=deckModelCache.get(key);
 if(hit){deckModelCache.delete(key);deckModelCache.set(key,hit);return hit;}
 const result=computeDeckModel(inputs,tier);deckModelCache.set(key,result);
 while(deckModelCache.size>3)deckModelCache.delete(deckModelCache.keys().next().value!);
 return result;
}
function computeDeckModel(inputs:DeckInputs,tier:'main'|'lower'):DeckModel {
  const points = parseDeckShape(inputs.deckShape);
  const { minX, minY, maxX, maxY } = getBounds(points);
  const width = round2(maxX - minX);
  const depth = round2(maxY - minY);
  const attachment = String(inputs.attachment ?? 'siding') as DeckModel['attachment'];
  const isFreestanding = attachment === 'freestanding';
  // Siding/wall attachments act as the rear support ledger and do not need a
  // post/beam line at the house. Brick/masonry is different: it may be
  // anchored for lateral restraint, but it must not be treated as the main
  // gravity support. Brick therefore keeps the house edge as a non-railing
  // attachment side while also forcing a rear support beam/post line.
  const needsHouseSupportBeam = attachment === 'brick' || isFreestanding;
  const boardRun = String(inputs.boardRun ?? 'width') === 'projection' ? 'projection' : 'width';
  const joistDirection:DeckModel['joistDirection'] = boardRun === 'width' ? 'vertical' : 'horizontal';
  const deckingDirection = boardRun === 'width' ? 'horizontal' : 'vertical';
  const segments = edgeSegments(points);
  const explicitHouseEdges = parseIndexArray(inputs.houseEdgeIndices).filter((index) => index < segments.length);
  const houseSegments = !isFreestanding
    ? (explicitHouseEdges.length
      ? segments.filter((segment) => explicitHouseEdges.includes(segment.index))
      : segments.filter((segment) => segment.orientation === 'horizontal' && Math.abs(segment.start.y - minY) < 1e-6 && Math.abs(segment.end.y - minY) < 1e-6))
    : [];
  const houseEdgeIndices = houseSegments.map((segment) => segment.index);
  const houseContactLength = round2(houseSegments.reduce((sum, segment) => sum + segment.length, 0));

  const manualRailingEdges = parseIndexArray(inputs.manualRailingEdges).filter((index) => index < segments.length);
  const defaultExposedSegments = isFreestanding ? segments : segments.filter((segment) => !houseEdgeIndices.includes(segment.index));
  const railCoverage = (() => {
    // If the designer has written railCoverage/manualRailingEdges, trust it exactly.
    // This allows installers to remove every rail side without the model re-adding
    // all exposed sides as the old default.
    const hasExplicitCoverage = typeof inputs.railCoverage === 'string';
    const parsed = parseRailCoverage(inputs.railCoverage, segments);
    if (parsed.length) return parsed;
    if (manualRailingEdges.length) return buildDefaultRailCoverage(segments, manualRailingEdges);
    if (hasExplicitCoverage) return [];
    return [];
  })();
  const exposedSegments = segments.filter((segment) => defaultExposedSegments.some((item) => item.index === segment.index));
  const exposedPerimeter = round2(exposedSegments.reduce((sum, segment) => sum + segment.length, 0));
  // Finish coverage is independent of house attachment/support semantics.
  const fasciaHouseSide = inputs.fasciaHouseSide === true || String(inputs.fasciaHouseSide ?? 'false') === 'true';
  const fasciaSegments = fasciaHouseSide ? segments : exposedSegments;
  const fasciaPerimeter = fasciaSegments.reduce((sum, segment) => sum + segment.length, 0);

  const deckingSurface=String(inputs.deckingSurface??'deck-boards')==='subfloor'?'subfloor':'deck-boards';
  const pictureFrameCount = deckingSurface==='subfloor'?0:Math.max(0, Math.round(Number(inputs.pictureFrameCount ?? 1)));
  const pictureFrameHouseSide = inputs.pictureFrameHouseSide === true || String(inputs.pictureFrameHouseSide ?? 'false') === 'true';
  // One source of truth for drawing, labels, fasteners and framing blocking.
  const pictureFrameSegments = pictureFrameHouseSide ? segments : exposedSegments;
  const breakerBoardCount = deckingSurface==='subfloor'?0:Math.max(0, Math.round(Number(inputs.breakerBoardCount ?? 0)));
  const fieldRunLength = boardRun === 'width' ? width : depth;
  const requiredFieldBoardBreaks = fieldRunLength > 20.01 && breakerBoardCount === 0 ? [fieldRunLength / 2] : [];
  // A single/double/triple breaker board is one split location with 1, 2, or 3 adjacent deck boards.
  // Do not create multiple split locations when the user chooses double or triple.
  const breakerBoardPositions = breakerBoardCount > 0 ? [round2((boardRun === 'width' ? minX : minY) + fieldRunLength / 2)] : [];
  const fieldDimensions=resolveBoardDimensions(inputs.deckingMaterial,{faceIn:Number(inputs.deckBoardFaceIn),thicknessIn:Number(inputs.deckBoardThicknessIn)});
  const deckBoardFaceFt=fieldDimensions.faceIn/12,deckBoardThicknessFt=deckingSurface==='subfloor'?.75/12:fieldDimensions.thicknessIn/12;
  const trimDimensions=(names:string[])=>names.map(material=>resolveBoardDimensions(material,
    material===String(inputs.deckingMaterial??'')?{faceIn:Number(inputs.deckBoardFaceIn),thicknessIn:Number(inputs.deckBoardThicknessIn)}:{}));
  const pictureDimensions=trimDimensions(resolvePictureFrameMaterials(inputs)),breakerDimensions=trimDimensions(resolveBreakerBoardMaterials(inputs));
  const pictureFrameFaceFts=pictureDimensions.map(d=>d.faceIn/12),pictureFrameThicknessFts=pictureDimensions.map(d=>d.thicknessIn/12);
  const breakerFaceFts=breakerDimensions.map(d=>d.faceIn/12),breakerThicknessFts=breakerDimensions.map(d=>d.thicknessIn/12);
  const fasciaDimensions=resolveFasciaDimensions(resolveFasciaMaterial(inputs),{faceIn:Number(inputs.fasciaFaceIn),thicknessIn:Number(inputs.fasciaThicknessIn)});
  const fasciaThicknessFt=hasDecorativeDeckFascia(inputs)?fasciaDimensions.thicknessIn/12:0,fasciaFaceFt=fasciaDimensions.faceIn/12;
  const boardLengths = surfaceStrips({points,boardRun,minX,maxX,minY,maxY,
    pictureFrameSegments,pictureFrameCount,breakerBoardPositions,breakerBoardCount,
    deckBoardFaceFt,pictureFrameFaceFts,breakerFaceFts,fasciaThicknessFt}).map(piece=>piece.lengthFt);
  const boardGroups = accumulateGroups(boardLengths);
  const borderGroups = inputs.borderSameBoard ? accumulateGroups(pictureFrameSegments.map((segment) => segment.length)) : [];

  // The support axis follows the joists. Historical code clamped every manual
  // station to depth even when joists ran horizontally, leaving some beams
  // impossible to move across the width of a custom deck.
  const beamSupportAxisLength = joistDirection === 'vertical' ? depth : width;
  const beamSupportAxisMin = joistDirection === 'vertical' ? minY : minX;
  const beamSupportAxisMax = joistDirection === 'vertical' ? maxY : maxX;
  const rawCustomBeams = uniqueSorted(parseNumberArray(inputs.customBeamYs)
    .filter((value) => Number.isFinite(value))
    .map((value) => clamp(value, 0, beamSupportAxisLength))
    .filter((value) => needsHouseSupportBeam ? value >= 0 && value <= beamSupportAxisLength : value > 0.2 && value < beamSupportAxisLength - 0.2));
  const beamCantilever = Math.max(0, Math.min(2, Number(inputs.beamCantilever ?? 2)));

  // Stepped/notched perimeters often contain one-to-two-foot return edges.
  // They are not independent interior beams. Old logic force-created tiny,
  // uneditable "inset" beams and reinserted them even after manual overrides.
  // Only consider a meaningful inset when auto-spacing; a saved manual beam
  // plan is authoritative and must be neither augmented nor replaced.
  const insetBeamOffsets = rawCustomBeams.length > 0 || joistDirection !== 'vertical' || attachment !== 'brick'
    ? [] : uniqueSorted(segments
      .filter((segment) => segment.orientation === 'horizontal'
        && segment.start.y > minY + 0.2 && segment.start.y < maxY - 0.2
        && segment.length >= Math.max(4, width * 0.3))
      .filter((segment) => {
        const verticalAt = (point: DeckPoint) => segments.some((candidate) =>
          candidate.orientation === 'vertical' && candidate.length >= 2 &&
          (Math.hypot(candidate.start.x - point.x, candidate.start.y - point.y) < 0.01 ||
           Math.hypot(candidate.end.x - point.x, candidate.end.y - point.y) < 0.01));
        return verticalAt(segment.start) && verticalAt(segment.end);
      })
      .map((segment) => round2(segment.start.y - minY)));

  const beamOffsets = rawCustomBeams.length > 0 ? rawCustomBeams : uniqueSorted((() => {
    if (beamSupportAxisLength <= beamCantilever)
      return needsHouseSupportBeam ? [0, beamSupportAxisLength] : [beamSupportAxisLength];
    const positions: number[] = [];
    positions.push(Math.max(0, round2(beamSupportAxisLength - beamCantilever)));
    while (positions[positions.length - 1] > BEAM_TARGET_SPACING + (needsHouseSupportBeam ? 0 : 0.01))
      positions.push(round2(positions[positions.length - 1] - BEAM_TARGET_SPACING));
    if (needsHouseSupportBeam) positions.push(0);
    return [...positions, ...insetBeamOffsets];
  })());

  const supportAnchors = uniqueSorted([beamSupportAxisMin, ...beamOffsets.map((value) => value + beamSupportAxisMin), beamSupportAxisMax]);
  const supportSpans = supportAnchors.slice(1).map((value, index) => round2(value - supportAnchors[index]));
  const maxSpan = Math.max(...supportSpans, 0);
  const automaticJoistSize: DeckModel['joistSize'] = maxSpan <= JOIST_SPAN_LIMITS['2x8'] ? '2x8' : maxSpan <= JOIST_SPAN_LIMITS['2x10'] ? '2x10' : '2x12';
  const requestedJoistSize = String(inputs.joistSizeChoice ?? 'auto');
  const joistSize: DeckModel['joistSize'] = requestedJoistSize === '2x8' || requestedJoistSize === '2x10' || requestedJoistSize === '2x12'
    ? requestedJoistSize : automaticJoistSize;

  const baseJoistAxisPositions = generateJoistPositions(joistDirection === 'vertical' ? minX : minY, joistDirection === 'vertical' ? maxX : maxY);
  const finishSupportInputs={points,edgeSegments:segments,joistDirection,pictureFrameSegments,
    pictureFrameCount,breakerBoardCount,breakerBoardPositions,pictureFrameFaceFts,breakerFaceFts,
    fasciaThicknessFt,joistSize,houseEdgeIndices,pictureFrameHouseSide};
  const joistAxisPositions=layoutFinishSupportJoists(finishSupportInputs,baseJoistAxisPositions,JOIST_SPACING);
  const rimCuts=planRimPlies(points,segments);
  const joistCuts=planJoistCuts(points,segments,joistDirection,joistAxisPositions,rimCuts);
  const joistLengthsRaw=joistCuts.map(cut=>cut.lengthFt);
  const joistCount = joistLengthsRaw.length;
  const joistLengthGroups = accumulateGroups(joistLengthsRaw);
  const joistStockLength = chooseStockLength(Math.min(Math.max(...joistLengthsRaw, maxSpan), JOIST_SPAN_LIMITS[joistSize]));
  const lockedPosts = parseLockedPosts(inputs.lockedPosts);
  const beamEdits = parseBeamEdits(inputs.beamEdits);
  const parsedPostLayouts = parseExactPostLayouts(inputs.postLayouts);
  const postLayoutIssues = [...parsedPostLayouts.issues];
  const postEngineeringNotes: string[] = [];
  const joistSizes = ['2x8', '2x10', '2x12'];
  if (joistSizes.indexOf(joistSize) < joistSizes.indexOf(automaticJoistSize))
    postEngineeringNotes.push('Selected ' + joistSize + ' joists are smaller than the preliminary span-based ' + automaticJoistSize + ' guide. Obtain structural approval.');

  const beamLines: BeamLine[] = beamOffsets.map((offsetY, beamIndex) => {
    const y = round2(offsetY + beamSupportAxisMin);
    const beamEdit = beamEdits.find((item) => item.beamIndex === beamIndex) ?? { beamIndex, startTrim: 0, endTrim: 0 };
    // Each placed beam is clipped against the FULL deck outline, not a single
    // short notch edge. Sample inside the polygon even at the first/last
    // permissible beam stations.
    const sample = clamp(y, beamSupportAxisMin + 0.0001, beamSupportAxisMax - 0.0001);
    const sourcePairs = (joistDirection === 'vertical'
      ? scanlineIntersections(points, 'horizontal', sample)
      : scanlineIntersections(points, 'vertical', sample))
      .map((pair) => ({ start: pair.start, end: pair.end }));
    const segmentsAtBeam = sourcePairs.map((pair, index, list) => {
      const startX = round2(pair.start + (index === 0 ? beamEdit.startTrim : 0));
      const endX = round2(pair.end - (index === list.length - 1 ? beamEdit.endTrim : 0));
      return { startX, endX, length: round2(endX - startX) };
    }).filter((segment) => segment.length > 0.25);
    const postXs: number[] = [];
    segmentsAtBeam.forEach((segment) => {
      const endInset = Math.min(beamCantilever, segment.length / 4);
      const usableLength = Math.max(0, segment.length - (endInset * 2));
      const postStart = segment.startX + endInset;
      const postEnd = segment.endX - endInset;
      const maxAllowedSpacing = Math.min(maxPostSpacingForDouble2x10(maxSpan), Math.max(POST_MAX_SPACING, maxPostSpacingForDouble2x10(maxSpan)));
      const targetSpacing = maxAllowedSpacing;
      const preferredCount = Math.max(2, Math.ceil(Math.max(usableLength, 0.01) / targetSpacing) + 1);
      const spacing = Math.max(usableLength, 0.01) / Math.max(1, preferredCount - 1);
      const adjustedCount = spacing > maxAllowedSpacing + 1e-6 ? preferredCount + 1 : preferredCount;
      for (let index = 0; index < adjustedCount; index += 1) {
        const x = round2(postStart + (Math.max(postEnd - postStart, 0) * index) / Math.max(1, adjustedCount - 1));
        if (!postXs.some((value) => Math.abs(value - x) < 0.1)) postXs.push(x);
      }
      // Do not inject an extra asymmetric center post for brick attachment.
    });
    const lockedForBeam = lockedPosts.filter((item) => item.beamIndex === beamIndex && segmentsAtBeam.some((segment) => item.x >= segment.startX - 0.01 && item.x <= segment.endX + 0.01)).map((item) => item.x);
    const manual = parsedPostLayouts.layouts.find((layout) => layout.beamIndex === beamIndex);
    if (manual) {
      postLayoutIssues.push(...validateExactPostLayout(manual, segmentsAtBeam));
      const postSpecs = [...manual.posts].sort((a, b) => a.x - b.x);
      const referenceLimit = maxPostSpacingForDouble2x10(maxSpan);
      for (const segment of segmentsAtBeam) {
        const stations = postSpecs.map((post) => post.x).filter((x) => x >= segment.startX - 0.005 && x <= segment.endX + 0.005);
        for (let i = 1; i < stations.length; i++) {
          if (stations[i] - stations[i - 1] > referenceLimit + 0.01)
            postEngineeringNotes.push('Beam ' + (beamIndex + 1) + ': manual post spacing ' + round2(stations[i] - stations[i - 1]) + ' ft exceeds preliminary ' + round2(referenceLimit) + ' ft guide; request engineering approval.');
        }
        if (stations.length >= 2 && Math.max(stations[0] - segment.startX, segment.endX - stations[stations.length - 1]) > beamCantilever + 0.01)
          postEngineeringNotes.push('Beam ' + (beamIndex + 1) + ': end cantilever exceeds configured guide; request engineering approval.');
      }
      return { y, offsetFromHouse: round2(offsetY), segments: segmentsAtBeam,
        postXs: postSpecs.map((post) => post.x), lockedPostXs: postSpecs.filter((post) => post.locked).map((post) => post.x),
        postMode: 'manual' as const, postSpecs, startTrim: beamEdit.startTrim, endTrim: beamEdit.endTrim };
    }
    lockedForBeam.forEach((x) => { if (!postXs.some((value) => Math.abs(value - x) < 0.1)) postXs.push(x); });
    postXs.sort((a, b) => a - b);
    const postSpecs = postXs.map((x, i) => ({ id: 'auto-' + beamIndex + '-' + i, x, locked: lockedForBeam.some((lockedX) => Math.abs(lockedX - x) < 0.1) }));
    return { y, offsetFromHouse: round2(offsetY), segments: segmentsAtBeam, postXs,
      lockedPostXs: lockedForBeam.sort((a, b) => a - b), postMode: 'automatic' as const, postSpecs,
      startTrim: beamEdit.startTrim, endTrim: beamEdit.endTrim };
  });

  beamLines.sort((a, b) => a.y - b.y);
  parsedPostLayouts.layouts.forEach((layout) => { if (layout.beamIndex >= beamLines.length) postLayoutIssues.push('Manual post layout refers to removed beam ' + (layout.beamIndex + 1)); });
  // Only measure bays within actual continuous beam runs. A gap in an L-shaped
  // beam must not become a phantom structural span or trigger a false PSL size.
  const maxBeamSpan = Math.max(0, ...beamLines.flatMap((line) => line.segments.flatMap((run) => {
    const stations = line.postXs.filter((x) => x >= run.startX - 0.005 && x <= run.endX + 0.005).sort((a,b)=>a-b);
    return stations.slice(1).map((x,i) => round2(x-stations[i]));
  })));
  const postSize: DeckModel['postSize'] = String(inputs.postSizeChoice ?? '6x6') === '8x8' ? '8x8' : '6x6';
  const postWidthFt=(postSize==='8x8'?7.5:5.5)/12;
  const angledBeamLines = exposedSegments
    .filter((segment) => segment.orientation === 'angled' && !houseEdgeIndices.includes(segment.index))
    .map((segment) => insetAngledBeamForSegment(segment, points, Math.max(4, maxPostSpacingForDouble2x10(maxSpan || segment.length)),postWidthFt,beamCantilever))
    .filter(Boolean) as AngledBeamLine[];
  const postLocations = [
    ...beamLines.flatMap((beam, beamIndex) => beam.postSpecs.map((post, index) => ({
      id: post.id, reference: 'B' + (beamIndex + 1) + '-P' + (index + 1), beamIndex,
      ...oneSidedPostSetout({x:joistDirection === 'vertical' ? post.x : beam.y,y:joistDirection === 'vertical' ? beam.y : post.x},
        joistDirection==='vertical'?{x:1,y:0}:{x:0,y:1},postWidthFt,points), locked: post.locked,
    }))),
    ...angledBeamLines.flatMap((line) => line.postPoints.map((point, index) => ({
      id: 'angled-' + line.edgeIndex + '-' + index, reference: 'A' + (line.edgeIndex + 1) + '-P' + (index + 1),
      beamIndex: null, ...oneSidedPostSetout(point,{x:line.end.x-line.start.x,y:line.end.y-line.start.y},postWidthFt,points), locked: false,
    }))),
  ];
  const postCount = postLocations.length;
  const automaticBeamSize: DeckModel['beamMemberSize'] = maxBeamSpan <= BEAM_SPAN_LIMITS['2x10'] ? '2x10' : maxBeamSpan <= BEAM_SPAN_LIMITS['2x12'] ? '2x12' : 'PSL';
  const requestedBeamSize = String(inputs.beamSizeChoice ?? 'auto');
  const beamMemberSize: DeckModel['beamMemberSize'] = requestedBeamSize === '2x10' || requestedBeamSize === '2x12' || requestedBeamSize === 'PSL'
    ? requestedBeamSize : automaticBeamSize;
  const preliminaryBeamSizes = ['2x10', '2x12', 'PSL'];
  if (preliminaryBeamSizes.indexOf(beamMemberSize) < preliminaryBeamSizes.indexOf(automaticBeamSize))
    postEngineeringNotes.push('Selected ' + beamMemberSize + ' beams are smaller than preliminary ' + automaticBeamSize + ' span guide. Obtain engineering approval.');
  if (beamMemberSize === 'PSL')
    postEngineeringNotes.push('PSL beam depth/grade and cut stock require a supplier-engineered specification; PSL is not a complete order-ready section size.');
  const beamBoardGroupsMerged = mergeGroups(
    ...beamLines.map((line) => mergeGroups(...line.segments.map((segment) => accumulateGroups([segment.length, segment.length])))),
    ...angledBeamLines.map((line) => accumulateGroups([line.length, line.length])),
  );
  const beamSegmentsCount = beamLines.reduce((sum, line) => sum + line.segments.length * 2, 0) + (angledBeamLines.length * 2);

  const bandSegments = accumulateGroups(rimCuts.map(cut=>cut.lengthFt));
  const doubleBandLf = round2(rimCuts.reduce((sum,cut)=>sum+cut.lengthFt,0));
  const blockingRows = Math.max(0, pictureFrameCount) + Math.max(0, breakerBoardCount);
  const finishSupport=planDeckFinishSupport({...finishSupportInputs,joistPositions:joistAxisPositions,
    finishSupportMethod:inputs.finishSupportMethod==='lowered-carriers'?'lowered-carriers':'direct'});
  const blockingLf = round2(finishSupport.totalLinearFt+finishSupport.carriers.reduce((sum,p)=>sum+p.lengthFt,0));
  const blockingCount = finishSupport.pieces.length+finishSupport.carriers.length;
  const blockingBoardCount = [...finishSupport.stock,...finishSupport.carrierStock].reduce((sum,stock)=>sum+stock.quantity,0);
  const joistTapeLf = round2(joistLengthsRaw.reduce((sum, length) => sum + length, 0) + doubleBandLf / 2);
  const joistHangers = joistCount * 2;
  const angledJoistHangers = segments.filter((segment) => segment.orientation === 'angled').reduce((sum, segment) => sum + Math.max(1, Math.ceil(segment.length / JOIST_SPACING)), 0);
  const rafterTies = joistCount * Math.max(1, beamLines.length);
  const postLength = chooseStockLength(Number(inputs.deckHeight ?? 8) + 2, [8, 10, 12, 16]);
  const footingDiameterIn = clamp(Number(inputs.footingDiameterIn ?? 18) || 18, 8, 48);
  const bearingRuns:BearingRun[]=beamLines.flatMap((line,i)=>line.segments.map((segment,j)=>({
    id:`B${i+1}-S${j+1}`,group:`B${i+1}`,
    from:joistDirection==='vertical'?{x:segment.startX,y:line.y}:{x:line.y,y:segment.startX},
    to:joistDirection==='vertical'?{x:segment.endX,y:line.y}:{x:line.y,y:segment.endX},
  })));
  bearingRuns.push(...angledBeamLines.map(line=>({id:`BA${line.edgeIndex+1}`,group:`A${line.edgeIndex+1}`,from:line.start,to:line.end})));
  postLayoutIssues.push(...reviewPostBearing(bearingRuns,postLocations,postWidthFt,footingDiameterIn/12));
  const footingDepthIn = clamp(Number(inputs.footingDepthIn ?? 12) || 12, 12, 96);
  const footingTubeStockIn = footingDepthIn <= 48 ? 48 : 96;
  const footingTubeCount = Math.ceil(postCount / Math.max(1, Math.floor(footingTubeStockIn / footingDepthIn)));
  const concreteBag80lbYieldCuFt=clamp(Number(inputs.concreteBag80lbYieldCuFt??.60)||.60,.1,1);
  const footingVolumeCuFt=Math.PI*Math.pow(footingDiameterIn/24,2)*(footingDepthIn/12);
  const footingBagsPerPost = Math.ceil(footingVolumeCuFt/concreteBag80lbYieldCuFt-1e-9);
  const concreteBags = postCount * footingBagsPerPost;
  const postBases = postCount;
  const concreteAnchors = postCount;
  const stairCountInput = Math.max(0, Number(inputs.stairCount ?? 0));
  const stairWidth = Number(inputs.stairWidth ?? 4);
  const stairRiseFt = Number(inputs.stairRise ?? 0) > 0 ? Number(inputs.stairRise ?? 0) : Number(inputs.deckHeight ?? 0);
  const plannedStairRisers = stairRiseFt > 0 ? Math.ceil((stairRiseFt * 12) / 7.5) : 0;
  const plannedStairTreadsPerRun = plannedStairRisers > 0 ? Math.max(plannedStairRisers - 1, 1) : 0;
  // Keep physical tread geometry exact; display formatting alone rounds.
  const plannedStairRunFt = plannedStairTreadsPerRun * (11 / 12);

  const stairEdgeIndexValue = Number(inputs.stairEdgeIndex ?? -1);
  const stairEdge = stairCountInput > 0 && stairEdgeIndexValue >= 0 && stairEdgeIndexValue < segments.length ? segments[stairEdgeIndexValue] : null;
  const stairOffset = stairEdge ? clamp(Number(inputs.stairOffset ?? 0), 0, Math.max(0, stairEdge.length - stairWidth)) : 0;
  const stairStart = stairEdge ? segmentPointAtOffset(stairEdge, stairOffset) : null;
  const stairEnd = stairEdge ? segmentPointAtOffset(stairEdge, stairOffset + Math.min(stairWidth, stairEdge.length)) : null;
  const mainStairLeft=inputs.stairRailingLeft !== false &&
    String(inputs.stairRailingLeft ?? 'true') !== 'false';
  const mainStairRight=inputs.stairRailingRight !== false &&
    String(inputs.stairRailingRight ?? 'true') !== 'false';
  const stairPlacement: StairPlacement = { sourceIndex:0, edgeIndex: stairEdge ? stairEdge.index : null, offset: stairOffset, width: stairWidth, landingProjection: plannedStairRunFt, start: stairStart, end: stairEnd,
    left:mainStairLeft,right:mainStairRight };
  const extraStairPlacements = parseAdditionalStairs(inputs.additionalStairs).map((item,index) => {
    const edge = segments[item.edgeIndex];
    if (!edge) return null;
    const width = Math.min(item.width, edge.length);
    const offset = clamp(item.offset, 0, Math.max(0, edge.length - width));
    return { sourceIndex:index+1, edgeIndex: edge.index, offset, width, landingProjection: plannedStairRunFt, start: segmentPointAtOffset(edge, offset), end: segmentPointAtOffset(edge, offset + width),
      left:item.left??mainStairLeft,right:item.right??mainStairRight } as StairPlacement;
  }).filter(Boolean) as StairPlacement[];
  const positioned=[stairPlacement,...extraStairPlacements].filter((item)=>item.edgeIndex!==null&&item.start&&item.end) as StairPlacement[];
  const destinations=resolveStairDestinations(points,positioned,inputs,tier,
    tier==='main'&&hasLowerTierDeck(inputs)?parseOptionalDeckShape(inputs.lowerDeckShape):[]);
  const stairPlacements=destinations.placements;
  // A staircase only exists for material takeoff when it has been placed on a valid deck edge.
  // This keeps stale/default stair input values from adding stair and stair-railing materials
  // when no stairs are visible on the plan.
  const stairCount = stairPlacements.length;
  const stairRisers=Math.max(0,...stairPlacements.map(p=>p.destination?.risers??plannedStairRisers));
  const stairTreadsPerRun=Math.max(0,...stairPlacements.map(p=>p.destination?.treads??plannedStairTreadsPerRun));
  const stairRunFt=Math.max(0,...stairPlacements.map(p=>p.destination?.runFt??plannedStairRunFt));
  const isPressureTreatedDecking = String(inputs.deckingType ?? 'composite') === 'pressure-treated';
  const treadBoardPieces=stairPlacements.reduce((sum,p)=>sum+(p.destination?.treads??stairTreadsPerRun)*2,0);
  const riserBoardPieces=isPressureTreatedDecking?stairPlacements.reduce((sum,p)=>sum+(p.destination?.risers??stairRisers)*2,0):0;
  // Stair deck boards are short repeated cuts, so count the purchasable stock
  // boards needed to make those cuts. Example: 4 ft stair treads from 8 ft
  // stock yields two tread boards per stock board. Pressure-treated stairs also
  // use deck boards on risers; composite/PVC stairs do not because risers are
  // covered by fascia.
  const stairTreadGroups = groupRepeatedCutsIntoStock(treadBoardPieces + riserBoardPieces, stairWidth, BOARD_STOCK_LENGTHS);
  // Stringers are laid out at 12 in. on center across each stair run,
  // including both outside stringers. A 4 ft wide stair therefore needs
  // 5 stringers per run, not one stringer per tread/riser. Count stock boards
  // by how many actual stringer cuts fit on the selected 2x12 stock length.
  const stairStringers=stairPlacements.reduce((sum,p)=>sum+Math.max(2,Math.floor(p.width/1)+1),0);
  const stairStringerCutLength = stairStringers > 0 ? Math.max(4, Math.sqrt(stairRiseFt ** 2 + stairRunFt ** 2)) : 0;
  const stairStringerLength = chooseStockLength(stairStringerCutLength, [12, 16, 20]);
  const stairStringerBoardCount = stairStringers > 0 ? Math.ceil(stairStringers / Math.max(1, Math.floor((stairStringerLength + 1e-6) / stairStringerCutLength))) : 0;
  const stairRailingLeft=mainStairLeft;
  const stairRailingRight=mainStairRight;
  // Count EVERY selected side of EVERY positioned flight. Previously the
  // takeoff counted only one flight's global guard choice and threw away
  // left/right settings for additional staircases.
  const stairRailSideCount=stairPlacements.reduce((n,placement)=>
    n+Number(placement.left??mainStairLeft)+
    Number(placement.right??mainStairRight),0);
  const useFascia = String(inputs.deckingType ?? 'composite') !== 'pressure-treated';
  // Fascia covers only the exposed deck edges plus stair-specific cuts:
  // both stair stringer sides and each riser face. For a 12 x 16 attached
  // deck this is left + right + front (40 lf), then 2 stair sides and
  // one fascia board across each riser.
  const stairSideFascia=useFascia?stairPlacements.reduce((sum,p)=>sum+(p.destination?.runFt??stairRunFt)*2,0):0;
  const riserFascia=useFascia?stairPlacements.reduce((sum,p)=>sum+(p.destination?.risers??stairRisers)*p.width,0):0;
  const fasciaLf = useFascia ? round2(fasciaPerimeter + stairSideFascia + riserFascia) : 0;
  const fasciaPieces = useFascia ? Math.ceil(fasciaLf / 12) : 0;

  const topRailSegments = stairPlacements.reduce((coverage, placement) => deriveTopRailSegments(coverage, placement), railCoverage);
  // Preserve exact shared geometry here; format quantities only at display.
  // Rounding each flight used to undercount a 77-inch run across selected sides.
  const topRailRun = topRailSegments.reduce((sum, item) => sum + (item.end - item.start), 0);
  const stairRailRun=stairPlacements.reduce((sum,p)=>sum+(p.destination?.runFt??stairRunFt)*(Number(p.left??mainStairLeft)+Number(p.right??mainStairRight)),0);
  const railingRun = Number(inputs.perimeterRailingFt ?? 0) || (topRailRun + stairRailRun);
  let railingSections6 = 0;
  let railingSections8 = 0;
  topRailSegments.forEach((segment) => {
    const length = segment.end - segment.start;
    let segmentBest = { six: 0, eight: 0, waste: Number.POSITIVE_INFINITY, pieces: Number.POSITIVE_INFINITY };
    for (let six = 0; six < 10; six += 1) {
      for (let eight = 0; eight < 10; eight += 1) {
        const covered = (six * 6) + (eight * 8);
        if (covered + 1e-6 < length) continue;
        const waste = covered - length;
        const pieces = six + eight;
        if (waste < segmentBest.waste - 1e-6 || (Math.abs(waste - segmentBest.waste) < 1e-6 && pieces < segmentBest.pieces) || (Math.abs(waste - segmentBest.waste) < 1e-6 && pieces == segmentBest.pieces && six > segmentBest.six)) {
          segmentBest = { six, eight, waste, pieces };
        }
      }
    }
    railingSections6 += segmentBest.six;
    railingSections8 += segmentBest.eight;
  });
  if (stairCount > 0 && stairRailSideCount > 0) {
    const stairBest = (runFt:number) => {
      let best = { six: 0, eight: 0, waste: Number.POSITIVE_INFINITY, pieces: Number.POSITIVE_INFINITY };
      for (let six = 0; six < 10; six += 1) for (let eight = 0; eight < 10; eight += 1) {
        const covered = (six * 6) + (eight * 8);
        if (covered + 1e-6 < runFt) continue;
        const waste = covered - runFt; const pieces = six + eight;
        if (waste < best.waste - 1e-6 || (Math.abs(waste - best.waste) < 1e-6 && pieces < best.pieces) || (Math.abs(waste - best.waste) < 1e-6 && pieces == best.pieces && six > best.six)) best = { six, eight, waste, pieces };
      }
      return best;
    };
    for(const placement of stairPlacements){
      const sides=Number(placement.left??mainStairLeft)+Number(placement.right??mainStairRight);
      const best=stairBest(placement.destination?.runFt??stairRunFt);
      railingSections6+=best.six*sides;railingSections8+=best.eight*sides;
    }
  }
  const railingType = String(inputs.railingType ?? 'aluminum');
  const railingPosts=railingType==='aluminum'?0:Math.max(0,topRailSegments.reduce((sum,item)=>sum+Math.max(0,Math.ceil((item.end-item.start)/8)-1),0)+topRailSegments.length*2+
    stairPlacements.reduce((sum,p)=>sum+(Number(p.left??mainStairLeft)+Number(p.right??mainStairRight))*(Math.ceil((p.destination?.runFt??stairRunFt)/8)+1),0));
  const structuralScrewAllowance = postCount * 2;
  const lateralLoadBrackets = isFreestanding ? 0 : Math.max(2, Math.ceil(houseContactLength / 2));
  const sdsCorners = Math.max(4, segments.length) * 4;
  const deckFastenerCount = joistLengthsRaw.reduce((sum, length) => sum + Math.ceil(length / JOIST_SPACING) * 2, 0);
  const deckFastenerBoxes = String(inputs.deckingType ?? 'composite') === 'pressure-treated' ? Math.ceil(deckFastenerCount / 365) : Math.ceil(deckFastenerCount / 1750);
  const fastenerType = String(inputs.deckingType ?? 'composite') === 'pressure-treated' ? 'top screws' : 'hidden camo screws';

  const model={ points, area: round2(polygonArea(points)), perimeter: round2(polygonPerimeter(points)), width, depth, minX, minY, maxX, maxY, attachment, isFreestanding, boardRun, joistDirection, deckingDirection, deckingSurface, deckBoardFaceFt, deckBoardThicknessFt, pictureFrameFaceFts, pictureFrameThicknessFts, breakerFaceFts, breakerThicknessFts, fasciaThicknessFt, fasciaFaceFt, boardGroups, borderGroups, exposedPerimeter, houseContactLength, joistSpacingFt: JOIST_SPACING, joistCount, joistPositions: joistAxisPositions, supportSpans, joistSize, automaticJoistSize, joistStockLength, joistLengthGroups, beamLines, angledBeamLines, beamMemberSize, automaticBeamSize, beamBoardGroups: beamBoardGroupsMerged, beamSegmentsCount, postCount, postSize, footingDiameterIn, footingDepthIn, footingTubeStockIn, footingTubeCount, footingBagsPerPost, footingVolumeCuFt, concreteBag80lbYieldCuFt, postLocations, postLayoutIssues, postEngineeringNotes, lockedPosts, beamEdits, postLength, doubleBandLf, doubleBandGroups: bandSegments, blockingRows, blockingCount, blockingLf, blockingBoardCount, finishSupport, pictureFrameCount, pictureFrameHouseSide, pictureFrameSegments, breakerBoardCount, breakerBoardPositions, requiredFieldBoardBreaks, joistTapeLf, joistHangers, angledJoistHangers, rafterTies, structuralScrewAllowance, lateralLoadBrackets, sdsCorners, deckFastenerCount, deckFastenerBoxes, fastenerType, concreteBags, postBases, concreteAnchors, fasciaHouseSide, fasciaSegments, fasciaLf, fasciaPieces, stairCount, stairRiseFt:Math.max(0,...stairPlacements.map(p=>p.destination?.riseFt??stairRiseFt)), stairRisers, stairTreadsPerRun, stairRunFt, stairTreadGroups, stairStringers, stairStringerBoardCount, stairStringerLength, stairStringerCutLength, stairRailingLeft, stairRailingRight, stairRailSideCount, railingRun, railingSections6, railingSections8, railingPosts, edgeSegments: segments, exposedSegments, railCoverage, manualRailingEdges: Array.from(new Set(railCoverage.map((item) => item.edgeIndex))).sort((a,b)=>a-b), houseEdgeIndices, stairPlacement:stairPlacements.find(p=>p.sourceIndex===0)??stairPlacement, stairPlacements, stairDestinationIssues:destinations.issues,stairDestinationWarnings:destinations.warnings } as DeckModel;
  const hardware=planDeckHardware(model,joistCuts,rimCuts);
  model.hardware=hardware;
  model.frameAssemblyFastenerAllowance=deckFastenerCount;
  model.fieldBoardFastenerCount=hardware.fieldFasteners;
  model.trimBoardFastenerCount=hardware.trimFasteners;
  model.deckFastenerCount=hardware.deckFasteners;
  model.deckFastenerBoxes=Math.ceil((String(inputs.deckingType??'composite')==='pressure-treated'?hardware.deckFasteners:hardware.fieldFasteners)/(String(inputs.deckingType??'composite')==='pressure-treated'?365:1750));
  model.joistHangers=hardware.hangers;model.angledJoistHangers=hardware.angledHangers;model.rafterTies=hardware.ties;
  const physicalStairs=model.stairPlacements.flatMap(placement=>{
    const plan=planConstructionStair(model,placement,Number(inputs.deckHeight??8),inputs as Record<string,string|number|boolean>);
    return plan?[plan]:[];
  });
  model.stairStringers=physicalStairs.reduce((sum,flight)=>sum+flight.stringerStations.length,0);
  model.stairTreadGroups=accumulateGroups(physicalStairs.flatMap(flight=>flight.treadBoards.map(()=>flight.widthFt)));
  model.stairStringerCutLength=Math.max(0,...physicalStairs.map(flight=>flight.stringerCutLengthFt));
  model.stairStringerLength=chooseStockLength(model.stairStringerCutLength,[12,16,20]);
  model.stairStringerBoardCount=model.stairStringers>0?Math.ceil(model.stairStringers/Math.max(1,Math.floor((model.stairStringerLength-.375/12)/model.stairStringerCutLength))):0;
  return model;
}


function parseOptionalDeckShape(raw: string | number | boolean | undefined): DeckPoint[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as DeckPoint[];
    if (Array.isArray(parsed) && parsed.length >= 3) {
      return parsed
        .map((point) => ({ x: Number(point.x), y: Number(point.y) }))
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    }
  } catch {}
  return [];
}

export function hasLowerTierDeck(inputs: DeckInputs) {
  const enabled = inputs.multiTierEnabled === true || String(inputs.multiTierEnabled ?? 'false') === 'true';
  if (!enabled) return false;
  const pts = parseOptionalDeckShape(inputs.lowerDeckShape);
  return pts.length >= 3;
}

export function buildLowerTierDeckModel(inputs: DeckInputs): DeckModel | null {
  if (!hasLowerTierDeck(inputs)) return null;
  const custom = inputs.lowerUseCustomSettings === true || String(inputs.lowerUseCustomSettings ?? 'false') === 'true';
  return buildDeckModel({
    ...inputs,
    ...lowerTierEffectiveValues(inputs as unknown as Record<string,string|number|boolean>),
    deckShape: inputs.lowerDeckShape,
    deckHeight: inputs.lowerDeckHeight ?? inputs.deckHeight,
    deckingType: custom ? (inputs.lowerDeckingType || inputs.deckingType) : inputs.deckingType,
    pictureFrameCount: custom ? (inputs.lowerPictureFrameCount ?? inputs.pictureFrameCount) : inputs.pictureFrameCount,
    pictureFrameHouseSide: inputs.lowerPictureFrameHouseSide ?? inputs.pictureFrameHouseSide,
    railingType: custom ? (inputs.lowerRailingType || inputs.railingType) : inputs.railingType,
    stairRailingLeft: inputs.lowerStairRailingLeft ?? inputs.stairRailingLeft,
    stairRailingRight: inputs.lowerStairRailingRight ?? inputs.stairRailingRight,
    manualRailingEdges: inputs.lowerManualRailingEdges || JSON.stringify([]),
    railCoverage: inputs.lowerRailCoverage ?? inputs.railCoverage,
    houseEdgeIndices: inputs.lowerHouseEdgeIndices || inputs.houseEdgeIndices || JSON.stringify([]),
    customBeamYs: inputs.lowerCustomBeamYs || JSON.stringify([]),
    stairEdgeIndex: inputs.lowerStairEdgeIndex ?? -1,
    stairOffset: inputs.lowerStairOffset ?? 0,
    additionalStairs: inputs.lowerAdditionalStairs || JSON.stringify([]),
    lockedPosts: inputs.lowerLockedPosts || JSON.stringify([]),
    postLayouts: inputs.lowerPostLayouts || JSON.stringify([]),
    beamEdits: inputs.lowerBeamEdits || JSON.stringify([]),
  },'lower');
}
