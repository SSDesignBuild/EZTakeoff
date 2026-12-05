const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/exactDeckDrawing.ts'),'utf8');
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};
new Function('require','module','exports',output)(require,mod,mod.exports);
const {parseDeckLengthFt,parseDeckCoordinateFt,exactDeckNextPoint,exactDeckRectangleFourth}=mod.exports;

assert.equal(parseDeckLengthFt('10 ft'),10);
assert.equal(parseDeckLengthFt('10\' 6"'),10.5);
assert.equal(parseDeckLengthFt('6 in'),.5);
assert.equal(parseDeckLengthFt('6"'),.5);
assert.equal(parseDeckLengthFt('0.5'),.5);
assert.equal(parseDeckLengthFt('1.5'),1.5,'Bare decimals are feet, so 1.5 is 18 in');
for(const value of ['', '0', '-1', '1 ft 12 in', '1.55', 'not measured'])
 assert.equal(parseDeckLengthFt(value),null,'Invalid or sub-inch side rejected: '+value);
assert.equal(parseDeckCoordinateFt('6 in'),.5);
assert.equal(parseDeckCoordinateFt('-6 in'),-.5);
assert.equal(parseDeckCoordinateFt('0'),0);

let points=[{x:.5,y:0}];
points.push(exactDeckNextPoint(points,10,'east','right'));
points.push(exactDeckNextPoint(points,10,'east','right'));
const fourth=exactDeckRectangleFourth(points);
assert.deepEqual([...points,fourth],[{x:.5,y:0},{x:10.5,y:0},{x:10.5,y:10},{x:.5,y:10}],
 'A lower tier can be set out 6 in from origin, drawn 10 x 10 with two dimensions and closed exactly');
assert.equal(Math.abs(points[1].x-points[0].x),10);
assert.equal(Math.abs(points[2].y-points[1].y),10);
assert.deepEqual(exactDeckNextPoint(points,parseDeckLengthFt('6 in'),'east','left'),{x:11,y:10},
 'A 6-in return has its actual half-foot length and orthogonal direction');
assert.equal(exactDeckRectangleFourth([{x:0,y:0},{x:10,y:0},{x:9,y:9}]),null,
 'Non-orthogonal drawings do not silently become rectangles');
const diagonal=[{x:0,y:0},{x:3,y:4}];
const perpendicular=exactDeckNextPoint(diagonal,5,'east','right');
assert.ok(Math.abs((diagonal[1].x-diagonal[0].x)*(perpendicular.x-diagonal[1].x)+
 (diagonal[1].y-diagonal[0].y)*(perpendicular.y-diagonal[1].y))<1e-9);
assert.ok(Math.abs(Math.hypot(perpendicular.x-diagonal[1].x,perpendicular.y-diagonal[1].y)-5)<1e-9);
console.log('PASS exact feet/inches parsing, 6-in tier offset, 10x10 right-angle draw, rectangle closure and diagonal orthogonality');
