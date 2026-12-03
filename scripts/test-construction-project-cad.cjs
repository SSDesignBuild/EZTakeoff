const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-project-ts.cjs');
const { makeConsultationProject } = load('src/lib/consultationProject');
const { createEstimateHandoff } = load('src/lib/estimatingBridge');
const { buildProjectConstructionDrawingSet } = load('src/lib/constructionProjectCad');
const { buildConstructionAssembly } = load('src/lib/constructionAssembly');
const { constructionVectorPdf, constructionDxf } = load('src/lib/constructionCadExport');
const { planRenaissanceCoverWalls } = load('src/lib/renaissanceCoverWallLayout');
const { buildDeckModel } = load('src/lib/deckModel');
const { materialDrawingLabel } = load('src/lib/materialCutPlan');
const { buildPatioPanelLayout } = load('src/lib/patioLayout');
const initial = makeConsultationProject('cad-private-synthetic-fixture');
const values = { ...initial.values, deckShape: JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}]),
  deckHeight: 5, pictureFrameCount: 1, stairCount: 1, stairEdgeIndex: 2, stairOffset: 6, stairWidth: 4,
  stairRailingLeft: true, stairRailingRight: true,
  deckingMaterial: 'TimberTech Legacy - Ashwood', poJobName: 'S&S CAD verification example', jobAddress: 'Synthetic demonstration',
  patioCanLightCount: 4, patioFanCount: 1, patioFanLight: true };
const project = { ...initial, kind: 'covered-deck', values, coverFamily: 'Moderno', coverScreenStyle: 'elite-add-a-room',
  coverWidthFt: 16, coverProjectionFt: 12, coverHeightFt: 9 };
const items = createEstimateHandoff(project).materials;
const set = buildProjectConstructionDrawingSet(values, items, { mode: 'detail', project, computedItems: items, revision: 'R3-QA' });
assert.equal(set.issues.length,1,'Only the long-flight support review remains, not a mismatched saved enclosure');
assert.match(set.issues[0],/Cut stringer horizontal run.*intermediate support.*withheld/);
const wall = planRenaissanceCoverWalls(buildDeckModel(values), project, [0,0], 5);
for (const run of wall.measuredRuns) {
  const sheet = set.sheets.find(s => s.title.startsWith('ELITE ' + run.id.toUpperCase() + ' WALL'));
  assert.ok(sheet, 'Every configured Elite wall has its own dimensioned elevation');
  assert.ok(sheet.entities.some(e => e.type === 'dimension' && Math.abs(e.measuredIn - run.widthFt * 12) < 1e-7), 'Clear opening width comes from actual post faces');
}
const assembly = buildConstructionAssembly(values, {project});
assert.ok(!assembly.parts.some(p => p.kind === 'rail' && /^M-RL/.test(p.assemblyId)), 'Integrated sunroom has no ghost deck rails');
assert.ok(assembly.parts.some(p => p.kind === 'rail-post'), 'Selected stair rail posts are retained');
const overview = set.sheets.find(s => s.id === 'E101');
assert.equal(overview.entities.filter(e => e.type === 'circle' && String(e.sourcePartId).startsWith('E-L')).length, 5, 'All four cans and the fan are set out');
assert.ok(set.sheets.some(s => s.id.startsWith('E3')), 'Enclosure/fixture setout register is included');
const dxf = constructionDxf(set), pdf = constructionVectorPdf(set);
assert.equal((dxf.match(/\nLAYOUT\n/g) || []).length, set.sheets.length + 1, 'Named print layouts plus Model');
assert.ok(dxf.includes('PART=E-CP01') && dxf.includes('PART=E-FRONT'), 'Native CAD keeps enclosure source references');
assert.ok(!/NaN|Infinity/.test(dxf));

const panelValues = { ...initial.values, deckShape: JSON.stringify([{x:0,y:0},{x:18,y:0},{x:18,y:12},{x:0,y:12}]),
  deckHeight: 5, panelWidth: 4, fanBeamCount: 2, fanBeamSelections: '[]', patioFanCount: 2,
  patioFanAttachment: 'panel', patioFanLight: true };
const panelProject = { ...initial, kind: 'covered-deck', values: panelValues, coverFamily: 'Moderno', coverRoofStyle: 'studio',
  coverMount: 'wall-attached', coverScreenStyle: 'none', coverWidthFt: 16, coverProjectionFt: 11,
  coverSideOverhangFt: 1, coverFrontOverhangFt: 1, coverHeightFt: 9 };
const panelSet = buildProjectConstructionDrawingSet(panelValues, [], { mode: 'crew', project: panelProject });
const panelOverview = panelSet.sheets.find(s => s.id === 'E101');
const panelCover = planRenaissanceCoverWalls(buildDeckModel(panelValues), panelProject, [0,0], 5);
const expectedPanels = buildPatioPanelLayout(panelCover.plan.roofWidthFt, 4, 2);
assert.equal(panelOverview.entities.filter(e => e.type === 'text' && String(e.sourcePartId).startsWith('E-PANEL-')).length, expectedPanels.pieces.length, 'Every shared 2/4-ft module and cut has a stable P-tag');
assert.equal(panelOverview.entities.filter(e => e.type === 'line' && String(e.sourcePartId).startsWith('E-FAN-BEAM-')).length, 2, 'Two selected fan-beam axes are drawn from the shared slot layout');
assert.equal(panelOverview.entities.filter(e => e.type === 'dimension' && e.label.includes('BEAM INSET')).length, 2, 'Both selected fan-beam slot insets are dimensioned');
const {dimensionGeometry}=load('src/lib/constructionCadScene');
const circles=panelOverview.entities.filter(e=>e.type==='circle'&&e.sourcePartId?.startsWith('E-L'));
for(const inset of panelOverview.entities.filter(e=>e.type==='dimension'&&e.label.includes('BEAM INSET'))){
 const tag=dimensionGeometry(inset).find(p=>p.type==='text');
 assert.ok(circles.every(c=>tag.at.y+tag.height<c.center.y-c.radius),'Fan-beam dimensions clear the ceiling fixture outlines');
}
assert.ok(panelOverview.entities.some(e => e.type === 'text' && e.text.includes('PANEL MODULE SCHEDULE')), 'E101 includes a readable panel module schedule');
assert.equal(panelOverview.entities.filter(e => e.type === 'line' && String(e.sourcePartId).startsWith('E-GUTTER-')).length, 3, 'Renaissance plan identifies the front and two side gutters');
for(const scenario of [
 {fixtureCount:0,spare:'left',expected:'left'},
 {fixtureCount:0,spare:'right',expected:'right'},
 {fixtureCount:0,spare:'unassigned',expected:null},
 {fixtureCount:1,spare:'unassigned',expected:'fixture'},
]){
 const v={...panelValues,fanBeamCount:1,patioFanCount:scenario.fixtureCount,gableSpareFanPlane:scenario.spare};
 const p={...panelProject,values:v,coverRoofStyle:'gable',coverHeightFt:11};
 const h=createEstimateHandoff(p),d=buildProjectConstructionDrawingSet(v,[],{mode:'crew',project:p});
 const {stock,modules}=JSON.parse(h.selections.coverPanelSetoutJson);
 const measured=planRenaissanceCoverWalls(buildDeckModel(v),p,[0,0],5).plan;
 const len=Math.hypot(measured.roofWidthFt/2,measured.ridgeTopFt-measured.backTopFt);
 assert.equal(stock.length,2*modules.length,'one panel on each parallel roof plane per module');
 assert.ok(stock.every(row=>Math.abs(row.lengthFt-len)<1e-8));
 const rows=h.materials.filter(r=>r.category==='Renaissance roof panel setout');
 assert.equal(rows.reduce((n,r)=>n+r.quantity,0),stock.length);
 assert.equal(rows.filter(r=>r.name==='Fan-beam insulated roof panel').length,1);
 assert.ok(!h.materials.some(r=>r.category==='Roof system - fan-beam allowance'),'no duplicate fixture panel');
 const e=d.sheets.find(s=>s.id==='E101');
 const axes=e.entities.filter(a=>a.type==='line'&&a.sourcePartId?.startsWith('E-FAN-BEAM'));
 if(!scenario.expected){assert.equal(axes.length,0);assert.ok(d.issues.some(i=>i.includes('unassigned gable')));continue;}
 const plane=scenario.expected==='fixture'?h.addOns.fixtures.find(f=>f.category==='fan').panelSupport.plane:scenario.expected;
 assert.equal(stock.find(row=>row.fan).plane,plane);assert.equal(axes.length,1);
 assert.ok(axes[0].sourcePartId.endsWith(plane.toUpperCase()));
 assert.ok(Math.abs(Math.abs(axes[0].b.x-axes[0].a.x)*e.scale/72-measured.roofWidthFt*6)<.0001,'axis terminates at ridge');
}
if (process.env.CAD_QA_DIR) {
  const dir = path.resolve(process.env.CAD_QA_DIR); fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(path.join(dir, 'construction-enclosure.pdf'), pdf);
  fs.writeFileSync(path.join(dir, 'construction-enclosure.dxf'), dxf);
  fs.writeFileSync(path.join(dir, 'construction-enclosure-manifest.json'), JSON.stringify({sheets:set.sheets.map(s=>({id:s.id,title:s.title,scale:s.scale})),
    walls:wall.measuredRuns, partCount:assembly.parts.length, connectionCount:assembly.connections.length,
    materials:items.map(i=>({name:i.name,quantity:i.quantity,label:materialDrawingLabel(i)}))},null,2));
  fs.writeFileSync(path.join(dir, 'construction-enclosure-assembly.json'), JSON.stringify(assembly));
}
console.log('PASS Studio CAD: saved project context, clear wall widths, no ghost rails, all ceiling fixtures, native print layouts and enclosure dimensions');
