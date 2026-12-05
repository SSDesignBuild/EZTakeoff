const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {validateBoundary,analyzeSitePlan,parcelChoices,importParcel,parseSitePlan,designSiteFeatures}=load('src/lib/propertySitePlan');
const {photoHomography,readFacadeCalibration}=load('src/lib/housePhotoFacade');
const {reviewLinkActivity,omittedReviewScope,reviewOptions,validateReviewPatch,applyReviewPatch,makeReviewToken,hashReviewToken}=load('src/lib/clientReview');
const {makeConsultationProject}=load('src/lib/consultationProject');
const {buildPropertySitePlanSheets}=load('src/lib/propertySitePlanCad');
const {transformSitePoint,sitePointOnDrawing,photoHouseOnSite}=load('src/lib/propertySitePlan');
const {resolveCoverReceiver,receiverFaces}=load('src/lib/coverReceiver');
const {planRenaissanceCoverWalls}=load('src/lib/renaissanceCoverWallLayout');
const {buildDeckModel}=load('src/lib/deckModel');
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);const rect=(w,h)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
const site={version:1,boundary:rect(80,100),source:{kind:'survey',name:'Synthetic survey',date:'2026-12-01',reference:'Synthetic test data',parcelId:'TEST',address:''},placement:{x:20,y:30,degrees:0},rules:{0:{feet:35,reference:'synthetic rule'},1:{feet:30,reference:'synthetic rule'}}};
const location={x:7.25,y:-13.5};
for(const degrees of [0,31,90,-123]){
 const placement={x:16,y:-7,degrees},actual=sitePointOnDrawing(transformSitePoint(location,placement),placement);
 near(actual.x,location.x);near(actual.y,location.y);
}
const propertyProject=makeConsultationProject('property-setout');
Object.assign(propertyProject,{coverFamily:'Moderno',coverWidthFt:12,coverProjectionFt:9});
const photoHouse={version:1,edge:0,width:24,height:15,depth:12,rise:3,peak:.5,roof:'ridge-parallel',siding:'#aaaaaa',sections:[{end:.5,keep:true},{end:1,keep:true,depthFt:20}],openings:[],exclusions:[],quad:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]};
Object.assign(propertyProject.values,{deckHeight:4,deckShape:JSON.stringify(rect(20,12)),housePhotoModel:JSON.stringify(photoHouse),coverReceiverMode:'fascia',coverReceiverEdge:0,coverReceiverStartFt:-2,coverReceiverElevationFt:15,coverReceiverOffsetFt:1.5});
const modelForHouse=buildDeckModel(propertyProject.values);
const wings=photoHouseOnSite(propertyProject,site);
assert.equal(wings.length,2);near(Math.hypot(wings[1][2].x-wings[1][1].x,wings[1][2].y-wings[1][1].y),20);
for(const [mode,z] of [['fascia',1.5],['wall',0],['roof',-1.5]]){
 propertyProject.values.coverReceiverMode=mode;
 const placed=planRenaissanceCoverWalls(modelForHouse,propertyProject,[0,0],4);
 near(placed.theoreticalBack,z);near(placed.plan.backTopFt,15);near(placed.xMid,10);
}
assert.ok(resolveCoverReceiver(modelForHouse,{...propertyProject,coverWidthFt:40},4).issue);
assert.equal(resolveCoverReceiver(modelForHouse,{...propertyProject,coverMount:'freestanding'},4).placement,undefined);
const insetHouse={...photoHouse,sections:[{end:.5,keep:true},{end:1,keep:true,depthFt:20,frontOffsetFt:3}]};
const insetProject={...propertyProject,values:{...propertyProject.values,housePhotoModel:JSON.stringify(insetHouse)}};
const faces=receiverFaces(modelForHouse,insetProject).filter(face=>face.edge===photoHouse.edge);
assert.equal(faces.length,2,'A recessed facade cannot become one continuous roof receiver');
assert.ok(Math.abs(faces[0].z-faces[1].z-3)<1e-6||Math.abs(faces[0].z-faces[1].z+3)<1e-6);
const splitAcrossOpening={...photoHouse,openings:[{kind:'window',box:{left:.4,right:.6,top:.25,bottom:.55},keep:true}]};
const {retainedOpenings,readPhotoHouse}=load('src/lib/photoHouseModel');
assert.equal(retainedOpenings(splitAcrossOpening).length,1);
assert.equal(retainedOpenings({...splitAcrossOpening,sections:[{end:.5,keep:true},{end:1,keep:false}]}).length,0);
assert.equal(readPhotoHouse({...photoHouse,sections:[{end:1,keep:true,depthFt:-1}]}),null);
const addressRow=parcelChoices({type:'Feature',properties:{ParcelID:'fixture',STREETADDRESS:'10 Test Road',LocationCity:'La Vergne',LocationZip:'37086',MailingAddress:'private'},geometry:{type:'Polygon'}})[0];
assert.equal(addressRow.address,'10 Test Road La Vergne TN 37086');
console.log('PASS drawing-to-parcel transform, two measured house depths, retained openings across splits, calibrated aluminum receiver positions and county situs fields.');
const features=[{id:'test',label:'Deck',kind:'deck',points:rect(20,10)}];let r=analyzeSitePlan(site,features);assert.equal(r.outside.length,0);assert.equal(r.areaSqFt,8000);[30,40,60,20].forEach((v,i)=>near(r.boundary[i].clearance.distance,v));assert.equal(r.boundary[0].status,'below-rule');assert.equal(r.boundary[1].status,'meets-entered-distance');assert.equal(r.boundary[2].status,'rule-not-entered');r=analyzeSitePlan({...site,placement:{x:20,y:30,degrees:90}},features);[30,60,50,10].forEach((v,i)=>near(r.boundary[i].clearance.distance,v));r=analyzeSitePlan({...site,placement:{x:75,y:30,degrees:0}},features);assert.deepEqual(r.outside,['Deck']);near(r.boundary[1].clearance.distance,0);assert.equal(r.boundary[1].status,'outside');assert.throws(()=>validateBoundary([{x:0,y:0},{x:10,y:10},{x:0,y:10},{x:10,y:0}]));assert.equal(parseSitePlan({...site,placement:{x:Infinity,y:0,degrees:0}}),null);
const lon=-86,lat=36,geo={type:'FeatureCollection',features:[{type:'Feature',properties:{PARCELID:'TEST',ADDRESS:'123 Example'},geometry:{type:'Polygon',coordinates:[[[lon,lat],[lon+.0001,lat],[lon+.0001,lat-.0001],[lon,lat-.0001],[lon,lat]]]}}]};const choices=parcelChoices(geo,'123 example');assert.equal(choices.length,1);const imported=importParcel(choices[0],{...site.source,kind:'county-gis'});near(imported.boundary[1].x,29.58,.2);near(imported.boundary[3].y,36.4,.2);assert.ok(parseSitePlan(JSON.stringify(imported)));
const quad=[{x:.1,y:.2},{x:.9,y:.1},{x:.8,y:.9},{x:.2,y:.8}];const map=photoHomography(quad);[[0,0],[1,0],[1,1],[0,1]].forEach(([x,y],i)=>{near(map(x,y).x,quad[i].x);near(map(x,y).y,quad[i].y);});assert.ok(Number.isFinite(map(.5,.5).x));assert.throws(()=>photoHomography([...quad].reverse()));const wall={edgeIndex:1,lengthFt:20,heightFt:10},cal={version:1,edgeIndex:1,quad,wallLengthFt:20,wallHeightFt:10};assert.ok(readFacadeCalibration(cal,wall));assert.equal(readFacadeCalibration({...cal,wallLengthFt:undefined},wall),null);assert.equal(readFacadeCalibration(cal,{...wall,heightFt:11}),null);
const project=makeConsultationProject('r7-test'),options=reviewOptions(project);assert.ok(options.deckingMaterial.length>0);const patch={deckingMaterial:options.deckingMaterial[0]};assert.deepEqual(validateReviewPatch(patch,options),patch);assert.throws(()=>validateReviewPatch({deckWidth:1000},options));assert.throws(()=>validateReviewPatch({deckingMaterial:'not a catalog product'},options));const revised=applyReviewPatch(project,patch,options);assert.notEqual(revised.values,project.values);assert.equal(revised.values.deckingMaterial,patch.deckingMaterial);assert.equal(revised.estimatingResponse,null);const siteProject={...project,values:{...project.values,propertySitePlan:JSON.stringify(site)}};assert.ok(designSiteFeatures(siteProject).features.some(f=>f.kind==='deck'));const sheets=buildPropertySitePlanSheets(siteProject);assert.equal(sheets.length,2);assert.equal(sheets[0].id,'SP101');for(const s of sheets)for(const e of s.entities.filter(e=>e.type==='dimension'))near(e.measuredIn,Math.hypot(e.a.x-e.b.x,e.a.y-e.b.y)*s.scale/72);
const simple={...project,kind:'deck',coverFamily:'none',photoPresent:false,values:{quickWidth:18,quickProjection:12,deckingMaterial:'TimberTech Vintage - Coastline'}};
assert.deepEqual(omittedReviewScope(simple),[]);
const diverse={...simple,coverFamily:'Moderno',photoPresent:true,values:{...simple.values,woodRoofEnabled:true,multiTierEnabled:true,deckShape:'private test sentinel',stairCount:1,drinkRail:true,siteConcreteAreas:'[]',propertySitePlan:'private test sentinel',lightingPostFixture:'QA fixture'}};
const scope=omittedReviewScope(diverse);assert.equal(scope.length,9);assert.ok(scope.every(s=>!s.includes('sentinel')));
const row={id:'test',revision:4,expires_at:'2030-01-01T12:00:00Z',revoked_at:null,opened_at:'2029-11-03T12:00:00Z',viewed_at:null,submitted_at:'2029-11-03T12:05:00Z',proposal:{railingColor:'white'},proposal_version:1,editable:true},today=Date.parse('2029-11-03T12:06:00Z');
assert.deepEqual(reviewLinkActivity(row,4,today),{status:'Active',changed:['railingColor'],canAccept:true});
for(const [job,revision] of [[{...row,proposal:{}},4],[{...row,editable:false},4],[{...row,expires_at:'invalid'},4],[{...row,revoked_at:row.opened_at},4],[row,5]])assert.equal(reviewLinkActivity(job,revision,today).canAccept,false);
assert.equal(reviewLinkActivity(row,4,Date.parse(row.expires_at)).status,'Expired');
(async()=>{const a=makeReviewToken(),b=makeReviewToken();assert.match(a,/^[a-f0-9]{64}$/);assert.notEqual(a,b);assert.equal((await hashReviewToken(a)).length,64);assert.notEqual(await hashReviewToken(a),a);await assert.rejects(hashReviewToken('bad'));console.log('PASS R7 site geometry, WGS84 projection, parcel validation, site CAD, photo transform, finish proposal validation and token generation (not backend authorization).');})().catch(e=>{console.error(e);process.exit(1)});

{
 const {alignDesignToHouse,transformSitePoint}=load('src/lib/propertySitePlan');
 const deck=[{x:0,y:0},{x:16,y:0},{x:16,y:8},{x:0,y:8}];
 const house=[{x:10,y:14},{x:30,y:24},{x:20,y:44},{x:0,y:34}];
 for(const [outline,index] of [[house,0],[[...house].reverse(),2]]){
  const placement=alignDesignToHouse(deck,0,outline,index);
  const anchor=transformSitePoint({x:8,y:0},placement),outer=transformSitePoint({x:8,y:8},placement);
  assert.ok(Math.abs(anchor.x-20)<1e-6&&Math.abs(anchor.y-19)<1e-6);
  assert.ok((outer.x-anchor.x)*10-(outer.y-anchor.y)*20>0,'Deck extends away from this house wall for either polygon winding');
 }
 console.log('PASS chosen mapped facade aligns to the deck drawing, preserving scale with clockwise or counterclockwise house outlines.');
}
