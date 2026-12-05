const assert = require('node:assert/strict');
const load = require('./load-project-ts.cjs');
const { makeConsultationProject } = load('src/lib/consultationProject');
const { planStudioWoodRoof } = load('src/lib/studioWoodRoof');
const { createEstimateHandoff } = load('src/lib/estimatingBridge');

const project = makeConsultationProject('wood-screen-installed-scope');
Object.assign(project.values, {
  woodRoofEnabled: true, woodRoofShape: 'gable', woodWidthFt: 16, woodDepthFt: 12,
  woodClearHeightFt: 10, woodPitch: 4, woodRakeFt: 0, woodPostBays: 2,
  woodRoofMount: 'freestanding', woodRoofCover: 'metal', woodCeiling: 'tongue-groove',
  woodPostWrap: 'cedar', woodBeamWrap: 'pvc', woodBase: 'ground',
  woodEnclosure: 'screen', woodEnclosureSides: 'front,left',
});

function near(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${label}: ${actual} != ${expected}`);
}

for (const fabric of ['tuff', 'suntex-80', 'suntex-90', 'unsupported']) {
  project.values.woodScreenFabric = fabric;
  const wood = planStudioWoodRoof(project);
  assert.ok(wood?.model, 'The test room needs a measured wood roof');
  const runs = wood.model.coordination.screenRuns;
  assert.ok(runs.length > 0 && runs.every(run => /^(front|left):/.test(run.id)));
  const selected = fabric === 'unsupported' ? 'tuff' : fabric;
  assert.equal(wood.model.coordination.project.coverScreenFabric, selected,
    'The 3D screen wall and room editor must receive the saved fabric');
  const scope = createEstimateHandoff(project).installedScope;
  assert.ok(scope?.screenRoom);
  assert.equal(scope.screenRoom.framing, 'standard');
  assert.equal(scope.screenRoom.fabric, selected);
  near(scope.screenRoom.linearFt, runs.reduce((sum, run) => sum + run.widthFt, 0), 'screen linear feet');
  assert.equal(scope.screenRoom.heightSegments.length, runs.length);
  scope.screenRoom.heightSegments.forEach((segment, index) => {
    const run = runs[index];
    near(segment.widthFt, run.widthFt, 'segment width');
    near(segment.heightFromFt, run.topFrom - run.bottomY, 'segment start height');
    near(segment.heightToFt, run.topTo - run.bottomY, 'segment end height');
  });
}
const clearRuns=planStudioWoodRoof(project).model.coordination.screenRuns;
project.values.woodScreenWallOptions=JSON.stringify(Object.fromEntries(clearRuns.map(run=>[run.id,{treatment:'integrated-kick',kickHeightFt:2}])));
const standardKick=createEstimateHandoff(project).installedScope.screenRoom.kickPanelEquivalentFt;
assert.ok(standardKick>0,'A 24 in integrated panel must have a billable net width');
project.values.woodScreenWallOptions=JSON.stringify(Object.fromEntries(clearRuns.map(run=>[run.id,{treatment:'integrated-kick',kickHeightFt:4}])));
const tallKick=createEstimateHandoff(project).installedScope.screenRoom.kickPanelEquivalentFt;
assert.ok(Math.abs(tallKick-2*standardKick)<.03,
  `A 48 in panel should use twice the 24 in service quantity: ${tallKick} vs ${standardKick}`);
project.values.woodScreenWallOptions='';

project.values.woodEnclosure = 'sunroom';
assert.equal(createEstimateHandoff(project).installedScope.screenRoom, null,
  'A wood sunroom must not generate a screen room price');
project.values.woodEnclosure = 'none';
assert.equal(createEstimateHandoff(project).installedScope.screenRoom, null,
  'A roof without screen walls must not generate a screen room price');

const renaissance = makeConsultationProject('renaissance-screen-scope');
renaissance.coverFamily = 'Moderno';
renaissance.coverScreenStyle = 'dolce-standard';
renaissance.coverScreenFabric = 'suntex-90';
const renaissanceScope = createEstimateHandoff(renaissance).installedScope;
assert.ok(renaissanceScope.screenRoom?.linearFt > 0);
assert.equal(renaissanceScope.screenRoom.framing, 'renaissance');
assert.equal(renaissanceScope.screenRoom.fabric, 'suntex-90');
assert.ok(renaissanceScope.screenRoom.kickPanelEquivalentFt>0,'Renaissance integrated kick panel is measured separately');

console.log('Wood screen room handoff passed measured runs, all fabric choices, inactive rooms, and Renaissance isolation.');
