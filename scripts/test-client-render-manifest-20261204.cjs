const assert=require('node:assert/strict');
const load=require('./load-project-ts.cjs');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildClientRenderManifest}=load('src/lib/clientRenderManifest');
const {alignedRenderPassPixels}=load('src/lib/clientRenderPasses');
const {planLightingAddons}=load('src/lib/lightingAddons');

const rect=(x,y,w,d)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
const house={version:1,edge:0,width:18,height:9,depth:12,peak:.5,rise:3,
 roof:'ridge-parallel',siding:'#c7c7c7',sections:[{end:1,keep:true}],openings:[
  {kind:'door',box:{left:.44,right:.56,top:.18,bottom:.96},keep:true}],
 exclusions:[],foregroundObjects:[{kind:'AC unit',left:.82,top:.62,right:.94,bottom:.82}],
 quad:[{x:.16,y:.29},{x:.83,y:.25},{x:.84,y:.78},{x:.15,y:.8}],
 photoAspect:16/9,photoDigest:'a'.repeat(64),scaleSource:'entered'};
const base=makeConsultationProject('render-geometry-test');
const project={...base,title:'PRIVATE TITLE',client:{name:'PRIVATE NAME',address:'PRIVATE ADDRESS',
 phone:'PRIVATE PHONE',email:'PRIVATE EMAIL'},photoPresent:true,coverFamily:'Moderno',
 coverWidthFt:12,coverProjectionFt:10,coverColor:'Black',coverRoofFinish:'shingles',
 coverShingleColor:'#484744',coverScreenStyle:'dolce-standard',coverScreenFabric:'suntex-90',
 coverWallSections:{front:{kickHeightFt:4,treatment:'integrated-kick'}},
 coverPrivacyWallGaps:{front:2},coverPrivacyMaterial:{front:'aluminum'},
 values:{...base.values,jobAddress:'PRIVATE ADDRESS',
 deckShape:JSON.stringify(rect(3,5,18,12)),deckHeight:6,multiTierEnabled:true,
 lowerDeckShape:JSON.stringify(rect(8,17,8,6)),lowerDeckHeight:2.5,
 pictureFrameCount:2,railingColor:'black',stairCount:1,stairEdgeIndex:2,
 housePhotoModel:JSON.stringify(house),lightingDeckFixture:'tt-in-deck',lightingDeckSpacingFt:4,
 tearOutSqFt:240,existingSiteItems:JSON.stringify([{id:'remove-1',kind:'Concrete',action:'remove',
 quantity:240,unit:'sq ft',note:'PRIVATE NOTE'}])}};
const frame={canvasWidthPx:1600,canvasHeightPx:900,outputWidthPx:1600,outputHeightPx:900,
 photoMatched:true,referenceImageFile:'EZTakeoff-design-1-day.png',footnoteBandPx:41};
const day=buildClientRenderManifest(project,14,frame);
const evening=buildClientRenderManifest(project,19.5,{...frame,referenceImageFile:'EZTakeoff-design-1-evening.png'});
assert.equal(day.schemaVersion,1);
assert.equal(day.image.referenceImageFile,'EZTakeoff-design-1-day.png');
assert.equal(day.camera.status,'photo-plane-aligned');
assert.equal(day.camera.focalSource,'vanishing-estimate');
assert.equal(day.camera.offPlaneRegistration,'unverified');
assert.ok(day.uncertainty.some(item=>item.code==='off-plane-registration'));
assert.ok(!day.uncertainty.some(item=>item.code==='camera-focal-fallback'));
assert.equal(day.camera.viewMatrixColumnMajor.length,16);
assert.equal(day.camera.projectionMatrixColumnMajor.length,16);
assert.ok(day.camera.viewMatrixColumnMajor.every(Number.isFinite));
assert.deepEqual(day.design.decks.map(t=>t.outlineFt[0]),[[3,5],[8,17]]);
assert.deepEqual(day.design.decks.map(t=>t.elevationFt),[6,2.5]);
assert.equal(day.design.decks[0].finish.pictureFrameCourses,2);
assert.equal(day.design.deckProduct.label,project.values.deckingMaterial);
assert.equal(day.design.cover.roof.finish,'shingles');
assert.equal(day.design.cover.roof.color,'#484744');
assert.equal(day.design.cover.screenFabric,'suntex-90');
assert.equal(day.design.cover.walls.find(w=>w.id==='front')?.section?.kickHeightFt,4);
assert.equal(day.design.cover.walls.find(w=>w.id==='front')?.privacyGapIn,2);
assert.equal(day.design.decks[0].railing.color,'black');
assert.equal(day.design.concreteTearOut.areaSqFt,240);
assert.equal(day.design.existingItems[0].action,'remove');
assert.equal(day.house.foregroundMasksNormalized[0].kind,'AC unit');
assert.ok(day.uncertainty.some(item=>item.code==='demolition-placement'));
assert.ok(day.design.cover.roof.worldFootprintFt.left>0,
 'Cover world footprint derives from saved deck/cover placement, not a fixed house side');
const planned=planLightingAddons(project,day.image.sceneCenterFt);
assert.deepEqual(day.design.fixtures.map(f=>[f.id,f.productId,f.positionSceneFt]),
 planned.fixtures.map(f=>[f.id,f.productId,f.position]));
assert.ok(day.design.fixtures.some(f=>f.productId==='tt-in-deck'));
assert.deepEqual(day.design,evening.design,'The exact saved scene stays fixed between day and evening');
assert.deepEqual(day.camera.viewMatrixColumnMajor,evening.camera.viewMatrixColumnMajor);
assert.notDeepEqual(day.lighting.sunPosition,evening.lighting.sunPosition);
assert.notEqual(day.lighting.darkness,evening.lighting.darkness);
assert.equal(day.renderPasses.depth.status,'not-captured');
assert.equal(day.refinement.ready,false);
const passFrame={...frame,capturedPasses:{maskFile:'day-construction-mask.png',
 depthFile:'day-construction-depth.png',depthEncoding:'three-rgba-packed-camera-depth'}};
const withPasses=buildClientRenderManifest(project,14,passFrame);
assert.equal(withPasses.renderPasses.depth.status,'captured');
assert.equal(withPasses.renderPasses.segmentation.status,'captured');
assert.equal(withPasses.renderPasses.depth.file,'day-construction-depth.png');
assert.match(withPasses.refinement.instruction,/Aligned construction mask and packed camera-depth passes/);
assert.equal(withPasses.refinement.ready,false,'Aligned passes do not imply an AI backend');
const frontalHouse={...house,quad:[{x:.25,y:.2},{x:.75,y:.2},{x:.75,y:.8},{x:.25,y:.8}]};
const frontal=buildClientRenderManifest({...project,values:{...project.values,
 housePhotoModel:JSON.stringify(frontalHouse)}},14,passFrame);
assert.equal(frontal.camera.status,'photo-plane-aligned');
assert.equal(frontal.camera.focalSource,'fallback');
assert.equal(frontal.camera.offPlaneRegistration,'unverified');
assert.ok(frontal.uncertainty.some(item=>item.code==='camera-focal-fallback'));
assert.ok(frontal.uncertainty.some(item=>item.code==='off-plane-registration'));
assert.match(frontal.refinement.reason,/fallback focal length/);
assert.equal(frontal.refinement.ready,false,'A matched wall with default focal length is never client ready');
const raw=new Uint8Array(4*3*4);
for(let y=0;y<3;y++)for(let x=0;x<4;x++){
 const i=4*(y*4+x);raw[i]=10*y+x;raw[i+3]=255;
}
const aligned=alignedRenderPassPixels(raw,4,3,2,2,1);
assert.equal(aligned[0],21,'Center crop and bottom-left readback flip share the client PNG pixels');
assert.equal(aligned[4],22);
assert.deepEqual([...aligned.slice(8,12)],[0,0,0,255],'Caption band is excluded from mask/depth');
assert.throws(()=>alignedRenderPassPixels(raw,4,3,5,2,0));
const serialized=JSON.stringify(day);
for(const secret of ['PRIVATE NAME','PRIVATE ADDRESS','PRIVATE PHONE','PRIVATE EMAIL','PRIVATE TITLE',
 'PRIVATE NOTE',house.photoDigest])assert.ok(!serialized.includes(secret),'Local render metadata omits customer identity and photo digest');
const elite=buildClientRenderManifest({...project,coverScreenStyle:'elite-add-a-room',eliteSunroom:{
 roomSystem:'3-thermal',framingColor:'bronze',panelColor:'bronze',windowColor:'white',
 glassType:'clear-insulated',buildMode:'existing-structure',walls:{front:JSON.stringify([{
 id:'front-1',label:'PRIVATE WALL LABEL',width:12,height:9,kickHeight:4,
 mainSection:'horizontal-sliders',kickSection:'insulated',doorType:'single'}])}}},14,frame);
assert.equal(elite.design.cover.eliteSunroom.walls[0].sections[0].kickHeightFt,4);
assert.ok(!JSON.stringify(elite).includes('PRIVATE WALL LABEL'));
const shifted={...project,values:{...project.values,deckShape:JSON.stringify(rect(30,5,18,12)),
 lowerDeckShape:JSON.stringify(rect(35,17,8,6)),housePhotoModel:JSON.stringify({...house,edge:2})}};
const moved=buildClientRenderManifest(shifted,14,frame);
assert.notDeepEqual(day.design.decks[0].outlineFt,moved.design.decks[0].outlineFt);
assert.notDeepEqual(day.design.cover.roof.worldFootprintFt,moved.design.cover.roof.worldFootprintFt);
assert.notDeepEqual(day.house.worldFootprintsFt,moved.house.worldFootprintsFt);
assert.equal(moved.camera.status,'unavailable');
assert.ok(moved.uncertainty.some(item=>item.code==='photo-coverage'));
assert.match(moved.refinement.instruction,/PHOTO COVERAGE BLOCKER/);
const customLower={...project,values:{...project.values,lowerUseCustomSettings:true,
 lowerDeckingType:'pressure-treated',lowerDeckingMaterial:'Pressure treated 5/4x6',
 lowerRailingType:'wood',lowerRailingVisualId:'sns-wood-pickets',
 lowerRailingColor:'pressure-treated',lowerRailingInfill:'wood-picket'}};
const customManifest=buildClientRenderManifest(customLower,14,frame);
assert.equal(customManifest.design.decks[1].finish.selected,'Pressure treated 5/4x6');
assert.equal(customManifest.design.decks[1].railing.visualId,'sns-wood-pickets');
assert.match(customManifest.refinement.instruction,/Pressure treated 5\/4x6/);
assert.match(customManifest.refinement.instruction,/sns-wood-pickets/);
const unresolvedLower={...customLower,values:{...customLower.values,
 lowerDeckingMaterial:'',lowerRailingVisualId:'',lowerRailingColor:'',lowerRailingInfill:''}};
const unresolvedManifest=buildClientRenderManifest(unresolvedLower,14,frame);
assert.equal(unresolvedManifest.design.decks[1].finish.renderedMaterial,null);
assert.equal(unresolvedManifest.design.decks[1].railing.renderedType,null);
assert.ok(unresolvedManifest.uncertainty.some(item=>item.code==='lower-board-product'));
assert.match(unresolvedManifest.refinement.instruction,/UNRESOLVED distinct lower board/);
const orbit=buildClientRenderManifest(project,14,{...frame,photoMatched:false});
assert.equal(orbit.camera.status,'unavailable');
assert.ok(orbit.uncertainty.some(item=>item.code==='unmatched-camera'));
console.log('PASS local scene render manifest: scene-driven world placement, exact camera/fixture geometry, fixed day-evening model, privacy and explicit missing AI passes');
