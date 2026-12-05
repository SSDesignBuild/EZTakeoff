const assert=require('node:assert/strict');
const React=require('react');
const THREE=require('three');
const {load,renderedMeshes}=require('./lib/three-mesh-test.cjs');
const {buildDeckModel}=load('src/lib/deckModel');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {planStudioWoodRoof,polycarbonateConceptFaces}=load('src/lib/studioWoodRoof');
const {RenaissanceCover3D}=load('src/components/visual3d/RenaissanceCover3D');
const {StudioWoodRoof3D}=load('src/components/visual3d/StudioWoodRoof3D');
const {renaissanceShingleRoof}=load('src/lib/renaissanceShingleRoof');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');

// The renderer's deterministic canvas texture needs only a 2D drawing surface.
const ctx={fillRect(){},createLinearGradient(){return {addColorStop(){}};},
 getImageData(){return {data:new Uint8ClampedArray(512*512*4)};},putImageData(){}};
global.document={createElement:()=>({width:512,height:512,getContext:()=>ctx})};

const project=makeConsultationProject('roof-visual-regression');
project.coverFamily='Moderno';
project.values={...project.values,deckShape:JSON.stringify([
 {x:0,y:0},{x:16,y:0},{x:16,y:12},{x:0,y:12}]),stairCount:0,deckHeight:5};
const model=buildDeckModel(project.values),center=[8,6];
const renderCover=(shape,finish,style='standing-seam')=>renderedMeshes(React.createElement(RenaissanceCover3D,{
 model,project:{...project,coverRoofStyle:shape,coverRoofFinish:finish,coverMetalStyle:style,
  coverMetalColor:'#465361'},center,deckHeight:5,
}));
const dispose=meshes=>meshes.forEach(mesh=>{mesh.geometry.dispose();mesh.material.dispose();});
for(const shape of ['studio','gable']){
 const shingle=renderCover(shape,'shingles');
 assert.ok(shingle.some(mesh=>mesh.name===
  (shape==='studio'?'renaissance-lean-to-shingle-roof-overlay':'renaissance-shingle-roof-1')),
  'Selected shingles must cover the actual '+shape+' insulated roof shape');
 dispose(shingle);
 const metal=renderCover(shape,'metal');
 assert.ok(metal.some(mesh=>mesh.name===
  (shape==='studio'?'renaissance-metal-roof-field':'renaissance-metal-roof-1')&&
  mesh.userData.material.color==='#465361'),
  'Selected metal style/color must cover the actual '+shape+' insulated roof shape');
 dispose(metal);
}
const standing=renderCover('studio','metal','standing-seam'),ribbed=renderCover('studio','metal','ribbed');
const metalParts=meshes=>meshes.filter(mesh=>mesh.userData.path.includes('renaissance-metal-lean-to-roof-overlay')).length;
assert.ok(metalParts(ribbed)>metalParts(standing),'Ribbed and standing-seam visuals must be visibly distinct');
dispose(standing);dispose(ribbed);
const low={...project,coverRoofStyle:'studio',coverRoofFinish:'shingles'};
assert.ok(renaissanceShingleRoof(low,planRenaissanceCoverWalls(model,low,center,5).plan).issue.includes('at least 2:12'),
 'A 0.5:12 lean-to shingle preview remains blocked from pricing');

const wood={...project,coverFamily:'none',values:{...project.values,woodRoofEnabled:true,
 woodRoofShape:'lean-to',woodRoofMount:'freestanding',woodRoofCover:'polycarbonate',
 woodWidthFt:16,woodDepthFt:12,woodRakeFt:0,woodPitch:3,woodClearHeightFt:9,woodPolySystem:'Hercules'}};
const review=planStudioWoodRoof(wood);
assert.ok(review?.model&&!review.model.parts.some(part=>part.kind==='polycarbonate'));
assert.ok(polycarbonateConceptFaces(review.model,review.values).length>0);
const preview=renderedMeshes(React.createElement(StudioWoodRoof3D,{project:wood,center:[0,0]}));
const conceptual=preview.find(mesh=>mesh.name.startsWith('polycarbonate-concept-surface-'));
assert.ok(conceptual&&conceptual.userData.visualOnly,'Nonorderable Hercules width still has an explicit visual-only roof surface');
assert.ok(conceptual.geometry.getAttribute('normal')?.count>0,'Translucent roof surface has lighting normals');
assert.ok(conceptual.userData.material.opacity>=.75,'Translucent roof is visible against the wood frame');
dispose(preview);
const exact={...wood,values:{...wood.values,woodWidthFt:8*23.625/12}};
const exactReview=planStudioWoodRoof(exact);
assert.ok(exactReview?.model?.parts.some(part=>part.kind==='polycarbonate'));
assert.equal(polycarbonateConceptFaces(exactReview.model,exactReview.values).length,0,
 'Orderable supplier panels do not receive a duplicate concept overlay');
const actual=renderedMeshes(React.createElement(StudioWoodRoof3D,{project:exact,center:[0,0]}));
assert.ok(actual.some(mesh=>mesh.userData.partIds?.some(id=>id.includes('POLYCARBONATE'))&&
 mesh.userData.material.opacity>=.75&&mesh.userData.material.side===THREE.DoubleSide),
 'Actual Cover Your Pergola roof panels render as visible two-sided translucent geometry');
dispose(actual);
console.log('PASS lean-to/gable Renaissance shingle and metal roof visuals, low-slope price hold, and actual/concept Cover Your Pergola panels');
