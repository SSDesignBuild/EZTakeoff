const assert = require('node:assert/strict');
const load = require('./load-project-ts.cjs');
const { buildPatioPanelLayout, serializeFanSelections } = load('src/lib/patioLayout');

const fractionalWidth = buildPatioPanelLayout(19.5, 4, 2);
assert.equal(fractionalWidth.pieces.reduce((sum, piece) => sum + piece.widthIn, 0), 234);
assert.ok(fractionalWidth.pieces.filter((piece) => piece.kind === 'cut').length >= 2);
assert.ok(Math.abs(fractionalWidth.pieces[0].widthIn - fractionalWidth.pieces.at(-1).widthIn) <= 1, 'one-inch precision keeps edge cuts mirrored');
for (const slot of fractionalWidth.fanOptions) {
  const piece = fractionalWidth.pieces[slot.pieceIndex];
  assert.ok((piece.kind === 'regular' || piece.kind === 'fan-beam') && (piece.widthIn === 24 || piece.widthIn === 48), 'fan slots belong only to nominal 2-ft or 4-ft panels');
}
for (const [pieceIndex, piece] of fractionalWidth.pieces.entries()) {
  if (piece.kind !== 'cut') continue;
  assert.ok(!fractionalWidth.fanOptions.some((slot) => slot.pieceIndex === pieceIndex), 'closure cuts cannot be selected for fan beams');
}

const twoFootPieces = fractionalWidth.pieces.flatMap((piece, pieceIndex) => (piece.kind === 'regular' || piece.kind === 'fan-beam') && piece.widthIn === 24 ? [{ piece, pieceIndex }] : []);
for (const { piece, pieceIndex } of twoFootPieces) {
  const slots = fractionalWidth.fanOptions.filter((slot) => slot.pieceIndex === pieceIndex);
  assert.equal(slots.length, 1, '2-ft panel exposes one center slot');
  assert.equal(slots[0].placement, 'centered');
  assert.equal(slots[0].centerIn, piece.positionIn + 12);
}
const fourFootPieces = fractionalWidth.pieces.flatMap((piece, pieceIndex) => (piece.kind === 'regular' || piece.kind === 'fan-beam') && piece.widthIn === 48 ? [{ piece, pieceIndex }] : []);
for (const { piece, pieceIndex } of fourFootPieces) {
  const slots = fractionalWidth.fanOptions.filter((slot) => slot.pieceIndex === pieceIndex);
  assert.deepEqual(slots.map((slot) => slot.placement), ['centered', 'female-offset', 'male-offset']);
  assert.deepEqual(slots.map((slot) => slot.centerIn), [piece.positionIn + 24, piece.positionIn + 12, piece.positionIn + 36]);
}

assert.equal(fractionalWidth.selectedFanOptions.length, 2);
assert.ok(Math.abs(fractionalWidth.selectedFanOptions[0].centerIn + fractionalWidth.selectedFanOptions[1].centerIn - 234) <= 1, 'two auto-placed fan beams mirror around roof center');
const oddInchWidth = buildPatioPanelLayout(18.25, 4, 0);
assert.equal(oddInchWidth.pieces.reduce((sum, piece) => sum + piece.widthIn, 0), 219);
assert.ok(Math.abs(oddInchWidth.pieces[0].widthIn - oddInchWidth.pieces.at(-1).widthIn) <= 1, 'odd-inch widths stay balanced within one inch');
assert.ok(oddInchWidth.notes.some((note) => note.includes('Near-symmetric (within 1 in) end cuts')));
const priorSingleSelection = buildPatioPanelLayout(18, 4, 1);
const expandedSelection = buildPatioPanelLayout(18, 4, 2, serializeFanSelections(priorSingleSelection.selectedFanOptions));
assert.equal(expandedSelection.selectedFanOptions.length, 2, 'a saved single selection expands when count changes to two');
assert.ok(Math.abs(expandedSelection.selectedFanOptions[0].centerIn + expandedSelection.selectedFanOptions[1].centerIn - 216) <= 1);
const narrow = buildPatioPanelLayout(2, 4, 2);
assert.equal(narrow.selectedFanOptions.length, 1);
assert.ok(narrow.notes.some((note) => note.includes('only 1 distinct supported panel slots are available')));

console.log('PASS R7 patio panel stock widths, one-inch symmetric cuts, discrete fan slots, count expansion and symmetric two-beam placement.');
