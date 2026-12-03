export interface PatioPanelPiece {
  widthIn: number;
  widthFt: number;
  kind: 'regular' | 'fan-beam' | 'cut';
  panelWidth: 2 | 4;
  note?: string;
  positionIn: number;
  fanPlacement?: 'centered' | 'female-offset' | 'male-offset';
}

export interface PatioPanelLayout {
  pieces: PatioPanelPiece[];
  regular4: number;
  regular2: number;
  cut2Equivalent: number;
  fanBeamPanels: number;
  notes: string[];
  fanOptions: { pieceIndex: number; placement: 'centered' | 'female-offset' | 'male-offset'; label: string; centerIn: number }[];
  selectedFanOptions: { pieceIndex: number; placement: 'centered' | 'female-offset' | 'male-offset'; label: string; centerIn: number }[];
}
export type FanSlot = PatioPanelLayout['fanOptions'][number];
type AllowedFanSlot = (slot: FanSlot) => boolean;

const round2 = (value: number) => Math.round(value * 100) / 100;
const inchesFromFeet = (feet: number) => Math.round(feet * 12);
const widthFootage = (widthIn: number) => round2(widthIn / 12);

function summarize(pieces: PatioPanelPiece[], notes: string[], fanOptions: PatioPanelLayout['fanOptions'], selectedFanOptions: PatioPanelLayout['selectedFanOptions']): PatioPanelLayout {
  return {
    pieces,
    regular4: pieces.filter((piece) => piece.kind === 'regular' && piece.panelWidth === 4).length,
    regular2: pieces.filter((piece) => piece.kind === 'regular' && piece.panelWidth === 2).length,
    cut2Equivalent: pieces.filter((piece) => piece.kind === 'cut').length,
    fanBeamPanels: pieces.filter((piece) => piece.kind === 'fan-beam').length,
    notes,
    fanOptions,
    selectedFanOptions,
  };
}

function expandWidths(widths: number[]) {
  let position = 0;
  return widths.map((width) => {
    const piece: PatioPanelPiece = {
      widthIn: width,
      widthFt: widthFootage(width),
      panelWidth: width <= 24 ? 2 : 4,
      kind: width === 24 || width === 48 ? 'regular' : 'cut',
      note: width === 24 || width === 48 ? undefined : 'closure piece',
      positionIn: position,
    };
    position += width;
    return piece;
  });
}

function buildWidthCombos(totalIn: number) {
  const combos: number[][] = [];
  const seen = new Set<string>();
  if (totalIn > 0 && totalIn < 24) return [[totalIn]];
  const maxFours = Math.floor(totalIn / 48);
  const maxTwos = Math.floor(totalIn / 24);
  for (let fourCount = 0; fourCount <= maxFours; fourCount += 1) {
    for (let twoCount = 0; twoCount <= maxTwos; twoCount += 1) {
      const remainder = totalIn - (fourCount * 48) - (twoCount * 24);
      if (remainder < 0 || remainder > 48) continue;
      const pairs = remainder === 0
        ? [[0, 0]]
        : [[Math.floor(remainder / 2), Math.ceil(remainder / 2)], [remainder, 0], [0, remainder]];
      pairs.forEach(([leftCut, rightCut]) => {
        const widths = [leftCut, ...Array(fourCount).fill(48), ...Array(twoCount).fill(24), rightCut].filter(Boolean) as number[];
        const key = widths.join(',');
        if (widths.length && !seen.has(key)) {
          seen.add(key);
          combos.push(widths);
        }
      });
    }
  }
  return combos.length ? combos : [[totalIn]];
}

function preferredSymmetricSideWidths(sideIn: number) {
  const widths: number[] = [];
  let remaining = sideIn;
  const remainder = remaining % 48;
  if (remainder > 0) {
    widths.push(remainder);
    remaining -= remainder;
  }
  while (remaining >= 48) {
    widths.push(48);
    remaining -= 48;
  }
  return widths.filter(Boolean);
}

function buildCenteredSingleFanLayout(totalIn: number) {
  const candidates: number[][] = [];
  for (const center of [48, 24]) {
    const remain = totalIn - center;
    if (remain < 0 || remain % 2 !== 0) continue;
    const side = remain / 2;
    const sideWidths = preferredSymmetricSideWidths(side);
    if (sideWidths.some((item) => item > 48 || item <= 0)) continue;
    candidates.push([...sideWidths, center, ...[...sideWidths].reverse()]);
  }
  if (!candidates.length) return null;
  return candidates.sort((a, b) => {
    const aCuts = a.filter((item) => item !== 24 && item !== 48).length;
    const bCuts = b.filter((item) => item !== 24 && item !== 48).length;
    if (aCuts !== bCuts) return aCuts - bCuts;
    const aFours = a.filter((item) => item === 48).length;
    const bFours = b.filter((item) => item === 48).length;
    return bFours - aFours;
  })[0];
}

function fanSlots(pieces: PatioPanelPiece[]) {
  return pieces.flatMap((piece, pieceIndex) => {
    const base = piece.positionIn;
    const width = piece.widthIn;
    const slots: PatioPanelLayout['fanOptions'] = [];
    if (piece.kind === 'regular' && width === 24) {
      slots.push({ pieceIndex, placement: 'centered', label: `Panel ${pieceIndex + 1} centered`, centerIn: base + width / 2 });
    }
    if (piece.kind === 'regular' && width === 48) {
      slots.push({ pieceIndex, placement: 'centered', label: `Panel ${pieceIndex + 1} centered`, centerIn: base + width / 2 });
      slots.push({ pieceIndex, placement: 'female-offset', label: `Panel ${pieceIndex + 1} female side`, centerIn: base + 12 });
      slots.push({ pieceIndex, placement: 'male-offset', label: `Panel ${pieceIndex + 1} male side`, centerIn: base + width - 12 });
    }
    return slots;
  });
}

function targetCenters(totalIn: number, count: number) {
  return Array.from({ length: count }, (_, index) => totalIn * ((index + 1) / (count + 1)));
}

function symmetricFanPair(slots: PatioPanelLayout['fanOptions'], totalIn: number) {
  let best: PatioPanelLayout['selectedFanOptions'] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  for (let leftIndex = 0; leftIndex < slots.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < slots.length; rightIndex += 1) {
      const left = slots[leftIndex];
      const right = slots[rightIndex];
      if (left.pieceIndex === right.pieceIndex) continue;
      const ordered = left.centerIn <= right.centerIn ? [left, right] : [right, left];
      const symmetryError = Math.abs(ordered[0].centerIn + ordered[1].centerIn - totalIn);
      const spacingError = Math.abs((ordered[1].centerIn - ordered[0].centerIn) - (totalIn / 3));
      const score = (symmetryError * 1000) + spacingError;
      if (score < bestScore) {
        bestScore = score;
        best = ordered;
      }
    }
  }
  return best;
}

function autoPickFanOptions(pieces: PatioPanelPiece[], fanCount: number, slots = fanSlots(pieces)) {
  const totalIn = pieces.reduce((sum, piece) => sum + piece.widthIn, 0);
  const availablePanels = new Set(slots.map((slot) => slot.pieceIndex)).size;
  const targetCount = Math.min(Math.max(0, Math.round(fanCount)), availablePanels);
  if (targetCount <= 0 || !slots.length) return [] as PatioPanelLayout['selectedFanOptions'];
  if (targetCount === 2) return symmetricFanPair(slots, totalIn);
  const target = targetCenters(totalIn, targetCount);
  const picks: PatioPanelLayout['selectedFanOptions'] = [];
  target.forEach((center) => {
    const sorted = [...slots]
      .filter((slot) => !picks.some((pick) => pick.pieceIndex === slot.pieceIndex))
      .sort((a, b) => Math.abs(a.centerIn - center) - Math.abs(b.centerIn - center) || a.centerIn - b.centerIn);
    if (sorted[0]) picks.push(sorted[0]);
  });
  return picks.sort((a, b) => a.centerIn - b.centerIn);
}

function comboScore(pieces: PatioPanelPiece[], preferredPanelFt: number, fanCount: number, slots = fanSlots(pieces), prioritizeEligible = false) {
  const cuts = pieces.filter((piece) => piece.kind === 'cut');
  const edgeLeft = pieces[0]?.widthIn ?? 0;
  const edgeRight = pieces[pieces.length - 1]?.widthIn ?? 0;
  const symmetryPenalty = Math.abs(edgeLeft - edgeRight);
  const regular4 = pieces.filter((piece) => piece.panelWidth === 4 && piece.kind !== 'cut').length;
  const regular2 = pieces.filter((piece) => piece.panelWidth === 2 && piece.kind !== 'cut').length;
  const preferencePenalty = preferredPanelFt === 4
    ? (regular2 * 220) + (pieces.length * 14) - (regular4 * 70)
    : (regular4 * 28) - (regular2 * 14);
  const interiorCutPenalty = pieces.slice(1, -1).filter((piece) => piece.kind === 'cut').length * 250;
  const cutPenalty = cuts.length * 30 + cuts.reduce((sum, piece) => sum + Math.abs(24 - piece.widthIn), 0) * 0.9;
  const autoPicks = autoPickFanOptions(pieces, fanCount, slots);
  const totalIn = pieces.reduce((sum, piece) => sum + piece.widthIn, 0);
  const targets = targetCenters(totalIn, autoPicks.length);
  const centerPenalty = autoPicks.length
    ? autoPicks.reduce((sum, pick, index) => sum + Math.abs(pick.centerIn - targets[index]), 0)
    : 1000;
  const missingFans = Math.max(0, fanCount - autoPicks.length);
  const fanPenalty = prioritizeEligible ? missingFans * 2000 : missingFans ? 2000 : 0;
  const mirrorBonus = cuts.length === 2 && Math.abs(edgeLeft - edgeRight) <= 1 ? -64 : 0;
  return preferencePenalty + interiorCutPenalty + cutPenalty + symmetryPenalty * 2.2 + pieces.length + fanPenalty + centerPenalty * 0.8 + mirrorBonus;
}

function parseSelections(serialized: string | undefined, slots: PatioPanelLayout['fanOptions'], targetCount: number) {
  if (!serialized) return [] as PatioPanelLayout['selectedFanOptions'];
  try {
    const raw = JSON.parse(serialized) as string[];
    const parsed = raw
      .map((value) => {
        const [pieceIndexStr, placement] = String(value).split('|');
        const pieceIndex = Number(pieceIndexStr);
        return slots.find((slot) => slot.pieceIndex === pieceIndex && slot.placement === placement);
      })
      .filter(Boolean) as PatioPanelLayout['selectedFanOptions'];
    const deduped: PatioPanelLayout['selectedFanOptions'] = [];
    parsed.forEach((slot) => {
      if (!deduped.some((entry) => entry.pieceIndex === slot.pieceIndex)) deduped.push(slot);
    });
    return deduped.slice(0, targetCount);
  } catch {
    return [] as PatioPanelLayout['selectedFanOptions'];
  }
}

function completeFanSelections(pieces: PatioPanelPiece[], slots: PatioPanelLayout['fanOptions'], parsed: PatioPanelLayout['selectedFanOptions'], targetCount: number) {
  if (targetCount <= 0) return [] as PatioPanelLayout['selectedFanOptions'];
  if (!parsed.length) return autoPickFanOptions(pieces, targetCount, slots);
  if (parsed.length >= targetCount) return parsed.slice(0, targetCount);
  const totalIn = pieces.reduce((sum, piece) => sum + piece.widthIn, 0);
  if (targetCount === 2 && parsed.length === 1) {
    const anchor = parsed[0];
    const mirrored = slots
      .filter((slot) => slot.pieceIndex !== anchor.pieceIndex)
      .map((slot) => ({ slot, error: Math.abs(slot.centerIn + anchor.centerIn - totalIn) }))
      .sort((a, b) => a.error - b.error)[0];
    if (mirrored && mirrored.error <= 1) return [...parsed, mirrored.slot];
    return autoPickFanOptions(pieces, targetCount, slots);
  }
  const picks = [...parsed];
  const automatic = autoPickFanOptions(pieces, targetCount, slots);
  while (picks.length < targetCount) {
    const occupiedPanels = new Set(picks.map((slot) => slot.pieceIndex));
    const next = automatic.find((slot) => !occupiedPanels.has(slot.pieceIndex))
      ?? slots.find((slot) => !occupiedPanels.has(slot.pieceIndex));
    if (!next) break;
    picks.push(next);
  }
  return picks;
}

export function serializeFanSelections(selections: PatioPanelLayout['selectedFanOptions']) {
  return JSON.stringify(selections.map((slot) => `${slot.pieceIndex}|${slot.placement}`));
}

export function shiftFanSelection(slots: PatioPanelLayout['fanOptions'], selections: PatioPanelLayout['selectedFanOptions'], activeIndex: number, dir: -1 | 1) {
  if (!slots.length || !selections.length) return selections;
  const current = selections[activeIndex];
  if (!current) return selections;
  const eligible = slots.filter((slot) => !selections.some((entry, index) => index !== activeIndex && entry.pieceIndex === slot.pieceIndex))
    .sort((a, b) => a.centerIn - b.centerIn);
  const currentIndex = eligible.findIndex((slot) => slot.pieceIndex === current.pieceIndex && slot.placement === current.placement);
  if (currentIndex === -1) return selections;
  const next = eligible[(currentIndex + dir + eligible.length) % eligible.length];
  return selections.map((entry, index) => index === activeIndex ? next : entry);
}

export function buildPatioPanelLayout(widthFt: number, preferredPanelFt: number, fanBeamCount = 1, serializedSelections?: string, allowed?: AllowedFanSlot): PatioPanelLayout {
  const totalIn = inchesFromFeet(widthFt);
  const combos = buildWidthCombos(totalIn);
  let bestPieces = expandWidths(combos[0]);
  let bestScore = Number.POSITIVE_INFINITY;
  const targetFanCount = Math.max(0, Math.round(Number(fanBeamCount) || 0));
  const slotsFor = (pieces: PatioPanelPiece[]) => allowed ? fanSlots(pieces).filter(allowed) : fanSlots(pieces);
  const specialCentered = targetFanCount === 1 ? buildCenteredSingleFanLayout(totalIn) : null;
  if (specialCentered) {
    bestPieces = expandWidths(specialCentered);
    const eligible = slotsFor(bestPieces);
    if (eligible.length) bestScore = comboScore(bestPieces, preferredPanelFt, targetFanCount, eligible, !!allowed) - 2200;
  }
  for (const combo of combos) {
    const pieces = expandWidths(combo);
    const eligible = slotsFor(pieces);
    let score = comboScore(pieces, preferredPanelFt, targetFanCount, eligible, !!allowed);
    if (targetFanCount === 1) {
      const center = totalIn / 2;
      const exactCentered = eligible.some((slot) => slot.placement === 'centered' && Math.abs(slot.centerIn - center) < 0.01);
      if (exactCentered) score -= 1400;
      const usesFours = pieces.filter((piece) => piece.panelWidth === 4 && piece.kind !== 'cut').length;
      score -= usesFours * 60;
    }
    if (score < bestScore) {
      bestScore = score;
      bestPieces = pieces;
    }
  }
  const pieces = bestPieces.map((piece) => ({ ...piece }));
  const slots = slotsFor(pieces);
  const parsedSelections = parseSelections(serializedSelections, slots, targetFanCount);
  const selectedFanOptions = completeFanSelections(pieces, slots, parsedSelections, targetFanCount);
  selectedFanOptions.forEach((pick) => {
    const piece = pieces[pick.pieceIndex];
    pieces[pick.pieceIndex] = {
      ...piece,
      kind: 'fan-beam',
      note: pick.label,
      fanPlacement: pick.placement,
    };
  });
  const notes: string[] = [];
  const cuts = pieces.filter((piece) => piece.kind === 'cut');
  if (cuts.length) notes.push(`Closure pieces: ${cuts.map((piece) => `${piece.widthFt} ft`).join(', ')}.`);
  if (!selectedFanOptions.length) notes.push('No fan beam selected.');
  else {
    notes.push(`${selectedFanOptions.length} fan-beam panel(s) placed.`);
    notes.push(selectedFanOptions.map((slot) => slot.label).join(' · '));
  }
  if (selectedFanOptions.length < targetFanCount) notes.push(`Requested ${targetFanCount} fan beams, but only ${selectedFanOptions.length} distinct supported panel slots are available. Reduce the fan-beam count or increase the roof width.`);
  const left = pieces[0];
  const right = pieces[pieces.length - 1];
  if (left && right && left.kind === 'cut' && right.kind === 'cut' && Math.abs(left.widthIn - right.widthIn) <= 1) {
    const symmetryLabel = Math.abs(left.widthIn - right.widthIn) < 0.01 ? 'Symmetric' : 'Near-symmetric (within 1 in)';
    notes.push(`${symmetryLabel} end cuts: ${left.widthFt} ft left and ${right.widthFt} ft right.`);
  }
  return summarize(pieces, notes, slots, selectedFanOptions);
}
