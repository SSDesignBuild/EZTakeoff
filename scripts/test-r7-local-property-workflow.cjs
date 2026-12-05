const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {makeCountyParcelDataset,lookupCountyParcels,parcelAddressMatches}=load('src/lib/parcelLibrary');
const {proposeVisibleFacade,suggestFacadeCorners,suggestFacadeOpenings}=load('src/lib/housePhotoSuggestions');
const {importParcel}=load('src/lib/propertySitePlan');
const {countyParcelChoices,mappedCountyBuildings,parcelStreet,TN_PARCELS,RC_PARCELS,MC_PARCELS,RC_BUILDINGS,FEMA_BUILDINGS}=load('src/lib/publicCountyParcel');
assert.equal(parcelStreet('319 Test Street, Murfreesboro, TN'),'319 TEST ST');
assert.equal(parcelStreet('319 Test Street Clarksville TN'),'319 TEST ST');
(async()=>{
 const oldFetch=global.fetch,urls=[];
 global.fetch=async url=>{
   urls.push(String(url));
   if(String(url).startsWith(MC_PARCELS)){
    const geometry={type:'Polygon',coordinates:[[[-87.3,36.5],[-87.299,36.5],[-87.299,36.499],[-87.3,36.499],[-87.3,36.5]]]};
    const feature=(id,address,city='CLARKSVILLE')=>({properties:{GISLINK:id,PropertyAddress:address,PropertyCity:city,LAST_UPDATE:'12/4/2026 1:00:00 PM'},geometry});
    return {ok:true,json:async()=>({features:[feature('MC1','319 TEST ST'),feature('MC1','319 TEST ST'),
      feature('MC2','319 TEST ST','NASHVILLE'),feature('MC3','1319 TEST ST')]})};
   }
   return {ok:true,json:async()=>String(url).includes('/query?')?{features:[
    {properties:{GISLINK:'TEST',FormattedLocation:'319 TEST ST',STREETADDRESS:null,ADDRESS:'TEST ST 319',CITY:String(url).startsWith(RC_PARCELS)?'MURFREESBORO':undefined,MODIFYDATE:1704067200000},geometry:{type:'Polygon',coordinates:[[[-86,36],[-86.001,36],[-86.001,36.001],[-86,36.001],[-86,36]]]}},
    {properties:{GISLINK:'WRONG',FormattedLocation:'1319 TEST ST',ADDRESS:'TEST ST 1319'}}]}:{editingInfo:{lastEditDate:1704067200000}}};
 };
 try{
  const signal=new AbortController().signal;
  const rc=await countyParcelChoices('319 Test Street, Murfreesboro, TN','Rutherford',signal);
  assert.equal(rc.length,1);assert.equal(rc[0].choice.id,'TEST');assert.ok(rc[0].source.reference===RC_PARCELS);
  const wilson=await countyParcelChoices('319 Test St, Lebanon, TN','Wilson',signal);
  assert.equal(wilson.length,1);assert.equal(wilson[0].source.reference,TN_PARCELS);
  const montgomery=await countyParcelChoices('319 Test St, Clarksville, TN','Montgomery',signal);
  assert.equal(montgomery.length,1);assert.equal(montgomery[0].choice.id,'MC1');
  assert.equal(montgomery[0].source.reference,MC_PARCELS);
  assert.equal(montgomery[0].source.date,'2026-12-04');
  assert.equal(importParcel(montgomery[0].choice,{...montgomery[0].source,kind:'county-gis'}).boundary.length,4);
  const mcRequest=new URL(urls.find(url=>url.startsWith(MC_PARCELS)));
  assert.equal(mcRequest.searchParams.get('where'),"UPPER(PropertyAddress) = '319 TEST ST'");
  assert.equal(mcRequest.searchParams.get('outFields'),'GISLINK,PropertyAddress,PropertyCity,LAST_UPDATE');
  assert.ok(urls.every(url=>!decodeURIComponent(url).includes('outFields=*')),'Requests exclude tax and owner details');
  const site=importParcel(rc[0].choice,{...rc[0].source,kind:'county-gis'});
  assert.equal(site.boundary.length,4);
  const toGeo=points=>[...points,points[0]].map(([x,y])=>[-86+x*.00001,36-y*.00001]);
  const ring=toGeo([[0,0],[10,0],[10,10],[6,10],[6,5],[4,5],[4,10],[0,10]]);
  const parcel=importParcel({id:'W1',address:'',label:'',feature:{geometry:{type:'Polygon',coordinates:[ring]}}},
    {...wilson[0].source,kind:'county-gis'});
  const feature=(id,points,attrs={})=>({properties:{OBJECTID:id,FIPS:'47189',IMAGE_DATE:1577836800000,UUID:'bcbde622-0a10-4d88-901d-a2ffa6e16fb5',OCC_CLS:'Residential',...attrs},
    geometry:{type:'Polygon',coordinates:[toGeo(points)]}});
  const inside=[[1,1],[3,1],[3,3],[1,3]],crossesNotch=[[2,7],[8,7],[8,8],[2,8]];
  global.fetch=async url=>{
    const params=new URL(String(url));
    assert.equal(params.searchParams.get('outSR'),'4326');
    assert.equal(params.searchParams.get('referrer'),null);
    assert.equal(params.searchParams.get('resultRecordCount'),'100');
    if(params.href.startsWith(RC_BUILDINGS))return {ok:true,json:async()=>({features:[feature(21,inside)]})};
    assert.ok(params.href.startsWith(FEMA_BUILDINGS));
    const fips=params.searchParams.get('where').includes('47037')?'47037':params.searchParams.get('where').includes('47125')?'47125':'47189';
    assert.equal(params.searchParams.get('where'),`FIPS='${fips}'`);
    assert.equal(params.searchParams.get('geometryType'),'esriGeometryEnvelope');
    return {ok:true,json:async()=>({features:[feature(1,inside,{FIPS:fips}),feature(2,crossesNotch,{FIPS:fips}),
      feature(3,inside,{FIPS:'00000'}),feature(4,inside,{FIPS:fips,OCC_CLS:'Commercial',IMAGE_DATE:null})]})};
  };
  const buildings=await mappedCountyBuildings(parcel,signal);
  assert.deepEqual(buildings.map(b=>b.id),['1','4'],'Outside, wrong-county and concave-edge crossings are excluded');
  assert.equal(buildings[0].sourceDate,'2020-01-01');
  assert.equal(buildings[1].sourceDate,'Imagery date unavailable');
  assert.match(buildings[0].reference,/FiaPA4ga0iQKduv3.*2020-01-01.*Object 1.*bcbde622/);
  const metro={...parcel,source:{...parcel.source,reference:'https://www.arcgis.com/home/item.html?id=fa26cd9326c446179be059e00449cb1f'}};
  assert.equal((await mappedCountyBuildings(metro,signal))[0].id,'1');
  const rutherford={...parcel,source:{...site.source}};
  assert.equal((await mappedCountyBuildings(rutherford,signal))[0].sourceDate,'2023');
  const montgomerySite={...parcel,source:{...parcel.source,name:montgomery[0].source.name,reference:montgomery[0].source.reference}};
  assert.equal((await mappedCountyBuildings(montgomerySite,signal))[0].sourceDate,'2020-01-01');
 }finally{global.fetch=oldFetch;}
 console.log('PASS official county matching, reverse-address storage, null situs fallback, provenance and bounded public fields');
})().catch(error=>{console.error(error);process.exitCode=1;});
const {davidsonAddress,countyForAddress}=load('src/lib/addressParcel');
assert.equal(countyForAddress('319 Test St, Clarksville, TN 37040'),'Montgomery');
assert.equal(countyForAddress('319 Test St, Lebanon, TN 37087'),'Wilson');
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
