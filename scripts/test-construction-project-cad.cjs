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
  stairLandingSurface: 'bare-ground-pad',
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
 {fixtureCount:0,spare:'left'},
 {fixtureCount:0,spare:'right'},
 {fixtureCount:0,spare:'unassigned'},
 {fixtureCount:1,spare:'unassigned'},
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
 assert.equal(rows.filter(r=>r.name==='Fan-beam insulated roof panel').reduce((sum,row)=>sum+row.quantity,0),
   scenario.fixtureCount,'Fan-beam panel count follows actual placed fans');
 assert.ok(!h.materials.some(r=>r.category==='Roof system - fan-beam allowance'),'no duplicate fixture panel');
 const e=d.sheets.find(s=>s.id==='E101');
 const axes=e.entities.filter(a=>a.type==='line'&&a.sourcePartId?.startsWith('E-FAN-BEAM'));
 if(!scenario.fixtureCount){
  assert.equal(axes.length,0,'No fan produces no selected beam axis');
  assert.equal(stock.filter(row=>row.fan).length,0,'No fan produces no fan-beam panel');
  continue;
 }
 const plane=h.addOns.fixtures.find(f=>f.category==='fan').panelSupport.plane;
 assert.equal(stock.find(row=>row.fan).plane,plane);assert.equal(axes.length,1);
 assert.ok(axes[0].sourcePartId.endsWith(plane.toUpperCase()));
 assert.ok(Math.abs(Math.abs(axes[0].b.x-axes[0].a.x)*e.scale/72-measured.roofWidthFt*6)<.0001,'axis terminates at ridge');
}
for (const roofStyle of ['studio', 'gable']) for (const attachment of ['panel', 'truss']) for (const count of [2, 3]) {
  const v = {...panelValues, patioFanCount: count, fanBeamCount: 0, patioFanAttachment: attachment, patioFanMount: 'low-profile'};
  const p = {...panelProject, values:v, coverFamily:'Classico', coverWidthFt:18, coverProjectionFt:12, coverHeightFt:10, coverRoofStyle:roofStyle};
  const handoff = createEstimateHandoff(p), d = buildProjectConstructionDrawingSet(v, [], {mode:'crew', project:p});
  const fans = handoff.addOns.fixtures.filter(f => f.category === 'fan');
  assert.equal(fans.length, count, 'Classico roof places each feasible selected fan');
  const stock = handoff.materials.filter(r => r.name === 'Fan-beam insulated roof panel');
  const axes = d.sheets.find(s => s.id === 'E101').entities.filter(e => e.sourcePartId?.startsWith('E-FAN-BEAM'));
  assert.equal(stock.length, attachment === 'panel' ? count : 0);
  assert.equal(axes.length, stock.length, 'Each ordered fan-beam panel has an actual CAD axis');
  for(const f of fans)assert.equal(!!f.panelSupport, attachment === 'panel');
}
const constrained = {...panelProject, coverFamily:'Classico', coverWidthFt:10, coverProjectionFt:8,
  values:{...panelValues, patioFanCount:3, fanBeamCount:0, patioFanAttachment:'panel', patioFanDiameterIn:52}};
assert.ok(createEstimateHandoff(constrained).blockers.some(i=>i.includes('of 3 selected 52-inch fan')));

for(const roofStyle of ['studio','gable'])for(const attachment of ['truss','panel'])for(const count of [2,3,4]){
  const v={...initial.values,deckHeight:8,deckShape:JSON.stringify([{x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}]),
    patioFanCount:count,patioFanAttachment:attachment,patioFanLight:true};
  const p={...initial,kind:'covered-deck',values:v,coverFamily:'Classico',coverWidthFt:16,coverProjectionFt:12,
    coverHeightFt:9,coverRoofStyle:roofStyle};
  const handoff=createEstimateHandoff(p),room=planRenaissanceCoverWalls(buildDeckModel(v),p,[8,6],8);
  const {plan}=room,fixtures=handoff.addOns.fixtures.filter(f=>f.category==='fan');
  assert.equal(fixtures.length,count,roofStyle+' '+attachment+' fits '+count+' fans');
  const diameter=fixtures[0].sizeFt[0];
  if(count===2)assert.equal(diameter,52/12,'Auto fit prefers the full blade diameter when it fits');
  if(count===4){
    assert.equal(diameter,48/12,'The complete four-fan layout needs the smaller blade diameter');
    const midZ=(room.back+room.frameFront)/2+6;
    assert.equal(new Set(fixtures.map(f=>[f.position[0]>8,f.position[2]>midZ].join())).size,4,'Four fans fill all four quadrants');
  }
  const drawing=buildProjectConstructionDrawingSet(v,[],{mode:'crew',project:p}).sheets.find(s=>s.id==='E101');
  const circles=drawing.entities.filter(e=>e.type==='circle'&&e.sourcePartId?.startsWith('E-L'));
  assert.equal(circles.length,count);
  assert.ok(circles.every(e=>Math.abs(e.radius-diameter/2*864/drawing.scale)<1e-8),'CAD uses the installed blade sweep');
  const insetLabels=drawing.entities.filter(e=>e.type==='dimension'&&e.label.includes('BEAM INSET'))
    .map(e=>dimensionGeometry(e).find(part=>part.type==='text'));
  for(const [i,label] of insetLabels.entries())for(const previous of insetLabels.slice(0,i)){
    const across=roofStyle==='gable'?'y':'x',lane=roofStyle==='gable'?'x':'y';
    assert.ok(Math.abs(label.at[lane]-previous.at[lane])>label.height||
      Math.abs(label.at[across]-previous.at[across])>(label.text.length+previous.text.length)*2.6,
      'Adjacent fan-beam inset labels use distinct space on E101');
  }
  assert.equal(handoff.materials.find(row=>row.category==='Patio fans').quantity,count);
  assert.equal(handoff.materials.filter(row=>row.name==='Fan-beam insulated roof panel').length,attachment==='panel'?count:0);
  for(const [i,f] of fixtures.entries()){
    const x=f.position[0]-8,y=f.position[1],z=f.position[2]-6,radius=diameter/2;
    assert.ok(f.hasLight&&f.label.includes(Math.round(diameter*12)+'-inch'));
    assert.ok(x-radius+1e-8>=room.frameLeft+1.5&&x+radius<=room.frameRight-1.5+1e-8);
    assert.ok(z-radius+1e-8>=room.back+1.5&&z+radius<=room.frameFront-1.5+1e-8);
    assert.ok(y-f.sizeFt[1]-.04>=8+.0625+7);
    assert.ok(fixtures.slice(0,i).every(q=>Math.hypot(q.position[0]-f.position[0],q.position[2]-f.position[2])>=diameter+.1-1e-8));
    const station=plan.gable?z-room.theoreticalBack+plan.rearOverhangFt:x-room.xMid;
    const trusses=plan.gable?plan.gableTrussStationsFt:plan.projectionTrussStationsFt;
    if(attachment==='truss')assert.ok(trusses.some(t=>Math.abs(t-station)<1e-8));
    else assert.ok(f.panelSupport&&trusses.every(t=>Math.abs(t-station)>.23));
  }
  if(roofStyle==='studio'&&attachment==='truss'&&count===4){
    assert.ok(fixtures.every(f=>f.mountStyle==='low-profile'),'Auto fits the lower ceiling using an 8-inch drop');
    const explicit=createEstimateHandoff({...p,values:{...v,patioFanDiameterIn:52,patioFanMount:'standard'}});
    assert.ok(explicit.addOns.fixtures.filter(f=>f.category==='fan').every(f=>f.sizeFt[0]===52/12&&f.mountStyle==='standard'));
    assert.ok(explicit.blockers.some(i=>i.includes('of 4 selected 52-inch fan')),'Explicit sizing can limit placement and is reported');
  }
}

const { ariaShadeTubeStations, RENAISSANCE_ANONYMIZED_REFERENCE_CASES } = load('src/lib/renaissanceManufacturer');
const { buildEnclosureConstructionSheets } = load('src/lib/constructionEnclosureCad');
const coverReview = [];
for (const reference of RENAISSANCE_ANONYMIZED_REFERENCE_CASES) {
  const roofValues = { ...values, deckShape: JSON.stringify([{x:0,y:0},{x:20,y:0},{x:20,y:18},{x:0,y:18}]), stairCount: 0,
    patioCanLightCount: 0, patioFanCount: 0, fanBeamCount: 0 };
  const p = {
    ...initial, values: roofValues, coverFamily: reference.family, coverFraming: reference.variant, coverRoofStyle: reference.roofStyle,
    coverMount: reference.mount, coverWidthFt: reference.frameWidthFt, coverProjectionFt: reference.frameProjectionFt,
    coverHeightFt: reference.postHeightFt, coverScreenStyle: 'none', coverPostCount: reference.frontPosts,
    ...(reference.id === 'moderno-sd-dolce' ? {coverPrivacyWallGaps: {front: 4}, coverPrivacyMount: {front: 'inside'},
      coverPrivacyWallExtents:{front:{startPct: 20, endPct: 80, bottomFt: 1, topFt: 7}}} : {}),
  };
  const cover = planRenaissanceCoverWalls(buildDeckModel(roofValues), p, [0,0], 5);
  const review = buildEnclosureConstructionSheets(roofValues, p);
  const [plan, front, side] = review.sheets;
  const exists = (sheet, prefix) => sheet.entities.some(e => e.sourcePartId?.startsWith(prefix));
  assert.equal(exists(plan, 'E-RECEIVER'), cover.plan.attached);
  assert.equal(exists(side, 'E-RECEIVER'), cover.plan.attached);
  assert.equal(exists(front, 'E-FRONT-KING'), cover.plan.gable);
  assert.equal(exists(plan, 'E-ROOF-RIDGE'), cover.plan.gable);
  assert.equal(front.entities.filter(e => e.type === 'polyline' && e.sourcePartId?.startsWith('E-FRONT-HEADER-')).length,
    cover.frontPosts.length + 1, 'Header is drawn in true side-clipped spans between the post faces');
  if (['Aria', 'Fresco'].includes(reference.family)) {
    assert.equal(plan.entities.filter(e => e.type === 'line' && e.sourcePartId?.startsWith('E-TRUSS-')).length, cover.plan.projectionTrussStationsFt.length);
  }
  if (reference.family === 'Aria') {
    const tubes = plan.entities.filter(e => e.type === 'line' && e.sourcePartId?.startsWith('E-SHADE-TUBE-'));
    const stations = ariaShadeTubeStations(cover.plan.roofProjectionFt);
    assert.equal(tubes.length, stations.length);
    const origin = plan.entities.find(e => e.sourcePartId === 'E-ROOF').points[0].y;
    tubes.forEach((tube, i) => assert.ok(Math.abs((tube.a.y - origin) * plan.scale / 864 - stations[i]) < 1e-8));
  }
  if (p.coverPrivacyWallGaps?.front) {
    const privacy = review.sheets.find(s => s.id === 'E-P01');
    assert.ok(exists(plan, 'E-PRIVACY-FRONT'));
    assert.equal(privacy.entities.filter(e => e.sourcePartId?.startsWith('E-PRIVACY-FRONT-U')).length, 2);
    const tubes = privacy.entities.filter(e => e.sourcePartId?.startsWith('E-PRIVACY-FRONT-T'));
    assert.ok(tubes.length > 10);
    for (let i = 1; i < tubes.length; i++) {
      assert.ok(Math.abs((tubes[i - 1].points[3].y - tubes[i].points[0].y) * privacy.scale / 72 - 4) < 1e-7);
    }
    assert.ok(buildProjectConstructionDrawingSet(roofValues, [], { mode: 'crew', project: p }).sheets.some(s => s.id === privacy.id));
  }
  if (process.env.CAD_QA_DIR) {
    const full = buildProjectConstructionDrawingSet(roofValues, [], { mode: 'crew', project: p });
    coverReview.push([reference.id, {...full, sheets: full.sheets.filter(s => s.purpose === 'cover')}]);
  }
}
if (process.env.CAD_QA_DIR) {
  const dir = path.resolve(process.env.CAD_QA_DIR); fs.mkdirSync(dir, {recursive:true});
  for (const [id, coverSet] of coverReview) {
    fs.writeFileSync(path.join(dir, id + '.pdf'), constructionVectorPdf(coverSet));
    fs.writeFileSync(path.join(dir, id + '.dxf'), constructionDxf(coverSet));
  }
  fs.writeFileSync(path.join(dir, 'construction-enclosure.pdf'), pdf);
  fs.writeFileSync(path.join(dir, 'construction-enclosure.dxf'), dxf);
  fs.writeFileSync(path.join(dir, 'construction-enclosure-manifest.json'), JSON.stringify({sheets:set.sheets.map(s=>({id:s.id,title:s.title,scale:s.scale})),
    walls:wall.measuredRuns, partCount:assembly.parts.length, connectionCount:assembly.connections.length,
    materials:items.map(i=>({name:i.name,quantity:i.quantity,label:materialDrawingLabel(i)}))},null,2));
  fs.writeFileSync(path.join(dir, 'construction-enclosure-assembly.json'), JSON.stringify(assembly));
}
console.log('PASS Studio CAD: saved project context, clear walls, fixtures, native layouts and seven Renaissance frame/roof/privacy cases');
