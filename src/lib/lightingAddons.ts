import {lightingOrder,TIMBERTECH_ORDER_GUIDE} from './timberTechOrder';
import {fixtureCustomPosition,PATIO_FAN_DIAMETERS_IN,readPatioFanDiameterIn,studioRoofPanelLayout,type PatioFanDiameterIn} from './studioOverheadLayout';
import {buildDeckModel,buildLowerTierDeckModel,type DeckModel} from './deckModel';
import {lowerTierEffectiveValues,lowerTierSelectionIssues} from './lowerTierSelection';
import type {ConsultationProject} from './consultationProject';
import type {MaterialItem} from './types';
import {getRailVisualProduct,getDeckVisualProduct,getCoverVisualProduct,type RailVisualProduct} from '../data/visualCatalog';
import {lightingProducts,getLightingProduct,GENERIC_FAN_PLACEMENT_REFERENCE,type LightingCategory,type AddonCategory,type LightingProduct} from '../data/lightingCatalog';
import {railPointKey} from './railingLayout';
import {planConstructionRailing} from './constructionRailing';
import {stairFlightFrame,type StairRailClearanceWall} from './stairRailVisualGeometry';
import {planConstructionStair} from './constructionStairs';
import {stairEnclosureClearanceWalls} from './stairEnclosureClearance';
import {resolveFasciaMaterial} from './deckTrimSelection';
import {surfaceStrips} from './visualGeometry';
import {planRenaissanceCoverWalls,visibleEnclosureRailModel} from './renaissanceCoverWallLayout';
import {trussMountLiftFt} from './renaissanceTrussConnections';
import {RENAISSANCE_INSULATED_ROOF,RENAISSANCE_TRUSS} from './renaissanceManufacturer';

type Values=ConsultationProject['values'];
type V2=readonly [number,number];
type PatioFanMount='standard'|'low-profile';
export type LightingPoint=[number,number,number];
export type LightingTier='main'|'lower';
export interface LightingSettings {
  lightingPostFixture:string;lightingPostCapFixture:string;
  lightingPostPattern:'all'|'alternating';lightingPostCapPattern:'all'|'alternating';
  lightingStairFixture:string;lightingStairPattern:'all'|'alternating';lightingStairPerRiser:1|2;
  lightingDeckFixture:string;lightingDeckSpacingFt:number;lightingTier:'all'|LightingTier;
  patioFanCount:number;patioFanDiameterIn:PatioFanDiameterIn|'auto';patioFanLayout:'centered'|'front'|'rear';patioFanFinish:'black'|'white';patioFanMount:PatioFanMount|'auto';patioFanAttachment:'truss'|'panel';patioFanLight:boolean;
  patioCanLightCount:number;patioCanLightLayout:'grid'|'perimeter';patioCanLightFinish:'black'|'white';
}
export interface LightingOption {id:string;label:string;enabled:boolean;reason?:string}
export interface LightingFixture {
  id:string;category:AddonCategory;productId:string;label:string;tier:LightingTier;
  /** Exact manufacturer order code for the saved finish and mounting size. */
  orderSku?:string;
  position:LightingPoint;rotation:LightingPoint;sizeFt:LightingPoint;finish:string;
  mounting:'post-face'|'post-top'|'riser-face'|'board-centerline'|'ceiling';
  geometryFidelity:'published-envelope'|'mounting-symbol'|'generic-concept';
  sourceUrl?:string;postKey?:string;flightIndex?:number;riserIndex?:number;
  mountStyle?:PatioFanMount;
  panelSupport?:{pieceIndex:number;plane:'single'|'left'|'right'};
  /** The saved integrated-light option belongs to this fan, not a second fixture. */
  hasLight?:boolean;
}
export interface LightingAddonPlan {
  settings:LightingSettings;fixtures:LightingFixture[];materials:MaterialItem[];
  requestedCounts:Record<AddonCategory,number>;placedCounts:Record<AddonCategory,number>;
  issues:string[];notes:string[];
}
export interface LightingPreviewSource {
  fixtureIds:string[];category:AddonCategory;position:LightingPoint;intensity:number;distance:number;
  /** Directional face fixtures wash the adjacent tread/walkway, not the sky. */
  direction?:LightingPoint;
}
export const fixtureHasLight=(fixture:LightingFixture)=>fixture.category!=='fan'||fixture.hasLight===true;
/** Every selected lamp contributes to the evening preview. Nearby sources
 * merge only when the shader light budget is reached; no fixture is sampled
 * away. Ceiling sources reach the deck instead of using the short riser range.
 * These are display intensities, not a photometric/electrical calculation. */
export function planLightingPreviewSources(fixtures:readonly LightingFixture[],maxSources=20):LightingPreviewSource[]{
  const sources=fixtures.filter(fixtureHasLight).map(f=>{
    const overhead=f.category==='can-light'||f.category==='fan';
    const position:LightingPoint=[...f.position];
    if(f.category==='fan')position[1]-=f.sizeFt[1]+.18;
    else if(f.category==='can-light'){
      position[0]+=.09*Math.sin(f.rotation[2]);position[1]-=.09*Math.cos(f.rotation[0])*Math.cos(f.rotation[2]);
      position[2]-=.09*Math.sin(f.rotation[0]);
    }else if(f.category==='deck')position[1]+=f.sizeFt[1]/2+.045;
    else if(f.category==='post-cap')position[1]+=.015;
    else {
      // Recessed riser housings sit inside the board. The light source must
      // sit beyond the visible lens, on the same outward normal as its mesh.
      const projection=f.sizeFt[2]/2+.06;
      position[0]+=Math.sin(f.rotation[1])*projection;position[2]+=Math.cos(f.rotation[1])*projection;
      position[1]-=.035;
    }
    const face=f.category==='stair'||f.category==='post';
    const direction:LightingPoint|undefined=face?[Math.sin(f.rotation[1])*.64,-.768,Math.cos(f.rotation[1])*.64]:undefined;
    return {fixtureIds:[f.id],category:f.category,position,direction,
      intensity:overhead?(f.category==='fan'?70:85):f.category==='deck'?.42:f.category==='stair'?2.8:f.category==='post'?5:3.5,
      distance:overhead?Math.max(16,f.position[1]+4):f.category==='deck'?1.8:f.category==='stair'?3.8:5};
  });
  const budget=Math.max(1,Math.floor(maxSources));
  while(sources.length>budget){
    let ai=0,bi=1,best=Infinity;
    for(let a=0;a<sources.length;a++)for(let b=a+1;b<sources.length;b++){
      const first=sources[a],second=sources[b];
      const distance=Math.hypot(...first.position.map((n,i)=>n-second.position[i]));
      const aligned=first.direction&&second.direction?first.direction.reduce((sum,n,i)=>sum+n*second.direction![i],0)>.75:!first.direction&&!second.direction;
      const cost=distance+(first.category===second.category?0:1000)+(aligned?0:200);
      if(cost<best){best=cost;ai=a;bi=b;}
    }
    const a=sources[ai],b=sources[bi],intensity=a.intensity+b.intensity;
    const position=a.position.map((n,i)=>(n*a.intensity+b.position[i]*b.intensity)/intensity) as LightingPoint;
    const direction=a.direction&&b.direction&&a.direction.reduce((sum,n,i)=>sum+n*b.direction![i],0)>.75?a.direction:undefined;
    sources[ai]={fixtureIds:[...a.fixtureIds,...b.fixtureIds],category:a.category,position,intensity,direction,
      distance:Math.max(a.distance+Math.hypot(...a.position.map((n,i)=>n-position[i])),
        b.distance+Math.hypot(...b.position.map((n,i)=>n-position[i])))};
    sources.splice(bi,1);
  }
  return sources;
}
const finite=(value:unknown,fallback:number)=>Number.isFinite(Number(value))?Number(value):fallback;
const limit=(value:unknown,fallback:number,min:number,max:number)=>Math.min(max,Math.max(min,finite(value,fallback)));
const fixtureId=(v:unknown)=>typeof v==='string'?v:'none';
const pattern=(v:unknown):'all'|'alternating'=>v==='alternating'?'alternating':'all';
const height=(values:Values,lower=false)=>limit(values[lower?'lowerDeckHeight':'deckHeight'],lower?3:5,.35,26);
export function readLightingSettings(values:Values):LightingSettings {
  return {
    lightingPostFixture:fixtureId(values.lightingPostFixture),
    lightingPostCapFixture:fixtureId(values.lightingPostCapFixture),
    lightingPostPattern:pattern(values.lightingPostPattern),lightingPostCapPattern:pattern(values.lightingPostCapPattern),
    lightingStairFixture:fixtureId(values.lightingStairFixture),lightingStairPattern:pattern(values.lightingStairPattern),
    lightingStairPerRiser:Number(values.lightingStairPerRiser)===2?2:1,
    lightingDeckFixture:fixtureId(values.lightingDeckFixture),lightingDeckSpacingFt:limit(values.lightingDeckSpacingFt,6,2,12),
    lightingTier:values.lightingTier==='main'||values.lightingTier==='lower'?values.lightingTier:'all',
    patioFanCount:Math.round(limit(values.patioFanCount,0,0,4)),
    patioFanDiameterIn:readPatioFanDiameterIn(values.patioFanDiameterIn),
    patioFanLayout:values.patioFanLayout==='front'||values.patioFanLayout==='rear'?values.patioFanLayout:'centered',
    patioFanFinish:values.patioFanFinish==='white'?'white':'black',
    patioFanMount:values.patioFanMount==='low-profile'||values.patioFanMount==='standard'?values.patioFanMount:'auto',
    patioFanAttachment:values.patioFanAttachment==='panel'?'panel':'truss',
    patioFanLight:values.patioFanLight===true||values.patioFanLight==='true',
    patioCanLightCount:Math.round(limit(values.patioCanLightCount,0,0,24)),
    patioCanLightLayout:values.patioCanLightLayout==='perimeter'?'perimeter':'grid',
    patioCanLightFinish:values.patioCanLightFinish==='black'?'black':'white',
  };
}
function railStyle(values:Values):RailVisualProduct {
  let id=typeof values.railingVisualId==='string'?values.railingVisualId:'';
  if(!id){
    const type=String(values.railingType??'aluminum');
    id=type==='wood'?(values.spindleType==='black-round'?'sns-wood-round':'sns-wood-pickets'):
      type.includes('vinyl')?'tt-statement':values.railingTopProfile==='drink'?'tt-ire-drink':
        values.railingTopProfile==='modern'?'tt-ire-modern':'tt-ire-classic';
  }
  const style=getRailVisualProduct(id),post=Number(String(values.railingPostSize??'3x3').split('x')[0]);
  return style.takeoffSystem==='timbertech-ire'&&[2,3,4].includes(post)?{...style,postWidthIn:post}:style;
}
/** An explicit new cap-light selection replaces the older global cap/light
 * accessory input. A post kit's included cap remains, but a second complete
 * lantern/perimeter-light allowance must not be ordered for the same posts. */
export function lightingEstimateValues(values:Values):Values {
  if(typeof values.lightingPostCapFixture!=='string')return values;
  const hidden=railStyle(values).geometry.includes('drink')||['flush-top','flush-drink'].includes(String(values.railingPostTermination));
  return {...values,railingPostCap:hidden?'none':'standard'};
}
function compatibility(values:Values,product:LightingProduct):string|undefined {
  const style=railStyle(values),ire=style.takeoffSystem==='timbertech-ire';
  const composite=style.family==='composite'&&style.id!=='tt-radiance-express';
  if(product.category==='post-cap'){
    if(style.geometry.includes('drink')||['flush-top','flush-drink'].includes(String(values.railingPostTermination)))
      return 'Post-cap lights need exposed post tops. Choose post-face lights for this flush or drink rail.';
    if(product.id==='tt-ire-post-cap'&&(!ire||style.postWidthIn!==3))return 'Requires a 3-inch Impression Rail Express post and cap.';
    if(product.id==='tt-lantern'){
      if(ire&&(style.postWidthIn!==3||values.railingInfill==='horizontal-cable'))
        return 'The IRE lantern fits 3-inch posts; TimberTech excludes horizontal-cable posts.';
      if(!ire&&!(composite&&[4,5,5.5].includes(style.postWidthIn)))
        return 'Verified for IRE 3-inch or Classic Composite 4, 5 and 5½-inch posts.';
    }
  }
  if(product.category==='post'){
    if(product.id==='tt-small-accent'&&!ire)return 'Small Accent is verified for Impression Rail Express posts.';
    if(product.id==='tt-reversible-accent'){
      if(!ire&&!composite)return 'Reversible Accent is verified for IRE and Classic Composite posts.';
      if(ire&&!['black','white','matte-black','matte-white'].includes(String(values.railingColor??'black')))
        return 'IRE compatibility is published for Matte White and Matte Black; select Small Accent for Dark Bronze.';
      if(style.postWidthIn<2.5)return 'This 2½-inch-wide fixture needs a wider post; Small Accent fits the selected IRE post.';
    }
    if(product.id==='tt-accent'&&!['composite','pvc'].includes(style.family))
      return 'Accent Light is verified for TimberTech composite and PVC posts.';
  }
  if(product.category==='deck'){
    if(values.deckingSurface==='subfloor'||values.deckingType==='pressure-treated'||getDeckVisualProduct(values.deckingMaterial)?.manufacturer!=='TimberTech')
      return 'Select a verified TimberTech deck finish for this TimberTech lighting installation.';
  }
  if(product.category==='stair'){
    const riserStyle=String(values.stairRiserStyle??'auto');
    if(riserStyle==='open')
      return 'Riser lights need closed riser boards. The selected stairs have open risers.';
    // Riser finishes are independent of the field deck. Follow the exact
    // finish routing used by the stair renderer rather than allowing a PT
    // riser solely because the main deck happens to be composite (or
    // blocking a TimberTech riser on an otherwise PT deck).
    const usesFascia=riserStyle==='fascia'||(riserStyle==='auto'&&values.deckingType!=='pressure-treated');
    const usesField=riserStyle==='match'||(riserStyle==='auto'&&values.deckingType==='pressure-treated');
    const material=usesFascia?resolveFasciaMaterial(values):usesField?values.deckingMaterial:riserStyle;
    const inheritsField=usesField||(usesFascia&&(!values.fasciaMaterial||values.fasciaMaterial==='match'));
    if((inheritsField&&values.deckingType==='pressure-treated')||getDeckVisualProduct(material)?.manufacturer!=='TimberTech')
      return 'Select a verified TimberTech riser finish for this TimberTech lighting installation.';
  }
  return undefined;
}
export function getLightingOptions(project:ConsultationProject,category:LightingCategory):LightingOption[] {
  const values=project.values,settings=readLightingSettings(values);
  const lower=buildLowerTierDeckModel(values),lowerValues=lower?lowerTierEffectiveValues(values):null;
  const lowerIssues=lowerTierSelectionIssues(values);
  const relevant:ReadonlyArray<{tier:LightingTier;values:Values}>=[
    ...(settings.lightingTier!=='lower'?[{tier:'main' as const,values}]:[]),
    ...(lowerValues&&settings.lightingTier!=='main'?[{tier:'lower' as const,values:lowerValues}]:[]),
  ];
  return [{id:'none',label:'None',enabled:true},...lightingProducts.filter(p=>p.category===category)
    .map(p=>{const reason=relevant.map(({tier,values:tierValues})=>{
      const pending=tier==='lower'&&(category==='post'||category==='post-cap'
        ?lowerIssues.some(issue=>issue.includes('railing type')):
        lowerIssues.some(issue=>issue.includes('decking family')));
      return pending?'Select the actual lower deck/rail finish before choosing its lights.':
        compatibility(tierValues,p);
    }).find(Boolean);return {id:p.id,label:p.label,enabled:!reason,...(reason?{reason}:{})};})];
}
export function getOverheadAddonAvailability(project:ConsultationProject){
  const available=project.coverFamily!=='none'&&['solid-studio','solid-truss-ends','full-trusses'].includes(getCoverVisualProduct(project.coverFamily).family);
  if(project.coverFamily==='Fresco')return {fans:true,canLights:false,reason:'Fresco supports approved truss-mounted fans; no recessed cans in the translucent panels.'};
  return {fans:available,canLights:available,...(available?{}:{reason:'Choose a solid Moderno, Contempo or Classico ceiling for patio fans and recessed can lights.'})};
}
export function lightingScreenIntegrated(project:ConsultationProject):boolean {
  // Cover removal retains the saved room choices for later restoration, but
  // no room is rendered while the cover is absent. Keep the open deck's
  // actual guardrail posts and their selected fixtures visible and ordered.
  if(project.coverFamily==='none')return false;
  return project.coverScreenStyle==='elite-add-a-room'||
    (['dolce-open-view','dolce-standard'].includes(project.coverScreenStyle??'none')&&
      !['inside','outside'].includes(project.coverScreenRailTreatment??'integrated-kick'));
}
interface RailStation {point:LightingPoint;key:string;normal:V2;baseY:number;postWidthFt:number}
/** Exact same run, opening, inset and post station authorities as the rail meshes. */
export function lightingRailStations(model:DeckModel,values:Values,center:V2,deckHeight:number,screenIntegrated=false,
 enclosureWalls:readonly StairRailClearanceWall[]=[]):RailStation[]{
  const {postWidthFt:postWidth,levels,stairs}=planConstructionRailing(model,values,deckHeight,
    {center,enclosureWalls,omitLevel:screenIntegrated});
  const winding=model.points.reduce((s,p,i)=>{const n=model.points[(i+1)%model.points.length];return s+p.x*n.y-n.x*p.y;},0)>=0?1:-1;
  const stations=new Map<string,RailStation>();
  const add=(point:LightingPoint,normal:V2,baseY:number)=>{
    const key=railPointKey(point);if(stations.has(key))return;
    // Rendered posts are axis-aligned squares even on a diagonal flight.
    // Attach the fixture to an actual flat face, never a floating diagonal.
    const face:V2=Math.abs(normal[0])>Math.abs(normal[1])?[Math.sign(normal[0]),0]:[0,Math.sign(normal[1])];
    stations.set(key,{point,key,normal:face,baseY,postWidthFt:postWidth});
  };
  levels.forEach(run=>{
    const dx=run.to[0]-run.from[0],dz=run.to[2]-run.from[2],len=Math.hypot(dx,dz);
    run.posts.forEach((p,i)=>{if(!run.supports?.[i])add(p,[-dz/len*winding,dx/len*winding],deckHeight);});
  });
  stairs.forEach(run=>{
    const frame=stairFlightFrame(model,model.stairPlacements[run.placementIndex],center);if(!frame)return;
    const sign=run.side==='left'?1:-1,normal:V2=[Math.cos(frame.yaw)*sign,-Math.sin(frame.yaw)*sign];
    run.posts.forEach((p,i)=>add(p,normal,run.postBaseYs[i]));
  });
  return [...stations.values()];
}
const tierSelected=(settings:LightingSettings,tier:LightingTier)=>settings.lightingTier==='all'||settings.lightingTier===tier;
const patterned=<T,>(items:T[],choice:'all'|'alternating')=>choice==='alternating'?items.filter((_,i)=>i%2===0):items;
export function lightingCapPostKeys(model:DeckModel,values:Values,center:V2,deckHeight:number,
  screenIntegrated=false,tier:LightingTier='main',enclosureWalls:readonly StairRailClearanceWall[]=[]):Set<string>{
  const settings=readLightingSettings(values),product=getLightingProduct(settings.lightingPostCapFixture);
  if(!tierSelected(settings,tier)||!product||product.category!=='post-cap'||compatibility(values,product))return new Set();
  return new Set(patterned(lightingRailStations(model,values,center,deckHeight,screenIntegrated,enclosureWalls),settings.lightingPostCapPattern).map(p=>p.key));
}
const finishes:Record<string,string>={black:'#25282b','matte-black':'#25282b',white:'#ffffff',
  'matte-white':'#ffffff','dark-bronze':'#514133','architectural-bronze':'#514133','matte-espresso':'#3e2e24'};
export function lightingFinishColor(finish:string){return finishes[finish]??'#514133';}
function fixtureFinish(product:LightingProduct,values:Values):string {
  const selected=String(values.railingColor??'black');
  // The lantern has different published finish names for its two mounting
  // families. Do not order an IRE White/Black housing for a Composite sleeve,
  // whose matching products are Matte White/Matte Black/Matte Espresso.
  const available=product.id==='tt-lantern'
    ?railStyle(values).takeoffSystem==='timbertech-ire'
      ?['white','black','dark-bronze']:['matte-white','matte-black','matte-espresso']
    :product.finishes;
  if(available.includes(selected)||available.includes('match-cap'))return selected;
  const equivalents=selected.includes('white')?['white','matte-white']:
    selected.includes('black')?['black','matte-black']:['dark-bronze','architectural-bronze','matte-espresso'];
  const matching=available.find(finish=>equivalents.includes(finish));
  return matching??(available.includes('architectural-bronze')?'architectural-bronze':available[0]);
}
function inPolygon(point:V2,polygon:readonly V2[]):boolean {
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
function containsDisc(point:V2,radius:number,polygon:readonly V2[]):boolean {
  return Array.from({length:12},(_,i)=>[point[0]+Math.cos(i*Math.PI/6)*radius,point[1]+Math.sin(i*Math.PI/6)*radius] as V2)
    .every(p=>inPolygon(p,polygon));
}
export interface CeilingLightBounds {left:number;right:number;rear:number;front:number}
interface PatioFanSupport {
  station:number;
  panelSupport?:LightingFixture['panelSupport'];
}
interface PatioFanSite {
  point:V2;
  panelSupport?:LightingFixture['panelSupport'];
}
interface PatioFanTarget {
  point:V2;
  across:readonly [number,number];
  along:readonly [number,number];
}
function fitPatioFanSites(count:number,bounds:CeilingLightBounds,layout:LightingSettings['patioFanLayout'],
  fanDiameterFt:number,gable:boolean,supports:readonly PatioFanSupport[],manual:readonly (V2|null)[],
  canPlace:(site:PatioFanSite)=>boolean):PatioFanSite[]{
  const {left,right,rear,front}=bounds;
  if(!count||right<left||front<rear)return [];
  const acrossMid=(left+right)/2,alongMid=(rear+front)/2;
  const separation=fanDiameterFt+.1;
  const bias=layout==='front'?.75:layout==='rear'?.25:.5;
  const sample=(min:number,max:number,wanted:number,split:number,spread:boolean)=>{
    if(!spread)return wanted>=min&&wanted<=max?[wanted]:[];
    const steps=Math.max(1,Math.ceil((max-min)*4));
    return [...new Set([wanted,split-separation/2,split+separation/2,...Array.from({length:steps+1},(_,i)=>min+(max-min)*i/steps)])]
      .filter(n=>n>=min&&n<=max);
  };
  const candidates=(target:PatioFanTarget,spread:boolean):PatioFanSite[]=>{
    const [x,z]=target.point;
    const samples=gable?sample(...target.across,x,acrossMid,spread):sample(...target.along,z,alongMid,spread);
    return supports.flatMap(({station,panelSupport})=>{
      const [min,max]=gable?target.along:target.across;
      if(station<min||station>max)return [];
      return samples.map(coordinate=>({point:gable?[coordinate,station]:[station,coordinate],panelSupport} as PatioFanSite));
    }).filter(canPlace).sort((a,b)=>Math.hypot(a.point[0]-x,a.point[1]-z)-Math.hypot(b.point[0]-x,b.point[1]-z));
  };
  const compatible=(site:PatioFanSite,placed:PatioFanSite[])=>placed.every(other=>
    Math.hypot(other.point[0]-site.point[0],other.point[1]-site.point[1])+1e-8>=separation&&
    (!site.panelSupport||site.panelSupport.pieceIndex!==other.panelSupport?.pieceIndex||site.panelSupport.plane!==other.panelSupport?.plane));
  const targets=(rows:number[],splitRows:boolean)=>rows.flatMap((inRow,row)=>
    Array.from({length:inRow},(_,col):PatioFanTarget=>{
      const x=inRow===1?acrossMid:left+(right-left)*col/(inRow-1);
      const z=rows.length===1?rear+(front-rear)*bias:rear+(front-rear)*row/(rows.length-1);
      return {point:[x,z],
        across:splitRows&&inRow===2?(col===0?[left,acrossMid]:[acrossMid,right]):[left,right],
        along:splitRows&&rows.length===2?(row===0?[rear,alongMid]:[alongMid,front]):[rear,front]};
    }));
  const profiles:Record<number,number[][]>={1:[[1]],2:right-left>=front-rear?[[2],[1,1]]:[[1,1],[2]],
    3:[[3],[2,1],[1,2],[1,1,1]],4:[[2,2],[4],[1,1,1,1]]};
  if(manual.some(Boolean)){
    const placed:PatioFanSite[]=[];
    targets(profiles[count][0],false).forEach((target,index)=>{
      const point=manual[index];
      const site=candidates(point?{...target,point}:target,!point).find(site=>compatible(site,placed));
      if(site)placed.push(site);
    });
    return placed;
  }
  for(let total=count;total>0;total--){
    for(const spread of [false,true])for(const rows of profiles[total]){
      if(!spread&&((Math.max(...rows)-1)*separation>right-left+1e-8||
        (rows.length>2&&(rows.length-1)*separation>front-rear+1e-8)))continue;
      if(spread&&rows.length!==2&&total>2)continue;
      const choices=targets(rows,rows.length===2).map(target=>candidates(target,spread));
      const placed:PatioFanSite[]=[];
      const search=(i:number):boolean=>{
        if(i===choices.length)return true;
        for(const site of choices[i]){
          if(!compatible(site,placed))continue;
          placed.push(site);
          if(search(i+1))return true;
          placed.pop();
        }
        return false;
      };
      if(search(0))return placed;
    }
  }
  return [];
}
/** Plan complete, centred rows before testing obstructions. Moving a mirrored
 * pair together keeps a fan or truss from leaving a ragged partial grid.
 * Three cans begin as a centred row; four begin as a two-by-two rectangle.
 * Alternate balanced rows can surround a central fan without placing a can
 * inside its blade sweep. No random/dense-grid fallback changes the symmetry. */
export function planCanLightStations(count:number,layout:'grid'|'perimeter',bounds:CeilingLightBounds,
 canPlace:(point:V2)=>boolean=()=>true):V2[]{
  const {left,right,rear,front}=bounds,w=right-left,d=front-rear;
  if(w<=.5||d<=.5||count<1)return [];
  const requested=Math.min(24,Math.floor(count)),wide=w>=d;
  const rowPlans=(n:number):number[][]=>{
    const preferred:Record<number,number[]>={1:[1],2:[2],3:[3],4:[2,2],5:[2,1,2],6:[3,3],7:[2,3,2],8:Math.max(w,d)/Math.min(w,d)>1.65?[4,4]:[3,2,3]};
    const choices:number[][]=[];
    if(preferred[n])choices.push(preferred[n]);
    const rows=Array.from({length:Math.min(n,6)},(_,i)=>i+1)
      .sort((a,b)=>Math.abs(n/a/a-Math.max(w,d)/Math.min(w,d))-Math.abs(n/b/b-Math.max(w,d)/Math.min(w,d)));
    for(const total of rows){
      const base=Math.floor(n/total),row=Array(total).fill(base) as number[];
      let remaining=n-base*total;
      if(total%2&&remaining%2){row[Math.floor(total/2)]++;remaining--;}
      for(let pair=0;remaining>=2&&pair<Math.floor(total/2);pair++,remaining-=2){row[pair]++;row[total-1-pair]++;}
      // An odd count in two rows is a centred triangle/paired row, never
      // a partly filled row whose last light sits to one side.
      if(remaining)row[Math.floor((total-1)/2)]++;
      if(!choices.some(existing=>existing.join(',')===row.join(',')))choices.push(row);
    }
    return choices;
  };
  for(let target=requested;target>0;target--){
    for(const rows of rowPlans(target))for(const longAcross of [wide,!wide]){
      const normalized=rows.flatMap((inRow,row)=>Array.from({length:inRow},(_,col)=>{
        const x=layout==='perimeter'&&inRow>1?(col/(inRow-1)-.5)*.84:(col+.5)/inRow-.5;
        const z=layout==='perimeter'&&rows.length>1?(row/(rows.length-1)-.5)*.84:(row+.5)/rows.length-.5;
        return [x,z] as V2;
      }));
      for(const sx of [1,1.15,1.3,.85,1.45,.7])for(const sz of [1,1.15,1.3,.85,1.45,.7]){
        // A single row may sit on either side of a central fan; complete
        // multi-row layouts always remain centred on the room.
        for(const shift of rows.length===1?[0,-.24,.24,-.36,.36]:[0]){
          const points=normalized.map(([x,z])=>longAcross
            ?[(left+right)/2+x*sx*w,(rear+front)/2+(z*sz+shift)*d] as V2
            :[(left+right)/2+(z*sz+shift)*w,(rear+front)/2+x*sx*d] as V2);
          if(points.every((p,i)=>p[0]>=left+.17&&p[0]<=right-.17&&p[1]>=rear+.17&&p[1]<=front-.17&&
            canPlace(p)&&points.slice(0,i).every(q=>Math.hypot(q[0]-p[0],q[1]-p[1])>=.6)))return points;
        }
      }
    }
  }
  return [];
}
/** The saved deck-light spacing is snapped onto actual visible plank
 * centerlines. Cut seams, picture-frame voids and joist centers are avoided. */
export function planDeckLightStations(model:DeckModel,spacingFt:number):V2[]{
  const strips=surfaceStrips(model),points:V2[]=[],radius=Math.hypot(1.75,1.25)/24;
  const winding=model.points.reduce((s,p,i)=>{const n=model.points[(i+1)%model.points.length];return s+p.x*n.y-n.x*p.y;},0)>=0?1:-1;
  const inset=.7+model.pictureFrameCount*(5.5+.125)/12;
  const footprint=model.points.map(p=>[p.x,p.y] as V2);
  for(const edge of model.exposedSegments){
    const dx=edge.end.x-edge.start.x,dz=edge.end.y-edge.start.y,len=Math.hypot(dx,dz);
    if(len<.5)continue;
    const count=Math.max(1,Math.ceil(len/spacingFt));
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,target:V2=[edge.start.x+dx*t-dz/len*winding*inset,edge.start.y+dz*t+dx/len*winding*inset];
      const candidates:Array<{p:V2;distance:number}>=[];
      for(const strip of strips){
        if(strip.widthFt<radius*2+.01||strip.lengthFt<radius*2+.1)continue;
        const run=strip.axis==='x'?target[0]:target[1];
        for(const shift of [0,.22,-.22,.38,-.38]){
          const station=Math.max(strip.startFt+radius+.05,Math.min(strip.endFt-radius-.05,run+shift));
          const p:V2=strip.axis==='x'?[station,strip.z]:[strip.x,station];
          const distance=Math.hypot(p[0]-target[0],p[1]-target[1]);if(distance>1.1)continue;
          const poly=strip.outline??(strip.axis==='x'
            ?[[strip.startFt,strip.z-strip.widthFt/2],[strip.endFt,strip.z-strip.widthFt/2],[strip.endFt,strip.z+strip.widthFt/2],[strip.startFt,strip.z+strip.widthFt/2]]
            :[[strip.x-strip.widthFt/2,strip.startFt],[strip.x+strip.widthFt/2,strip.startFt],[strip.x+strip.widthFt/2,strip.endFt],[strip.x-strip.widthFt/2,strip.endFt]]) as V2[];
          if(!containsDisc(p,radius,poly)||!containsDisc(p,radius,footprint))continue;
          const joistStation=model.joistDirection==='vertical'?p[0]:p[1];
          if(model.joistPositions.some(v=>Math.abs(v-joistStation)<radius+1.5/24+.03))continue;
          candidates.push({p,distance});
        }
      }
      candidates.sort((a,b)=>a.distance-b.distance);
      const nearest=candidates.find(c=>points.every(p=>Math.hypot(p[0]-c.p[0],p[1]-c.p[1])>=Math.min(1,spacingFt/2)));
      if(nearest)points.push(nearest.p);
    }
  }
  return points;
}
function blankCounts():Record<AddonCategory,number>{return {post:0,'post-cap':0,stair:0,deck:0,fan:0,'can-light':0};}
export function planLightingAddons(project:ConsultationProject,center:V2=[0,0]):LightingAddonPlan {
  const values=project.values,settings=readLightingSettings(values),fixtures:LightingFixture[]=[],issues:string[]=[],notes:string[]=[];
  const requestedCounts=blankCounts(),placedCounts=blankCounts();
  const main=buildDeckModel(values),lower=buildLowerTierDeckModel(values);
  const lowerValues=lower?lowerTierEffectiveValues(values):null;
  const lowerIssues=lowerTierSelectionIssues(values);
  const tiers:Array<{model:DeckModel;tier:LightingTier;height:number;integrated:boolean;values:Values}>=[
    {model:visibleEnclosureRailModel(main,project,height(values)),tier:'main',height:height(values),integrated:false,values},
    ...(lower&&lowerValues?[{model:visibleEnclosureRailModel(lower,project,height(values,true),true),tier:'lower' as const,height:height(values,true),integrated:false,values:lowerValues}]:[]),
  ];
  const selected=(id:string,category:LightingCategory,tierValues:Values,tier:LightingTier):LightingProduct|null=>{
    if(id==='none')return null;
    if(tier==='lower'&&(category==='post'||category==='post-cap'
      ?lowerIssues.some(issue=>issue.includes('railing type')):
      lowerIssues.some(issue=>issue.includes('decking family')))){
      issues.push('Lower '+category+' lighting cannot be placed until its actual lower deck/rail finish is selected.');
      return null;
    }
    const product=getLightingProduct(id);
    if(!product||product.category!==category){issues.push('Unrecognized '+category+' lighting choice is retained for review.');return null;}
    const reason=compatibility(tierValues,product);if(reason){issues.push(tier+' '+product.label+': '+reason);return null;}
    return product;
  };
  for(const entry of tiers){
    if(!tierSelected(settings,entry.tier))continue;
    const {model,tier,height:deckY,integrated,values:tierValues}=entry;
    const post=selected(settings.lightingPostFixture,'post',tierValues,tier);
    const cap=selected(settings.lightingPostCapFixture,'post-cap',tierValues,tier);
    const riser=selected(settings.lightingStairFixture,'stair',tierValues,tier);
    const deck=selected(settings.lightingDeckFixture,'deck',tierValues,tier);
    const add=(product:LightingProduct,extra:Omit<LightingFixture,'category'|'productId'|'label'|'tier'|'finish'|'sourceUrl'|'geometryFidelity'>)=>{
      const finish=fixtureFinish(product,tierValues);
      const orderSku=lightingOrder(product.id,finish,railStyle(tierValues).postWidthIn)?.sku;
      fixtures.push({...extra,category:product.category,productId:product.id,label:product.label,tier,finish,
        ...(orderSku?{orderSku}:{}),sourceUrl:product.sourceUrl,geometryFidelity:product.geometryFidelity});
    };
    const enclosureWalls=tier==='main'?stairEnclosureClearanceWalls(model,project,center,deckY):[];
    const stations=lightingRailStations(model,tierValues,center,deckY,integrated,enclosureWalls);
    const guardHeight=limit(tierValues.railingHeightIn,36,36,42)/12;
    const faceStations=patterned(stations,settings.lightingPostPattern),capStations=patterned(stations,settings.lightingPostCapPattern);
    if(settings.lightingPostFixture!=='none')requestedCounts.post+=faceStations.length;
    if(settings.lightingPostCapFixture!=='none')requestedCounts['post-cap']+=capStations.length;
    if(post)faceStations.forEach(station=>{
      const size=post.dimensionsIn!.map(n=>n/12) as LightingPoint;
      const projection=station.postWidthFt/2+size[2]/2;
      add(post,{id:tier+'-post-light-'+station.key,postKey:station.key,mounting:'post-face',sizeFt:size,
        position:[station.point[0]+station.normal[0]*projection,
          Math.max(station.baseY+size[1]/2+.2,station.point[1]+guardHeight-.65),station.point[2]+station.normal[1]*projection],
        rotation:[0,Math.atan2(station.normal[0],station.normal[1]),0]});
    });
    if(cap)capStations.forEach(station=>{
      const size=cap.dimensionsIn?.map(n=>n/12) as LightingPoint|undefined;
      // Lantern photo shows a glazed open-sided cap, unlike the low IRX band.
      // Fit is published but total height is not; use a proportional mounting
      // symbol, never a factory dimension or a drilling envelope.
      const envelope:LightingPoint=size??[station.postWidthFt+.045,station.postWidthFt*.82,station.postWidthFt+.045];
      add(cap,{id:tier+'-cap-light-'+station.key,postKey:station.key,mounting:'post-top',sizeFt:envelope,
        position:[station.point[0],station.point[1]+guardHeight+.0285+envelope[1]/2,station.point[2]],rotation:[0,0,0]});
    });
    if(settings.lightingStairFixture!=='none')requestedCounts.stair+=model.stairPlacements.reduce((count,placement)=>{
      const treads=placement.destination?.treads??model.stairTreadsPerRun;
      return count+(settings.lightingStairPattern==='all'?treads:Math.ceil(treads/2))*settings.lightingStairPerRiser;
    },0);
    if(riser&&model.stairCount>0&&tierValues.stairRiserStyle!=='open'){
      model.stairPlacements.forEach((placement,flightIndex)=>{
        const frame=stairFlightFrame(model,placement,center);if(!frame)return;
        const physical=planConstructionStair(model,placement,deckY,tierValues);if(!physical)return;
        const dims=riser.dimensionsIn!.map(n=>n/12) as LightingPoint;
        const nPer=settings.lightingStairPerRiser,half=dims[0]/2;
        if(dims[0]*nPer>frame.widthFt-.2){issues.push(tier+' stair '+(flightIndex+1)+': the selected riser fixture does not fit the actual riser face.');return;}
        // Use the same finished board faces as DeckStairAssembly3D. Step zero
        // is the deck rim/upper transition; the exposed stair faces are 1..treads.
        // Prefer centered stations; shift only to avoid a modeled stringer.
        const free=(cross:number)=>Math.abs(cross)+half<=frame.widthFt/2-.04&&physical.stringerStations.every(x=>Math.abs(x-cross)>half+physical.stringerThicknessFt/2+.015);
        const desired=Array.from({length:nPer},(_,n)=>frame.widthFt*((n+.5)/nPer-.5));
        let crosses=desired;
        if(!desired.every(free)){
          const slots=Array.from({length:Math.ceil(frame.widthFt*48)+1},(_,i)=>-frame.widthFt/2+i/48).filter(free);
          if(nPer===2){const pairs=slots.filter(x=>x>half&&free(-x)).sort((a,b)=>Math.abs(a-desired[1])-Math.abs(b-desired[1]));crosses=pairs.length?[-pairs[0],pairs[0]]:[];}
          else {slots.sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b);crosses=slots.length?[slots[0]]:[];}
        }
        if(crosses.length!==nPer){issues.push(tier+' stair '+(flightIndex+1)+': no riser fixture locations clear the modeled stringers.');return;}
        if(crosses.some((cross,i)=>Math.abs(cross-desired[i])>.03))notes.push(tier+' stair '+(flightIndex+1)+': riser lights are shifted from ideal centers to avoid modeled stringers; confirm actual cutout and wire access.');
        for(let i=0;i<physical.treads;i++){
          if(settings.lightingStairPattern==='alternating'&&i%2)continue;
          const face=physical.risers.filter(r=>r.step===i+1&&r.topFt-r.bottomFt>=dims[1]+.025)
            .sort((a,b)=>(b.topFt-b.bottomFt)-(a.topFt-a.bottomFt))[0];
          if(!face){issues.push(tier+' stair '+(flightIndex+1)+', riser '+(i+1)+': fixture does not fit on one actual riser board without crossing a seam.');continue;}
          const projection=(riser.projectionIn??riser.dimensionsIn![2])/12;
          const along=face.stationFt+face.thicknessFt+projection-dims[2]/2;
          crosses.forEach((cross,n)=>add(riser,{id:tier+'-riser-'+flightIndex+'-'+i+'-'+n,flightIndex,riserIndex:i,mounting:'riser-face',sizeFt:dims,
            position:[frame.originX+Math.cos(frame.yaw)*cross+frame.outwardX*along,
              (face.bottomFt+face.topFt)/2,
              frame.originZ-Math.sin(frame.yaw)*cross+frame.outwardZ*along],rotation:[0,frame.yaw,0]}));
        }
      });
    }
    if(settings.lightingDeckFixture!=='none'){
      const boardStations=planDeckLightStations(model,settings.lightingDeckSpacingFt);
      requestedCounts.deck+=boardStations.length;
      if(deck&&boardStations.length===0)
        issues.push('In-deck lighting is saved for the '+tier+' deck; no board positions fit the fixture clear of modeled edges, seams and joists. Adjust the deck or picture-frame layout.');
      if(deck)boardStations.forEach((p,i)=>{
        const dims=deck.dimensionsIn!.map(n=>n/12) as LightingPoint;
        add(deck,{id:tier+'-deck-light-'+i,mounting:'board-centerline',sizeFt:dims,
          position:[p[0]-center[0],deckY-dims[1]/2+.002,p[1]-center[1]],rotation:[0,0,0]});
      });
    }
  }
  if(settings.lightingTier==='lower'&&!lower&&[
    settings.lightingPostFixture,settings.lightingPostCapFixture,
    settings.lightingStairFixture,settings.lightingDeckFixture].some(id=>id!=='none'))
    issues.push('Lighting is assigned to the lower deck, which is not enabled.');
  if(settings.lightingStairFixture!=='none'&&requestedCounts.stair===0)
    issues.push('Riser lighting is saved; add a stair flight to place the fixtures.');
  if((settings.lightingPostFixture!=='none'||settings.lightingPostCapFixture!=='none')&&requestedCounts.post+requestedCounts['post-cap']===0)
    issues.push('Post lighting is saved; no selected railing posts exist on the selected deck tiers.');

  const fanBeamMaterials:MaterialItem[]=[];
  requestedCounts.fan=settings.patioFanCount;requestedCounts['can-light']=settings.patioCanLightCount;
  if(settings.patioFanCount||settings.patioCanLightCount){
    const availability=getOverheadAddonAvailability(project);
    if(!availability.fans)issues.push(availability.reason!);
    else {
      const cover=planRenaissanceCoverWalls(main,project,[center[0],center[1]],height(values));
      const {plan,xMid,theoreticalBack,theoreticalFront,frameLeft,frameRight,back,frameFront}=cover;
      const isClassico=getCoverVisualProduct(project.coverFamily).family==='full-trusses';
      const isFresco=project.coverFamily==='Fresco';
      const trussFan=isFresco||(isClassico&&settings.patioFanAttachment!=='panel');
      const left=frameLeft+.5,right=frameRight-.5,rear=back+.5,front=frameFront-.5;
      const usableW=Math.max(0,right-left),usableD=Math.max(0,front-rear);
      const roofBack=theoreticalBack-plan.rearOverhangFt,roofFront=theoreticalFront+plan.frontOverhangFt;
      const rearY=plan.gable?plan.frontTopFt:plan.backTopFt+plan.rearOverhangFt*plan.pitchInPerFt/12;
      const frontY=plan.gable?plan.frontTopFt:plan.frontTopFt-plan.frontOverhangFt*plan.pitchInPerFt/12;
      const studioSlope=Math.atan2(rearY-frontY,plan.roofProjectionFt);
      const gableSlope=Math.atan2(plan.ridgeTopFt-plan.backTopFt,plan.roofWidthFt/2);
      const soffit=(x:number,z:number)=>{
        const slope=plan.gable?gableSlope:studioSlope;
        const roof=plan.gable?plan.frontTopFt+(plan.ridgeTopFt-plan.backTopFt)*(1-Math.abs(x-xMid)/(plan.roofWidthFt/2)):
          (rearY+frontY)/2-Math.tan(studioSlope)*(z-(roofBack+roofFront)/2);
        return roof-RENAISSANCE_INSULATED_ROOF.defaultThicknessIn/24/Math.cos(slope);
      };
      // Fresco's continuous truss is centered 0.24 ft below roof center,
      // with the actual half-depth and optional raised connection.
      const fanBase=(x:number,z:number)=>isFresco?
       (rearY+frontY)/2-Math.tan(studioSlope)*(z-(roofBack+roofFront)/2)-.24-RENAISSANCE_TRUSS.outsideHeightIn/24+trussMountLiftFt(project.coverFamily,project.coverTrussMount):
       soffit(x,z)-(trussFan?RENAISSANCE_TRUSS.outsideHeightIn/12:0);
      const rotationAt=(x:number):LightingPoint=>plan.gable?[0,0,-Math.sign(x-xMid)*gableSlope]:[studioSlope,0,0];
      const footprint=main.points.map(p=>[p.x-center[0],p.y-center[1]] as V2);
      const trusses=plan.gable?plan.gableTrussStationsFt.map(z=>z+roofBack):plan.projectionTrussStationsFt.map(x=>x+xMid);
      const clearTrusses=(x:number,z:number,clearFt:number)=>trusses.every(t=>Math.abs(t-(plan.gable?z:x))>clearFt);
      const fanPanelPlan=!trussFan?studioRoofPanelLayout(project,plan.gable?plan.roofProjectionFt:plan.roofWidthFt,settings.patioFanCount,cover):null;
      const roofLeft=xMid-plan.roofWidthFt/2;
      if(!trussFan&&settings.patioFanCount&&(!fanPanelPlan||!fanPanelPlan.supported))issues.push('Panel-mounted fan needs an approved modular fan-beam layout; non-6-inch modular widths require supplier layout review.');
      const supports:PatioFanSupport[]=trussFan?trusses.map(station=>({station})):
        (fanPanelPlan?.slots??[]).flatMap(slot=>(plan.gable?['left','right'] as const:['single'] as const)
          .map(plane=>({station:(plan.gable?roofBack:roofLeft)+slot.centerIn/12,panelSupport:{pieceIndex:slot.pieceIndex,plane}})));
      const manual=Array.from({length:settings.patioFanCount},(_,i)=>{
        const position=fixtureCustomPosition(values,'patioFan',i);
        return position?[left+usableW*position[0],rear+usableD*position[1]] as V2:null;
      });
      const diameters=settings.patioFanDiameterIn==='auto'?PATIO_FAN_DIAMETERS_IN:[settings.patioFanDiameterIn];
      const mounts:readonly PatioFanMount[]=settings.patioFanMount==='auto'?['standard','low-profile']:[settings.patioFanMount];
      let diameterIn=diameters[0],mountStyle=mounts[0],fanDrop=1,fanLayout:PatioFanSite[]=[];
      findFit:for(const diameter of diameters)for(const mount of mounts){
        const drop=mount==='low-profile'?8/12:1;
        const radius=diameter/24;
        // These bounds already sit six inches inside the walls. Add another
        // foot beyond each blade tip and keep blades seven feet above the deck.
        const margin=radius+1;
        const sites=fitPatioFanSites(settings.patioFanCount,{left:left+margin,right:right-margin,rear:rear+margin,front:front-margin},
          settings.patioFanLayout,diameter/12,plan.gable,supports,manual,({point:[x,z],panelSupport})=>
            (!plan.gable||(Math.abs(x-xMid)>=.3&&(!panelSupport||panelSupport.plane===(x<xMid?'left':'right'))))&&
            containsDisc([x,z],radius,footprint)&&(!isClassico||trussFan||clearTrusses(x,z,RENAISSANCE_TRUSS.outsideWidthIn/24+.15))&&
            fanBase(x,z)-drop-.04>=height(values)+.0625+7);
        if(sites.length>fanLayout.length){diameterIn=diameter;mountStyle=mount;fanDrop=drop;fanLayout=sites;}
        if(fanLayout.length===settings.patioFanCount)break findFit;
      }
      const fanDiameter=diameterIn/12,fanRadius=fanDiameter/2,fanSites=fanLayout.map(site=>site.point);
      fanLayout.forEach(({point:[x,z],panelSupport},i)=>{
        const y=fanBase(x,z);
        fixtures.push({id:'main-patio-fan-'+i,category:'fan',productId:'generic-patio-fan-'+diameterIn+(settings.patioFanLight?'-with-light':''),
          label:'Generic '+diameterIn+'-inch outdoor patio fan'+(settings.patioFanLight?' with integrated light':'')+(trussFan?' ? truss mount (verify support)':''),tier:'main',position:[x,y,z],rotation:rotationAt(x),
          sizeFt:[fanDiameter,fanDrop,fanDiameter],finish:settings.patioFanFinish,mounting:'ceiling',
          mountStyle,hasLight:settings.patioFanLight,geometryFidelity:'generic-concept',panelSupport});
        if(panelSupport&&fanPanelPlan){
          const piece=fanPanelPlan.pieces[panelSupport.pieceIndex];
          const length=plan.gable?Math.hypot(plan.roofWidthFt/2,plan.ridgeTopFt-plan.backTopFt):Math.hypot(plan.roofProjectionFt,rearY-frontY);
          const stationIn=12*(plan.gable?z-roofBack:x-roofLeft);
          fanBeamMaterials.push({name:piece.panelWidth+' ft fan-beam insulated roof panel',category:'Roof system - fan-beam allowance',quantity:1,unit:'ea',
            stockRecommendation:length.toFixed(3)+' ft sloped factory length; confirm actual end cuts',
            notes:(plan.gable?(panelSupport.plane==='left'?'Left':'Right')+' roof half, ':'')+'roof module '+(panelSupport.pieceIndex+1)+'; beam station '+stationIn.toFixed(2)+' in from '+(plan.gable?'rear':'left')+' roof edge. Replace corresponding regular panel; not an additional full roof panel. Verify panel specification and fan-rated mounting.'});
        }
      });
      const count=availability.canLights?settings.patioCanLightCount:0,canRadius=4/24;
      if(!availability.canLights&&settings.patioCanLightCount)issues.push(availability.reason??'Recessed cans unavailable on this roof.');
      const canPlace=(p:V2)=>containsDisc(p,canRadius,footprint)&&fanSites.every(f=>Math.hypot(f[0]-p[0],f[1]-p[1])>=fanRadius+.3)&&
        (!isClassico||clearTrusses(p[0],p[1],canRadius+RENAISSANCE_TRUSS.outsideWidthIn/24+.04))&&
        (!fanPanelPlan||fanSites.every(f=>plan.gable?(Math.sign(f[0]-xMid)!==Math.sign(p[0]-xMid)||Math.abs(f[1]-p[1])>=canRadius+.15):Math.abs(f[0]-p[0])>=canRadius+.15));
      const automatic=planCanLightStations(count,settings.patioCanLightLayout,{left,right,rear,front},canPlace);
      const lightSites:V2[]=[];
      for(let i=0;i<count;i++){
        const custom=fixtureCustomPosition(values,'patioCanLight',i),p:V2|undefined=custom?[left+usableW*custom[0],rear+usableD*custom[1]]:automatic[i];
        if(p&&p[0]>=left+.17&&p[0]<=right-.17&&p[1]>=rear+.17&&p[1]<=front-.17&&canPlace(p)&&lightSites.every(q=>Math.hypot(q[0]-p[0],q[1]-p[1])>=.6))lightSites.push(p);
        else if(custom)issues.push('Custom recessed light '+(i+1)+' conflicts with the roof boundary, a beam, fan or another light; adjust its position.');
      }
      lightSites.forEach(([x,z],i)=>fixtures.push({id:'main-can-light-'+i,category:'can-light',productId:'generic-recessed-can-4',
        label:'Generic 4-inch recessed patio can light',tier:'main',position:[x,soffit(x,z),z],rotation:rotationAt(x),
        sizeFt:[4/12,.08,4/12],finish:settings.patioCanLightFinish,mounting:'ceiling',geometryFidelity:'generic-concept'}));
      if(fanSites.length<settings.patioFanCount)issues.push('The current cover fits '+fanSites.length+' of '+settings.patioFanCount+' selected '+(settings.patioFanDiameterIn==='auto'?'outdoor':settings.patioFanDiameterIn+'-inch')+' fan(s) with 7-foot blade height and 18-inch wall clearance. Adjust count, blade diameter, mounting style, cover height or layout.');
      if(lightSites.length<count)issues.push('The current ceiling layout fits '+lightSites.length+' of '+count+' selected recessed light(s) clear of fans and trusses.');
    }
  }
  fixtures.forEach(f=>placedCounts[f.category]++);
  const groups=new Map<string,{fixture:LightingFixture;count:number}>();
  fixtures.forEach(f=>{const key=f.productId+'|'+f.finish+'|'+(f.orderSku??'');const group=groups.get(key);if(group)group.count++;else groups.set(key,{fixture:f,count:1});});
  const materials:MaterialItem[]=[...groups.values()].map(({fixture,count})=>{
    const tierValues=fixture.tier==='lower'&&lowerValues?lowerValues:values;
    const order=lightingOrder(fixture.productId,fixture.finish,railStyle(tierValues).postWidthIn);
    return {
    name:fixture.label,category:fixture.category==='fan'?'Patio fans':'Outdoor lighting',quantity:count,unit:'ea',color:fixture.finish,
    stockRecommendation:order ? order.sku+(order.perPack>1 ? ' · '+Math.ceil(count/order.perPack)+' packs of '+order.perPack+' for '+count+' installed' : ' · '+count+' each') : fixture.sourceUrl?'Confirm current manufacturer order code and installation accessories':'Generic fixture allowance — final manufacturer/model to be selected',
    notes:(fixture.sourceUrl?'Manufacturer reference: '+fixture.sourceUrl+'. ':'')+
      (fixture.category==='fan'?'Generic '+fixture.mountStyle+' mount shown with '+Math.round(fixture.sizeFt[1]*12)+'-inch visualization drop; '+(fixture.hasLight?'integrated light included in each fan allowance; ':'fan without integrated light; ')+'final model dimensions must be confirmed. ':'')+
      (fixture.geometryFidelity==='mounting-symbol'?'3D shows the verified mounting location; the published source does not dimension the housing. ':'')+
      'Quantity equals the saved, placed fixtures in the 3D plan. Electrical supply, wiring, approved mounting and controls are separate scope.'+(order?' Product table: '+TIMBERTECH_ORDER_GUIDE:''),
  };});
  materials.push(...fanBeamMaterials);
  if(fixtures.some(f=>f.sourceUrl))notes.push('TimberTech fixtures use published compatibility and dimensions where available. Confirm exact current finish/order codes, wiring routes, accessible connections, transformer/circuit design and local installation requirements from the linked manufacturer guides; no wiring length, transformer capacity or electrical price is inferred.');
  if(settings.patioFanCount||settings.patioCanLightCount)notes.push('Patio fans and recessed can lights are generic selection allowances. Count and placement are saved; final outdoor rating, model, electrical load, fan-rated support, blade clearance and approved roof penetration/mounting details remain to be selected. General fan placement reference: '+GENERIC_FAN_PLACEMENT_REFERENCE);
  if(fixtures.some(f=>f.category==='deck'))notes.push('In-deck lights are placed on visible board centerlines clear of modeled joist centers. Confirm actual blocking, under-deck access and low-foot-traffic locations before drilling.');
  return {settings,fixtures,materials,requestedCounts,placedCounts,issues:[...new Set(issues)],notes};
}
