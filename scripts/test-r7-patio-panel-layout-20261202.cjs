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

const {townCountryCover} = load('src/lib/townCountryCover');
const {townCountryDrawings} = load('src/lib/townCountryDrawings');
const {constructionVectorPdf,constructionDxf} = load('src/lib/constructionCadExport');
const {shiftFanSelection} = load('src/lib/patioLayout');
const input = {width:18,projection:12,panelWidth:4,fanBeamCount:1,frontOverhang:1,projectionOverhang:1};
const centered = townCountryCover(input);
assert.deepEqual(centered.layout.pieces.map(p=>p.widthIn),[48,48,24,48,48]);
assert.equal(centered.layout.selectedFanOptions[0].centerIn,108);
for(const [dir,expected] of [[-1,'male-offset'],[1,'female-offset']]){
 const shifted=shiftFanSelection(centered.layout.fanOptions,centered.layout.selectedFanOptions,0,dir);
 const moved=townCountryCover({...input,fanBeamSelections:serializeFanSelections(shifted)});
 const [fan]=moved.layout.selectedFanOptions;
 assert.equal(fan.placement,expected);
 assert.equal(moved.layout.pieces[fan.pieceIndex].widthIn,48);
 const set=townCountryDrawings(moved,'Video 18 x 12');
 const [plan,front,side]=set.sheets;
 assert.deepEqual(set.sheets.map(s=>s.id),['E101','E102','E103']);
 assert.ok(plan.entities.some(e=>e.type==='dimension'&&Math.abs(e.measuredIn-12)<1e-5&&e.label.includes(expected.split('-')[0].toUpperCase())));
 const seams=plan.entities.filter(e=>e.type==='line'&&e.layer==='HIDDEN');
 assert.equal(seams.length,4);assert.ok(seams.every(l=>l.a.x===l.b.x && Math.abs(l.a.y-l.b.y)*plan.scale/72===144));
 assert.ok(front.entities.some(e=>e.type==='text'&&e.text.includes('Atlas beam')));
 assert.ok(side.entities.some(e=>e.type==='dimension'&&e.label.includes('FRONT OVERHANG')&&e.measuredIn===12));
 assert.ok(constructionDxf(set).includes('ENTITIES'));assert.ok(Buffer.from(constructionVectorPdf(set)).subarray(0,4).equals(Buffer.from('%PDF')));
}
const paired=townCountryCover({...input,screenUnderneath:true,fanBeamCount:2});
assert.equal(paired.beamStyle,'3x3');
assert.deepEqual(paired.rows[0],{station:11,xs:[1,9,17]});
const [left,right]=paired.layout.selectedFanOptions;
assert.notEqual(left.pieceIndex,right.pieceIndex);assert.equal(left.centerIn+right.centerIn,216);
const two=townCountryDrawings(paired,'Pair');
assert.equal(two.sheets[0].entities.filter(e=>e.type==='line'&&e.layer==='BEAMS'&&e.a.x===e.b.x).length,2);
console.log('PASS R7 panel cuts, single centered and moved male/female 18 x 12 layouts, paired fans, physical CAD dimensions, post centers, PDF and DXF.');
