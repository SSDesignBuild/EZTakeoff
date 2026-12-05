import {SKIRT_FRAME_DEPTH_FT,skirtFinishThicknessFt} from './skirtingPhysicalLayout';
import type {DeckModel,StairPlacement} from './deckModel';
import type {DeckPoint} from './types';
import type {StairPhysicalGeometry} from './constructionStairs';
import {planDeckStairSupport} from './deckStairSupport';
import type {WoodPoint,WoodSolid} from './woodRoofModel';
import {stairFlightFrame} from './stairRailVisualGeometry';
import {clipDeckFace,triangulateDeckFace,deckFaceArea,type DeckFacePoint} from './deckSurfaceClipping';

type Values=Record<string,string|number|boolean>;
const EPS=1e-7;
const boxFaces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
const prism=(x0:number,x1:number,z0:number,z1:number,y0:number,nearY:number,farY:number):WoodPoint[]=>[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[x0,nearY,z0],[x1,nearY,z0],[x1,farY,z1],[x0,farY,z1]];
const number=(v:unknown,d:number,min:number,max:number)=>v===undefined||v===''?d:Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):NaN;
const circle=(x:number,z:number,r:number,n=32)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(2*Math.PI*i/n),z+r*Math.sin(2*Math.PI*i/n)] as [number,number]);
function areaOverlap(a:DeckPoint[],b:DeckPoint[]){const poly=(p:DeckPoint[]):DeckFacePoint[]=>p.map(q=>[q.x,q.y]);return triangulateDeckFace(poly(a)).reduce((sum,t)=>sum+triangulateDeckFace(poly(b)).reduce((n,c)=>{let f=t;for(let i=0;i<c.length&&f.length;i++)f=clipDeckFace(f,c[i],c[(i+1)%c.length],true);return n+(f.length>=3?deckFaceArea(f):0);},0),0);}
/** Lowest boundary of the actual cut-stringer profile at a horizontal station. */
export function stairLowerFace(profile:StairPhysicalGeometry['stringerProfile'],station:number){const hits:number[]=[];for(let i=0;i<profile.length;i++){const a=profile[i],b=profile[(i+1)%profile.length],d=b.stationFt-a.stationFt;if(Math.abs(d)<EPS){if(Math.abs(station-a.stationFt)<EPS)hits.push(a.elevationFt,b.elevationFt);continue;}const t=(station-a.stationFt)/d;if(t>=-EPS&&t<=1+EPS)hits.push(a.elevationFt+(b.elevationFt-a.elevationFt)*t);}return hits.length?Math.min(...hits):NaN;}
export interface StairProposalPart extends WoodSolid {role:'beam-ply'|'post'|'footing'|'saddle';stationFt:number;crossFt:number;nominal:string;volumeCuFt?:number;}
export interface StairSupportProposal {status:'review-only';parts:StairProposalPart[];stations:number[];issues:string[];notes:string[];beamSize:string;postSize:string;footingDiaIn:number;footingDepthIn:number;gradeFt:number;}
/** Measured preliminary design geometry, NEVER a purchasing or approved
 * connection schedule. Default sizes are explicitly derived from existing
 * deck settings (not allowable span calculations). Each station must clear
 * adjacent deck, existing foundations, landing and other flight envelopes. */
export function planIntermediateStairProposal(deck:DeckModel,placement:StairPlacement,stair:StairPhysicalGeometry,heightFt:number,values:Values={},lowerTier=false):StairSupportProposal{
 const stations=planDeckStairSupport(deck,placement,stair,heightFt).stations;
 const defaultBeam=deck.beamMemberSize==='PSL'?'2x10':deck.beamMemberSize;
 const beamSize=String(values.stairProposalBeamSize??defaultBeam),postSize=String(values.stairProposalPostSize??deck.postSize);
 const footingDiaIn=number(values.stairProposalFootingDiaIn,deck.footingDiameterIn,8,48),footingDepthIn=number(values.stairProposalFootingDepthIn,deck.footingDepthIn,12,96),gradeFt=number(values.stairProposalGradeFt,0,-10,10);
 const result:StairSupportProposal={status:'review-only',parts:[],stations,issues:[],notes:[],beamSize,postSize,footingDiaIn,footingDepthIn,gradeFt};
 if(!stations.length)return result;
 const beamDepth=({'2x8':7.25,'2x10':9.25,'2x12':11.25}[beamSize]??NaN)/12,postWidth=({'6x6':5.5,'8x8':7.5}[postSize]??NaN)/12,r=footingDiaIn/24,depth=footingDepthIn/12,ply=1.5/12,half=stair.widthFt/2;
 result.notes.push('PROPOSED only: two beam plies, two posts and circular footings per modeled station. Defaults use the selected deck dimensions (PSL falls back to proposed 2x10), not a verified stair beam span or soil calculation. Edit sizes and grade for the engineering submission.','Saddle solids show the exact slope/contact envelope required between flat beam and unmodified stringer; material, bearing, uplift/lateral restraint, connector, post-base stand-off and fastening are not selected. No approved loads, anchor details or purchasing quantities are implied.','Grade defaults to the model zero datum. Survey actual grade, footing conflicts, other deck tiers, utilities and soil before engineering approval; this set is a geometry proposal only.');
 if(![beamDepth,postWidth,r,depth,gradeFt].every(Number.isFinite)||postWidth<=0||stair.widthFt<=postWidth+EPS){result.issues.push('Invalid proposed support section, footing, grade or stair width. No support solids generated.');return result;}
 // Keep the full support post inside the stair skirt BACKING, not merely
 // behind the finish plane. Actual beam bearing and footing spacing must
 // still pass the same geometric checks below.
 const pref=(key:string)=>lowerTier?'lower'+key[0].toUpperCase()+key.slice(1):key;
 const enabled=(key:string)=>values[pref(key)]===true||values[pref(key)]==='true';
 const skirtEnabled=enabled('skirtingEnabled')&&enabled('skirtingStairsEnabled');
 const finishDepth=skirtFinishThicknessFt({material:String(values[pref('skirtingMaterial')]??'kdat')});
 const skirtInset=skirtEnabled?finishDepth+SKIRT_FRAME_DEPTH_FT+.125/12:0;
 const beamHalf=half-skirtInset,beamLength=2*beamHalf;
 const crossStations=[-beamHalf+postWidth/2,beamHalf-postWidth/2];
 if(crossStations[1]-crossStations[0]<postWidth-EPS){result.issues.push('Proposed posts cannot clear stair skirting backing and each other at this width. Review support layout.');return result;}
 if(skirtEnabled)result.notes.push('The proposed beam and posts fit behind the selected stair skirting finish and dressed 2x4 backing, with 1/8-in clearance.');
 const stringers=stair.stringerStations.flatMap((face,index)=>face-stair.stringerThicknessFt>=-beamHalf-EPS&&face<=beamHalf+EPS?[{index,face}]:[]);
 if(!stringers.length){result.issues.push('The available support width cannot seat any full stringer bearing envelope. Review the stair and skirting layout.');return result;}
 if(stringers.length<stair.stringerStations.length)result.issues.push('The shortened beam leaves outer stringers outside its full bearing width. Provide a reviewed outer-stringer load transfer or revise the skirting and support layout.');
 const deckFoot=deck.points;
 const others=deck.stairPlacements.filter(p=>p!==placement&&!(p.edgeIndex===placement.edgeIndex&&p.start?.x===placement.start?.x&&p.start?.y===placement.start?.y&&p.end?.x===placement.end?.x&&p.end?.y===placement.end?.y)).flatMap(p=>{const f=stairFlightFrame(deck,p,[0,0]);if(!f)return [];const at=(x:number,z:number)=>({x:f.originX+Math.cos(f.yaw)*x+f.outwardX*z,y:f.originZ-Math.sin(f.yaw)*x+f.outwardZ*z}),run=p.destination?.runFt??deck.stairRunFt;return [[at(-f.widthFt/2,0),at(f.widthFt/2,0),at(f.widthFt/2,run),at(-f.widthFt/2,run)]];});
 const oldFootings=deck.postLocations.map(p=>({x:p.x,y:p.y}));
 // Coordinates are flight-local (cross, elevation, downhill station), as in
 // DeckStairAssembly3D. The exact plan map remains stair.at for CAD setout.
 for(const [i,station] of stations.entries()){
  const prefix=`IP${i+1}`,lo=station-ply,hi=station+ply,underNear=stairLowerFace(stair.stringerProfile,lo),underFar=stairLowerFace(stair.stringerProfile,hi);
  // 1.5 in minimum envelope for a separately designed bearing saddle.
  const beamTop=Math.min(underNear,underFar)-1.5/12,beamBottom=beamTop-beamDepth;
  if(lo<=EPS||hi>=stair.runFt-EPS||![underNear,underFar,beamTop,beamBottom].every(Number.isFinite)||Math.abs(stairLowerFace(stair.stringerProfile,station)-(underNear+underFar)/2)>EPS||beamBottom<=gradeFt+EPS){result.issues.push(`${prefix}: insufficient straight underside/height for the proposed support; review an intermediate landing or alternative beam.`);continue;}
  if(crossStations[1]-crossStations[0]<2*r-EPS||postWidth*Math.SQRT2/2>r+EPS){result.issues.push(`${prefix}: proposed footing diameter overlaps the other footing or cannot contain the full post footprint. Revise dimensions.`);continue;}
  const footCenters=crossStations.map(c=>stair.at(c,station));
  const footPolys=crossStations.map(c=>circle(c,station,r).map(([x,z])=>stair.at(x,z)));
  if(station-r<=0||station+r>=stair.runFt||footPolys.some(p=>areaOverlap(p,deckFoot)>EPS||others.some(o=>areaOverlap(p,o)>EPS))||footCenters.some(c=>oldFootings.some(p=>Math.hypot(c.x-p.x,c.y-p.y)<r+deck.footingDiameterIn/24-EPS))||result.parts.filter(p=>p.role==='footing').some(p=>Math.abs(p.stationFt-station)<2*r-EPS)){
   result.issues.push(`${prefix}: proposed footing conflicts with a deck, landing, adjacent stair or footing. No substitute support generated.`);continue;
  }
  const beamFoot=[stair.at(-beamHalf,lo),stair.at(beamHalf,lo),stair.at(beamHalf,hi),stair.at(-beamHalf,hi)];
  if(areaOverlap(beamFoot,deckFoot)>EPS||others.some(o=>areaOverlap(beamFoot,o)>EPS)){result.issues.push(`${prefix}: beam envelope conflicts with adjacent geometry.`);continue;}
  const add=(id:string,role:StairProposalPart['role'],kind:WoodSolid['kind'],desc:string,vertices:WoodPoint[],faces:number[][],lengthFt:number,section:string,crossFt=0,volumeCuFt?:number)=>result.parts.push({id:`${prefix}-${id}`,role,kind,description:desc,vertices,faces,lengthFt,section,color:role==='footing'?'#a6a6a2':role==='saddle'?'#c9a254':'#b68d62',stationFt:station,crossFt,nominal:section,volumeCuFt});
  for(let j=0;j<2;j++)add(`B${j+1}`,'beam-ply','beam','Proposed intermediate beam ply',prism(-beamHalf,beamHalf,lo+j*ply,lo+(j+1)*ply,beamBottom,beamTop,beamTop),boxFaces,beamLength,beamSize);
  for(const [j,x] of crossStations.entries()){
   add(`P${j+1}`,'post','post','Proposed intermediate post',prism(x-postWidth/2,x+postWidth/2,station-postWidth/2,station+postWidth/2,gradeFt,beamBottom,beamBottom),boxFaces,beamBottom-gradeFt,postSize,x);
   const ring=circle(x,station,r),n=ring.length,vertices=[...ring.map(([a,b])=>[a,gradeFt-depth,b] as WoodPoint),...ring.map(([a,b])=>[a,gradeFt,b] as WoodPoint)],faces=[Array.from({length:n},(_,k)=>n-1-k),Array.from({length:n},(_,k)=>n+k),...ring.map((_,k)=>[k,(k+1)%n,(k+1)%n+n,k+n])];
   add(`F${j+1}`,'footing','footing','Proposed circular footing',vertices,faces,depth,`${footingDiaIn} in dia x ${footingDepthIn} in deep`,x,Math.PI*r*r*depth);
  }
  for(const {index,face} of stringers){const x=face-stair.stringerThicknessFt/2;add(`S${index+1}`,'saddle','gable-detail','Bearing saddle envelope - specification pending',prism(face-stair.stringerThicknessFt,face,lo,hi,beamTop,underNear,underFar),boxFaces,2*ply,'Unspecified reviewed bearing detail',x);}
 }
 return result;
}
