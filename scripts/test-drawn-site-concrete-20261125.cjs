/* Real polygon area/volume, independent site coordinates, and duplicate scope checks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){let full=path.resolve(root,file);if(!fs.existsSync(full))full+='.ts';if(full.endsWith('.json'))return JSON.parse(fs.readFileSync(full,'utf8'));if(cache.has(full))return cache.get(full).exports;const mod={exports:{}};cache.set(full,mod);const js=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;new Function('require','module','exports',js)((name)=>name.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(full),name))):require(name),mod,mod.exports);return mod.exports;}
const concrete=load('src/lib/siteConcrete'),landing=load('src/lib/stairConcreteLanding');
const approx=(actual,expected,msg)=>assert.ok(Math.abs(actual-expected)<1e-7,msg||`${actual} != ${expected}`);
const rectangle=(x,y,w,d)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
const area=(id,points,thicknessIn=4,elevationFt=.055)=>({id,name:id,points,thicknessIn,elevationFt});
const values={deckShape:JSON.stringify(rectangle(0,0,16,12)),stairEdgeIndex:-1};
const withAreas=areas=>({...values,siteConcreteAreas:JSON.stringify(areas)});

const curved=area('Curve',rectangle(30,20,12,10));
curved.points[0].bowFt=-2;
const curvedPlan=concrete.planSiteConcrete(withAreas([curved]));
assert.equal(curvedPlan.canQuantify,true);
assert.ok(Math.abs(curvedPlan.totalAreaSqFt-136)<.05,'Parabolic edge adds 2/3 × chord × bow');
assert.ok(curvedPlan.areas[0].points.length>4,'Shared plan contains the curve outline used by 3D/CAD');
assert.equal(concrete.readSiteConcreteAreas(JSON.stringify([curved]))[0].points[0].bowFt,-2,'Saved editable curve survives readback');
const badCurve={...curved,points:curved.points.map((p,i)=>i? p:{...p,bowFt:Infinity})};
assert.ok(concrete.validateSiteConcreteArea(badCurve).length,'Non-finite curve cannot be ordered');
const splitAt=.35,split=concrete.splitSlabEdge(curved.points,0,splitAt);
assert.equal(split.length,5,'A point can be inserted on the curved edge');
for(const t of [0,.1,.4,.75,1]){
 const original=concrete.slabEdgePoint(curved.points[0],curved.points[1],t);
 const segment=t<=splitAt?concrete.slabEdgePoint(split[0],split[1],t/splitAt):
   concrete.slabEdgePoint(split[1],split[2],(t-splitAt)/(1-splitAt));
 approx(segment.x,original.x,'Curve subdivision preserves X at every station');
 approx(segment.y,original.y,'Curve subdivision preserves Y at every station');
}
const splitPlan=concrete.planSiteConcrete(withAreas([{...curved,points:split}]));
assert.equal(splitPlan.canQuantify,true);
assert.ok(Math.abs(splitPlan.totalAreaSqFt-curvedPlan.totalAreaSqFt)<.02,'Inserting a curved-edge point keeps quoted area');
assert.equal(splitPlan.areas[0].setoutCorners.length,5,'Crew setout retains editable vertices rather than sampled tessellation');
assert.deepEqual(concrete.readSiteConcreteAreas(concrete.serializeSiteConcreteAreas([{...curved,points:split}]))[0].points,
 split,'Save/reopen preserves both quadratic controls and the inserted station');
const rounded=area('Rounded',rectangle(0,0,10,8).map((point,i)=>({...point,roundFt:i===0?4:0})));
const roundedPlan=concrete.planSiteConcrete(withAreas([rounded]));
assert.equal(roundedPlan.canQuantify,true);
assert.ok(roundedPlan.areas[0].areaSqFt<80,'Independent rounded corner changes the actual shared surface');
assert.equal(roundedPlan.areas[0].setoutCorners.filter(point=>point.roundFt).length,1);
const roundSplit=concrete.splitSlabEdge(rounded.points,0);
assert.equal(concrete.planSiteConcrete(withAreas([{...rounded,points:roundSplit}])).canQuantify,true,
 'Insertion moves outside the rounded trim and keeps the slab buildable');
assert.ok(Math.abs(concrete.planSiteConcrete(withAreas([{...rounded,points:roundSplit}])).totalAreaSqFt-
 roundedPlan.totalAreaSqFt)<.02,'Inserting beside a rounded corner keeps measured area');
const roundedBorder={...rounded,borderStampId:'sikastamp-4-x-4-granite-border-3-row',borderWidthIn:6};
const roundedBorderPlan=concrete.planSiteConcrete(withAreas([roundedBorder]));
assert.equal(roundedBorderPlan.canQuantify,true);
approx(roundedBorderPlan.areas[0].fieldFinishAreaSqFt+roundedBorderPlan.areas[0].borderFinishAreaSqFt,
 roundedBorderPlan.areas[0].areaSqFt,'Rounded border, surface and quantity share one outline');
const specified={...curved,wireMesh:true,fiberMesh:false,gravelBaseIn:6,mixPsi:5000};
const specifiedArea=concrete.planSiteConcrete(withAreas([specified])).areas[0];
assert.equal(concrete.readSiteConcreteAreas(concrete.serializeSiteConcreteAreas([specified]))[0].mixPsi,5000,
 'Save/reopen preserves selected concrete construction specifications');
approx(specifiedArea.wireMeshSqFt,specifiedArea.areaSqFt);
approx(specifiedArea.fiberMeshCuYd,0);
approx(specifiedArea.gravelCuYd,specifiedArea.areaSqFt*.5/27);
assert.equal(specifiedArea.mixPsi,5000);
for(const bad of [{...specified,mixPsi:6000},{...specified,gravelBaseIn:-1},
 {...specified,points:specified.points.map((p,i)=>i? p:{...p,roundFt:100})}])
 assert.equal(concrete.planSiteConcrete(withAreas([bad])).canQuantify,false,'Invalid construction setout blocks quantities');
const schedule=load('src/lib/siteConcretePlanLayout').concreteSchedulePages([specifiedArea],
 (text,size)=>text.length*size*.55).flatMap(page=>page.rows.flatMap(row=>row.lines.map(line=>line.text))).join(' ');
assert.ok(schedule.includes('5,000 PSI mix')&&schedule.includes('6 in gravel'));
assert.ok(schedule.includes('C1 setout')&&schedule.includes('curve midpoint'),'Crew schedule contains measured curve stations');

const decorated=area('Four curved edges',rectangle(0,0,16,12).map((p,i)=>({...p,bowFt:i%2===0?-3:-2})));
decorated.borderStampId='sikastamp-4-x-4-granite-border-3-row';
decorated.borderWidthIn=12;
const start=performance.now();
const decoratedPlan=concrete.planSiteConcrete(withAreas([decorated]));
const elapsedMs=performance.now()-start;
assert.ok(elapsedMs<4500,`Four curved borders took ${elapsedMs.toFixed(0)} ms to plan`);
assert.equal(decoratedPlan.canQuantify,true);
const decoratedArea=decoratedPlan.areas[0];
assert.ok(decoratedArea.points.length>=200,'Rendering, borders and takeoff retain the precise curved outline');
assert.ok(Math.abs(decoratedArea.areaSqFt-288)<.05,'The four parabolic additions total 96 sq ft');
assert.ok(Math.abs(decoratedArea.borderFinishAreaSqFt-57.311)<.001,'Border clipping matches the full-resolution curved geometry');
approx(decoratedArea.fieldFinishAreaSqFt+decoratedArea.borderFinishAreaSqFt,decoratedArea.areaSqFt);

const angle=.32,c=Math.cos(angle),s=Math.sin(angle);
const rotated=decorated.points.map(p=>({x:7+p.x*c-p.y*s,y:3+p.x*s+p.y*c,bowFt:p.bowFt}));
const moved=concrete.translateSlabCorners(rotated,'x',20);
const move=20-Math.min(...rotated.map(p=>p.x));
const movedOutline=concrete.slabOutline(moved),rotatedOutline=concrete.slabOutline(rotated);
for(const [i,point] of rotatedOutline.entries()){
 approx(movedOutline[i].x,point.x+move,'Translation preserves all curved and rotated setout stations');
 approx(movedOutline[i].y,point.y);
}

// A remote rectangular patio and a concave L slab use exact footprints, not bounding boxes.
const patio=area('Patio',rectangle(-30,25,12,10));
const concave=area('Walk',[{x:20,y:0},{x:26,y:0},{x:26,y:2},{x:22,y:2},{x:22,y:6},{x:20,y:6}],6);
const plan=concrete.planSiteConcrete(withAreas([patio,concave]));
assert.equal(plan.canQuantify,true);assert.deepEqual(plan.validationIssues,[]);
approx(plan.areas[0].areaSqFt,120);approx(plan.areas[0].perimeterFt,44);
approx(plan.areas[0].volumeCuFt,40);approx(plan.areas[1].areaSqFt,20);
approx(plan.areas[1].volumeCuFt,10);approx(plan.totalVolumeCuFt,50);
approx(plan.orderVolumeCuYd,50/27*1.05);
const bounds=concrete.siteConcreteSceneBounds(withAreas([patio,concave]));
assert.ok(bounds.minX<=-30&&bounds.maxX>=26&&bounds.maxY>=35,'Camera bounds include remote concrete');
assert.deepEqual(concrete.readSiteConcreteAreas(JSON.stringify([patio]))[0],patio,'Save/reload preserves independent site coordinates');

// Concave notches are empty; adjacent slabs share a boundary without double counting.
const notch=area('Empty notch',rectangle(22,2,4,4));
approx(concrete.siteConcreteOverlapAreaSqFt(concave.points,notch.points),0);
assert.equal(concrete.planSiteConcrete(withAreas([concave,notch])).canQuantify,true);
const duplicate=concrete.planSiteConcrete(withAreas([patio,{...patio,id:'Duplicate',name:'Duplicate'}]));
assert.equal(duplicate.canQuantify,false);assert.equal(duplicate.orderVolumeCuYd,0);
assert.ok(duplicate.validationIssues.some(issue=>issue.includes('overlaps')));
const crossing=area('Crossing',rectangle(-25,22,1,20));
approx(concrete.siteConcreteOverlapAreaSqFt(patio.points,crossing.points),10);
assert.equal(concrete.planSiteConcrete(withAreas([patio,crossing])).canQuantify,false);
const inside=area('Inside',rectangle(-29,26,1,1));
assert.equal(concrete.planSiteConcrete(withAreas([patio,inside])).canQuantify,false);

// A saved invalid shape remains an explicit blocker; no partial silently valid order.
for(const invalid of [
 {...patio,points:[{x:0,y:0},{x:2,y:2},{x:0,y:2},{x:2,y:0}]},
 {...patio,points:rectangle(0,0,0,10)},
 {...patio,points:[{x:0,y:0},{x:2,y:0},{x:1,y:0},{x:1,y:2}]},
 {...patio,thicknessIn:0},{...patio,thicknessIn:'4'},
 {...patio,elevationFt:Infinity},{...patio,points:null},
]){
 const result=concrete.planSiteConcrete(withAreas([invalid]));
 assert.equal(result.canQuantify,false);assert.ok(result.validationIssues.length);
 assert.equal(result.orderVolumeCuYd,0);
}
assert.equal(concrete.planSiteConcrete({...values,siteConcreteAreas:'{bad'}).canQuantify,false);
assert.equal(concrete.readSiteConcreteAreas(JSON.stringify([{...patio,thicknessIn:0}])).length,1,
 'Invalid editable slab must remain available to repair instead of disappearing from the editor');
assert.equal(concrete.planSiteConcrete(withAreas([patio,{...concave,id:patio.id}])).canQuantify,false);
const reverse={...patio,points:[...patio.points].reverse()};
approx(concrete.planSiteConcrete(withAreas([reverse])).totalAreaSqFt,120);

// The new site-plan landing option uses actual stair direction/width and never buys a duplicate pad.
const stairValues={...values,stairCount:1,stairEdgeIndex:1,stairOffset:4,stairWidth:4,deckHeight:3,
 stairLandingSurface:'bare-ground',stairLandingDepthFt:4,stairLandingThicknessIn:5,stairLandingAllowancePercent:5};
const pads=concrete.siteConcreteStairLandings(stairValues);
assert.equal(pads.length,1);
const pad=pads[0],drawnPad=area('Shared landing',pad.points,5,pad.elevationFt);
const conflict=concrete.planSiteConcrete({...stairValues,siteConcreteAreas:JSON.stringify([drawnPad])});
assert.equal(conflict.canQuantify,false);assert.ok(conflict.validationIssues.some(issue=>issue.includes('automatic Stair 1')));
assert.equal(landing.landingSurface('site-plan'),'site-plan');
assert.deepEqual(landing.planStairLandings([4],{stairLandingSurface:'site-plan'}),[]);
const supplied=concrete.planSiteConcrete({...stairValues,stairLandingSurface:'site-plan',siteConcreteAreas:JSON.stringify([drawnPad])});
assert.equal(supplied.canQuantify,true);approx(supplied.totalVolumeCuFt,pad.volumeCuFt);
const noLanding=concrete.planSiteConcrete({...stairValues,stairLandingSurface:'site-plan',siteConcreteAreas:JSON.stringify([patio])});
assert.equal(noLanding.canQuantify,false);assert.ok(noLanding.validationIssues.some(issue=>issue.includes('full')));
const misaligned=concrete.planSiteConcrete({...stairValues,stairLandingSurface:'site-plan',siteConcreteAreas:JSON.stringify([{...drawnPad,elevationFt:1}])});
assert.equal(misaligned.canQuantify,false);
const tiers={...stairValues,multiTierEnabled:true,lowerDeckShape:JSON.stringify(rectangle(35,2,8,8)),
 lowerDeckHeight:2,lowerStairEdgeIndex:1,lowerStairOffset:2};
assert.equal(concrete.siteConcreteStairLandings(tiers).length,2,'Both deck tiers contribute actual stair landing footprints');

// Handoff uses the very same measured polygon and quantity and withholds overlap orders.
const projects=load('src/lib/consultationProject'),bridge=load('src/lib/estimatingBridge');
const makeProject=projects.makeConsultationProject;
if(makeProject){
 const project=makeProject('site-concrete-qa');project.values={...project.values,...withAreas([patio,concave])};
 const exported=bridge.createEstimateHandoff(project);
 const material=exported.materials.find(item=>item.name==='Concrete — drawn site areas');
 assert.ok(material);approx(material.quantity,50/27*1.05);
 assert.deepEqual(exported.geometry.siteConcreteAreas[0].points,patio.points);
 project.values={...project.values,...withAreas([patio,{...patio,id:'dup'}])};
 const blocked=bridge.createEstimateHandoff(project);
 assert.equal(blocked.geometry.siteConcreteQuantitiesValid,false);
 assert.ok(!blocked.materials.some(item=>item.name==='Concrete — drawn site areas'));
 assert.ok(blocked.blockers.some(issue=>issue.includes('overlaps')));
 project.values={...project.values,...tiers,siteConcreteAreas:'[]'};
 const both=bridge.createEstimateHandoff(project);
 const bags=both.materials.find(item=>item.name==='80-lb bagged concrete — on-site stair landing pads');
 assert.ok(bags);assert.equal(bags.quantity,24,'Main and lower actual4x4x5 pads each require12bags');
 assert.equal(both.geometry.stairCount,2);
}else throw new Error('Project factory missing; handoff test must run, not silently skip.');
console.log('PASS arbitrary/concave concrete footprints, exact volume, duplicate blockers, shared stair landing coverage, scene bounds and estimator parity');
