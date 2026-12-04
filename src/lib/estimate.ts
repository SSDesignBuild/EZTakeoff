import {straightHanger,straightHangerNote,LSC_CONNECTOR_MODEL,LSC_INSTALL,
  LSC_SCREW_MODEL,LSC_SCREW_SCHEDULE,LSC_SCREWS_PER_CONNECTOR} from './supplierHardware';
import { deckFastenerSchedule } from './deckFastenerSchedule';
import { VERSALOK_ORDER_NAME, VERSALOK_ORDER_NOTE } from './postBearing';
import {planConstructionFasciaPurchase} from './constructionFasciaPurchase';
import {planBeamPlies,planJoistCuts,planRimPlies} from './constructionFraming';
import {framingDrawingCodes} from './framingDrawingCodes';
import {lowerTierEffectiveValues,lowerTierSelectionIssues} from './lowerTierSelection';
import {DECK_FRAMING_STOCK_FT} from './constructionPreferences';
import { planConstructionStair } from './constructionStairs';
import { planGraspableStairHandrails } from './graspableStairHandrail';
import { planDeckStairSupport } from './deckStairSupport';
import { planPhysicalDeckBoards } from './deckPhysicalFinish';
import { isWoodDeckFinish } from './deckFinishFasteners';
import { FINISH_SUPPORT_SCREW_NAME } from './deckFinishSupportCarriers';
import { planConstructionRailing,constructionStairRailBay,constructionRailPostCount,structuralScrewAllowancePerRailPost } from './constructionRailing';
import { resolvePictureFrameMaterials, resolveBreakerBoardMaterials } from './deckTrimSelection';
import { parseGableSections, parseSections, parseSunroomSections } from './sectioning';
import { isSunroomWindowKind,sunroomDoorWidthFeet,sunroomDoorLeftFeet,
  sunroomSpansExcludingDoor,sunroomUprightMembers,
  sunroomHasTransom,sunroomKickHeightFt,sunroomWindowOpenings,
  sunroomMainTopFt,sunroomRoofTopFtAt,sunroomRoofCapLengthFt,
  SUNROOM_WINDOW_MAX_FT,sunroomTransomPanelAreaFt2,
  type EliteGlazingOpening } from './sunroomSectionGeometry';
import { buildDeckModel, buildLowerTierDeckModel,type DeckModel } from './deckModel';
import { EstimateResult, MaterialItem, SectionConfig } from './types';

import {townCountryCover} from './townCountryCover';
import { deriveDeckingLabelPlan,deckingLabelForLength } from './deckingLabels';
import { buildDeckSkirting, packSkirtCuts, type SkirtCut } from './deckSkirting';
import { buildDeckStairSkirting } from './deckStairSkirting';
import { planDeckGateHardware } from './deckGates';
import { buildTimberTechIRE } from './deckRailing';
import { withMaterialCutPlan, mergeMaterialCutPlans } from './materialCutPlan';
import { materialOrderRowKey } from './materialOrderReview';
import {railPointKey,railingStockLimit,type RailPoint} from './railingLayout';

export type EstimateInputs = Record<string, string | number | boolean>;

const toMaterial = (name: string, category: string, quantity: number, unit: string, stockRecommendation: string, color?: string, notes?: string, layoutLabel?: string): MaterialItem => {
  let normalizedColor = color;
  let normalizedNotes = notes;
  // Older rows sometimes passed notes in the color position. Keep real color/style
  // values in the Color column and move descriptions back into Notes.
  if (normalizedNotes === undefined && typeof normalizedColor === 'string' && /\b(per|run|runs|post|posts|blocking|required|attached|corner|rail|stairs|approx|match|top-level|bottom|end|inline|intermediate|attachment|locations|nail|stringers|total|spindle|baluster|fasten)\b/i.test(normalizedColor)) {
    normalizedNotes = normalizedColor;
    normalizedColor = undefined;
  }
  return {
    name,
    category,
    quantity: Number(quantity.toFixed(2)),
    unit,
    stockRecommendation,
    color: normalizedColor,
    notes: normalizedNotes,
    layoutLabel,
  };
};

const feetAndInches = (feet: number) => {
  const totalInches = Math.round(feet * 12);
  const ft = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return inches ? `${ft}' ${inches}"` : `${ft}'`;
};

const splitDeckStyle = (style: string) => {
  const cleaned = String(style || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'match') return { material: 'Deck board', color: undefined as string | undefined };
  if (cleaned.toLowerCase().includes('pressure treated')) return { material: cleaned, color: 'Pressure treated' };
  const parts = cleaned.split(' - ');
  if (parts.length >= 2) return { material: `${parts.slice(0, -1).join(' - ')} deck board`, color: parts[parts.length - 1] };
  return { material: `${cleaned} deck board`, color: cleaned };
};

const normalizeCutLength = (length: number) => Math.round(length * 12) / 12;

const expandCutsToStockSegments = (lengths: number[], stockLength = 24) => {
  const expanded: number[] = [];
  lengths.forEach((rawLength) => {
    let length = normalizeCutLength(rawLength);
    if (length <= 0) return;
    while (length > stockLength + 1e-6) {
      expanded.push(stockLength);
      length = normalizeCutLength(length - stockLength);
    }
    if (length > 0) expanded.push(length);
  });
  return expanded;
};

const packStockCuts = (lengths: number[], stockLength = 24) => {
  const cuts = expandCutsToStockSegments(lengths, stockLength)
    .map((length) => normalizeCutLength(length))
    .filter((length) => length > 0)
    .sort((a, b) => b - a);

  const bins: { remaining: number; cuts: number[] }[] = [];
  cuts.forEach((cut) => {
    const bin = bins.find((candidate) => candidate.remaining + 1e-6 >= cut);
    if (bin) {
      bin.cuts.push(cut);
      bin.remaining = normalizeCutLength(bin.remaining - cut);
    } else {
      bins.push({ remaining: normalizeCutLength(stockLength - cut), cuts: [cut] });
    }
  });
  return bins;
};


const joistActualHeightInches = (joistSize: string) => {
  if (joistSize === '2x12') return 11.25;
  if (joistSize === '2x10') return 9.25;
  return 7.25;
};

const optimizeRepeatedCuts = (pieceCount: number, cutLengthFt: number, stock = [8, 10, 12, 16]) => {
  const cleanCut = Math.max(0.25, normalizeCutLength(cutLengthFt));
  let best = { stockLength: stock[0], stockCount: Math.max(0, pieceCount), perStock: 1, waste: Number.POSITIVE_INFINITY };
  stock.forEach((stockLength) => {
    const perStock = Math.max(1, Math.floor((stockLength + 1e-6) / cleanCut));
    const stockCount = Math.ceil(pieceCount / perStock);
    const waste = stockCount * stockLength - pieceCount * cleanCut;
    if (stockCount < best.stockCount || (stockCount === best.stockCount && waste < best.waste - 1e-6) || (stockCount === best.stockCount && Math.abs(waste - best.waste) < 1e-6 && stockLength < best.stockLength)) {
      best = { stockLength, stockCount, perStock, waste };
    }
  });
  return { ...best, cutLength: cleanCut };
};

const summarizeCuts = (lengths: number[]) => {
  const counts = new Map<number, number>();
  expandCutsToStockSegments(lengths, 24).forEach((length) => {
    const clean = normalizeCutLength(length);
    counts.set(clean, (counts.get(clean) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[0] - a[0])
    .slice(0, 8)
    .map(([length, count]) => `${feetAndInches(length)} x${count}`)
    .join(', ');
};

const add24FtStockFromCuts = (materials: MaterialItem[], name: string, category: string, lengths: number[], notes?: string) => {
  const bins = packStockCuts(lengths, 24);
  if (!bins.length) return;
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const waste = bins.reduce((sum, bin) => sum + Math.max(0, bin.remaining), 0);
  const cutSummary = summarizeCuts(lengths);
  materials.push(
    toMaterial(
      name,
      category,
      bins.length,
      'sticks',
      '24 ft stock',
      undefined,
      `${total.toFixed(1)} lf total · ${bins.length} stock stick(s) based on actual required pieces, not just linear footage · ${waste.toFixed(1)} lf estimated offcut${cutSummary ? ` · cuts: ${cutSummary}` : ''}${notes ? ` · ${notes}` : ''}`,
    ),
  );
};

const optimizeStockCuts = (lengths: number[], stock = [8, 12, 16, 20]) => {
  const cleanLengths = lengths.map((length) => normalizeCutLength(length)).filter((length) => length > 0);
  let best = { stockLength: stock[0], count: 0, waste: Number.POSITIVE_INFINITY };
  stock.forEach((stockLength) => {
    const bins = packStockCuts(cleanLengths, stockLength).filter((bin) => bin.remaining >= -1e-6);
    if (bins.length === 0 && cleanLengths.length > 0) return;
    if (bins.some((bin) => bin.remaining < -1e-6)) return;
    const waste = bins.reduce((sum, bin) => sum + Math.max(0, bin.remaining), 0);
    if (bins.length < best.count || best.count === 0 || (bins.length === best.count && waste < best.waste - 1e-6) || (bins.length === best.count && Math.abs(waste - best.waste) < 1e-6 && stockLength > best.stockLength)) {
      best = { stockLength, count: bins.length, waste };
    }
  });
  return best;
};

const addCustomCutGroups = (materials: MaterialItem[], name: string, category: string, lengths: number[], note?: string) => {
  const map = new Map<number, number>();
  lengths.forEach((length) => {
    const rounded = Math.round(length * 12) / 12;
    map.set(rounded, (map.get(rounded) ?? 0) + 1);
  });
  [...map.entries()].sort((a, b) => a[0] - b[0]).forEach(([length, count]) => {
    // Keep the material name clean and place the required cut length where installers/order staff expect it.
    materials.push(toMaterial(name, category, count, 'ea', `${feetAndInches(length)} custom cut`, undefined, note));
  });
};


const totalCutLength = (lengths: number[]) => lengths.reduce((sum, length) => sum + normalizeCutLength(length), 0);

const consolidateMaterials = (materials: MaterialItem[]) => {
  const merged = new Map<string, MaterialItem>();
  materials.forEach((item) => {
    const key = [item.name, item.category, item.unit, item.stockRecommendation, item.color ?? '', item.layoutLabel ?? ''].join('||');
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...item });
      return;
    }
    existing.quantity = Number((existing.quantity + item.quantity).toFixed(2));
    if (item.notes) existing.notes = existing.notes ? `${existing.notes} · ${item.notes}` : item.notes;
    existing.cutPlan = mergeMaterialCutPlans(existing.cutPlan, item.cutPlan);
  });
  return [...merged.values()];
};

function sectionDoorWidth(section: SectionConfig) {
  if (section.doorType === 'none') return 0;
  return Math.min(section.doorType === 'french' ? 6 : section.doorWidth, section.width);
}



function deriveTopRailRuns(deck: ReturnType<typeof buildDeckModel>) {
  const topRuns: { start: { x: number; y: number }; end: { x: number; y: number }; length: number }[] = [];
  const stairPlacements = (deck.stairPlacements?.length ? deck.stairPlacements : [deck.stairPlacement])
    .filter((item) => item.edgeIndex !== null && item.start && item.end);
  deck.railCoverage.forEach((coverage) => {
    const edge = deck.edgeSegments[coverage.edgeIndex];
    if (!edge) return;
    const cuts = stairPlacements
      .filter((placement) => placement.edgeIndex === coverage.edgeIndex)
      .map((placement) => ({ start: placement.offset, end: placement.offset + placement.width }))
      .sort((a, b) => a.start - b.start);
    let ranges = [[coverage.start, coverage.end]] as [number, number][];
    cuts.forEach((cut) => {
      ranges = ranges.flatMap(([start, end]) => {
        const cutStart = Math.max(start, cut.start);
        const cutEnd = Math.min(end, cut.end);
        if (cutEnd <= start || cutStart >= end) return [[start, end]] as [number, number][];
        return [[start, cutStart], [cutEnd, end]].filter(([a, b]) => b - a > 0.05) as [number, number][];
      });
    });
    ranges.forEach(([start, end]) => {
      if (end - start <= 0.05) return;
      const sRatio = start / edge.length;
      const eRatio = end / edge.length;
      const startPt = { x: edge.start.x + (edge.end.x - edge.start.x) * sRatio, y: edge.start.y + (edge.end.y - edge.start.y) * sRatio };
      const endPt = { x: edge.start.x + (edge.end.x - edge.start.x) * eRatio, y: edge.start.y + (edge.end.y - edge.start.y) * eRatio };
      topRuns.push({ start: startPt, end: endPt, length: end - start });
    });
  });
  return topRuns;
}

function classifyRailing(plan:ReturnType<typeof planConstructionRailing>,values:EstimateInputs){
  const limit=railingStockLimit(values);
  const stockMix=(lengths:number[])=>lengths.reduce((sum,length)=>{
    if(length<=6+1e-7)sum.six++;
    else if(limit===8&&length<=8+1e-7)sum.eight++;
    else sum.issues.push('Measured railing cut '+length.toFixed(3)+' ft exceeds the selected '+limit+' ft stock.');
    return sum;
  },{six:0,eight:0,issues:[] as string[]});
  const levelMix=stockMix(plan.levelBays.map(bay=>bay.clearLengthFt));
  const stairMix=stockMix(plan.stairs.flatMap(run=>run.panels.map(panel=>constructionStairRailBay(run,panel,plan.postWidthFt).lengthFt)));
  const stairKeys=new Set(plan.stairs.flatMap(run=>run.posts.map(railPointKey)));
  const nodes=new Map<string,number[][]>();
  for(const bay of plan.levelBays){
    for(const [index,point] of bay.posts.entries()){
      const key=railPointKey(point);
      if(bay.supports[index]||stairKeys.has(key))continue;
      const other=bay.posts[1-index];
      const dir=[(other[0]-point[0])/bay.lengthFt,(other[2]-point[2])/bay.lengthFt];
      const dirs=nodes.get(key)??[];
      dirs.push(dir);
      nodes.set(key,dirs);
    }
  }
  const levelPosts=[...nodes.values()];
  const stairPostKeys=(which:(posts:RailPoint[])=>RailPoint[])=>new Set(plan.stairs.flatMap(run=>which(run.posts).map(railPointKey))).size;
  return {levelMix,stairMix,
    endLevelPosts:levelPosts.filter(dirs=>dirs.length===1).length,
    inlineLevelPosts:levelPosts.filter(dirs=>dirs.length>1&&dirs.some(a=>dirs.some(b=>a[0]*b[0]+a[1]*b[1]<-.98))).length,
    cornerLevelPosts:levelPosts.filter(dirs=>dirs.length>1&&!dirs.some(a=>dirs.some(b=>a[0]*b[0]+a[1]*b[1]<-.98))).length,
    stairsLevelToAngledCornerPosts:stairPostKeys(posts=>posts.slice(0,1)),
    stairsInlinePosts:stairPostKeys(posts=>posts.slice(1,-1)),
    stairsEndPosts:stairPostKeys(posts=>posts.slice(-1)),
  };
}

function optimizeRail(length: number) {
  let best = { six: 0, eight: 0, waste: Number.POSITIVE_INFINITY, pieces: Number.POSITIVE_INFINITY };
  for (let six = 0; six < 12; six += 1) {
    for (let eight = 0; eight < 12; eight += 1) {
      const covered = six * 6 + eight * 8;
      if (covered + 1e-6 < length) continue;
      const waste = covered - length;
      const pieces = six + eight;
      if (
        pieces < best.pieces ||
        (pieces === best.pieces && waste < best.waste - 1e-6) ||
        (pieces === best.pieces && Math.abs(waste - best.waste) < 1e-6 && eight > best.eight)
      ) {
        best = { six, eight, waste, pieces };
      }
    }
  }
  return best;
}

function optimizeStockLength(totalLf: number, stock = [8, 12, 16, 20]) {
  let best = { stockLength: stock[0], count: Math.max(1, Math.ceil(totalLf / stock[0])), waste: Number.POSITIVE_INFINITY };
  stock.forEach((stockLength) => {
    const count = Math.max(1, Math.ceil(totalLf / stockLength));
    const waste = count * stockLength - totalLf;
    if (count < best.count || (count === best.count && waste < best.waste - 1e-6) || (count === best.count && Math.abs(waste - best.waste) < 1e-6 && stockLength > best.stockLength)) {
      best = { stockLength, count, waste };
    }
  });
  return best;
}

export function calculateEstimate(serviceSlug: string, inputs: EstimateInputs,derivedCoverColumns?:DeckModel['coverGuardColumns'],projectRailPlan?:ReturnType<typeof planConstructionRailing>): EstimateResult {
  switch (serviceSlug) {
    case 'decks':
      return estimateDeck(inputs,derivedCoverColumns,projectRailPlan);
    case 'screen-rooms':
      return estimateScreenRoom(inputs, false);
    case 'patio-covers':
      return estimatePatioCover(inputs);
    case 'flat-pans':
      return estimateFlatPans(inputs);
    case 'renaissance-screen-rooms':
      return estimateScreenRoom(inputs, true);
    case 'sunrooms':
      return estimateSunroom(inputs);
    case 'wooden-structures':
      return estimateWoodenStructure(inputs);
    default:
      return { summary: [], materials: [], orderNotes: [] };
  }
}


function estimateFlatPans(inputs: EstimateInputs): EstimateResult {
  const width = Math.max(1, Number(inputs.width ?? 16));
  const projection = Math.max(1, Number(inputs.projection ?? 10));
  const postHeight = Math.max(1, Number(inputs.postHeight ?? 8));
  const attachmentType = String(inputs.attachmentType ?? 'house');
  const beamType = String(inputs.beamType ?? '3x3');
  const requestedPostType = String(inputs.postType ?? '3x3');
  const panColor = String(inputs.panColor ?? 'white');
  const framingColor = String(inputs.framingColor ?? 'white');
  const requires4x4 = beamType === 'i-beam' || beamType === 'c-beam';
  const postType = requires4x4 ? '4x4' : requestedPostType;
  const beamSpan = beamType === '3x3' ? 10 : (beamType === 'atlas' || beamType === '4x4') ? 16 : 24;
  const beamDisplay = beamType === 'atlas' ? 'Atlas beam' : beamType === 'i-beam' ? 'I beam' : beamType === 'c-beam' ? 'C beam' : `${beamType} beam`;
  const panCount = Math.ceil(width);
  const panLength = Number((projection + 1).toFixed(2));
  const needsMidBeam = projection > 10;
  const supportBeamLines = 1 + (needsMidBeam ? 1 : 0);
  const freestandingHeader = attachmentType === 'freestanding';
  const postLines = supportBeamLines + (freestandingHeader ? 1 : 0);
  const postsPerLine = Math.max(2, Math.ceil(width / beamSpan) + 1);
  const postCount = postsPerLine * postLines;
  const stock24 = (totalLf: number) => Math.ceil(Math.max(0, totalLf) / 24);
  const bracketPerPost = beamType === 'atlas' ? 1 : 2;
  const materials: MaterialItem[] = [
    toMaterial('Flat pan panels', 'Flat pans', panCount, 'panels', `${feetAndInches(panLength)} ordered panel length`, panColor, `${panCount} interlocking 12 in pan(s) across ${feetAndInches(width)} width · includes 1 ft front overhang`),
    toMaterial('3 in flat pan header', 'Structure', stock24(width), 'sticks', '24 ft stock', framingColor, `${feetAndInches(width)} header at ${attachmentType === 'house' ? 'house/wall' : attachmentType === 'fascia' ? 'fascia' : 'freestanding rear beam'} attachment`),
    toMaterial(beamDisplay, 'Structure', stock24(width * supportBeamLines), 'sticks', '24 ft stock', framingColor, `${supportBeamLines} support beam line(s): front beam${needsMidBeam ? ' plus required mid beam because projection exceeds 10 ft' : ''}`),
    toMaterial(`${postType} post`, 'Structure', Math.ceil((postCount * postHeight) / 24), 'sticks', '24 ft stock', framingColor, `${postCount} post(s) cut to ${feetAndInches(postHeight)} · ${postsPerLine} post(s) per support line · ${beamDisplay} span limit ${feetAndInches(beamSpan)}`),
    toMaterial('Flat pan side fascia', 'Trim', stock24(projection * 2), 'sticks', '24 ft stock', framingColor, `Left and right side fascia · ${feetAndInches(projection)} each side`),
    toMaterial('Flat pan gutter', 'Trim', stock24(width), 'sticks', '24 ft stock', framingColor, `Front gutter across ${feetAndInches(width)} width`),
    toMaterial('Flat pan gutter/fascia corners', 'Trim', 2, 'ea', '1 left + 1 right corner', framingColor, 'Corners tie side fascia into front gutter'),
    toMaterial('Downspout kits', 'Trim', 2, 'kits', '2 per flat pan cover', framingColor, 'Standard two downspout kits per cover'),
    toMaterial('3 in lag screws', 'Hardware', Math.ceil((width * 12) / 8), 'ea', 'Every 8 in in W pattern', undefined, 'Header attachment fasteners'),
    toMaterial('3/4 in washer screws', 'Hardware', panCount * 2 * (1 + supportBeamLines + 1), 'ea', '2 at header + 2 at each beam + 2 at gutter per pan', undefined, `${panCount} pan(s), ${supportBeamLines} beam line(s), header, and gutter fastening`),
    toMaterial(`${postType} hidden brackets`, 'Hardware', postCount * bracketPerPost, 'ea', beamType === 'atlas' ? '1 bottom bracket per post' : '1 bottom + 1 top bracket per post', framingColor, beamType === 'atlas' ? 'Atlas beam wings attach at top of post' : 'Hidden brackets at top and bottom of each post'),
    toMaterial('3/4 in tek screws', 'Hardware', (postCount * 12) + (2 * 4), 'ea', '12 per post + 4 per gutter corner', undefined, '6 bottom and 6 top per post; 4 screws at each gutter/fascia corner'),
    toMaterial('NovaFlex sealant', 'Hardware', Math.ceil((width * projection) / 20), 'tubes', '1 tube per 20 sq ft', framingColor, `${(width * projection).toFixed(1)} sq ft flat pan cover area`),
  ];
  if (requires4x4 && requestedPostType !== '4x4') {
    materials.push(toMaterial('Post requirement note', 'Notes', 1, 'note', 'I beam / C beam require 4x4 posts', framingColor, `Post selection automatically treated as 4x4 because ${beamDisplay} was selected`));
  }
  return {
    summary: [
      { label: 'Width', value: feetAndInches(width) },
      { label: 'Projection', value: feetAndInches(projection) },
      { label: 'Area', value: `${(width * projection).toFixed(1)} sf` },
      { label: 'Pan count', value: `${panCount} @ 12 in` },
      { label: 'Pan order length', value: feetAndInches(panLength) },
      { label: 'Beam / post', value: `${beamDisplay} / ${postType}` },
      { label: 'Support beams', value: `${supportBeamLines}` },
      { label: 'Posts', value: `${postCount}` },
    ],
    materials: consolidateMaterials(materials).filter((item) => item.quantity > 0),
    orderNotes: [
      needsMidBeam ? 'Projection exceeds 10 ft, so a mid support beam and post line are included.' : 'Projection is within the 10 ft flat-pan span with 1 ft front overhang.',
      requires4x4 ? 'I beam and C beam selections require 4x4 posts.' : 'Selected beam can use the chosen post size unless field conditions require upgrade.',
      'Verify attachment substrate, flashing, post footing layout, drainage, and local wind/uplift requirements before ordering.',
    ],
  };
}

function estimateDeck(inputs: EstimateInputs,derivedCoverColumns?:DeckModel['coverGuardColumns'],projectRailPlan?:ReturnType<typeof planConstructionRailing>): EstimateResult {
  const deck:DeckModel = {...buildDeckModel(inputs),coverGuardColumns:derivedCoverColumns};
  const lowerDeck = buildLowerTierDeckModel(inputs);
  const railingType = String(inputs.railingType ?? 'aluminum');
  const deckingType = String(inputs.deckingType ?? 'composite');
  const isPressureTreatedDecking = /pressure/i.test(deckingType);
  const frameFastenerChoice = String(inputs.frameFastenerChoice ?? 'framing-screws');
  const connectorFastenerChoice = String(inputs.connectorFastenerChoice ?? 'hanger-nails');
  const trimFastenerChoice = String(inputs.trimFastenerChoice ?? 'cortex-fascia');
  const framingWoodGrade = String(inputs.framingWoodGrade ?? '#2 Prime pressure treated');
  const railingWoodGrade = String(inputs.railingWoodGrade ?? '#2 prime pressure treated');
  const deckingMaterial = String(inputs.deckingMaterial ?? (isPressureTreatedDecking ? 'Pressure treated 5/4x6' : 'Composite / PVC decking'));
  const finishStockLengths=(style:string)=>(/pressure\s*treated/i.test(style)||
    (isPressureTreatedDecking&&!/^(trex|timbertech)\b/i.test(style)))?[8,12,16,20]:[16,20];
  const fieldStockLengths=finishStockLengths(deckingMaterial);
  const fieldStockLabel=fieldStockLengths.slice(0,-1).join(', ')+' and '+fieldStockLengths[fieldStockLengths.length-1];
  // One material source, separate CUT LIST and PURCHASABLE STOCK order.
  // Field courses, picture-frame miters and breaker boards may share an
  // actual 16/20ft board whenever the selected SKU/finish is identical.
  // Never add an invented 25ft supplier line for a finished 25ft run.
  type FinishRequest=SkirtCut&{style:string;name:string;purpose:string;label:string;field:boolean;coverage:string};
  const finishRequests:FinishRequest[]=[];
  const finishStockIssues:string[]=[];
  const framingStockIssues:string[]=[];
  const savedOrderKeys=new Set<string>();
  for(const key of ['deletedMaterialKeys','materialNameOverrides','materialQuantityOverrides','materialUnitOverrides',
    'materialStockOverrides','materialColorOverrides','materialNoteOverrides']){
    try{
      const saved=JSON.parse(String(inputs[key]??'null'));
      if(Array.isArray(saved))saved.filter(item=>typeof item==='string').forEach(item=>savedOrderKeys.add(item));
      else if(saved&&typeof saved==='object')Object.keys(saved).forEach(item=>savedOrderKeys.add(item));
    }catch{/* An invalid legacy override does not change calculated stock. */}
  }
  const preserveFinishOrderIdentity=(item:MaterialItem)=>{
    const prefix=materialOrderRowKey({...item,layoutLabel:''});
    const keys=[...savedOrderKeys].filter(key=>key.startsWith(prefix));
    return keys.length===1?{...item,layoutLabel:keys[0].slice(prefix.length)}:item;
  };
  const assignmentLabel=(cuts:SkirtCut[])=>{
    const codes=[...new Set(cuts.flatMap(cut=>{
      const found=cut.location.match(/Drawing cut ([ML]-[A-Z]+(?:-[A-Z]+)?)/);
      return found?[found[1]]:[];
    }))];
    if(codes.length)return codes.slice(0,8).join(', ')+(codes.length>8?` +${codes.length-8} more`:'');
    const locations=[...new Set(cuts.map(cut=>cut.location.split(' · ')[0]))];
    const label=locations.join(' / ');
    if(label.length<65)return label;
    const shown=locations[0]+' / '+locations[1];
    return (shown.length<57?shown:locations[0])+' + more';
  };
  const emitFinishStock=()=>{
    const byStyle=new Map<string,FinishRequest[]>();
    finishRequests.forEach(req=>{
      const group=byStyle.get(req.style)??[];
      group.push(req);byStyle.set(req.style,group);
    });
    for(const [style,requests] of byStyle){
      const stockLengths=finishStockLengths(style);
      const cuts:SkirtCut[]=requests;
      const schedule=new Map<string,{cut:FinishRequest;count:number}>();
      let fieldFootage=0;
      for(const request of requests){
        if(request.field)fieldFootage+=request.lengthFt;
        const key=JSON.stringify([request.purpose,request.label,request.lengthFt]);
        const registered=schedule.get(key);
        if(registered)registered.count++;
        else schedule.set(key,{cut:request,count:1});
      }
      for(const {cut,count} of schedule.values()){
        materials.push(toMaterial(cut.name,'Deck finish cut schedule (not order)',count,'cuts',
          feetAndInches(cut.lengthFt)+' planned finish cut',splitDeckStyle(style).color,
          cut.purpose+'. '+cut.coverage+style+'. See the stock board assignments for the individual locations.',cut.label));
      }
      const packed=packSkirtCuts(cuts,stockLengths,.125,.25);
      finishStockIssues.push(...packed.issues.map(issue=>'Deck finish '+style+': '+issue));
      for(const length of [...new Set(packed.stock.map(x=>x.stockLengthFt))]){
        const items=packed.stock.filter(x=>x.stockLengthFt===length);
        const assignments=items.flatMap(x=>x.cuts);
        const leftovers=items.reduce((sum,x)=>sum+x.remainderIn,0)/12;
        materials.push(withMaterialCutPlan(preserveFinishOrderIdentity(toMaterial(style+' deck finish stock','Decking',
          items.length,'boards',length+' ft stock',splitDeckStyle(style).color,
          assignments.length+' finish cuts from '+items.length+' full boards. '+leftovers.toFixed(2)+
          ' ft total reusable offcut, same product and color. Includes 1/4 in end trim and 1/8 in saw kerf. See cutting list for assignments.')),
          items,assignmentLabel(assignments)));
      }
      // Exactly one explicit field-damage allowance, after packing the
      // ACTUAL installation cuts, instead of 5% on each individual cut group.
      if(fieldFootage>0&&packed.stock.length){
        const buffer=Math.max(1,Math.ceil(fieldFootage*.05/20));
        materials.push(toMaterial(style+' decking contingency','Decking',
          buffer,'boards','20 ft stock',splitDeckStyle(style).color,
          '5% of '+fieldFootage.toFixed(1)+' lf field decking as spare boards. '+
          'Not part of the installed joint schedule.'));
      }
    }
  };
  const resolveBoardStyle = (value: unknown) => String(value ?? 'match') === 'match' ? deckingMaterial : String(value);
  const pictureFrameMaterials=resolvePictureFrameMaterials(inputs);
  const breakerBoardMaterials=resolveBreakerBoardMaterials(inputs);
  const spindleType = String(inputs.spindleType ?? 'black-round');
  const drinkRail = inputs.drinkRail === true || String(inputs.drinkRail ?? 'false') === 'true';
  const drinkRailMaterial = resolveBoardStyle(inputs.drinkRailMaterial);
  const drinkStyleInfo = splitDeckStyle(drinkRailMaterial);
  const woodDrinkRailIssues: string[] = [];
  const materials: MaterialItem[] = [];
  const deckingStyleInfo = splitDeckStyle(deckingMaterial);
  const fasciaMaterial = resolveBoardStyle(inputs.fasciaMaterial);
  const stairTreadMaterial = resolveBoardStyle(inputs.stairTreadStyle);
  const stairRiserChoice = String(inputs.stairRiserStyle ?? 'auto');
  const stairRiserUsesFascia = stairRiserChoice === 'fascia' || (stairRiserChoice === 'auto' && !isPressureTreatedDecking);
  const stairRiserMaterial = stairRiserUsesFascia ? fasciaMaterial
    : (stairRiserChoice === 'auto' || stairRiserChoice === 'match' ? deckingMaterial : stairRiserChoice);
  const gatePlan = planDeckGateHardware(inputs.deckGateEntries,inputs,deck);
  const useSubfloorDecking = String(inputs.deckingSurface ?? 'deck-boards') === 'subfloor';
  const subfloorSheetCount = (area: number) => Math.max(0, Math.ceil((area / 32) * 1.05));
  const lowerValues=lowerTierEffectiveValues(inputs);
  const fastenerTiers=[{id:'M',model:deck,height:Number(inputs.deckHeight??0),values:inputs},...(lowerDeck?[{id:'L',model:lowerDeck,height:Number(inputs.lowerDeckHeight??inputs.deckHeight??0),values:lowerValues}]:[])];
  const graspablePlans=fastenerTiers.map(tier=>({tier:tier.id,
    plan:planGraspableStairHandrails(tier.model,tier.values,tier.height)}));
  for(const {tier,plan} of graspablePlans){
    if(!plan.linearFt)continue;
    materials.push(toMaterial('1.5 in round graspable stair handrail system',
      tier==='L'?'Lower stair handrail':'Stair handrail',plan.linearFt,'linear ft',
      'Measured installed run; confirm supplier section lengths, end returns and bracket/post kit',plan.color,
      plan.runs.map(run=>run.id+' '+run.lengthFt.toFixed(2)+' ft').join('; ')+
      '. Support stations are dimensional visuals only; no unverified anchor or fastener quantity is ordered.'));
  }
  const stairSupportPlans=fastenerTiers.flatMap(t=>t.model.stairPlacements.flatMap((placement,i)=>{const stair=planConstructionStair(t.model,placement,t.height,t.values);return stair?[{id:`${t.id}-ST${(placement.sourceIndex??i)+1}`,stringers:stair.stringerStations.length,plan:planDeckStairSupport(t.model,placement,stair,t.height)}]:[];}));
  const stairConnectorCount=stairSupportPlans.reduce((sum,item)=>
    sum+(item.plan.header.length===2?item.stringers:0),0);
  const stairHeaderStock=packSkirtCuts(stairSupportPlans.flatMap(({id,plan})=>plan.header.map(h=>({id:id+'-'+h.id,edgeIndex:-1,material:'2x8',lengthFt:h.lengthFt,location:id+' drop header'}))),[8,12,16,20]);
  const fasciaPurchase=planConstructionFasciaPurchase(fastenerTiers);
  let syntheticFieldFasteners=0,ptSurfaceFasteners=0;
  const trimByFinish=new Map<string,{contacts:number;fascia:number}>();
  const addTrim=(material:string,count:number,use:'contacts'|'fascia')=>{
    if(!count)return;
    const finish=material||deckingMaterial,group=trimByFinish.get(finish)??{contacts:0,fascia:0};
    group[use]+=count;trimByFinish.set(finish,group);
  };
  for(const tier of fastenerTiers){
    const pt=/pressure/i.test(String(tier.values.deckingType));
    const fieldMaterial=String(tier.values.deckingMaterial??'');
    const woodMaterial=(material:string)=>isWoodDeckFinish(material,tier.values);
    if(tier.model.deckingSurface!=='subfloor'){
      const boards=new Map(planPhysicalDeckBoards(tier.model).map(board=>[board.id,board]));
      const frames=resolvePictureFrameMaterials(tier.values),breakers=resolveBreakerBoardMaterials(tier.values);
      for(const contact of tier.model.hardware.boardContacts){
        const board=boards.get(contact.boardId);if(!board)continue;
        const material=board.kind==='picture-frame'?frames[board.course]:board.kind==='breaker'?breakers[board.course]:fieldMaterial;
        if(woodMaterial(material))ptSurfaceFasteners+=contact.fasteners;
        else if(board.kind==='field-board')syntheticFieldFasteners+=contact.fasteners;
        else addTrim(material,contact.fasteners,'contacts');
      }
    }
    for(const placement of tier.model.stairPlacements){
      const stair=planConstructionStair(tier.model,placement,tier.height,tier.values);if(!stair)continue;
      const same=!tier.values.stairTreadStyle||tier.values.stairTreadStyle==='match';
      const stairPt=same?pt:woodMaterial(String(tier.values.stairTreadStyle));
      const treadFasteners=stair.treadBoards.length*stair.stringerStations.length*2;
      if(stairPt)ptSurfaceFasteners+=treadFasteners;else addTrim(same?fieldMaterial:String(tier.values.stairTreadStyle),treadFasteners,'contacts');
      const riserFasteners=stair.risers.length*stair.stringerStations.length*2;
      if(woodMaterial(stair.riserMaterial))ptSurfaceFasteners+=riserFasteners;
      else addTrim(stair.riserMaterial,riserFasteners,'contacts');
    }
  }
  let woodFasciaFastenerAllowance=0;
  for(const group of fasciaPurchase.groups.filter(g=>g.role==='fascia')){
    const quantity=Math.ceil(group.cuts.reduce((sum,cut)=>sum+cut.lengthFt,0)*2);
    if(isWoodDeckFinish(group.material,inputs))woodFasciaFastenerAllowance+=quantity;else addTrim(group.material,quantity,'fascia');
  }
  ptSurfaceFasteners+=woodFasciaFastenerAllowance;
  const totalDeckAreaForNails = Math.max(0, Number(deck.area || 0)) + (lowerDeck ? Math.max(0, Number(lowerDeck.area || 0)) : 0);
  const fastenerSchedule=deckFastenerSchedule(inputs);
  const hasReviewedHangerSchedule=fastenerSchedule.nailsFor(fastenerSchedule.size).length>0;
  const unscheduledConnectors={skewHangers:0,postBases:0,lateralBrackets:0,joistTies:0,straightHangers:0};
  const scheduledNails:MaterialItem[]=[];
  const hangerScheduleIssues:string[]=[];
  for(const tier of fastenerTiers){
    const model=tier.model,scheduled=fastenerSchedule.nailsFor(model.joistSize);
    // Count published LUS nails only where the geometry supplies a double carrying rim.
    // A partially entered or mismatched project schedule keeps its existing review hold.
    const candidate=straightHanger(model.joistSize);
    const catalogCount=model.hardware.joistEnds.filter(end=>fastenerSchedule.catalogFor(model.joistSize,end)).length;
    if(candidate && catalogCount){
      scheduledNails.push(toMaterial('10d common 0.148 × 3 in connector nails','Hardware',
        catalogCount*(candidate.headerNails+candidate.joistNails),'nails',
        '0.148 × 3 in; exterior-compatible finish',undefined,
        `${candidate.sku}: ${candidate.headerNails} header + ${candidate.joistNails} angled double-shear joist nails per hanger, ${catalogCount} double-rim contacts. Verify load, corrosion finish and installation. ${straightHangerNote(model.joistSize)}`));
    }
    unscheduledConnectors.skewHangers+=model.angledJoistHangers;
    unscheduledConnectors.postBases+=model.postBases;
    unscheduledConnectors.lateralBrackets+=model.lateralLoadBrackets;
    unscheduledConnectors.joistTies+=model.rafterTies;
    if(!scheduled.length)unscheduledConnectors.straightHangers+=Math.max(0,model.joistHangers-catalogCount);
    if(hasReviewedHangerSchedule&&model.joistHangers&&!scheduled.length){
      const label=tier.id==='L'?'Lower deck':'Main deck';
      hangerScheduleIssues.push(`${label} straight hangers carry ${model.joistSize} joists. Structure & site → Reviewed fastener schedule specifies ${fastenerSchedule.size}. Confirm the applicable connector schedule before purchasing. The project stores one reviewed straight-hanger size.`);
    }
    if(!scheduled.length||!model.joistHangers)continue;
    for(const nail of scheduled)scheduledNails.push(toMaterial(nail.name,'Hardware',model.joistHangers*nail.quantity,'nails',fastenerSchedule.model+' reviewed straight-hanger schedule',undefined,
      nail.quantity+' per straight '+model.joistSize+' hanger. Reviewed schedule: '+fastenerSchedule.reference));
  }

  // Create skirting plans before deciding the framing screw purchase quantity,
  // so 2x4 skirting fasteners are included in the same 3-inch screw boxes.
  const skirtingPlan = buildDeckSkirting(deck.edgeSegments, deck.exposedSegments, Number(inputs.deckHeight ?? 0),
    joistActualHeightInches(deck.joistSize), inputs);
  const lowerSkirtingPlan = lowerDeck ? buildDeckSkirting(lowerDeck.edgeSegments, lowerDeck.exposedSegments,
    Number(inputs.lowerDeckHeight ?? inputs.deckHeight ?? 0), joistActualHeightInches(lowerDeck.joistSize),
    inputs,'lower') : null;
  const stairSkirtingPlan = buildDeckStairSkirting(deck,inputs);
  const lowerStairSkirtingPlan = lowerDeck ? buildDeckStairSkirting(lowerDeck,inputs,true) : null;
  const activeSkirtingPlans=[skirtingPlan,lowerSkirtingPlan,stairSkirtingPlan,lowerStairSkirtingPlan]
    .filter((plan): plan is NonNullable<typeof plan>=>Boolean(plan?.enabled));
  const skirtingFrameScrews=activeSkirtingPlans.reduce((sum,plan)=>sum+plan.frameScrews,0);
  const skirtingFinishNails=activeSkirtingPlans.reduce((sum,plan)=>sum+plan.finishNails,0);
  const skirtingFinishScrews=activeSkirtingPlans.reduce((sum,plan)=>sum+plan.finishScrews,0);
  const supportAttachmentFasteners=fastenerTiers.reduce((sum,tier)=>sum+tier.model.finishSupport.attachmentScrews,0);
  const foldFlatSupportFasteners=!fastenerSchedule.flatSpec;
  const totalFramingScrewLocations=deck.frameAssemblyFastenerAllowance+
    (lowerDeck?.frameAssemblyFastenerAllowance??0)+skirtingFrameScrews+
    (foldFlatSupportFasteners&&frameFastenerChoice==='framing-screws'?supportAttachmentFasteners:0);
  const stairFinishIssues:string[]=[...fasciaPurchase.issues];
  const addStairFinishCuts=(tier:typeof deck,tierLabel:string,part:'tread'|'riser',style:string,_perStep:number)=>{
    const cuts:SkirtCut[]=[];
    const tierHeight=Number(tierLabel==='Lower'?(inputs.lowerDeckHeight??inputs.deckHeight??0):(inputs.deckHeight??0));
    tier.stairPlacements.forEach((placement,flight)=>{
      const physical=planConstructionStair(tier,placement,tierHeight,inputs);if(!physical)return;
      const pieces=part==='tread'?physical.treadBoards:physical.risers;
      for(const piece of pieces){const step=piece.step,board=piece.board;
        cuts.push({id:tierLabel.toUpperCase().replace(/\s/g,'-')+'-'+part.toUpperCase()+'-'+(flight+1)+'-'+(step+1)+'-'+(board+1),
          edgeIndex:placement.edgeIndex??-1,material:'finish',lengthFt:physical.widthFt,
          location:tierLabel+' stair flight '+(flight+1)+' '+part+' '+(step+1)+' board '+(board+1)});
      }
    });
    if(!cuts.length)return;
    const pressure=/pressure\s*treated/i.test(style);
    const lengths=pressure?[8,12,16,20]:[16,20];
    const packing=packSkirtCuts(cuts,lengths,.125,.25);
    stairFinishIssues.push(...packing.issues.map((issue)=>tierLabel+' '+part+'s: '+issue));
    for(const stockLength of [...new Set(packing.stock.map((p)=>p.stockLengthFt))]){
      const purchase=packing.stock.filter((p)=>p.stockLengthFt===stockLength);
      const refs=purchase.flatMap((p)=>p.cuts.map((cut)=>cut.id));
      materials.push(withMaterialCutPlan(toMaterial(tierLabel+' stair '+part+' board','Stairs',purchase.length,
        'boards',stockLength+' ft stock',splitDeckStyle(style).color,
        refs.length+' '+part+' cuts. Selected finish: '+style+'. Includes 1/8 in saw kerf and 1/4 in end trim. See cutting list for flights and steps.',refs.slice(0,12).join(', ')), purchase, tierLabel+' stair '+part+'s'));
    }
  };
  const sideLabel=(model:DeckModel,index:number)=>{
    const edge=model.edgeSegments.find(edge=>edge.index===index);
    if(!edge)return 'Edge '+(index+1);
    const winding=model.points.reduce((sum,p,i)=>{
      const q=model.points[(i+1)%model.points.length];
      return sum+p.x*q.y-q.x*p.y;
    },0)>=0?1:-1;
    const dx=(edge.end.x-edge.start.x)*winding,dy=(edge.end.y-edge.start.y)*winding;
    const side=edge.orientation==='vertical'?(dy>0?'Right':'Left'):
      edge.orientation==='horizontal'?(dx>0?'Rear':'Front'):'Angled';
    return side+' (E'+(index+1)+')';
  };
  const queueDeckFinish=(model:DeckModel,id:'M'|'L',label:string)=>{
    const tierValues=id==='L'?lowerValues:inputs;
    const tierDeckingMaterial=String(tierValues.deckingMaterial??deckingMaterial);
    const tierPictureFrameMaterials=id==='L'?resolvePictureFrameMaterials(tierValues):pictureFrameMaterials;
    const tierBreakerMaterials=id==='L'?resolveBreakerBoardMaterials(tierValues):breakerBoardMaterials;
    const drawingPlan=deriveDeckingLabelPlan(model);
    for(const board of planPhysicalDeckBoards(model)){
      const kind=board.kind==='field-board'?'field':board.kind;
      const course=String.fromCharCode(65+board.course);
      const purpose=label+(kind==='field'?' field decking':kind==='picture-frame'?' picture frame '+course:' breaker '+course);
      const style=kind==='field'?tierDeckingMaterial:
        (kind==='picture-frame'?tierPictureFrameMaterials[board.course]:tierBreakerMaterials[board.course])||tierDeckingMaterial;
      const edgeIndex=kind==='picture-frame'?(board.edgeIndex??-1):-1;
      const drawing=deckingLabelForLength(drawingPlan,kind,board.course,board.lengthFt,
        edgeIndex>=0?edgeIndex:undefined);
      const drawingCode=drawing?`${id}-${drawing.toUpperCase()}`:'';
      const name=kind==='field'?splitDeckStyle(tierDeckingMaterial).material:kind==='picture-frame'?
        (id==='L'?'Lower-tier picture-frame deck board ':'Picture-frame deck board ')+(board.course+1):'Breaker deck board '+(board.course+1);
      const coverage=kind==='picture-frame'?(model.pictureFrameHouseSide?'All perimeter edges including house-facing edges. ':'Exposed perimeter edges only. '):'';
      finishRequests.push({id:id+'-'+board.id,edgeIndex,material:'finish',lengthFt:board.lengthFt,
        style,name,purpose,label:drawing,field:kind==='field',coverage,
        location:purpose+(edgeIndex>=0?' · '+sideLabel(model,edgeIndex):'')+
          (drawingCode?' · Drawing cut '+drawingCode:'')});
    }
  };
  const framingTiers=[{model:deck,id:'M',tier:'Main deck'},...(lowerDeck?[{model:lowerDeck,id:'L',tier:'Lower deck'}]:[])];
  const framingGroups=new Map<string,{size:string;name:string;cuts:SkirtCut[]}>();
  for(const {model,id,tier} of framingTiers){
    const rims=planRimPlies(model.points,model.edgeSegments);
    const joists=planJoistCuts(model.points,model.edgeSegments,model.joistDirection,model.joistPositions,rims);
    const drawingCodes=framingDrawingCodes(model,id as 'M'|'L').byCutId;
    for(const group of [
      {size:model.joistSize,name:'joist',cuts:joists,use:()=>tier+' joist'},
      {size:model.beamMemberSize,name:'beam ply',cuts:planBeamPlies(model),use:()=>tier+' beam ply'},
      {size:model.joistSize,name:'double band / rim board',cuts:rims,
        use:(cut:typeof rims[number])=>tier+' '+sideLabel(model,cut.edgeIndex??0)+' band board · '+(cut.ply===0?'Outer ply':'Inner ply')},
    ]){
      const key=group.size+' '+group.name;
      const stock=framingGroups.get(key)??{size:group.size,name:group.name,cuts:[]};
      stock.cuts.push(...group.cuts.map(cut=>({id:id+'-'+cut.id,edgeIndex:cut.edgeIndex??-1,material:'finish' as const,
        lengthFt:cut.lengthFt,location:group.use(cut)+' · Drawing cut '+drawingCodes.get(cut.id)})));
      framingGroups.set(key,stock);
    }
  }
  for(const group of framingGroups.values()){
      const cuts=group.cuts;
      if(group.size==='PSL')continue;
      const max=DECK_FRAMING_STOCK_FT[DECK_FRAMING_STOCK_FT.length-1];
      const regular=cuts.filter(cut=>cut.lengthFt<max-.375/12+1e-7);
      const allowed=cuts.filter(cut=>cut.lengthFt>=max-.375/12+1e-7&&cut.lengthFt<=max+1e-7);
      for(const cut of cuts.filter(cut=>cut.lengthFt>max+1e-7)){
        framingStockIssues.push(cut.id+' requires a continuous '+cut.lengthFt.toFixed(3)+' ft '+group.name+
          '. Confirm longer stock or a reviewed supported splice.');
      }
      const packed=packSkirtCuts(regular,[...DECK_FRAMING_STOCK_FT]);
      framingStockIssues.push(...packed.issues);
      const stock=[...packed.stock,...allowed.map(cut=>({stockLengthFt:max,cuts:[cut],
        remainderIn:Math.max(0,(max-cut.lengthFt)*12),kerfIn:0,trimIn:0}))];
      for(const length of [...new Set(stock.map(board=>board.stockLengthFt))]){
        const boards=stock.filter(board=>board.stockLengthFt===length);
        const fullLength=length===max&&allowed.length>0?' Near-full-length members require serviceable factory ends or longer supplier stock.':'';
        materials.push(withMaterialCutPlan(toMaterial(group.size+' '+group.name,'Framing',boards.length,'boards',
          length+' ft stock',framingWoodGrade,'Measured installed cut lengths and drawing member IDs.'+fullLength),
          boards,assignmentLabel(boards.flatMap(board=>board.cuts))));
      }
  }
  if (useSubfloorDecking) {
    materials.push(toMaterial('4 ft x 8 ft x 3/4 in subfloor sheets', 'Decking', subfloorSheetCount(deck.area), 'sheets', '4 ft x 8 ft x 3/4 in', 'Exterior rated', `${deck.area.toFixed(1)} sq ft main deck area laid out in a staggered brick pattern; includes 5% waste allowance.`));
  } else queueDeckFinish(deck,'M','Main deck');
  addStairFinishCuts(deck,'Main','tread',stairTreadMaterial,2);
  if(!stairRiserUsesFascia) addStairFinishCuts(deck,'Main','riser',stairRiserMaterial,2);

  if (lowerDeck) {
    if (useSubfloorDecking) {
      materials.push(toMaterial('4 ft x 8 ft x 3/4 in subfloor sheets', 'Lower tier decking', subfloorSheetCount(lowerDeck.area), 'sheets', '4 ft x 8 ft x 3/4 in', 'Exterior rated', `${lowerDeck.area.toFixed(1)} sq ft lower tier area laid out in a staggered brick pattern; includes 5% waste allowance.`));
    } else queueDeckFinish(lowerDeck,'L','Lower deck');
    const lowerDeckingMaterial=String(lowerValues.deckingMaterial??deckingMaterial);
    const lowerTreadMaterial=String(inputs.stairTreadStyle??'match')==='match'?lowerDeckingMaterial:stairTreadMaterial;
    const lowerRiserMaterial=String(inputs.stairRiserStyle??'auto')==='match'||
      String(inputs.stairRiserStyle??'auto')==='auto'&&!stairRiserUsesFascia?
      lowerDeckingMaterial:stairRiserMaterial;
    addStairFinishCuts(lowerDeck,'Lower','tread',lowerTreadMaterial,2);
    if(!stairRiserUsesFascia) addStairFinishCuts(lowerDeck,'Lower','riser',lowerRiserMaterial,2);
    const lowerHeightFt = Math.max(0, Number(inputs.lowerDeckHeight ?? inputs.deckHeight ?? 0));
    const lowerPostCutFt = Math.max(0.5, lowerHeightFt - lowerDeck.deckBoardThicknessFt - joistActualHeightInches(lowerDeck.joistSize)/12);
    const lowerPostStock = optimizeRepeatedCuts(lowerDeck.postCount, lowerPostCutFt, [8, 10, 12, 16]);
    materials.push(
      toMaterial(`${lowerDeck.postSize} wood posts`, 'Structure', lowerPostStock.stockCount, 'boards', `${lowerPostStock.stockLength} ft stock`, framingWoodGrade, `Lower tier: ${lowerDeck.postCount} post(s) cut to about ${feetAndInches(lowerPostStock.cutLength)} each`),
      toMaterial('Concrete mix', 'Structure', lowerDeck.concreteBags, 'bags', '80 lb bags', undefined, `Lower tier: ${lowerDeck.footingBagsPerPost} bags per ${lowerDeck.footingDiameterIn} in diameter × ${lowerDeck.footingDepthIn} in deep round footing, ${lowerDeck.concreteBag80lbYieldCuFt.toFixed(2)} cu ft yield per bag; site verification required`),
      toMaterial(`${lowerDeck.footingDiameterIn} in x ${lowerDeck.footingTubeStockIn} in Sonotubes`, 'Structure', lowerDeck.footingTubeCount, 'tubes', `${Math.max(1, Math.floor(lowerDeck.footingTubeStockIn / lowerDeck.footingDepthIn))} footing cuts per tube`, undefined, `Lower tier: ${lowerDeck.postCount} round footing(s), ${lowerDeck.footingDepthIn} in concrete depth; confirm tube use and embedment`),
      toMaterial('Post brackets', 'Hardware', lowerDeck.postBases, 'ea', `Compatible with ${lowerDeck.postSize} posts`, undefined, 'Lower tier approved post base at each footing'),
      toMaterial('Concrete submersible J Anchors', 'Hardware', lowerDeck.concreteAnchors, 'ea', '1 per post bracket', undefined, 'Lower tier concrete anchor for post base bracket'),
      toMaterial('Joist hangers', 'Hardware', lowerDeck.joistHangers, 'ea', fastenerSchedule.stockFor(lowerDeck.joistSize), undefined, 'Lower tier: one hanger at each end of every joist. '+fastenerSchedule.noteFor(lowerDeck.joistSize)),
      ...(lowerDeck.angledJoistHangers > 0 ? [toMaterial('Angled joist hangers', 'Hardware', lowerDeck.angledJoistHangers, 'ea', 'Match joist size', undefined, 'Lower tier joists landing against angled deck edges')] : []),
      toMaterial('Hurricane ties', 'Hardware', lowerDeck.rafterTies, 'ea', '1 per joist to beam condition', undefined, 'Lower tier hurricane ties'),
      toMaterial('Hex head LedgerLOK screws 5 in', 'Hardware', lowerDeck.sdsCorners, 'ea', '4 per corner', undefined, 'Lower tier band-board corners')
    );
  }

  // Globally pack all compatible main/lower field/border/breaker pieces
  // AFTER every tier has contributed actual installation cuts.
  if(!useSubfloorDecking)emitFinishStock();
  const mainRail=projectRailPlan??planConstructionRailing(deck,inputs,Number(inputs.deckHeight??0));
  const lowerRailValues={...lowerValues,deckHeight:Math.max(.35,Math.min(26,Number(inputs.lowerDeckHeight??3)))};
  const lowerRail=lowerDeck?planConstructionRailing(lowerDeck,lowerRailValues,lowerRailValues.deckHeight):null;
  const railingBreakdown=classifyRailing(mainRail,inputs);
  const railingPosts=constructionRailPostCount(mainRail);
  const versaLokScrews=fastenerTiers.reduce((total,tier)=>{
    const perRailPost=structuralScrewAllowancePerRailPost(tier.values);
    const railPosts=perRailPost?constructionRailPostCount(planConstructionRailing(tier.model,tier.values,tier.height)):0;
    return total+tier.model.postCount*2+railPosts*perRailPost;
  },0);
  const deckHeightFt = Math.max(0, Number(inputs.deckHeight ?? 0));
  const structuralPostCutFt = Math.max(0.5, deckHeightFt - deck.deckBoardThicknessFt - joistActualHeightInches(deck.joistSize)/12);
  const structuralPostStock = optimizeRepeatedCuts(deck.postCount, structuralPostCutFt, [8, 10, 12, 16]);

  materials.push(
    toMaterial(`${deck.postSize} wood posts`, 'Structure', structuralPostStock.stockCount, 'boards', `${structuralPostStock.stockLength} ft stock`, framingWoodGrade, `${deck.postCount} post(s) cut to about ${feetAndInches(structuralPostStock.cutLength)} each after subtracting ${deck.joistSize} joist height from ${feetAndInches(deckHeightFt)} deck height · ${structuralPostStock.perStock} cut(s) per stock board${deck.lockedPosts.length ? ` · ${deck.lockedPosts.length} post position(s) manually locked` : ''}`),
    toMaterial('Concrete mix', 'Structure', deck.concreteBags, 'bags', '80 lb bags', undefined, `${deck.footingBagsPerPost} bags per ${deck.footingDiameterIn} in diameter × ${deck.footingDepthIn} in deep round footing, ${deck.concreteBag80lbYieldCuFt.toFixed(2)} cu ft yield per bag; verify soil and frost depth`),
    toMaterial(`${deck.footingDiameterIn} in x ${deck.footingTubeStockIn} in Sonotubes`, 'Structure', deck.footingTubeCount, 'tubes', `${Math.max(1, Math.floor(deck.footingTubeStockIn / deck.footingDepthIn))} footing cuts per tube`, undefined, `${deck.postCount} round footing(s) at ${deck.footingDepthIn} in concrete depth; verify tube use and embedment`),
    toMaterial('Post brackets', 'Hardware', deck.postBases, 'ea', `Compatible with ${deck.postSize} posts`, undefined, 'Approved post base bracket at each footing'),
    toMaterial('Concrete submersible J Anchors', 'Hardware', deck.concreteAnchors, 'ea', '1 per post bracket', undefined, 'Concrete anchor for post base bracket'),
    toMaterial('Joist hangers', 'Hardware', deck.joistHangers, 'ea', fastenerSchedule.stockFor(deck.joistSize), undefined, 'One hanger at each end of every joist. '+fastenerSchedule.noteFor(deck.joistSize)),
    ...(deck.angledJoistHangers > 0 ? [toMaterial('Angled joist hangers', 'Hardware', deck.angledJoistHangers, 'ea', 'Match joist size', undefined, 'Joists landing against angled deck edges') ] : []),
    toMaterial('Hurricane ties', 'Hardware', deck.rafterTies, 'ea', '1 per joist to beam condition', undefined, 'One hurricane tie where each joist bears on each beam'),
    toMaterial(VERSALOK_ORDER_NAME, 'Hardware', versaLokScrews, 'ea', '6 in; approved connection required', undefined,
      'Main and lower tiers: two per support-post connection plus two per selected wood/composite rail-post mount. Shared posts count once. '+VERSALOK_ORDER_NOTE),
    ...(stairConnectorCount?[
      toMaterial(`Simpson Strong-Tie ${LSC_CONNECTOR_MODEL} adjustable stair-stringer connector`,'Hardware',stairConnectorCount,'ea',
        'ZMAX; one at each modeled 2x12 stringer top',undefined,
        'Fits the measured double 2x8 drop header below the rim. Confirm header load path, wood species, exposure, loads and approved installation. '+LSC_INSTALL),
      toMaterial(`Simpson Strong-Tie ${LSC_SCREW_MODEL} #9 × 1½ in SD connector screws`,'Hardware',
        stairConnectorCount*LSC_SCREWS_PER_CONNECTOR,'ea','100-count retail package; exact screw count shown',undefined,
        `${LSC_SCREWS_PER_CONNECTOR} screws per ${LSC_CONNECTOR_MODEL}: 8 into header, 8 into stringer wide face, 1 into stringer narrow face. Follow published placement and rating. ${LSC_SCREW_SCHEDULE}`),
    ]:[]),
    toMaterial('Ledger lateral load brackets', 'Hardware', deck.lateralLoadBrackets, 'ea', 'Every 2 ft on ledger', undefined),
    ...(deck.attachment === 'siding' || deck.attachment === 'brick' ? [toMaterial('1/2 in x 6 in lag screws', 'Hardware', Math.max(1, Math.ceil(deck.houseContactLength)), 'ea', 'W pattern every 12 in', undefined, deck.attachment === 'brick' ? 'Lag screws used with shield anchors for brick lateral attachment; posts/beams remain the gravity support' : 'Ledger to house attachment')] : []),
    ...(deck.attachment === 'brick' ? [toMaterial('1/2 in x 3 in lag shield anchors', 'Hardware', Math.max(1, Math.ceil(deck.houseContactLength)), 'ea', 'One shield anchor per lag', undefined, 'Required where lag screws attach to brick/masonry')] : []),
    toMaterial('Hex head LedgerLOK screws 5 in', 'Hardware', deck.sdsCorners, 'ea', '4 per corner', undefined, 'All band-board corners'),
    toMaterial('Joist tape', 'Hardware', deck.joistTapeLf, 'lf', 'Match roll coverage', undefined, 'Tape joists and band-board top edges'),
    ...(frameFastenerChoice === 'framing-screws'
      ? [toMaterial('3 in exterior framing screws', 'Hardware', Math.max(1, Math.ceil(totalFramingScrewLocations / 365)), 'boxes', '365 per box', undefined,
        'Selected framing screws. Includes '+skirtingFrameScrews+' skirting support screws and '+(foldFlatSupportFasteners?supportAttachmentFasteners:0)+' measured flat picture-frame/breaker support fasteners. Approved connector screws are separate.')]
      : [toMaterial('21 degree 3 in x .120 exterior collated nails with ring shank', 'Hardware',
        Math.max(1,Math.ceil((Math.ceil(totalDeckAreaForNails/200)*1000+
          (foldFlatSupportFasteners?supportAttachmentFasteners:0))/1000)),
        'boxes', '1000 nails per box', undefined,
        'Selected frame assembly nails: 1000 per 200 sq ft of decking plus '+(foldFlatSupportFasteners?supportAttachmentFasteners:0)+' measured flat picture-frame/breaker support attachments. Connector nails are separate.')]),
    ...(ptSurfaceFasteners>0?[toMaterial('2 in exterior pressure-treated deck board screws','Hardware',Math.ceil(ptSurfaceFasteners/365),'boxes','365 screws per box — ordering allowance',undefined,
      `${ptSurfaceFasteners-woodFasciaFastenerAllowance} screws from actual main/lower deck and stair board/support contacts, two per contact, plus ${woodFasciaFastenerAllowance} explicit wood-fascia allowance screws. Confirm selected 2-in screw package yield and approved length; 365 is the existing ordering conversion, not a verified 5-lb yield.`)]:[]),
    ...(syntheticFieldFasteners>0?[toMaterial('2-3/8 in CAMO screws','Hardware',Math.ceil(syntheticFieldFasteners/1750),'boxes','1750 per box',undefined,
      `${syntheticFieldFasteners} field-board fasteners from actual main/lower support contacts. Picture-frame, breaker and stair top-fastened boards are counted with selected trim fasteners. Confirm selected system compatibility and exact installation detail.`)]:[]),
    ...scheduledNails,
    ...(frameFastenerChoice !== 'framing-screws' && skirtingFrameScrews > 0
      ? [toMaterial('3 in exterior framing screws','Hardware',Math.ceil(skirtingFrameScrews/365),'boxes','365 per box',undefined,
          'Separate skirting 2x4 screw boxes; deck framing uses collated nails. '+skirtingFrameScrews+' 3-inch screws required for skirting.')]
      : []),
    ...(skirtingFinishNails > 0
      ? [toMaterial('2 in exterior finish nails - KDAT 1x5 skirting','Hardware',skirtingFinishNails,'nails','2 in stainless/corrosion-compatible exterior finish nails',undefined,
          'Deck and stair skirting finish boards. Fastener locations derive from top/bottom 2x4 support or vertical stud intersections.')]
      : []),
    ...(skirtingFinishScrews > 0
      ? [toMaterial('Manufacturer-approved skirting finish fasteners','Hardware',skirtingFinishScrews,'ea','Match PVC/composite manufacturer and board profile',undefined,
          'Synthetic skirting finish; verify clearance, installation schedule and fastener selection.')]
      : []),
    ...Array.from(trimByFinish).flatMap(([finish,group])=>{
      const qty=group.contacts+group.fascia,color=splitDeckStyle(finish).color;
      const detail=group.contacts+' measured board-contact fasteners plus '+group.fascia+' fascia allowance fasteners. Confirm the matching product for '+finish+'.';
      const row=(name:string)=>toMaterial(name,'Hardware',qty,'ea','Match '+finish,color,detail);
      return trimFastenerChoice==='cortex-fascia'?[row('Cortex color match fascia screws')]:trimFastenerChoice==='plug-system'?[row('Color match screws for plugs'),row('Color match plugs')]:[];
    }),
    ...fasciaPurchase.groups.flatMap(group=>group.stock.length?[withMaterialCutPlan(toMaterial(group.name,group.category,group.stock.length,'boards',
      `12 ft stock; actual ${group.thicknessIn} × ${group.faceIn} in`,splitDeckStyle(group.material).color,
      `${group.cuts.length} actual perimeter/stair fascia or riser cuts, globally packed by compatible material and dressed section. Selected finish: ${group.material}. Includes1/8-in kerf and1/4-in end trim. See cutting list; verify cut profiles before installation.`),group.stock,'Fascia/riser cut plan')]:[]),
  );
  for(const length of [...new Set(stairHeaderStock.stock.map(b=>b.stockLengthFt))]){const boards=stairHeaderStock.stock.filter(b=>b.stockLengthFt===length);materials.push(withMaterialCutPlan(toMaterial('2x8 pressure-treated stair drop header','Stairs',boards.length,'boards',`${length} ft stock`,framingWoodGrade,'Measured two-ply drop header cuts; fastening/load path requires reviewed detail.'),boards,'Stair header cut plan'));}
  for(const tier of fastenerTiers){
    const stringerCuts:SkirtCut[]=tier.model.stairPlacements.flatMap((placement,flight)=>{
      const physical=planConstructionStair(tier.model,placement,tier.height,tier.values);
      if(!physical)return [];
      return physical.stringerStations.map((_,index)=>({
        id:`${tier.id}-ST${(placement.sourceIndex??flight)+1}-SG${index+1}`,
        edgeIndex:placement.edgeIndex??-1,material:'finish' as const,lengthFt:physical.stringerCutLengthFt,
        location:`${tier.id==='L'?'Lower':'Main'} stair ${(placement.sourceIndex??flight)+1}: ${physical.riserCount} risers / ${physical.treads} treads to ${placement.destination?.kind??'unresolved'} at ${physical.destinationFt.toFixed(3)} ft`,
      }));
    });
    if(!stringerCuts.length)continue;
    const packed=packSkirtCuts(stringerCuts,[12,16,20],.125,.375);
    stairFinishIssues.push(...packed.issues.map(issue=>'2x12 stringer: '+issue));
    for(const length of [...new Set(packed.stock.map(board=>board.stockLengthFt))]){
      const stock=packed.stock.filter(board=>board.stockLengthFt===length);
      materials.push(withMaterialCutPlan(toMaterial('2x12 stringers',tier.id==='L'?'Lower tier stairs':'Stairs',stock.length,
        'boards',`${length} ft stock`,framingWoodGrade,
        `${stringerCuts.length} individually identified stringer cuts across ${tier.model.stairPlacements.length} flight(s); 12 in on center. Per-flight rise, run and destination appear in the cutting list.`),
        stock,(tier.id==='L'?'Lower':'Main')+' stair stringer cut plan',.125,.375));
    }
  }

  // Manufacturer-specific rail kits are assembled from the same rail geometry
  // used for the drawing. Generic rail BOMs remain unchanged for other systems.
  const timberTechPlan = inputs.railingSystem === 'timbertech-ire' ? buildTimberTechIRE(deck,inputs,'Main deck',mainRail) : null;
  const lowerTimberTechPlan=lowerDeck&&lowerRail&&timberTechPlan?buildTimberTechIRE(lowerDeck,lowerRailValues,'Lower deck',lowerRail):null;
  const lowerRailingBreakdown=lowerRail?classifyRailing(lowerRail,lowerRailValues):null;
  const lowerRailingPosts=lowerRail?constructionRailPostCount(lowerRail):0;
  const mainStairRailRuns=deck.stairPlacements.flatMap((placement,index)=>
    (['left','right'] as const).filter(side=>side==='left'?
      placement.left??deck.stairRailingLeft:placement.right??deck.stairRailingRight).map(side=>({
        id:`ST${(placement.sourceIndex??index)+1}-${side==='left'?'L':'R'}`,
        lengthFt:placement.destination?.runFt??deck.stairRunFt,
      })));
  const railStockIssues=[...railingBreakdown.levelMix.issues,...railingBreakdown.stairMix.issues,
    ...(lowerRailingBreakdown?[...lowerRailingBreakdown.levelMix.issues,...lowerRailingBreakdown.stairMix.issues]:[])];
  if(!timberTechPlan&&mainRail.levels.some(run=>run.supports?.some(Boolean)))
    railStockIssues.push('Existing cover-column guard supports require review of actual column capacity, anchorage and rail-to-column brackets before ordering or installation.');

  if (timberTechPlan) {
    materials.push(...timberTechPlan.materials);
    if (lowerTimberTechPlan) materials.push(...lowerTimberTechPlan.materials);
  } else if (railingType === 'aluminum') {
    if (railingBreakdown.levelMix.eight) materials.push(toMaterial('8 ft level railing sections', 'Railing', railingBreakdown.levelMix.eight, 'sections', '8 ft sections', 'Top-level straight runs'));
    if (railingBreakdown.levelMix.six) materials.push(toMaterial('6 ft level railing sections', 'Railing', railingBreakdown.levelMix.six, 'sections', '6 ft sections', 'Top-level straight runs'));
    if (railingBreakdown.stairMix.eight) materials.push(toMaterial('8 ft angled railing sections', 'Railing', railingBreakdown.stairMix.eight, 'sections', '8 ft sections', 'Stair-side or angled runs'));
    if (railingBreakdown.stairMix.six) materials.push(toMaterial('6 ft angled railing sections', 'Railing', railingBreakdown.stairMix.six, 'sections', '6 ft sections', 'Stair-side or angled runs'));
    if (railingBreakdown.endLevelPosts) materials.push(toMaterial('End level posts', 'Railing', railingBreakdown.endLevelPosts, 'ea', 'Match railing system', 'Post with only one top-level rail attached'));
    if (railingBreakdown.inlineLevelPosts) materials.push(toMaterial('Inline level posts', 'Railing', railingBreakdown.inlineLevelPosts, 'ea', 'Match railing system', 'Post with two opposite top-level rails attached'));
    if (railingBreakdown.cornerLevelPosts) materials.push(toMaterial('Corner level posts', 'Railing', railingBreakdown.cornerLevelPosts, 'ea', 'Match railing system', 'Post with adjacent top-level rails attached'));
    if (railingBreakdown.stairsLevelToAngledCornerPosts) materials.push(toMaterial('Stairs level-to-angled corner posts', 'Railing', railingBreakdown.stairsLevelToAngledCornerPosts, 'ea', 'Match railing system', 'Top posts where level rail turns onto stair rail'));
    if (railingBreakdown.stairsInlinePosts) materials.push(toMaterial('Stairs inline posts', 'Railing', railingBreakdown.stairsInlinePosts, 'ea', 'Match railing system', 'Intermediate stair-side posts'));
    if (railingBreakdown.stairsEndPosts) materials.push(toMaterial('Stairs end posts', 'Railing', railingBreakdown.stairsEndPosts, 'ea', 'Match railing system', 'Bottom stair-end posts'));
    if (lowerRailingBreakdown) {
      if (lowerRailingBreakdown.levelMix.eight) materials.push(toMaterial('8 ft level railing sections', 'Lower tier railing', lowerRailingBreakdown.levelMix.eight, 'sections', '8 ft sections', 'Lower tier straight runs'));
      if (lowerRailingBreakdown.levelMix.six) materials.push(toMaterial('6 ft level railing sections', 'Lower tier railing', lowerRailingBreakdown.levelMix.six, 'sections', '6 ft sections', 'Lower tier straight runs'));
      if (lowerRailingBreakdown.stairMix.eight) materials.push(toMaterial('8 ft angled railing sections', 'Lower tier railing', lowerRailingBreakdown.stairMix.eight, 'sections', '8 ft sections', 'Lower tier stair-side or angled runs'));
      if (lowerRailingBreakdown.stairMix.six) materials.push(toMaterial('6 ft angled railing sections', 'Lower tier railing', lowerRailingBreakdown.stairMix.six, 'sections', '6 ft sections', 'Lower tier stair-side or angled runs'));
      if (lowerRailingBreakdown.endLevelPosts) materials.push(toMaterial('End level posts', 'Lower tier railing', lowerRailingBreakdown.endLevelPosts, 'ea', 'Match railing system', 'Lower tier posts'));
      if (lowerRailingBreakdown.inlineLevelPosts) materials.push(toMaterial('Inline level posts', 'Lower tier railing', lowerRailingBreakdown.inlineLevelPosts, 'ea', 'Match railing system', 'Lower tier posts'));
      if (lowerRailingBreakdown.cornerLevelPosts) materials.push(toMaterial('Corner level posts', 'Lower tier railing', lowerRailingBreakdown.cornerLevelPosts, 'ea', 'Match railing system', 'Lower tier posts'));
      if (lowerRailingBreakdown.stairsLevelToAngledCornerPosts) materials.push(toMaterial('Stairs level-to-angled corner posts', 'Lower tier railing', lowerRailingBreakdown.stairsLevelToAngledCornerPosts, 'ea', 'Match railing system', 'Lower tier stair top posts'));
      if (lowerRailingBreakdown.stairsInlinePosts) materials.push(toMaterial('Stairs inline posts', 'Lower tier railing', lowerRailingBreakdown.stairsInlinePosts, 'ea', 'Match railing system', 'Lower tier stair posts'));
      if (lowerRailingBreakdown.stairsEndPosts) materials.push(toMaterial('Stairs end posts', 'Lower tier railing', lowerRailingBreakdown.stairsEndPosts, 'ea', 'Match railing system', 'Lower tier bottom stair-end posts'));
    }
  } else if (railingType === 'wood') {
    const levelRailLf = deriveTopRailRuns(deck).reduce((sum, run) => sum + run.length, 0);
    const stairRailLf=mainStairRailRuns.reduce((sum,run)=>sum+run.lengthFt,0);
    const totalWoodRailLf = levelRailLf + stairRailLf;
    const balusterCount = Math.ceil(totalWoodRailLf * 3.1);
    const levelBalusters = Math.ceil(levelRailLf * 3.1);
    const stairBalusters = Math.max(0, balusterCount - levelBalusters);
    const woodRailStock = optimizeStockLength(totalWoodRailLf, [8, 12, 16, 20]);
    if (totalWoodRailLf > 0 && railingPosts) materials.push(toMaterial('4x4 pressure-treated railing posts', 'Railing', Math.ceil(railingPosts / 2), 'boards', '8 ft 4x4 stock', framingWoodGrade, `${railingPosts} rail post cuts total · 2 rail posts per 8 ft 4x4`));
    if (totalWoodRailLf > 0 && lowerRailingPosts) materials.push(toMaterial('4x4 pressure-treated railing posts', 'Lower tier railing', Math.ceil(lowerRailingPosts / 2), 'boards', '8 ft 4x4 stock', framingWoodGrade, `Lower tier: ${lowerRailingPosts} rail post cuts total · 2 rail posts per 8 ft 4x4`));
    if (totalWoodRailLf > 0) materials.push(toMaterial('2x4 pressure-treated top rail', 'Railing', woodRailStock.count, 'boards', `${woodRailStock.stockLength} ft stock`, railingWoodGrade, `${totalWoodRailLf.toFixed(1)} lf rail run · optimized to reduce board count and handling`));
    if (totalWoodRailLf > 0) materials.push(toMaterial('2x4 pressure-treated bottom rail', 'Railing', woodRailStock.count, 'boards', `${woodRailStock.stockLength} ft stock`, railingWoodGrade, `${totalWoodRailLf.toFixed(1)} lf rail run · optimized to reduce board count and handling`));
    if (spindleType === 'wood'||spindleType === 'wood-pickets') {
      if (totalWoodRailLf > 0) materials.push(toMaterial('1.5x1.5 wood balusters', 'Railing', balusterCount, 'ea', 'Wood spindle stock', undefined, 'Approx. 4 in max clear spacing'));
      if (totalWoodRailLf > 0) materials.push(toMaterial('Finish nails', 'Hardware', Math.ceil(balusterCount * 2 / 1200), 'boxes', 'Fasten wood balusters', undefined, `${balusterCount * 2} nail points estimated`));
    } else if (spindleType === 'black-round') {
      if (totalWoodRailLf > 0) materials.push(toMaterial('Black round spindles', 'Railing', balusterCount, 'ea', 'Round aluminum balusters', 'black', 'Approx. 4 in max clear spacing'));
      if (levelBalusters) materials.push(toMaterial('Level round-spindle adapter plugs', 'Railing', levelBalusters * 2, 'ea', 'Top and bottom plug per spindle end', 'black', 'For level wood railing runs'));
      if (stairBalusters) materials.push(toMaterial('Angled round-spindle adapter plugs', 'Railing', stairBalusters * 2, 'ea', 'Top and bottom angled plug per spindle end', 'black', 'For stair wood railing runs'));
    } else {
      if (totalWoodRailLf > 0) materials.push(toMaterial('Vinyl spindles for wood rail', 'Railing', balusterCount, 'ea', 'Vinyl balusters', undefined, 'Approx. 4 in max clear spacing'));
    }
    if (drinkRail && totalWoodRailLf > 0) {
      const requestedSize = String(inputs.woodDrinkRailSize ?? '2x6');
      const railSize = ['5/4x6', '2x6', '2x8', '2x10', '2x12'].includes(requestedSize) ? requestedSize : '2x6';
      if (railSize !== requestedSize) woodDrinkRailIssues.push('Choose a supported pressure-treated drink-rail size.');
      // Preserve actual continuous runs. Do not pretend an unsupported splice
      // exists simply to force a purchase under 20 ft.
      const cuts: SkirtCut[] = [];
      deriveTopRailRuns(deck).forEach((run, i) => cuts.push({
        id: 'WR-LEVEL-' + (i + 1), edgeIndex: -1, material: 'finish',
        lengthFt: run.length, location: 'Level wood drink rail run ' + (i + 1),
      }));
      mainStairRailRuns.forEach(run=>cuts.push({id:'WR-'+run.id,edgeIndex:-1,material:'finish',
        lengthFt:run.lengthFt,location:'Angled wood drink rail '+run.id}));
      const packed = packSkirtCuts(cuts, [8, 12, 16, 20], 0.125, 0.25);
      woodDrinkRailIssues.push(...packed.issues.map((issue) =>
        'Wood drink rail: ' + issue + '. Provide an engineered supported joint or revise the rail run.'));
      [...new Set(packed.stock.map((stock) => stock.stockLengthFt))].forEach((length) => {
        const stock = packed.stock.filter((item) => item.stockLengthFt === length);
        const refs = stock.flatMap((item) => item.cuts.map((cut) => cut.id));
        materials.push(toMaterial(`${railSize} pressure-treated wood drink rail`, 'Railing', stock.length,
          'boards', `${length} ft stock`, railingWoodGrade,
          `Actual cuts: ${refs.join(', ')}. Kerf 1/8 inch and end trimming 1/4 inch per stock included; verify rail support, overhang and attachment.`, refs.join(', ')));
      });
    }
  } else {
    const vinylCompositeRailPosts = railingPosts + lowerRailingPosts;
    if (railingType === 'vinyl-composite' && vinylCompositeRailPosts > 0) materials.push(toMaterial('4x4 pressure-treated railing posts', 'Railing', Math.ceil(vinylCompositeRailPosts / 2), 'boards', '8 ft 4x4 stock', framingWoodGrade, `${vinylCompositeRailPosts} rail post cuts total for vinyl/composite sleeves · 2 rail posts per 8 ft 4x4`));
    if (railingBreakdown.levelMix.eight) materials.push(toMaterial('8 ft vinyl/composite level railing sections', 'Railing', railingBreakdown.levelMix.eight, 'sections', '8 ft sections', undefined, 'Top-level straight runs'));
    if (railingBreakdown.levelMix.six) materials.push(toMaterial('6 ft vinyl/composite level railing sections', 'Railing', railingBreakdown.levelMix.six, 'sections', '6 ft sections', undefined, 'Top-level straight runs'));
    if (railingBreakdown.stairMix.eight) materials.push(toMaterial('8 ft vinyl/composite angled railing sections', 'Railing', railingBreakdown.stairMix.eight, 'sections', '8 ft sections', undefined, 'Stair-side or angled runs'));
    if (railingBreakdown.stairMix.six) materials.push(toMaterial('6 ft vinyl/composite angled railing sections', 'Railing', railingBreakdown.stairMix.six, 'sections', '6 ft sections', undefined, 'Stair-side or angled runs'));
  }
  if (drinkRail && railingType !== 'wood' && !timberTechPlan) {
    const splitRailRunIntoStockCuts = (length: number) => {
      const mix = optimizeRail(length);
      return [
        ...Array.from({ length: mix.eight }, () => 8),
        ...Array.from({ length: mix.six }, () => 6),
      ];
    };
    const drinkRailCuts = [
      ...deriveTopRailRuns(deck).flatMap((run) => splitRailRunIntoStockCuts(run.length)),
      ...mainStairRailRuns.flatMap(run=>splitRailRunIntoStockCuts(run.lengthFt)),
    ];
    const drinkRailLf = drinkRailCuts.reduce((sum, length) => sum + length, 0);
    const drinkStock = optimizeStockCuts(drinkRailCuts, /pressure\s*treated/i.test(drinkRailMaterial) ? [8, 12, 16, 20] : [16, 20]);
    if (drinkStock.count > 0) {
      materials.push(toMaterial(
        `${drinkRailMaterial} drink rail boards`,
        'Railing',
        drinkStock.count,
        'boards',
        `${drinkStock.stockLength} ft stock`,
        drinkRailMaterial === deckingMaterial ? deckingStyleInfo.color : drinkStyleInfo.color,
        `${drinkRailLf.toFixed(1)} lf drink rail across ${drinkRailCuts.length} level/angled railing section cut(s) · optimized from actual product availability (16/20 ft for composite/PVC)`,
      ));
    }
  }
  // Pool actual cut requirements across main/lower deck and stair skirting,
  // but ONLY when the finish SKU, color, trim and saw kerf match. Previously
  // each area bought separate stock and discarded usable offcuts, inflating
  // orders even when a stair skirting cut fits the leftover of a deck course.
  let skirtingFinishPurchased=0;
  const skirtingPurchaseIssues:string[]=[];
  const finishPools=new Map<string,typeof activeSkirtingPlans>();
  const framingPools=new Map<string,typeof activeSkirtingPlans>();
  activeSkirtingPlans.forEach(plan=>{
    materials.push(...plan.materials.filter(item=>item.unit!=='boards'));
    const opt=plan.options;
    const fkey=[opt.material,opt.finishColor,opt.kerfIn,opt.trimIn].join('|');
    const framingKey=[opt.kerfIn,opt.trimIn].join('|');
    const finishGroup=finishPools.get(fkey)??[];
    finishGroup.push(plan);finishPools.set(fkey,finishGroup);
    const frameGroup=framingPools.get(framingKey)??[];
    frameGroup.push(plan);framingPools.set(framingKey,frameGroup);
  });
  for(const plans of finishPools.values()){
    const selected=plans[0].options;
    const cuts=plans.flatMap(plan=>plan.cuts.filter(cut=>cut.material==='finish'));
    const lengthCatalog=selected.material==='kdat'?[8,12,16,20]:[16,20];
    const optimized=packSkirtCuts(cuts,lengthCatalog,selected.kerfIn,selected.trimIn);
    skirtingPurchaseIssues.push(...optimized.issues.map(issue=>'Shared skirting finish: '+issue));
    skirtingFinishPurchased+=optimized.stock.length;
    for(const length of [...new Set(optimized.stock.map(stock=>stock.stockLengthFt))]){
      const bins=optimized.stock.filter(stock=>stock.stockLengthFt===length);
      const refs=bins.flatMap(bin=>bin.cuts.map(cut=>cut.id));
      materials.push(withMaterialCutPlan(toMaterial(
        (selected.material==='kdat'?'1x5 KDAT pressure-treated':selected.material==='pvc'?'PVC':'Composite')+
          ' deck and stair skirting finish',
        'Skirting',bins.length,'boards',length+' ft stock',selected.finishColor,
        'Combined deck / stair / lower tier finish stock for identical SKU. '+
        refs.length+' supported cuts packed with '+selected.kerfIn+' in kerf and '+
        selected.trimIn+' in end trim. Offcuts are reused across rows and stair panels. '+
        'See cutting list for side and course assignments.',
        refs.slice(0,10).join(', ')), bins, 'Deck / stair skirting finish', selected.kerfIn, selected.trimIn));
    }
  }
  for(const plans of framingPools.values()){
    const selected=plans[0].options;
    const cuts=plans.flatMap(plan=>plan.cuts.filter(cut=>cut.material==='2x4'));
    const optimized=packSkirtCuts(cuts,[8,10,12,16,20],selected.kerfIn,selected.trimIn);
    skirtingPurchaseIssues.push(...optimized.issues.map(issue=>'Shared skirting 2x4: '+issue));
    for(const length of [...new Set(optimized.stock.map(stock=>stock.stockLengthFt))]){
      const bins=optimized.stock.filter(stock=>stock.stockLengthFt===length);
      const refs=bins.flatMap(bin=>bin.cuts.map(cut=>cut.id));
      materials.push(withMaterialCutPlan(toMaterial('2x4 ground-contact-rated deck and stair skirting supports',
        'Skirting',bins.length,'boards',length+' ft stock',
        'Ground-contact treatment - confirm grade',
        'Top, bottom and 24 in O.C. uprights packed across matching assemblies. '+
        refs.length+' framing cuts, '+selected.kerfIn+' in kerf and '+
        selected.trimIn+' in trim. See cutting list for support assignments.',
        refs.slice(0,10).join(', ')), bins, 'Deck / stair skirting supports', selected.kerfIn, selected.trimIn));
    }
  }
  // Share the existing length/kerf optimizer across compatible main/lower
  // nailer cuts. The rendered cuts are the purchase authority, not a lf ratio.
  const supportModels=[{id:'M',model:deck},...(lowerDeck?[{id:'L',model:lowerDeck}]:[])];
  const finishSupportIssues=supportModels.flatMap(tier=>tier.model.finishSupport.issues.map(issue=>tier.id+' finish support: '+issue));
  const supportPieces=supportModels.flatMap(tier=>tier.model.finishSupport.pieces.map(piece=>({...piece,id:tier.id+'-'+piece.id})));
  for(const size of [...new Set(supportPieces.map(piece=>piece.nominalSize))]){
    const cuts=supportPieces.filter(piece=>piece.nominalSize===size).map(piece=>({
      id:piece.id,edgeIndex:-1,material:piece.nominalSize,lengthFt:piece.lengthFt,
      location:piece.sourceIds.join(', ')+' · '+(piece.widthFt>=piece.stockWidthFt-1e-7?
        'Full dressed width':'Fit to '+(piece.widthFt*12).toFixed(3)+' in maximum width'),
    }));
    const optimized=packSkirtCuts(cuts,[8,12,16,20]);
    finishSupportIssues.push(...optimized.issues);
    for(const length of [...new Set(optimized.stock.map(board=>board.stockLengthFt))]){
      const boards=optimized.stock.filter(board=>board.stockLengthFt===length);
      const scheduled=boards.flatMap(board=>board.cuts);
      materials.push(withMaterialCutPlan(toMaterial(size+' pressure-treated flat finish support nailers','Structure',
        boards.length,'boards',length+' ft stock',undefined,
        'Wide face horizontal; 1.5 in vertical thickness. Continuous side picture-frame / breaker backing, clear of upright joists and double rims. '+
        scheduled.length+' support cuts. Full dressed widths and fitted edge cuts are shown in the cutting list. '+
        'Includes 1/8 in saw kerf and 1/4 in end trim. Direct attachment to actual rim/joist faces is the default; any explicitly selected carrier detail is listed separately.',
        scheduled.map(cut=>cut.id).join(', ')), boards, 'Flat picture-frame / breaker backing'));
    }
  }
  const carrierPieces=supportModels.flatMap(tier=>tier.model.finishSupport.carriers.map(piece=>({...piece,id:tier.id+'-'+piece.id})));
  for(const size of [...new Set(carrierPieces.map(piece=>piece.nominalSize))]){
    const cuts=carrierPieces.filter(piece=>piece.nominalSize===size).map(piece=>({id:piece.id,edgeIndex:-1,
      material:size,lengthFt:piece.lengthFt,location:piece.bayId+'; carrier top 1.5 in below joist top; supports '+piece.supportedPieceIds.join(', ')}));
    const optimized=packSkirtCuts(cuts,[8,12,16,20]);finishSupportIssues.push(...optimized.issues);
    for(const length of [...new Set(optimized.stock.map(board=>board.stockLengthFt))]){
      const boards=optimized.stock.filter(board=>board.stockLengthFt===length),scheduled=boards.flatMap(board=>board.cuts);
      materials.push(withMaterialCutPlan(toMaterial(size+' pressure-treated lowered finish-support carriers','Structure',
        boards.length,'boards',length+' ft stock',undefined,
        'Transverse blocks beneath continuous flat nailers. Actual ends and stock splices supported; intermediate stations at most 12 in along nailers. '+
        'Dressed depth fits selected joist cavity above dropped beams. '+scheduled.length+' cuts; 1/8 in kerf and 1/4 in end trim. Connection design requires approved job detail.',
        scheduled.map(cut=>cut.id).join(', ')),boards,'Lowered flat-support carriers'));
    }
  }
  if(supportAttachmentFasteners&&!foldFlatSupportFasteners)
    materials.push(toMaterial(FINISH_SUPPORT_SCREW_NAME,'Hardware',supportAttachmentFasteners,'ea',
      fastenerSchedule.flatSpec,undefined,
      'Two per modeled direct face or selected carrier attachment station. Use the entered reviewed product/detail for embedment and edge distances.'));
  materials.push(...gatePlan.materials);
  return {
    summary: [
      { label: 'Skirting', value: activeSkirtingPlans.length
        ?activeSkirtingPlans.map(p=>p.sides.length+' sides').join('; ')+
          ' / '+skirtingFinishPurchased+' optimized shared finish stock boards'
        :'None' },
      ...(gatePlan.gates.length ? [{label:'Gate hardware',value:gatePlan.hinges+' self-closing hinges · '+gatePlan.slideBolts+' slide bolts · '+gatePlan.caneBolts+' cane bolts'}] : []),
      ...(timberTechPlan ? [{label: 'TimberTech railing',value: timberTechPlan.profile+' / '+timberTechPlan.color+' / '+timberTechPlan.panels.length+' panel kits'}] : []),
      { label: 'Framing & footings', value: `${deck.joistSize} joists · ${deck.beamMemberSize} beams · ${deck.postSize} posts · ${deck.footingDiameterIn} in × ${deck.footingDepthIn} in footings` },
      { label: 'Deck area', value: lowerDeck ? `${(deck.area + lowerDeck.area).toFixed(1)} sq ft total` : `${deck.area.toFixed(1)} sq ft` },
      { label: 'Surface', value: useSubfloorDecking ? '4x8x3/4 subfloor sheets, staggered brick pattern' : (deck.boardRun === 'width' ? 'Deck boards parallel to house / stock tracks width' : 'Deck boards perpendicular to house / stock tracks projection') },
      { label: 'Stairs', value: [
        ...deck.stairPlacements.map((placement,index)=>
          `Main ${index+1}: ${placement.destination?.risers??deck.stairRisers} risers / ${placement.destination?.treads??deck.stairTreadsPerRun} treads`),
        ...(lowerDeck?.stairPlacements.map((placement,index)=>
          `Lower ${index+1}: ${placement.destination?.risers??lowerDeck.stairRisers} risers / ${placement.destination?.treads??lowerDeck.stairTreadsPerRun} treads`)??[]),
      ].join('; ')||'No stairs' },
      { label: 'Railing mix', value: `Level ${railingBreakdown.levelMix.six}x6' + ${railingBreakdown.levelMix.eight}x8' · Angled ${railingBreakdown.stairMix.six}x6' + ${railingBreakdown.stairMix.eight}x8'` },
    ],
    materials: consolidateMaterials(materials).filter((item) => item.quantity > 0),
    validationIssues: [
      ...deck.postLayoutIssues.map((issue) => 'Main deck: ' + issue),
      ...finishSupportIssues,
      ...(lowerDeck?lowerTierSelectionIssues(inputs):[]),
      ...(fastenerSchedule.nailIssue?[fastenerSchedule.nailIssue]:[]),
      ...hangerScheduleIssues,
      ...(supportAttachmentFasteners&&fastenerSchedule.flatIssue?[fastenerSchedule.flatIssue]:[]),
      ...stairSupportPlans.flatMap(({id,plan})=>plan.issues.map(i=>id+': '+i)),
      ...stairHeaderStock.issues,
      ...woodDrinkRailIssues,
      ...graspablePlans.flatMap(({tier,plan})=>plan.issues.map(issue=>
        (tier==='L'?'Lower':'Main')+' stair handrail: '+issue)),
      ...stairFinishIssues,
      ...finishStockIssues,
      ...railStockIssues,
      ...framingStockIssues,
      ...skirtingPurchaseIssues,
      ...gatePlan.issues,
      ...(lowerDeck ? lowerDeck.postLayoutIssues.map((issue) => 'Lower deck: ' + issue) : []),
      ...skirtingPlan.issues.map((issue) => 'Main deck skirting: ' + issue),
      ...(lowerSkirtingPlan ? lowerSkirtingPlan.issues.map((issue) => 'Lower skirting: ' + issue) : []),
      ...stairSkirtingPlan.issues.map((issue)=>'Stair skirting: '+issue),
      ...(lowerStairSkirtingPlan ? lowerStairSkirtingPlan.issues.map((issue)=>'Lower stair skirting: '+issue) : []),
      ...(timberTechPlan ? timberTechPlan.issues.map((issue) => 'Main railing: ' + issue) : []),
      ...(lowerTimberTechPlan ? lowerTimberTechPlan.issues.map((issue) => 'Lower railing: ' + issue) : []),
    ],
    orderNotes: [
      deck.attachment === 'brick' ? 'Brick attachment is treated as freestanding, so the house side still needs beam and post support, including beam segments at any inside corner/jut-out.' : 'Siding attachment keeps ledger logic active unless the deck is marked freestanding.',
      deck.stairPlacement.edgeIndex !== null ? `Stairs sit on edge ${deck.stairPlacement.edgeIndex + 1}. Preview now shows tread count, stringer layout, and ${deck.stairRailSideCount === 0 ? 'no stair-side railing' : `${deck.stairRailSideCount} stair-side railing run(s)`} based on the left/right stair railing inputs.` : 'No stair edge is assigned yet in the drawing tool.',
      'Railing optimizer solves each straight run separately, subtracts stair openings from the deck edge, and adds stair-side railing runs when the left/right stair railing inputs are selected.',
      deck.requiredFieldBoardBreaks.length > 0 ? 'Field board run exceeds 20 ft. Add a breaker board to avoid staggered decking; the app no longer shows staggered board seams.' : 'Field decking uses available '+fieldStockLabel+' ft board lengths with breaker boards where selected.',
      lowerDeck ? `Multi-tier deck mode: lower tier is drawn and included in layout/materials at ${feetAndInches(Number(inputs.lowerDeckHeight ?? 0))} high with ${lowerDeck.area.toFixed(1)} sq ft.` : 'Single tier deck mode.',
      deck.beamLines.some((beam) => beam.postMode === 'manual') ? 'Manual post coordinates are authoritative for drawing, footing, post-base, anchor and structural bolt counts; engineer review required.' : 'Automatic post spacing is a preliminary layout only.',
      'Main deck support references: ' + deck.postLocations.map((post) => post.reference + ' at X ' + feetAndInches(post.x) + ', Y ' + feetAndInches(post.y)).join('; '),
      ...deck.postEngineeringNotes,
      ...deck.finishSupport.notes,
      ...stairSupportPlans.flatMap(({id,plan})=>plan.notes.map(n=>id+': '+n)),
      ...(Object.values(unscheduledConnectors).some(count=>count>0)?[
        `Installer purchase hold: no arbitrary connector nails or screws are ordered for ${unscheduledConnectors.skewHangers} skew hangers, ${unscheduledConnectors.postBases} post bases, ${unscheduledConnectors.lateralBrackets} lateral brackets, ${unscheduledConnectors.joistTies} joist/beam ties and ${unscheduledConnectors.straightHangers} straight hangers outside the verified LUS schedule. Confirm each manufacturer model, fastener table, substrate and corrosion finish before the material order; the selected ${connectorFastenerChoice==='approved-screws'?'connector screw':'connector nail'} preference remains editable.`
      ]:[]),
      ...(lowerDeck?lowerDeck.finishSupport.notes.map(note=>'Lower tier: '+note):[]),
      `Concrete volume assumes full-depth round piers and ${deck.concreteBag80lbYieldCuFt.toFixed(2)} cu ft per 80 lb bag; final footing design, soil bearing and frost depth require field/engineer approval.`,
      ...(skirtingPlan.enabled ? skirtingPlan.notes : []),
      ...gatePlan.notes,
      ...(stairSkirtingPlan.enabled ? stairSkirtingPlan.notes : []),
      ...(lowerStairSkirtingPlan?.enabled ? lowerStairSkirtingPlan.notes.map((note)=>'Lower tier: '+note) : []),
      ...(lowerSkirtingPlan?.enabled ? lowerSkirtingPlan.notes.map((note) => 'Lower tier: '+note) : []),
      ...(timberTechPlan ? timberTechPlan.notes : []),
      ...(lowerTimberTechPlan ? lowerTimberTechPlan.notes.map((note) => 'Lower tier: '+note) : []),
      ...(lowerDeck ? ['Lower deck support references: ' + lowerDeck.postLocations.map((post) => post.reference + ' at X ' + feetAndInches(post.x) + ', Y ' + feetAndInches(post.y)).join('; '), ...lowerDeck.postEngineeringNotes] : []),
    ],
  };
}


function sectionChairRailCount(section: { chairRail: boolean; chairRailCount?: number }) {
  if (!section.chairRail) return 0;
  return Math.max(1, Math.round(section.chairRailCount || 1));
}

function sectionDoorHeight(section: Pick<SectionConfig, 'doorType' | 'doorHeight' | 'height'>) {
  if (section.doorType === 'none') return 0;
  return Math.max(0, Math.min(section.height, Number(section.doorHeight || (6 + 8 / 12))));
}

function sectionChairRailHeights(section: Pick<SectionConfig, 'chairRail' | 'chairRailCount' | 'chairRailHeight' | 'kickPanel' | 'kickPanelHeight' | 'height'>) {
  const count = sectionChairRailCount(section);
  if (count <= 0) return [] as number[];
  const kickHeight = section.kickPanel === 'none' ? 0 : Math.min(section.kickPanelHeight, section.kickPanel === 'trim-coil' ? 2 : 4);
  const first = Math.max(kickHeight + 0.25, Math.min(section.height - 0.25, Number(section.chairRailHeight || 3)));
  if (count === 1) return [first];
  const remaining = Math.max(0, section.height - first);
  return Array.from({ length: count }, (_, index) => index === 0 ? first : first + (remaining * index) / (count - 1))
    .filter((value, index, arr) => value > kickHeight + 0.05 && value < section.height - 0.05 && (index === 0 || value - arr[index - 1] > 0.05));
}

function sectionDoorJambHeight(section: Pick<SectionConfig, 'height' | 'doorType' | 'doorHeight' | 'chairRail' | 'chairRailCount' | 'chairRailHeight' | 'kickPanel' | 'kickPanelHeight'>) {
  const firstRail = sectionChairRailHeights(section as SectionConfig)[0];
  if (section.height > 12 && firstRail) return firstRail;
  return section.height;
}


function sectionDoorLeftFeet(section: SectionConfig) {
  const sectionWidthIn = section.width * 12;
  const doorWidthIn = Math.min(sectionDoorWidth(section) * 12, sectionWidthIn);
  if (section.doorType === 'none' || doorWidthIn <= 0) return 0;
  if (section.doorPlacement === 'left') return 0;
  if (section.doorPlacement === 'right') return Math.max(0, sectionWidthIn - doorWidthIn) / 12;
  if (section.doorPlacement === 'custom') return Math.max(0, Math.min(section.doorOffsetInches, sectionWidthIn - doorWidthIn)) / 12;
  return Math.max(0, (sectionWidthIn - doorWidthIn) / 2) / 12;
}

function sectionSpansExcludingDoorCuts(section: SectionConfig) {
  const doorWidth = sectionDoorWidth(section);
  if (section.doorType === 'none' || doorWidth <= 0.01) return [{ start: 0, end: section.width }];
  const left = sectionDoorLeftFeet(section);
  const right = left + doorWidth;
  return [
    ...(left > 0.01 ? [{ start: 0, end: left }] : []),
    ...(right < section.width - 0.01 ? [{ start: right, end: section.width }] : []),
  ].filter((span) => span.end - span.start > 0.05);
}

function sectionUprightPositionsForCuts(section: SectionConfig) {
  const count = Math.max(0, Math.floor(section.uprights || 0));
  const raw = Array.isArray(section.uprightOffsets) ? section.uprightOffsets : [];
  const spans = sectionSpansExcludingDoorCuts(section);
  return Array.from({ length: count }, (_, index) => raw[index] !== undefined ? Number(raw[index]) : ((index + 1) * section.width) / (count + 1))
    .map((x) => Math.max(0, Math.min(section.width, x)))
    .filter((x) => spans.some((span) => x > span.start + 0.05 && x < span.end - 0.05));
}

function receiverSizeLabel(value: string) {
  return value === '1' ? '1 in' : '5/8 in';
}

function screenRollName(screenType: string) {
  if (screenType === 'suntex-90') return 'Suntex 90 screen rolls';
  if (screenType === 'suntex-80') return 'Suntex 80 screen rolls';
  return '17/20 tuff screen rolls';
}

function splineName(screenType: string) {
  return screenType === 'tuff-screen' ? '.315 spline' : '.285 spline';
}

function masonryReceiverScrews(lf: number) {
  return Math.max(0, Math.ceil(lf / 2.5));
}

function metalReceiverScrews(lf: number) {
  return Math.max(0, Math.ceil(lf / 2.5));
}

function clipCountForSection(section: SectionConfig, doorJambHeight: number) {
  const railCount = sectionChairRailCount(section);
  const doorWidth = sectionDoorWidth(section);
  const wallWidthExcludingDoor = Math.max(0, section.width - doorWidth);
  const hasDoor = section.doorType !== 'none' && doorWidth > 0.01;
  const horizontal2x2Runs = railCount + (section.pickets ? 1 : 0) + (section.kickPanel === 'insulated' ? 1 : 0);
  const interiorUprightCount = Math.max(0, section.uprights);
  const sideFrameIntersections = horizontal2x2Runs * 2;
  const interiorUprightIntersections = interiorUprightCount * (2 + horizontal2x2Runs);
  const doorJambIntersections = hasDoor ? 4 : 0;
  const doorMidRailIntersections = hasDoor && doorJambHeight < section.height - 0.05 ? 2 : 0;
  const doorLeafDividerIntersections = 0;
  const centeredWideDoorExtra = hasDoor && wallWidthExcludingDoor > 0.01 ? 0 : 0;
  return sideFrameIntersections + interiorUprightIntersections + doorJambIntersections + doorMidRailIntersections + doorLeafDividerIntersections + centeredWideDoorExtra;
}

function estimateScreenRoom(inputs: EstimateInputs, renaissance: boolean): EstimateResult {
  const sections = parseSections(inputs.sections, 3);
  const screenType = String(inputs.screenType ?? 'suntex-80');
  const screenColor = String(inputs.screenColor ?? 'black');
  const framingColor = String(inputs.framingColor ?? 'white');
  const panelColor = String(inputs.panelColor ?? 'white');
  const receiverSize = receiverSizeLabel(String(inputs.receiverSize ?? '5-8'));
  const materials: MaterialItem[] = [];

  let picketCount = 0;
  let picketStockLf = 0;
  let tekScrewCount = 0;
  let capriClips = 0;
  let bracketCount = 0;
  let panelSqFt = 0;
  let singleDoors = 0;
  let frenchDoors = 0;
  let inswingKits = 0;
  let astragals = 0;
  let woodScrews = 0;
  let concreteScrews = 0;
  let selfTappingScrews = 0;
  let flushMountScrews = 0;
  let trimCoilSqFt = 0;
  const singleDoorSizes: string[] = [];
  const frenchDoorSizes: string[] = [];
  const dogDoorGroups = {
    small: { count: 0, sizes: [] as string[] },
    medium: { count: 0, sizes: [] as string[] },
    large: { count: 0, sizes: [] as string[] },
  } as Record<'small' | 'medium' | 'large', { count: number; sizes: string[] }>;
  let receiverFastenerTubesLf = 0;
  let renaissanceReceiverLf = 0;
  const receiverCuts24: number[] = [];
  const oneByTwoCuts24: number[] = [];
  const twoByTwoCuts24: number[] = [];
  const uChannelCuts24: number[] = [];
  const vGroove1x2Cuts24: number[] = [];
  const vGroove2x2Cuts24: number[] = [];
  const insulatedReceiverCuts24: number[] = [];
  const oneByTwoCustom: number[] = [];
  const twoByTwoCustomGroove: number[] = [];
  const twoByTwoCustomNoGroove: number[] = [];
  const gableSections = parseGableSections(inputs.gableSections, 0);
  const gableReceiverCuts: number[] = [];
  const gableOneByTwoCuts: number[] = [];
  const gableUprightCuts: number[] = [];

  sections.forEach((section) => {
    const doorWidth = sectionDoorWidth(section);
    const doorHeight = sectionDoorHeight(section);
    const hasDoor = section.doorType !== 'none' && doorWidth > 0.01;
    const doorJambHeight = sectionDoorJambHeight(section);
    const spans = sectionSpansExcludingDoorCuts(section);
    const spanLengths = spans.map((span) => Math.max(0, span.end - span.start)).filter((len) => len > 0.05);
    const wallWidthExcludingDoor = spanLengths.reduce((sum, len) => sum + len, 0);
    const kickHeight = section.kickPanel === 'none' ? 0 : Math.min(section.kickPanelHeight, section.kickPanel === 'trim-coil' ? 2 : 4);

    const topReceiverCut = section.width;
    const bottomReceiverCuts = spanLengths;
    const sideReceiverCuts = [section.height, section.height];
    const doorReceiverCuts = hasDoor ? [doorJambHeight, doorJambHeight, doorWidth] : [];
    const receiverCuts = [topReceiverCut, ...bottomReceiverCuts, ...sideReceiverCuts, ...doorReceiverCuts];
    const receiverPerimeter = receiverCuts.reduce((sum, len) => sum + len, 0);
    if (!renaissance) receiverCuts24.push(...receiverCuts);
    if (renaissance) renaissanceReceiverLf += receiverPerimeter;

    const floorMountedReceiverLf = bottomReceiverCuts.reduce((sum, len) => sum + len, 0);
    const wallMountedReceiverLf = sideReceiverCuts.reduce((sum, len) => sum + len, 0) + doorReceiverCuts.reduce((sum, len) => sum + len, 0) + topReceiverCut;
    if (section.floorMount === 'concrete') concreteScrews += masonryReceiverScrews(floorMountedReceiverLf);
    else if (section.floorMount === 'metal') selfTappingScrews += metalReceiverScrews(floorMountedReceiverLf);
    else woodScrews += Math.max(0, Math.ceil(floorMountedReceiverLf / 2.5));
    if (section.wallMount === 'concrete') concreteScrews += masonryReceiverScrews(wallMountedReceiverLf);
    else if (section.wallMount === 'metal') selfTappingScrews += metalReceiverScrews(wallMountedReceiverLf);
    else woodScrews += Math.max(0, Math.ceil(wallMountedReceiverLf / 2.5));

    const chairRailYs = sectionChairRailHeights(section);
    const chairRailClassUsesGroove = section.pickets || section.kickPanel === 'insulated';
    const chairRailCuts = chairRailYs.flatMap(() => spanLengths);
    const picketRailCuts = section.pickets ? spanLengths : [];
    const kickTopCuts = section.kickPanel !== 'none' ? spanLengths : [];
    const uprightCuts = sectionUprightPositionsForCuts(section).map(() => section.height);

    if (renaissance) {
      // Match the Renaissance layout exactly: 1x2 7/8 is the outer perimeter
      // (two sides, one top, and only bottom spans not occupied by a door).
      oneByTwoCustom.push(section.width, section.height, section.height, ...spanLengths);

      // Match visible 2x2 7/8 no-channel lines in the layout.
      twoByTwoCustomNoGroove.push(...uprightCuts);
      if (!chairRailClassUsesGroove) twoByTwoCustomNoGroove.push(...chairRailCuts);
      if (section.kickPanel !== 'none' && !chairRailClassUsesGroove) twoByTwoCustomNoGroove.push(...kickTopCuts);
      if (hasDoor) {
        twoByTwoCustomNoGroove.push(doorJambHeight, doorJambHeight, doorWidth);
        // French doors use an astragal between leaves, not a center 2x2 post.
      }

      // Match visible 2x2 7/8 with-channel lines in the layout.
      if (chairRailClassUsesGroove) twoByTwoCustomGroove.push(...chairRailCuts);
      if (section.kickPanel !== 'none' && chairRailClassUsesGroove) twoByTwoCustomGroove.push(...kickTopCuts);
      twoByTwoCustomGroove.push(...picketRailCuts);
    } else {
      const perimeter1x2Cuts = [section.width, section.height, section.height, ...(section.kickPanel !== 'insulated' ? spanLengths : []), ...(hasDoor ? [doorJambHeight, doorJambHeight, doorWidth] : [])];
      oneByTwoCuts24.push(...perimeter1x2Cuts);
      twoByTwoCuts24.push(...uprightCuts, ...chairRailCuts, ...picketRailCuts);
      const clips = clipCountForSection(section, doorJambHeight);
      capriClips += clips;
      tekScrewCount += clips * 4;
    }

    const perimeter1x2Lf = (renaissance ? [section.width, section.height, section.height, ...spanLengths] : [section.width, section.height, section.height, ...spanLengths]).reduce((sum, len) => sum + len, 0);
    tekScrewCount += Math.ceil(perimeter1x2Lf / 2);

    if (section.pickets) {
      const sectionPickets = spanLengths.reduce((sum, len) => sum + Math.max(0, Math.ceil((len * 12) / 4)), 0);
      picketCount += sectionPickets;
      if (!renaissance) uChannelCuts24.push(...spanLengths, ...spanLengths);
      if (!renaissance) picketStockLf += sectionPickets * 3;
      tekScrewCount += sectionPickets * 2;
    }

    if (section.kickPanel === 'trim-coil' && !renaissance) {
      vGroove1x2Cuts24.push(...spanLengths);
      vGroove2x2Cuts24.push(...spanLengths);
      trimCoilSqFt += wallWidthExcludingDoor * kickHeight;
    }

    if (section.kickPanel === 'insulated') {
      panelSqFt += wallWidthExcludingDoor * kickHeight;
      insulatedReceiverCuts24.push(...spanLengths);
      if (!renaissance) twoByTwoCuts24.push(...spanLengths);
    }

    if (!renaissance && hasDoor) {
      const headerLf = doorWidth;
      twoByTwoCuts24.push(doorJambHeight, doorJambHeight, headerLf);
      if (section.doorType === 'french') twoByTwoCuts24.push(doorHeight);
    }

    if (section.doorType !== 'none') {
      const doorSize = `${feetAndInches(section.doorType === 'french' ? 6 : section.doorWidth)} x ${feetAndInches(sectionDoorHeight(section))}`;
      if (section.dogDoor !== 'none') {
        dogDoorGroups[section.dogDoor].count += 1;
        dogDoorGroups[section.dogDoor].sizes.push(doorSize);
      } else if (section.doorType === 'single') {
        singleDoors += 1;
        singleDoorSizes.push(doorSize);
      } else {
        frenchDoors += 1;
        frenchDoorSizes.push(doorSize);
      }
      if (section.doorSwing === 'inswing') inswingKits += 1;
      if (section.doorType === 'french') astragals += 1;
    }

    if (renaissance) {
      const clips = clipCountForSection(section, doorJambHeight);
      bracketCount += clips;
      flushMountScrews += clips * 4;
    }
  });

  const totalDoorArea = sections.reduce((sum, section) => sum + sectionDoorWidth(section) * sectionDoorHeight(section), 0);
  const dogDoorRows = (['small', 'medium', 'large'] as const).flatMap((size) => {
    const group = dogDoorGroups[size];
    if (!group.count) return [];
    const label = `${size[0].toUpperCase()}${size.slice(1)} dog door`;
    return [toMaterial(label, 'Doors', group.count, 'ea', group.sizes[0] || 'Per selected door', framingColor, group.sizes.join(', ') || undefined)];
  });
  const screenSf = Math.max(0, sections.reduce((sum, section) => sum + (section.width * section.height), 0) - panelSqFt - totalDoorArea);
  const screenRolls = Math.max(1, Math.ceil(screenSf / 1000));
  const spline = splineName(screenType);

  const gableCutsFromStyle = (gable: { width: number; height: number; style: string; uprights?: number }) => {
    const half = gable.width / 2;
    const rafter = Math.sqrt(half ** 2 + gable.height ** 2);
    const receiverPerimeterCuts = [half, rafter, half, rafter];
    const screenFrameCuts = [...receiverPerimeterCuts];
    const braceDiag = Math.sqrt((half * 0.42) ** 2 + (gable.height * 0.45) ** 2);
    switch (gable.style) {
      case 'king-post':
        screenFrameCuts.push(gable.height, gable.height);
        break;
      case 'tied-king-post':
        screenFrameCuts.push(braceDiag, braceDiag, braceDiag, braceDiag, gable.height * 0.55, gable.height * 0.55);
        break;
      case 'braced-king-post':
        screenFrameCuts.push(braceDiag, braceDiag, braceDiag, braceDiag, braceDiag, braceDiag, gable.height * 0.55, gable.height * 0.55);
        break;
      case 'queen-king-post':
        screenFrameCuts.push(gable.height, gable.height, half * 0.2, half * 0.2, half * 0.2, half * 0.2);
        break;
      case 'none':
      default:
        break;
    }
    const uprightCuts: number[] = [];
    const uprightScreenFrameCuts: number[] = [];
    const uprightCount = Math.max(0, Math.floor(gable.uprights ?? 0));
    for (let i = 1; i <= uprightCount; i += 1) {
      const x = (gable.width * i) / (uprightCount + 1);
      const localHeight = x <= half ? (gable.height * x) / half : (gable.height * (gable.width - x)) / half;
      if (localHeight > 0.05) {
        uprightCuts.push(localHeight);
        uprightScreenFrameCuts.push(localHeight, localHeight);
      }
    }
    screenFrameCuts.push(...uprightScreenFrameCuts);
    return { receiverPerimeterCuts, screenFrameCuts, uprightCuts };
  };

  gableSections.forEach((gable) => {
    if (gable.width <= 0 || gable.height <= 0) return;
    const { receiverPerimeterCuts, screenFrameCuts, uprightCuts } = gableCutsFromStyle(gable);
    const half = gable.width / 2;
    const rafter = Math.sqrt(half ** 2 + gable.height ** 2);
    const connectionCount = receiverPerimeterCuts.length + (screenFrameCuts.length - receiverPerimeterCuts.length) / 2 + uprightCuts.length;
    const addFasteners = (mount: string, lf: number) => {
      if (mount === 'concrete') concreteScrews += masonryReceiverScrews(lf);
      else if (mount === 'metal') selfTappingScrews += metalReceiverScrews(lf);
      else woodScrews += Math.max(0, Math.ceil(lf / 2.5));
    };
    addFasteners(gable.mountingSurface, gable.width);
    addFasteners(gable.sideMount, rafter * 2);
    const gableReceiverLf = receiverPerimeterCuts.reduce((sum, len) => sum + len, 0);
    if (renaissance) renaissanceReceiverLf += gableReceiverLf;
    if (renaissance) {
      gableOneByTwoCuts.push(...screenFrameCuts);
      gableUprightCuts.push(...uprightCuts);
      bracketCount += connectionCount;
      flushMountScrews += connectionCount * 4;
    } else {
      gableReceiverCuts.push(...receiverPerimeterCuts);
      gableOneByTwoCuts.push(...screenFrameCuts);
      gableUprightCuts.push(...uprightCuts);
      capriClips += connectionCount;
      tekScrewCount += connectionCount * 4;
    }
  });

  receiverFastenerTubesLf += renaissance ? renaissanceReceiverLf : totalCutLength([...receiverCuts24, ...gableReceiverCuts]);
  const sealantTubes = Math.max(1, Math.ceil(receiverFastenerTubesLf / 24));

  if (renaissance) {

    addCustomCutGroups(materials, '1x2 7/8', 'Frame', oneByTwoCustom, 'perimeter pieces');
    addCustomCutGroups(materials, '2x2 7/8 no-channel', 'Frame', twoByTwoCustomNoGroove, 'uprights, chair rail only, and door framing');
    addCustomCutGroups(materials, '2x2 7/8 with channel', 'Frame', twoByTwoCustomGroove, 'pickets and insulated kick panel');
    materials.push(
      toMaterial('Dolce connection clips with covers', 'Hardware', bracketCount, 'ea', 'Bracket system', undefined, undefined),
      toMaterial('Counter sunk self-tapping screws', 'Hardware', flushMountScrews, 'ea', '4 per bracket', undefined, undefined),
      toMaterial('Pickets 36 in', 'Railing', picketCount, 'ea', 'Precut 36 in', undefined, undefined),
      toMaterial('Insulated panel sheets', 'Panel', Math.ceil(panelSqFt / 40), 'sheets', '4x10 sheets', panelColor, `${panelSqFt.toFixed(1)} sq ft total`),
      toMaterial(screenRollName(screenType), 'Screen', screenRolls, 'rolls', '10 ft x 100 ft', screenColor, `${screenSf.toFixed(1)} sq ft net screen`),
      toMaterial(spline, 'Screen', screenRolls, 'rolls', '1 per screen roll', 'black', undefined),
      toMaterial('NovaFlex', 'Hardware', sealantTubes, 'tubes', '1 tube per 24 lf of receiver', undefined, `${receiverFastenerTubesLf.toFixed(1)} lf receiver perimeter`),
      toMaterial('Single doors', 'Doors', singleDoors, 'ea', singleDoorSizes[0] || `Default ${feetAndInches(3)} x ${feetAndInches(6 + 8 / 12)}`, framingColor, singleDoorSizes.join(', ') || undefined),
      toMaterial('French doors', 'Doors', frenchDoors, 'sets', frenchDoorSizes[0] || `Double leaf · opening ${feetAndInches(6)} x ${feetAndInches(6 + 8 / 12)}`, framingColor, frenchDoorSizes.map((size) => `opening ${size}`).join(', ') || undefined),
      ...dogDoorRows,
      toMaterial('Inswing kits', 'Doors', inswingKits, 'ea', 'Hydraulic jack kit', undefined, undefined),
      toMaterial('Astragals', 'Doors', astragals, 'ea', 'French door center', undefined, undefined),
      toMaterial('Concrete screws', 'Hardware', concreteScrews, 'ea', 'Approx. 1 every 2.5 ft of receiver on masonry', framingColor, undefined),
      toMaterial('Wood screws', 'Hardware', woodScrews, 'ea', 'Wood mounts', framingColor, undefined),
    );
  } else {
    add24FtStockFromCuts(materials, `${receiverSize} receiver`, 'Frame', [...receiverCuts24, ...insulatedReceiverCuts24], `includes extra receiver for insulated kick panel`);
    add24FtStockFromCuts(materials, '1x2', 'Frame', oneByTwoCuts24, 'perimeter inside receiver');
    add24FtStockFromCuts(materials, '2x2', 'Frame', twoByTwoCuts24, 'uprights, chair rail, kick-panel top, and door framing');
    add24FtStockFromCuts(materials, 'U-channel', 'Railing', uChannelCuts24, 'Top and bottom of picket runs');
    add24FtStockFromCuts(materials, '1x2 V-groove', 'Kick panel', vGroove1x2Cuts24, 'Trim coil kick panel only');
    add24FtStockFromCuts(materials, '2x2 V-groove', 'Kick panel', vGroove2x2Cuts24, 'Trim coil kick panel only');
    materials.push(
      toMaterial('Capri clips', 'Hardware', capriClips, 'ea', '50 per box', undefined, undefined),
      toMaterial('Tek screws', 'Hardware', tekScrewCount + selfTappingScrews, 'ea', 'Approx. every 2 ft + Capri clips + metal-mount screws', undefined, undefined),
      toMaterial('Pickets 36 in cut pieces', 'Railing', picketCount, 'ea', 'Field cut', undefined, undefined),
      toMaterial('24 ft picket stock', 'Railing', packStockCuts(Array.from({ length: picketCount }, () => 3)).length, 'sticks', '24 ft stock', undefined, `${picketStockLf.toFixed(1)} lf total picket stock`),
      toMaterial('Insulated panel sheets', 'Panel', Math.ceil(panelSqFt / 40), 'sheets', '4x10 sheets', panelColor, `${panelSqFt.toFixed(1)} sq ft total`),
      toMaterial(screenRollName(screenType), 'Screen', screenRolls, 'rolls', '10 ft x 100 ft', screenColor, `${screenSf.toFixed(1)} sq ft net screen`),
      toMaterial(spline, 'Screen', screenRolls, 'rolls', '1 per screen roll', 'black', undefined),
      toMaterial('NovaFlex', 'Hardware', sealantTubes, 'tubes', '1 tube per 24 ft receiver', undefined, `${receiverFastenerTubesLf.toFixed(1)} lf receiver perimeter`),
      toMaterial('Single doors', 'Doors', singleDoors, 'ea', singleDoorSizes[0] || `Default ${feetAndInches(3)} x ${feetAndInches(6 + 8 / 12)}`, framingColor, singleDoorSizes.join(', ') || undefined),
      toMaterial('French doors', 'Doors', frenchDoors, 'sets', frenchDoorSizes[0] || `Double leaf · opening ${feetAndInches(6)} x ${feetAndInches(6 + 8 / 12)}`, framingColor, frenchDoorSizes.map((size) => `opening ${size}`).join(', ') || undefined),
      ...dogDoorRows,
      toMaterial('Inswing kits', 'Doors', inswingKits, 'ea', 'Hydraulic jack kit', undefined, undefined),
      toMaterial('Astragals', 'Doors', astragals, 'ea', 'French door center', undefined, undefined),
      ...(trimCoilSqFt > 0 ? [toMaterial('Trim coil', 'Kick panel', Math.ceil(trimCoilSqFt), 'sq ft', 'Field cut coil stock', panelColor, `${trimCoilSqFt.toFixed(1)} sq ft total`)] : []),
      toMaterial('Concrete screws', 'Hardware', concreteScrews, 'ea', 'Approx. 1 every 2.5 ft of receiver on masonry', framingColor, undefined),
      toMaterial('Wood screws', 'Hardware', woodScrews, 'ea', 'Wood mounts', framingColor, undefined),
    );
  }

  const assignColor = (item: MaterialItem, names: string[], color: string) => {
    if (names.some((name) => item.name.toLowerCase().includes(name))) item.color = color;
  };

  if (gableSections.length) {
    if (renaissance) {
      addCustomCutGroups(materials, 'Gable 1x2 7/8', 'Gable', gableOneByTwoCuts, 'gable screen framing around wood members');
      addCustomCutGroups(materials, 'Gable 2x2 7/8', 'Gable', gableUprightCuts, 'gable uprights');
    } else {
      add24FtStockFromCuts(materials, `${receiverSize} gable receiver`, 'Gable', gableReceiverCuts, 'gable screen framing receiver');
      add24FtStockFromCuts(materials, 'Gable 1x2', 'Gable', gableOneByTwoCuts, 'gable screen framing 1x2');
      add24FtStockFromCuts(materials, 'Gable 2x2 uprights', 'Gable', gableUprightCuts, 'gable uprights');
    }
  }


  materials.forEach((item) => {
    if (!item.color) item.color = framingColor;
    assignColor(item, ['receiver', '1x2', '2x2', 'gable receiver', 'gable 1x2', 'gable 2x2', 'u-channel', 'capri', 'tek screw', 'counter sunk self-tapping screw', 'dolce connection clip', 'wood screw', 'concrete screw', 'single door', 'french door', 'astragal', 'dog door'], framingColor);
    assignColor(item, ['insulated panel sheets', 'trim coil'], panelColor);
    assignColor(item, ['screen roll'], screenColor);
    assignColor(item, ['spline'], 'black');
  });
  return {
    summary: [
      { label: 'Sections', value: `${sections.length}` },
      { label: 'Screen area', value: `${screenSf.toFixed(1)} sq ft` },
      { label: 'Doors', value: `${singleDoors} single · ${frenchDoors} french` },
      { label: 'Mounting mix', value: `${sections.filter((s) => s.floorMount === 'concrete').length} concrete floor · ${sections.filter((s) => s.wallMount === 'concrete').length} masonry walls` },
      ...(gableSections.length ? [{ label: 'Gables', value: `${gableSections.length} section(s)` }] : []),
    ],
    materials: consolidateMaterials(materials).filter((item) => item.quantity > 0),
    orderNotes: [
      renaissance ? 'Renaissance output is cut-list driven: 1x2 7/8 and 2x2 7/8 members are grouped by exact required length.' : 'Standard screen output groups framing into 24 ft stock so it matches field ordering.',
      'Door openings subtract infill across the opening, then add receiver, 1x2, and jamb/header framing back in around the door opening.',
      'New sections inherit the first section so repeated bays are faster to build out, but every section stays editable.',
    ],
  };
}


function estimateSunroom(inputs: EstimateInputs): EstimateResult {
  const system = String(inputs.roomSystem ?? '3-thermal');
  const isThreeIn = system === '3-thermal';
  const buildMode = String(inputs.buildMode ?? 'existing-structure');
  const framingColor = String(inputs.framingColor ?? inputs.roomColor ?? 'white');
  const panelColor = String(inputs.panelColor ?? framingColor);
  const windowColor = String(inputs.windowColor ?? framingColor);
  const sections = parseSunroomSections(inputs.sunroomSections, 3);
  const frontWidth = sections.reduce((sum, section) => sum + section.width, 0);
  const roomHeight = Math.max(...sections.map((section) => section.height), 0);
  const extrusionName = (three: string, two: string) => isThreeIn ? three : two;
  const materials: MaterialItem[] = [];
  const cutGroups = {
    base: [] as number[],
    receiver: [] as number[],
    topCap: [] as number[],
    hBeam: [] as number[],
    drc: [] as number[],
    chase: [] as number[],
    wallPanelArea: 0,
  };
  let doorSingles32 = 0;
  let doorSingles36 = 0;
  let doorSliders = 0;
  const customWindows:Array<EliteGlazingOpening&{label:string}> = [];
  let sealantLf = 0;
  const fastenerLf: Record<'wood' | 'metal' | 'concrete', number> = { wood: 0, metal: 0, concrete: 0 };

  // Shared with Admin layout and Sales 3D, so openings and upright stations
  // do not drift when the same SunroomSectionConfig is edited in either mode.
  const isWindowZone=isSunroomWindowKind;
  const doorWidthFeet=sunroomDoorWidthFeet;
  const doorOffsetFeet=sunroomDoorLeftFeet;
  const horizontalSpansExcludingDoor=sunroomSpansExcludingDoor;
  const horizontalVisibleWidths=(section:typeof sections[number])=>
    horizontalSpansExcludingDoor(section).map(span=>normalizeCutLength(span.end-span.start))
      .filter(length=>length>.01);
  const addVisibleHorizontal = (target: number[], section: typeof sections[number], piecesPerSpan = 1) => {
    horizontalVisibleWidths(section).forEach((width) => {
      for (let index = 0; index < piecesPerSpan; index += 1) target.push(width);
    });
  };
  const addFasteners = (surface: 'wood' | 'metal' | 'concrete' | 'unverified', length: number) => {
    if(surface==='unverified')return;
    if (length > 0) fastenerLf[surface] += length;
  };

  sections.forEach((section) => {
    const doorWidth = doorWidthFeet(section);
    const usableWidth = Math.max(0, section.width - doorWidth);
    const doorOffset = doorOffsetFeet(section);
    const touchesLeft = section.doorType !== 'none' && doorOffset <= 0.01;
    const touchesRight = section.doorType !== 'none' && doorOffset + doorWidth >= section.width - 0.01;
    const transomNeeded = sunroomHasTransom(section);
    const kickHeight = sunroomKickHeightFt(section);
    const mainHeight = Math.max(0,sunroomMainTopFt(section)-kickHeight);
    const roofLeft = sunroomRoofTopFtAt(section,0);
    const roofRight = sunroomRoofTopFtAt(section,section.width);
    const slopedRoofCut = sunroomRoofCapLengthFt(section);

    // Layout-matched perimeter pieces. These are the always-visible red and
    // purple vertical lines drawn at the outside of every section.
    // The bottom channel stops at a door threshold. The pitched top cap and
    // receiver are true sloping lengths, not a flat horizontal projection.
    addVisibleHorizontal(cutGroups.base,section);
    cutGroups.topCap.push(slopedRoofCut);
    cutGroups.receiver.push(roofLeft,roofRight);
    cutGroups.drc.push(roofLeft,roofRight);

    // Layout top receiver: red line across the top whenever the section has a
    // window zone or transom. It is a full-width piece, even when a door is at an edge.
    if (section.mainSection !== 'panel' || transomNeeded) {
      cutGroups.receiver.push(slopedRoofCut);
    }

    // Upright H-beams and their DRC are placed only in the remaining opening
    // space after subtracting the door, using the same allocation as the layout.
    sunroomUprightMembers(section).forEach(({lengthFt}) => {
      if (lengthFt > 0) {
        cutGroups.hBeam.push(lengthFt);
        cutGroups.drc.push(lengthFt,lengthFt);
        if (section.electricChase) cutGroups.chase.push(lengthFt);
      }
    });

    // The two main horizontal breaks are ONE physical H-beam apiece.
    // Never double-count an H merely because an upright stops at the break.

    // Main/kick horizontal break. Count the exact red/purple line types the
    // layout draws, but as actual non-door cut pieces instead of a single gross width.
    if (section.kickSection !== 'none') {
      const kickWindow = isWindowZone(section.kickSection);
      const mainWindow = isWindowZone(section.mainSection);
      if (kickWindow && mainWindow) {
        addVisibleHorizontal(cutGroups.hBeam, section);
        addVisibleHorizontal(cutGroups.drc, section, 2);
        addVisibleHorizontal(cutGroups.receiver, section); // bottom receiver for window kick zone
      } else if (kickWindow && !mainWindow) {
        addVisibleHorizontal(cutGroups.hBeam, section);
        addVisibleHorizontal(cutGroups.drc, section); // DRC fits into the H-beam on the kick-window side
        addVisibleHorizontal(cutGroups.receiver, section); // bottom receiver for the kick window/base side
      } else if (!kickWindow && mainWindow) {
        addVisibleHorizontal(cutGroups.hBeam, section);
        addVisibleHorizontal(cutGroups.drc, section); // DRC fits into the H-beam; receiver does not
      } else {
        addVisibleHorizontal(cutGroups.hBeam, section);
      }
    }

    // Transom horizontal break. Same rule as the layout: window-to-window gets
    // DRC on both sides; window-to-panel gets receiver on the window side.
    if (transomNeeded) {
      const mainWindow = isWindowZone(section.mainSection);
      const transomWindow = isWindowZone(section.transomType);
      if (mainWindow && transomWindow) {
        addVisibleHorizontal(cutGroups.hBeam, section);
        addVisibleHorizontal(cutGroups.drc, section, 2);
      } else if ((mainWindow && !transomWindow) || (!mainWindow && transomWindow)) {
        addVisibleHorizontal(cutGroups.hBeam, section);
        addVisibleHorizontal(cutGroups.drc, section); // DRC fits into the H-beam between transom/main zones
      } else {
        addVisibleHorizontal(cutGroups.hBeam, section);
      }
    }

    if (transomNeeded && section.doorType!=='none' &&
        sunroomMainTopFt(section)>6+8/12+.01) {
      // The level transom separator CONTINUES OVER the door. The normal
      // horizontal cut function intentionally excludes the entry below it.
      cutGroups.hBeam.push(doorWidth);
      const overDoorTransomWindow=isWindowZone(section.transomType);
      if (overDoorTransomWindow && section.doorAboveSection==='window')
        cutGroups.drc.push(doorWidth,doorWidth);
      else if(overDoorTransomWindow||section.doorAboveSection==='window')
        cutGroups.drc.push(doorWidth);
    }

    // Infill material is based on the same visible non-door spans used above.
    if (section.mainSection === 'panel') {
      cutGroups.wallPanelArea += usableWidth * mainHeight;
    }
    if (section.kickSection === 'panel' || section.kickSection === 'insulated') {
      cutGroups.wallPanelArea += usableWidth * kickHeight;
    }
    if (transomNeeded && !isWindowZone(section.transomType)) {
      // A trapezoid/triangle is area under one continuous roof slope. The
      // transom can also continue over a door; its area is not just the
      // non-door side bays.
      cutGroups.wallPanelArea += sunroomTransomPanelAreaFt2(section);
    }

    if (section.doorType !== 'none') {
      const doorHeight = 6 + 8 / 12;
      const aboveDoorHeight = Math.max(0,sunroomMainTopFt(section)-doorHeight);
      // Door jamb H-beams run full section height so they tie into the top cap.
      if (!touchesLeft) cutGroups.hBeam.push(sunroomRoofTopFtAt(section,doorOffset));
      if (!touchesRight) cutGroups.hBeam.push(sunroomRoofTopFtAt(section,doorOffset+doorWidth));
      cutGroups.hBeam.push(doorWidth);
      // Purple DRC shown at the door jambs/header. Edge-mounted doors reuse the
      // already-counted edge DRC and receiver on the side touching the opening edge.
      cutGroups.drc.push(doorWidth, doorWidth);
      if (!touchesLeft) {
        const cut=sunroomRoofTopFtAt(section,doorOffset);
        cutGroups.drc.push(cut,cut);
      }
      if (!touchesRight) {
        const cut=sunroomRoofTopFtAt(section,doorOffset+doorWidth);
        cutGroups.drc.push(cut,cut);
      }
      if (aboveDoorHeight > 0) {
        if (section.doorAboveSection === 'window') cutGroups.receiver.push(doorWidth);
        if (section.doorAboveSection === 'panel') cutGroups.wallPanelArea += doorWidth * aboveDoorHeight;
      }
      if (section.doorType === 'single'){
        if(section.doorWidthIn===32)doorSingles32+=1;else doorSingles36+=1;
      }else doorSliders+=1;
    }

    sealantLf += section.width + slopedRoofCut + roofLeft + roofRight;
    addFasteners(section.bottomAttach,usableWidth);
    addFasteners(section.topAttach,slopedRoofCut);
    addFasteners(section.leftAttach,roofLeft);
    addFasteners(section.rightAttach,roofRight);
    customWindows.push(...sunroomWindowOpenings(section).map(opening=>({
      ...opening,label:section.label,
    })));
  });

  const add24 = (name: string, category: string, lengths: number[], notes?: string) => {
    add24FtStockFromCuts(materials, name, category, lengths, notes);
  };
  add24(extrusionName('Base channel with weep', 'Cabana base / base channel'), 'Sunroom frame', cutGroups.base, 'perimeter base');
  add24(extrusionName('Receiving channel', 'Receiving channel'), 'Sunroom frame', cutGroups.receiver, 'red layout lines counted as individual full-height edge pieces and visible horizontal pieces');
  add24(extrusionName('Top cap, flat', 'Top cap'), 'Sunroom frame', cutGroups.topCap, 'perimeter cap');
  add24(extrusionName('H-beam', 'H-beam'), 'Sunroom frame', cutGroups.hBeam, 'uprights and horizontal dividers');
  add24(extrusionName('DRC', 'DRC'), 'Sunroom frame', cutGroups.drc, 'purple layout lines counted as individual edge, upright, divider, and door pieces');
  if (cutGroups.chase.length) add24(extrusionName('Channel with chase & snap', 'Channel with chase'), 'Sunroom frame', cutGroups.chase, 'electric chase enabled in selected sections');
  if (buildMode === 'new-structure') materials.push(toMaterial(extrusionName('Corner post', 'Corner post'), 'Sunroom frame', 2, 'ea', isThreeIn ? '8 ft or 25 ft stock' : '8 ft or 24 ft stock', framingColor, 'Only for build-from-scratch corners'));
  if (cutGroups.wallPanelArea > 0) materials.push(toMaterial('Wall panel stock', 'Sunroom panels', Math.ceil(cutGroups.wallPanelArea / 40), 'panels', isThreeIn ? '4x10 panel stock' : 'Cut from 24 ft stock', panelColor, `${cutGroups.wallPanelArea.toFixed(1)} sq ft panel fill`));
  if (doorSingles36) materials.push(toMaterial('Elite Prime Full View outswing entry 36 in x 80 in', 'Doors', doorSingles36, 'ea', 'Factory unit - validate handing and vendor profile', windowColor, 'Full-height clear view. Confirm glazing, jamb, approved Elite adapter, deadbolt/hinge hand and opening with supplier.'));
  if (doorSingles32) materials.push(toMaterial('Elite Prime Full View outswing entry 32 in x 80 in', 'Doors', doorSingles32, 'ea', 'Factory unit - validate handing and vendor profile', windowColor, 'Full-height clear view. Confirm glazing, jamb, approved Elite adapter, deadbolt/hinge hand and opening with supplier.'));
  if (doorSliders) materials.push(toMaterial('Legacy sliding glass door 6 ft x 80 in', 'Doors', doorSliders, 'ea', 'Confirm exact manufacturer unit', windowColor, 'Legacy Admin section choice; not the Elite Prime single outswing door.'));
  const windowLabels:Record<string,string>={
    'horizontal-sliders':'Horizontal slider','double-horizontal-sliders':'Double horizontal slider',
    'vertical-sliders':'Vertical slider','casement':'Casement',
    'picture-window':'Fixed picture',
  };
  // Custom manufactured openings are a selection schedule, NEVER an invented
  // ready-to-order net glass size. The supplier subtracts extrusion/sash reveals.
  for(const opening of customWindows){
    const width=opening.end-opening.start;
    // A triangular transom terminates at zero rise: keep that factory
    // opening when its taller side is nonzero.
    if(width<.25||Math.max(opening.topLeftFt,opening.topRightFt)-opening.bottomFt<.25)continue;
    if(width>SUNROOM_WINDOW_MAX_FT+1e-7||Math.max(opening.topLeftFt,opening.topRightFt)-opening.bottomFt>SUNROOM_WINDOW_MAX_FT+1e-7){
      materials.push(toMaterial('Oversize '+windowLabels[opening.style]+' - revise section height', 'Sunroom windows - design hold',1,'Not orderable under 6 ft gross design limit',windowColor,opening.label+' / '+opening.zone+'; adjust horizontal head or kick/transom height.'));continue;
    }
    materials.push(toMaterial('Clear insulated glass - '+windowLabels[opening.style],
      'Sunroom windows - verify shop dimensions',1,'opening',
      'Gross opening - confirm net daylight and factory unit',
      windowColor,opening.label+' / '+opening.zone+
      ': '+width.toFixed(2)+' ft gross width, '+(opening.topLeftFt-opening.bottomFt).toFixed(2)+
      ' / '+(opening.topRightFt-opening.bottomFt).toFixed(2)+' ft gross left/right height. '+
      'Glass thickness, Low-E/tempering, max sash span and production sizes require vendor approval.'));
  }
  materials.push(toMaterial('Novaflex caulking', 'Sealants', Math.max(1, Math.ceil(sealantLf / 10)), 'tubes', '1 tube per 10 lf perimeter', framingColor, `${sealantLf.toFixed(1)} lf opening / section perimeter`));
  if (fastenerLf.wood > 0) materials.push(toMaterial('1 1/8 in wood screws', 'Hardware', Math.ceil(fastenerLf.wood / 2.5), 'ea', 'Fasteners every 2.5 ft', undefined, `${fastenerLf.wood.toFixed(1)} lf attaching to wood`));
  if (fastenerLf.metal > 0) materials.push(toMaterial('3/4 in tek screws', 'Hardware', Math.ceil(fastenerLf.metal / 2.5), 'ea', 'Fasteners every 2.5 ft', undefined, `${fastenerLf.metal.toFixed(1)} lf attaching to metal`));
  if (fastenerLf.concrete > 0) materials.push(toMaterial('1 1/2 in Tapcon screws', 'Hardware', Math.ceil(fastenerLf.concrete / 2.5), 'ea', 'Fasteners every 2.5 ft', undefined, `${fastenerLf.concrete.toFixed(1)} lf attaching to concrete`));

  materials.forEach((item) => {
    const lower = item.name.toLowerCase();
    if (lower.includes('receiving channel') || lower.includes('drc')) item.color = windowColor;
    else if (lower.includes('wall panel stock')) item.color = panelColor;
    else if (lower.includes('base channel') || lower.includes('top cap') || lower.includes('h-beam') || lower.includes('corner post') || lower.includes('channel with chase')) item.color = framingColor;
  });

  return {
    summary: [
      { label: 'System', value: isThreeIn ? '3 in thermally broken' : '2 in non-thermal' },
      { label: 'Sections', value: `${sections.length} front sections · ${frontWidth.toFixed(1)} lf` },
      { label: 'Room height', value: feetAndInches(roomHeight) },
      { label: 'Structure', value: buildMode === 'existing-structure' ? 'Existing structure' : 'Build from scratch' },
    ],
    materials: materials.filter((item) => item.quantity > 0),
    orderNotes: [
      buildMode === 'existing-structure' ? 'Existing-structure mode avoids unnecessary corner-post assumptions.' : 'Build-from-scratch mode adds corner-post assumptions.',
      'Sunroom receiving channel and DRC are now taken from the same red/purple section pieces used in the layout and packed as individual 24 ft stock cuts.',
      'Door openings subtract horizontal pieces through the door width, while top receivers and side edge receiver/DRC remain full pieces where the layout shows them.',
      'Glazing rows list gross custom opening sizes only, not approved glass order dimensions; confirm clear insulated glass thickness, safety glazing, thermal compatibility and Elite Prime Full View Z-bar/adapter with ABC Supply/Elite.',
    ],
  };
}



function parseWoodShape(raw: string | number | boolean | undefined, width: number, projection: number) {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 3) return parsed as { x: number; y: number }[];
    } catch {}
  }
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: projection },
    { x: 0, y: projection },
  ];
}

function parseWoodObstructions(raw: string | number | boolean | undefined) {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as { id?: string; type?: string; x: number; y: number; width: number; height: number; label?: string }[];
    } catch {}
  }
  return [] as { id?: string; type?: string; x: number; y: number; width: number; height: number; label?: string }[];
}

function parseWoodHouseSides(raw: string | number | boolean | undefined) {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, boolean>;
    } catch {}
  }
  return { '0': true } as Record<string, boolean>;
}

function estimateWoodenStructure(inputs: EstimateInputs): EstimateResult {
  const width = Math.max(1, Number(inputs.width ?? 16));
  const projection = Math.max(1, Number(inputs.projection ?? 12));
  const structureType = String(inputs.structureType ?? 'attached');
  const roofType = String(inputs.roofType ?? 'gable');
  const pitch = Math.max(0.25, Number(inputs.roofPitch ?? 4));
  const spacingIn = Math.max(12, Number(inputs.joistSpacing ?? 16));
  const spacingFt = spacingIn / 12;
  const eaveOverhang = Math.max(0, Number(inputs.eaveOverhang ?? 1));
  const gableOverhang = Math.max(0, Number(inputs.gableOverhang ?? 1));
  const supportLayout = String(inputs.supportLayout ?? 'auto-front-beam');
  const attachedCondition = String(inputs.attachedCondition ?? 'ledger-to-existing-wall');
  const overallHeight = Math.max(1, Number(inputs.overallHeight ?? 9));
  const shape = parseWoodShape(inputs.woodenShape, width, projection);
  const obstructions = parseWoodObstructions(inputs.woodenObstructions);
  const houseSides = parseWoodHouseSides(inputs.woodenHouseSides);
  const xs = shape.map((point) => point.x);
  const ys = shape.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const bboxWidth = Math.max(1, maxX - minX);
  const bboxDepth = Math.max(1, maxY - minY);
  const planArea = Math.abs(shape.reduce((sum, current, index) => {
    const next = shape[(index + 1) % shape.length];
    return sum + (current.x * next.y - next.x * current.y);
  }, 0) / 2);
  const roofArea = (planArea + obstructions.filter((item) => item.type === 'bump-out').reduce((sum, item) => sum + item.width * item.height, 0)) - obstructions.filter((item) => item.type === 'cutout').reduce((sum, item) => sum + item.width * item.height, 0);
  const planWidth = bboxWidth + gableOverhang * 2;
  const planDepth = bboxDepth + eaveOverhang;
  const edges = shape.map((point, index) => {
    const next = shape[(index + 1) % shape.length];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    return { index, point, next, dx, dy, length: Math.hypot(dx, dy), house: !!houseSides[String(index)] };
  });
  const houseEdges = edges.filter((edge) => edge.house);
  const mainHouseEdge = houseEdges[0] || edges[0];
  const attachmentAxis: 'horizontal' | 'vertical' = Math.abs(mainHouseEdge.dy) <= Math.abs(mainHouseEdge.dx) ? 'horizontal' : 'vertical';
  const mainSideName = attachmentAxis === 'horizontal'
    ? ((mainHouseEdge.point.y + mainHouseEdge.next.y) / 2 <= minY + bboxDepth / 2 ? 'top' : 'bottom')
    : ((mainHouseEdge.point.x + mainHouseEdge.next.x) / 2 <= minX + bboxWidth / 2 ? 'left' : 'right');
  const mainHouseLength = mainHouseEdge.length || (attachmentAxis === 'horizontal' ? bboxWidth : bboxDepth);
  const primarySpan = roofType === 'gable' ? (attachmentAxis === 'horizontal' ? bboxWidth / 2 : bboxDepth / 2) : (attachmentAxis === 'horizontal' ? bboxDepth : bboxWidth);
  const conservativeMaxSpan = spacingIn >= 24 ? 11 : spacingIn >= 16 ? 13.5 : 15.5;
  const extraSupportLines = Math.max(0, Math.ceil(primarySpan / conservativeMaxSpan) - 1);
  const roofRise = (pitch / 12) * primarySpan;
  const slopedMemberLength = Math.sqrt(primarySpan * primarySpan + roofRise * roofRise) + (roofType === 'gable' ? eaveOverhang : 0);
  const memberRun = roofType === 'gable' ? (attachmentAxis === 'horizontal' ? bboxDepth : bboxWidth) : (attachmentAxis === 'horizontal' ? bboxWidth : bboxDepth);
  const memberCount = Math.ceil(memberRun / spacingFt) + 1;
  const postCount = supportLayout === 'bearing-walls' ? 0 : Math.max(2, Number(inputs.postCount ?? 3) || Math.max(2, Math.ceil(bboxWidth / 8) + 1));
  const beamLines = supportLayout === 'bearing-walls' ? 0 : 1;
  const irregularCount = obstructions.length + Math.max(0, houseEdges.length - 1);
  const materials: MaterialItem[] = [];

  if (roofType === 'gable') {
    materials.push(toMaterial('Common rafters', 'Wood framing', memberCount * 2, 'ea', `${feetAndInches(slopedMemberLength)} conceptual cuts`, undefined, `${spacingIn} in O.C.; ridge direction follows selected house wall logic; final sizing and birdsmouth details by engineer`));
    materials.push(toMaterial('Ridge board / ridge beam', 'Wood framing', Math.max(1, Math.ceil((attachmentAxis === 'horizontal' ? bboxDepth : bboxWidth) / 16)), 'sticks', '16 ft stock assumption', undefined, `Ridge runs perpendicular to selected house wall (${mainSideName}); engineer to verify ridge board vs structural ridge beam`));
    materials.push(toMaterial('Gable end outlookers / rake framing', 'Wood framing', Math.max(4, Math.ceil((attachmentAxis === 'horizontal' ? bboxWidth : bboxDepth) / 2) * 2), 'ea', 'Field cut', undefined, `${feetAndInches(gableOverhang)} side overhang assumption`));
  } else {
    materials.push(toMaterial('Flat roof joists', 'Wood framing', memberCount, 'ea', `${feetAndInches(primarySpan + eaveOverhang)} conceptual cuts`, undefined, `${spacingIn} in O.C.; slope direction shown on plan; final size by engineer/span table`));
    materials.push(toMaterial('Slope sleepers / tapered drainage build-up', 'Wood framing', Math.max(1, Math.ceil(memberRun / 8)), 'runs', 'Field verify', undefined, `Drainage slope concept based on ${pitch}:12 input`));
  }

  if (structureType === 'attached') {
    materials.push(toMaterial(attachedCondition === 'tie-into-roof' ? 'Existing roof tie-in / header line' : 'Ledger / attachment line', 'Load path', 1, 'line', feetAndInches(mainHouseLength), undefined, attachedCondition === 'tie-into-roof' ? 'Tie-in flashing, load path, and existing roof framing must be reviewed by engineer' : `Attachment follows selected house wall side(s); ledger fastener schedule, flashing, and lateral restraint by engineer`));
  }
  if (beamLines > 0) {
    materials.push(toMaterial('Primary support beam line', 'Load path', beamLines, 'line', feetAndInches(mainHouseLength), undefined, supportLayout === 'known-posts' ? 'Post locations shown as field-known; engineer to verify spans and tributary loading' : 'Auto support beam line shown opposite selected house/reference side'));
    if (extraSupportLines > 0) {
      materials.push(toMaterial('Intermediate support beam line', 'Load path', extraSupportLines, 'line', 'Added for conservative span review', undefined, 'Concept span exceeds simplified prescriptive placeholder; final beam/post/member sizing by engineer'));
    }
    materials.push(toMaterial('Posts', 'Load path', postCount + extraSupportLines * Math.max(2, Math.ceil((attachmentAxis === 'horizontal' ? bboxDepth : bboxWidth) / 8) + 1), 'ea', `${feetAndInches(overallHeight)} max height input`, undefined, 'Post size, base, uplift, lateral bracing, and footing by engineer'));
    materials.push(toMaterial('Post bases / anchors', 'Connections', postCount, 'ea', 'Engineer-selected hardware', undefined, 'Footing and anchor type depend on site conditions'));
    materials.push(toMaterial('Beam-to-post connectors', 'Connections', postCount, 'ea', 'Engineer-selected hardware', undefined, 'Uplift and lateral connection to be specified'));
  }
  if (irregularCount > 0) {
    materials.push(toMaterial('Framing transitions around jogs / offsets / roofline conflicts', 'Engineer review', irregularCount, 'areas', 'Field framed per stamped plan', undefined, 'Each marked irregular area should be reviewed for headers, collectors, and load transfer'));
  }
  materials.push(toMaterial('Rafter / joist hangers or hurricane ties', 'Connections', memberCount * (structureType === 'attached' ? 1 : 2), 'ea', 'Engineer-selected hardware', undefined, 'Connector schedule must follow engineered uplift/load path'));
  materials.push(toMaterial('Roof sheathing area', 'Roof system', Math.max(1, Math.ceil((planWidth * planDepth) / 32)), 'sheets', '4x8 sheets', undefined, `${roofArea.toFixed(1)} sf footprint before waste; verify around irregular areas`));
  materials.push(toMaterial('Engineer review item', 'Engineering notes', 1, 'package', 'Required before permit/stamp', undefined, 'Verify spans, member sizes, uplift, lateral bracing, footings, attachments, drainage, and irregular existing conditions'));

  const missing: string[] = [];
  if (!String(inputs.existingConditionNotes ?? '').trim() && structureType === 'attached') missing.push('existing wall/roof framing condition notes');
  if (!String(inputs.obstructionNotes ?? '').trim() && obstructions.length === 0) missing.push('jogs/bump-outs/chimneys/offset confirmation');
  if (supportLayout === 'known-posts') missing.push('dimensioned post locations');

  const obstructionSummary = obstructions.length
    ? obstructions.map((item) => `${item.label || item.type} (${feetAndInches(item.width)} × ${feetAndInches(item.height)})`).join(', ')
    : 'none marked in footprint editor';

  return {
    summary: [
      { label: 'Roof mode', value: roofType === 'gable' ? 'Gable framing' : 'Flat roof framing' },
      { label: 'Footprint', value: `${feetAndInches(bboxWidth)} × ${feetAndInches(bboxDepth)}` },
      { label: 'Pitch / slope', value: `${pitch}:12` },
      { label: 'Framing spacing', value: `${spacingIn} in O.C.` },
      { label: 'IRC baseline', value: '2024 IRC concept' },
    ],
    materials: materials.filter((item) => item.quantity > 0),
    orderNotes: [
      'Project assumptions: concept uses the 2024 IRC as the baseline prescriptive reference unless a local jurisdiction or project-specific requirement supersedes it.',
      `Input summary: ${structureType} ${roofType} roof, ${feetAndInches(width)} overall width by ${feetAndInches(projection)} projection, ${pitch}:12 pitch/slope, ${spacingIn} in O.C. framing, selected house/reference side ${mainSideName}.`,
      roofType === 'gable'
        ? `Framing layout concept: ridge runs perpendicular to selected house wall (${mainSideName}), rafters bear to the ridge and outer support lines, and any jogs/bump-outs/offsets are controlled by the point-to-point footprint.`
        : `Framing layout concept: joists run based on selected house/reference side (${mainSideName}) with slope/drainage direction called out, and support beam/bearing logic is shown opposite the high side.`,
      `Engineer review notes: marked irregular areas include ${obstructionSummary}. Verify member sizes, headers/collectors, connections, fasteners, footings, uplift, lateral bracing, roof diaphragm, and existing structure attachment before stamp.`,
      `Missing information needed for final engineer-ready completion: ${missing.length ? missing.join(', ') : 'none noted from current inputs; field verification still required'}.`,
    ],
  };
}

function estimatePatioCover(inputs: EstimateInputs): EstimateResult {
  const width = Number(inputs.width ?? 21);
  const projection = Number(inputs.projection ?? 10);
  const attachmentHeight = Number(inputs.attachmentHeight ?? 9);
  const lowSideHeight = Number(inputs.lowSideHeight ?? 8.25);
  const structureType = String(inputs.structureType ?? 'attached');
  const panelThickness = Number(inputs.panelThickness ?? 3);
  const metalGauge = String(inputs.metalGauge ?? '.26');
  const foamDensity = Number(inputs.foamDensity ?? 1);
  const framingColor = String(inputs.framingColor ?? 'white');
  const panelColor = String(inputs.panelColor ?? 'white');
  const postAttachmentPoint = String(inputs.postAttachmentPoint ?? 'concrete');
  const houseAttachmentMaterial = String(inputs.houseAttachmentMaterial ?? 'wood-fascia');
  const geometry=townCountryCover(inputs);
  const screenUnderneath=geometry.beamStyle==='3x3';
  const beamStyle = screenUnderneath ? '3x3' : 'atlas';
  const projectionOverhang = Math.max(0, Math.min(2, Number(inputs.projectionOverhang ?? 2)));
  const effectiveProjection = Math.max(0, projection - projectionOverhang);
  const slopeDrop = Math.max(attachmentHeight - lowSideHeight, projection * (0.5 / 12));

  let maxProjection = 15;
  if (panelThickness === 3 && metalGauge === '.32' && foamDensity === 2) maxProjection = 19;
  if (panelThickness === 6 && metalGauge === '.32' && foamDensity === 2) maxProjection = 26;
  const overLimit = effectiveProjection > maxProjection;
  const supportBeamCount=geometry.supportBeamCount;

  const panelLayout = geometry.layout;
  const panelCount = panelLayout.pieces.length;
  const panelLength = Math.ceil(projection);
  const regular4Count = panelLayout.pieces.filter((piece) => piece.kind === 'regular' && piece.panelWidth === 4).length;
  const regular2Count = panelLayout.pieces.filter((piece) => piece.kind === 'regular' && piece.panelWidth === 2).length;
  const cutPanels = panelLayout.pieces.filter((piece) => piece.kind === 'cut');
  const fanPanels = panelLayout.pieces.filter((piece) => piece.kind === 'fan-beam');
  const {frontPostCount,supportPostCount}=geometry;
  const hiddenBracketPerPost = beamStyle === '3x3' ? 2 : 1;
  const totalSupportPosts = supportBeamCount * supportPostCount;
  const hiddenBracketCount = (frontPostCount + totalSupportPosts) * hiddenBracketPerPost;
  const totalBeamLines = 1 + supportBeamCount;
  const washerScrews = panelCount * totalBeamLines * 5;
  const tekScrewLf = width + (projection * 2) + (structureType === 'attached' ? width : 0);
  const tekScrews = Math.ceil((tekScrewLf * 12) / 6);
  const cChannelFasteners = structureType === 'attached' ? Math.ceil((width * 12) / 8) : 0;
  const panelSeams = Math.max(panelCount - 1, 0);
  const perimeterLf = (width * 2) + (projection * 2);
  const seamLf = panelSeams * projection;
  const sealantLf = seamLf + perimeterLf + (structureType === 'attached' ? width : 0);
  const sealantTubes = Math.max(1, Math.ceil(sealantLf / 10));
  const butylTapeLf = perimeterLf + seamLf;
  const butylTapeRolls = Math.max(1, Math.ceil(butylTapeLf / 50));
  const gutterPieces = Math.ceil(width / 24);
  const cChannelPieces = structureType === 'attached' ? Math.ceil(width / 24) : 0;
  const fasciaLf = (projection + (5 / 12)) * 2;
  const fasciaPieces = Math.ceil(fasciaLf / 24);
  const beamStockPieces = Math.ceil((width * totalBeamLines) / 24);
  const postCutLength = Math.ceil(lowSideHeight + 1);
  const totalPostCount = frontPostCount + totalSupportPosts;
  const postStockPieces = packStockCuts(Array.from({ length: totalPostCount }, () => postCutLength), 24).length;

  const materials: MaterialItem[] = [
    toMaterial('4 ft regular roof panels', 'Roof system', regular4Count, 'panels', `${panelLength} ft factory-cut panel`, panelColor, `${panelThickness} in panel · ${metalGauge} skin · ${foamDensity} lb foam`),
    toMaterial('2 ft regular roof panels', 'Roof system', regular2Count, 'panels', `${panelLength} ft factory-cut panel`, panelColor, 'Standard full-width 2 ft panels'),
    toMaterial('Closure roof panels', 'Roof system', cutPanels.length, 'panels', `${panelLength} ft factory-cut panel`, panelColor, cutPanels.map((piece, index) => `${index === 0 ? 'L' : index === cutPanels.length - 1 ? 'R' : 'Closure'} ${piece.widthFt} ft`).join(' · ') || 'Rip-cut from 2 ft stock'),
    toMaterial('Front gutter', 'Trim', gutterPieces, 'sticks', '24 ft sections', framingColor, 'Front lower side only'),
    toMaterial('Drip-edge fascia', 'Trim', fasciaPieces, 'sticks', '24 ft sections', framingColor, `${fasciaLf.toFixed(1)} lf including 5 in gutter cap return on both sides`),
    toMaterial('C-channel', 'Trim', cChannelPieces, 'sticks', '24 ft sections', framingColor, 'Attached conditions only'),
    toMaterial('Downspout kits', 'Trim', 2, 'kits', '2 per cover', framingColor, 'Standard on every patio cover'),
    toMaterial(beamStyle === '3x3' ? '3x3 beam stock' : 'Atlas beam stock', 'Structure', beamStockPieces, 'sticks', '24 ft sections', framingColor, screenUnderneath ? 'Screened-under cover uses 3x3 beam and post system' : 'Open cover uses Atlas beam sitting on top of posts'),
    toMaterial('3x3 post stock', 'Structure', postStockPieces, 'sticks', '24 ft stock', framingColor, `${totalPostCount} total posts cut to about ${postCutLength} ft each`),
    toMaterial('Hidden brackets', 'Hardware', hiddenBracketCount, 'ea', 'Per post', framingColor, beamStyle === '3x3' ? 'Two hidden brackets per post for screened-under framing' : 'One hidden bracket per post when using Atlas beam'),
    toMaterial('Washer screws', 'Hardware', washerScrews, 'ea', '5 per panel per beam line', framingColor, `${panelCount} panels across ${totalBeamLines} beam line(s)`),
    toMaterial('Tek screws', 'Hardware', tekScrews, 'ea', 'Approx. every 6 in', framingColor, 'For gutter, fascia, and general hardware not otherwise itemized'),
    toMaterial('Solar Seal sealant', 'Hardware', sealantTubes, 'tubes', 'Approx. 10 lf per tube', panelColor, `Snap-lock seams + full perimeter + behind C-channel = ${sealantLf.toFixed(1)} lf`),
    toMaterial('Butyl tape', 'Hardware', butylTapeRolls, 'rolls', '50 ft rolls', panelColor, `Full patio-cover perimeter ${perimeterLf.toFixed(1)} lf + panel seams ${seamLf.toFixed(1)} lf = ${butylTapeLf.toFixed(1)} lf`),
    ...(postAttachmentPoint === 'concrete' ? [toMaterial('2.5 in Tapcon screws', 'Hardware', totalPostCount * 4, 'ea', '4 per post base bracket', undefined, `${totalPostCount} post base bracket(s) attached to concrete`)] : []),
    ...(postAttachmentPoint === 'wood-deck' ? [toMaterial('Wood lags', 'Hardware', totalPostCount * 4, 'ea', '4 per post base bracket', undefined, `${totalPostCount} post base bracket(s) attached to wooden deck/framing`)] : []),
    ...(structureType === 'attached' && houseAttachmentMaterial === 'brick-masonry' ? [toMaterial('2.5 in Tapcon screws', 'Hardware', cChannelFasteners, 'ea', 'Every 8 in along C-channel', undefined, `${feetAndInches(width)} C-channel into brick/masonry house siding`)] : []),
    ...(structureType === 'attached' && houseAttachmentMaterial !== 'brick-masonry' ? [toMaterial('Wood lags', 'Hardware', cChannelFasteners, 'ea', 'Every 8 in along C-channel', undefined, `${feetAndInches(width)} C-channel into ${houseAttachmentMaterial === 'wood-siding' ? 'wood house siding' : 'wood fascia'}`)] : []),
  ].filter((item) => item.quantity > 0);

  const fanPanelGroups = fanPanels.reduce((groups, piece) => {
    const key = `${piece.panelWidth}`;
    groups[key] = groups[key] || { panelWidth: piece.panelWidth, count: 0, placements: [] as string[] };
    groups[key].count += 1;
    const placement = piece.fanPlacement === 'female-offset' ? 'female side' : piece.fanPlacement === 'male-offset' ? 'male side' : 'centered';
    groups[key].placements.push(`Panel ${piece.positionIn / 12}-${(piece.positionIn + piece.widthIn) / 12} ft ${placement}`);
    return groups;
  }, {} as Record<string, { panelWidth: number; count: number; placements: string[] }>);
  Object.values(fanPanelGroups).forEach((group) => {
    materials.push(toMaterial(`${group.panelWidth} ft x ${panelLength} ft fan-beam roof panel`, 'Roof system', group.count, 'ea', `${panelLength} ft factory-cut fan beam panel`, panelColor, group.placements.join(' · ')));
  });
  if (supportBeamCount > 0) {
    materials.push(toMaterial(beamStyle === '3x3' ? 'Intermediate 3x3 support beam' : 'Intermediate support beam', 'Structure', supportBeamCount, 'lines', `${width.toFixed(1)} ft each`, framingColor, 'Added because projection exceeds 13 ft without the full upgrade package'));
  }

  return {
    summary: [
      { label: 'Roof area', value: `${(width * projection).toFixed(1)} sq ft` },
      { label: 'Panel mix', value: `${regular4Count} regular 4' + ${regular2Count} regular 2' + ${cutPanels.length} cut${fanPanels.length ? ` + ${fanPanels.length} fan beam` : ''}` },
      { label: 'Low-side height', value: feetAndInches(lowSideHeight) },
      { label: 'Projection check', value: overLimit ? `Over ${maxProjection} ft rule` : `Within ${maxProjection} ft rule` },
      { label: 'Projection overhang', value: feetAndInches(projectionOverhang) },
    ],
    materials,
    orderNotes: [
      `Minimum slope check uses 1/2 in per foot. Current drop is ${feetAndInches(slopeDrop)} from attachment to low side.`,
      `This selection checks against your ${maxProjection} ft max projection rule for the chosen panel package.${overLimit ? ' Current inputs exceed that limit and need more upgrade or redesign.' : ''}`,
      supportBeamCount > 0 ? `Projection is over 13 ft without the full upgrade package, so ${supportBeamCount} intermediate support beam line(s) were added with ${supportPostCount} posts per support beam.` : 'No intermediate support beam was required by the current projection/upgrade combination.',
      panelLayout.notes.join(' '),
      Number(inputs.postCount ?? 0) > 0 ? 'Front post count was manually overridden.' : `Front post count auto-sized to ${frontPostCount} based on the selected beam system.`,
      `Post bracket fasteners use ${postAttachmentPoint === 'wood-deck' ? 'wood lags for wooden deck/framing' : '2.5 in Tapcons for concrete'}; C-channel fasteners use ${houseAttachmentMaterial === 'brick-masonry' ? '2.5 in Tapcons for brick/masonry' : 'wood lags for wood fascia/siding'} every 8 in.`,
    ].filter(Boolean),
  };
}
