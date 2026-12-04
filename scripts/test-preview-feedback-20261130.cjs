/* Synthetic tests for the expanded R5 video feedback; no proprietary span values. */
const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {splitScreenRunAtPosts,planRenaissanceCoverWalls,spanConfigurationKey}=load('src/lib/renaissanceCoverWallLayout');
const {screenDoorPercentForRun,screenRunPieces}=load('src/lib/screenWallScope');
const {privacyWallExtent}=load('src/lib/renaissancePrivacyWallGeometry');
const {planRenaissanceDownspout,deckFrontExitZ}=load('src/lib/renaissanceDownspoutRouting');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildDeckModel}=load('src/lib/deckModel');
const {makeDefaultEliteWallSections,fitEliteTransom,copyEliteSectionStyle,eliteWallSections,eliteWallDimensionWarnings}=load('src/lib/eliteSunroomStudio');
const {sunroomDoorRect}=load('src/lib/sunroomSectionGeometry');
const {planLightingAddons,getOverheadAddonAvailability}=load('src/lib/lightingAddons');
const near=(a,b,tol=.002)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const run={id:'front',from:[0,0],to:[20,0],topFrom:14,topTo:13,bottomY:5,widthFt:20};
const bays=splitScreenRunAtPosts(run,[[10,0]],.25);assert.deepEqual(bays.map(r=>r.id),['front:bay-1','front:bay-2']);near(bays[0].to[0],9.75);near(bays[1].from[0],10.25);near(bays[1].topFrom,13.4875);
assert.equal(splitScreenRunAtPosts(run,[[10,1]],.25).length,1);
const base=makeConsultationProject('synthetic feedback');const screen={...base,coverFamily:'Moderno',coverDoorSide:'front:bay-2',coverDoorEnabled:true};
assert.equal(screenDoorPercentForRun(screen,bays[0],bays),null);assert.equal(screenDoorPercentForRun(screen,bays[1],bays),50);
bays[0].stairCentersFt=[4];const pos=screenDoorPercentForRun(screen,bays[0],bays);near(screenRunPieces(bays[0],5,false,1,pos).opening.centerFt,4);assert.equal(screenDoorPercentForRun(screen,bays[1],bays),null);bays[0].stairCentersFt=[.5];assert.equal(screenDoorPercentForRun(screen,bays[0],bays),null);
const ext=privacyWallExtent(run,5,{startPct:25,endPct:75,bottomFt:2,topFt:8});assert.deepEqual(ext.from,[5,0]);assert.deepEqual(ext.to,[15,0]);near(ext.bottom,7);near(ext.topFrom,13);near(ext.topTo,13);assert.equal(privacyWallExtent(run,5,{startPct:90,endPct:50}),null);
const routeBase={outlet:[0,14,2],coverPosts:[[0,0]],deckPosts:[[0,0]],coverPostWidthFt:.32,deckPostWidthFt:.46,deckHeightFt:5,groundFt:0,exitDirection:[0,1],deckOutsideZFt:.7,deckRimDepthFt:1};
for(const extra of [{},{skirtingFaceZFt:.85}]){
 const route=planRenaissanceDownspout({...routeBase,...extra});assert.ok(route);let crossings=0;
 for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i];for(const y of [5,4.5,4])if(Math.min(a[1],b[1])<=y&&Math.max(a[1],b[1])>=y&&a[1]!==b[1]){const f=(y-a[1])/(b[1]-a[1]);assert.ok(a[2]+(b[2]-a[2])*f>=.7+.19);crossings++;}}
 assert.ok(crossings>=3);if(extra.skirtingFaceZFt)assert.ok(route.straps.some(s=>s.kind==='skirting'));
}
assert.equal(deckFrontExitZ([[0,0],[18,0],[18,8],[10,8],[10,14],[0,14]],[17,7]),8);
const s=makeDefaultEliteWallSections(run)[0],changed=fitEliteTransom(run,s,'left',2);near(changed.leftTransomHeight-changed.rightTransomHeight,1);near(changed.height,9);const changed2=fitEliteTransom(run,changed,'right',1.25);near(changed2.leftTransomHeight,2.25);
const reversed={...run,topFrom:13,topTo:14};const c=copyEliteSectionStyle({...changed,kickSection:'picture-window'},makeDefaultEliteWallSections(reversed)[0],reversed);assert.equal(c.kickSection,'picture-window');near(c.rightTransomHeight-c.leftTransomHeight,1);
const stairs={...run,stairCentersFt:[6]};const entry=eliteWallSections(base,stairs)[0];near((sunroomDoorRect(entry).start+sunroomDoorRect(entry).end)/2,6);
const original={...run,to:[15.1,0],widthFt:15.1,topFrom:14,topTo:14};
const reseated={...original,to:[14.78,0],widthFt:14.78};
const defaultOpening=makeDefaultEliteWallSections(original)[0];
const savedOpening={...defaultOpening,mainSection:'casement'};
const legacyOpening={...savedOpening};delete legacyOpening.widthSource;
const savedProject={...base,eliteSunroom:{walls:{front:JSON.stringify([legacyOpening])}}};
const resized=eliteWallSections(savedProject,reseated);
near(resized[0].width,14.78);assert.equal(resized[0].mainSection,'casement');
assert.ok(!eliteWallDimensionWarnings(reseated,resized).some(issue=>issue.includes('sections total')));
const customProject={...base,eliteSunroom:{walls:{front:JSON.stringify([{...savedOpening,widthSource:'custom'}])}}};
near(eliteWallSections(customProject,reseated)[0].width,15.1);
assert.ok(eliteWallDimensionWarnings(reseated,eliteWallSections(customProject,reseated)).some(issue=>issue.includes('sections total')));
const multiProject={...base,eliteSunroom:{walls:{front:JSON.stringify([savedOpening,{...savedOpening,id:'legacy-2',width:2}])}}};
assert.deepEqual(eliteWallSections(multiProject,reseated).map(section=>section.width),[15.1,2]);
const values={...base.values,deckShape:JSON.stringify([{x:0,y:0},{x:20,y:0},{x:20,y:16},{x:0,y:16}]),deckHeight:5,stairCount:0};const deck=buildDeckModel(values);
const cover={...base,values,coverFamily:'Moderno',coverWidthFt:20,coverProjectionFt:16,coverFraming:'standard',coverPostCount:2};const limits={family:'Moderno',variant:'standard',projectionFt:16,configurationKey:spanConfigurationKey(cover,16),maxBeamBayFt:10,maxProjectionFt:16,reference:'SYNTHETIC ONLY'};
const plan=planRenaissanceCoverWalls(deck,{...cover,coverSpanLimits:limits},[0,0],5);assert.equal(plan.plan.postCountPerRow,3);assert.ok(planRenaissanceCoverWalls(deck,{...cover,coverSpanLimits:{...limits,maxProjectionFt:12}},[0,0],5).issues.some(s=>s.includes('intermediate beam')));assert.ok(planRenaissanceCoverWalls(deck,{...cover,coverFraming:'hd',coverSpanLimits:limits},[0,0],5).issues.some(s=>s.includes('do not match')));
for(const family of ['Fresco','Classico']){const q={...cover,coverFamily:family,coverHeightFt:11,values:{...values,patioFanCount:1,patioCanLightCount:1,patioFanLight:true,patioFanAttachment:'truss'}};const lighting=planLightingAddons(q);assert.equal(getOverheadAddonAvailability(q).fans,true);assert.equal(lighting.placedCounts.fan,1);assert.equal(lighting.fixtures.find(f=>f.category==='fan').hasLight,true);if(family==='Fresco')assert.equal(lighting.placedCounts['can-light'],0);else{const panel=planLightingAddons({...q,values:{...q.values,patioFanAttachment:'panel'}});assert.equal(panel.placedCounts.fan,1);assert.notDeepEqual(panel.fixtures.find(f=>f.category==='fan').position,lighting.fixtures.find(f=>f.category==='fan').position);}}
console.log('PASS expanded R5: column bays, stair-centered entries, privacy extent, exterior downspouts, linked Elite transoms/copy, project span limits and truss/panel fan mounting');
