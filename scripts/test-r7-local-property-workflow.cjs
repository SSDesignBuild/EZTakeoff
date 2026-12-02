const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {makeCountyParcelDataset,lookupCountyParcels,parcelAddressMatches}=load('src/lib/parcelLibrary');
const {proposeVisibleFacade,suggestFacadeCorners,suggestFacadeOpenings}=load('src/lib/housePhotoSuggestions');
const {importParcel}=load('src/lib/propertySitePlan');
const {davidsonAddress}=load('src/lib/addressParcel');
assert.deepEqual(davidsonAddress('1 Public Square, Nashville, TN 37201'),{street:'1 PUBLIC SQ',city:'NASHVILLE',zip:'37201'});
assert.equal(davidsonAddress('1 Public Square, La Vergne, TN 37086'),null);
assert.equal(davidsonAddress('Nashville TN'),null);
const ring=[[-86,36],[-85.9999,36],[-85.9999,35.9999],[-86,35.9999],[-86,36]];
const feature=(id,address)=>({type:'Feature',properties:{...(id?{PARCELID:id}:{}),SITUS:address,OWNER:'Private owner test',VALUE:200000},geometry:{type:'Polygon',coordinates:[ring]}});
const source={name:'Synthetic licensed data',date:'2026-12-01',reference:'Synthetic fixture'};
const data=makeCountyParcelDataset({type:'FeatureCollection',features:[feature('100','12 Main Street'),feature('200','123 Main Street'),feature(null,'1 Test Lane'),feature(null,'2 Test Lane')]},source);
assert.equal(data.count,4);assert.equal(lookupCountyParcels(data,'12 Main St Nashville').length,1);assert.equal(lookupCountyParcels(data,'200')[0].address,'123 Main Street');assert.equal(lookupCountyParcels(data,'1 Test Ln').length,1);assert.notEqual(lookupCountyParcels(data,'1 Test Ln')[0].id,lookupCountyParcels(data,'2 Test Ln')[0].id);assert.ok(!JSON.stringify(data).includes('Private owner test'));assert.ok(!JSON.stringify(data).includes('VALUE'));assert.ok(!parcelAddressMatches('123 Main Street','200','12 Main St'));assert.throws(()=>makeCountyParcelDataset({type:'FeatureCollection',features:[feature('100','12 Main Street')]},{...source,reference:''}));assert.ok(importParcel(lookupCountyParcels(data,'200')[0],{...source,kind:'county-gis',parcelId:'200',address:''}).boundary.length===4);
const width=360,height=240,p={width,height,data:new Uint8ClampedArray(width*height*4)};
function fill(x0,y0,x1,y1,r,g,b){for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)p.data.set([r,g,b,255],(y*width+x)*4);}
fill(0,0,width,height,50,70,80);fill(35,24,325,216,205,195,180);fill(80,75,135,125,45,45,45);fill(215,75,260,125,40,40,40);
const wall={edgeIndex:0,lengthFt:24,heightFt:12,extensionStartFt:0,openings:[]};const corners=suggestFacadeCorners(p);assert.ok(corners&&corners.length===4,'synthetic facade corners');const proposal=proposeVisibleFacade(p,wall);assert.ok(proposal);assert.equal(proposal.sidingColor,'#cdc3b4');assert.ok(proposal.openings.length>=2,'two visible windows');assert.ok(proposal.openings.every(o=>o.kind==='window'&&o.widthFt>1));assert.equal(proposal.calibration.wallLengthFt,24);assert.equal(proposal.calibration.wallHeightFt,12);const first=proposal.openings[0],cal={...proposal.calibration,exclusions:[{left:.15,top:.2,right:.42,bottom:.57,kind:'Other'}]};assert.ok(suggestFacadeOpenings(p,cal,wall).length<proposal.openings.length);const blank={width,height,data:new Uint8ClampedArray(width*height*4).fill(220)};assert.equal(proposeVisibleFacade(blank,wall),null);assert.throws(()=>proposeVisibleFacade({width:1,height:1,data:new Uint8ClampedArray(4)},wall));
console.log('PASS local county library address/ID match, stable fallback IDs, PII removal, geometry import, measured photo proposal, color, visible openings, exclusions and low-evidence rejection.');
