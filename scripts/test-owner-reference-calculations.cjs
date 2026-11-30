const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),load=require('./load-project-ts.cjs');
const {OWNER_CALC_BASIS,OWNER_CALC_BEAM_FT,OWNER_CALC_PANELS,ownerCalcComparison}=load('src/lib/renaissanceOwnerEstimate');
const {SKIRT_GATE_HARDWARE,skirtGateProductSpec}=load('src/lib/skirtingGateHardware');
const {getCoverCeilingPhoto}=load('src/data/visualCatalog');
assert.deepEqual(OWNER_CALC_BEAM_FT,{standard:16,hd:20,wide:24,'wide-insert':30});
assert.equal(OWNER_CALC_BASIS.windMph,105);assert.equal(OWNER_CALC_PANELS.length,12);
let result=ownerCalcComparison(20,20,'standard','3-024-1');assert.deepEqual(result.variants.map(v=>v.posts),[3,2,2,2]);assert.equal(result.minimumIntermediateRows,1);assert.deepEqual(result.conceptRowStationsFt,[10]);assert.ok(result.alternativePanels.length>0);
assert.equal(ownerCalcComparison(16,13,'standard','3-024-1').front.posts,2);assert.equal(ownerCalcComparison(16.001,13,'standard','3-024-1').front.posts,3);
assert.equal(ownerCalcComparison(30,24,'wide-insert','6-032-2').maxProjectionFt,24);assert.equal(ownerCalcComparison(30,24,'wide-insert','6-032-2').minimumIntermediateRows,0);assert.equal(ownerCalcComparison(30,24,'wide-insert','6-032-2').trussLengthComparisonExceeds,true);
assert.equal(ownerCalcComparison(-1,20,'standard','3-024-1'),null);assert.equal(ownerCalcComparison(20,20,'standard','missing'),null);
assert.equal(SKIRT_GATE_HARDWARE.hinge.lengthIn,3.5);assert.equal(SKIRT_GATE_HARDWARE.hinge.pack,5);assert.equal(SKIRT_GATE_HARDWARE.slide.lengthIn,5);assert.equal(SKIRT_GATE_HARDWARE.cane.lengthIn,18);assert.ok(skirtGateProductSpec('slide').includes('33615'));
const root=path.resolve(__dirname,'..'),refs=JSON.parse(fs.readFileSync(path.join(root,'docs/RENAISSANCE_FINISH_REFERENCES.json'),'utf8'));
for(const r of refs){const finish=r.finish[0].toUpperCase()+r.finish.slice(1)+' Wood Grain',asset=getCoverCeilingPhoto(finish);assert.equal(asset,r.asset);const bytes=fs.readFileSync(path.join(root,'public',asset));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),r.assetSha256);assert.equal(bytes.toString('ascii',0,4),'RIFF');}
assert.equal(getCoverCeilingPhoto('White'),undefined);assert.notEqual(getCoverCeilingPhoto('Hickory Wood Grain'),getCoverCeilingPhoto('Mahogany Wood Grain'));
console.log('PASS owner reference comparisons, catalog hardware identifiers and verified finish photo files');
