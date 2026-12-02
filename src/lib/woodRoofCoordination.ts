import type { WoodRoofPlan, WoodSolid, WoodValues, WoodPoint } from './woodRoofModel';
import type { MaterialItem } from './types';
import type { RenaissanceWallMeasure } from './renaissanceCoverWallLayout';
import type { ScreenDoorWall } from './pcaScreenDoorGeometry';
import { makeConsultationProject, type ConsultationProject } from './consultationProject';
import { screenRunPieces, screenWallMaterials, screenDoorPercentForRun } from './screenWallScope';
import { parseSunroomSections } from './sectioning';
import { currentEliteSunroomSettings, makeDefaultEliteWallSections, eliteSunroomTakeoff, eliteWallSections, eliteWallBlockingIssues } from './eliteSunroomStudio';
import { readWoodLayers,woodCeilingSurface } from './woodRoofLayers';
import type { LightingFixture } from './lightingAddons';
import { ELITE_PRIME_DOOR_HEIGHT_FT } from './elitePrimeDoorGeometry';
import { sunroomDoorRect } from './sunroomSectionGeometry';

const EPS=1e-7;
const num=(v:unknown,d:number,min:number,max:number)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
const str=(v:unknown,d='')=>String(v??d).trim();
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
const bounds=(p:WoodSolid)=>({lo:[0,1,2].map(i=>Math.min(...p.vertices.map(v=>v[i]))) as WoodPoint,hi:[0,1,2].map(i=>Math.max(...p.vertices.map(v=>v[i]))) as WoodPoint});
const middle=(a:number,b:number)=>(a+b)/2;
const ft=(inches:number)=>inches/12;
const near=(a:number,b:number)=>Math.abs(a-b)<EPS;
const COLORS={White:'#e7e9e7',Bronze:'#574b40',Sandstone:'#c6b59a',Black:'#242424'} as const;
function jsonObject(raw:unknown):Record<string,unknown>{try{const o=JSON.parse(String(raw??'{}'));return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}catch{return {};}}
type Side='front'|'rear'|'left'|'right';
export interface WoodAccessoryPosition {id:string;x:number;z:number;postId?:string;face?:'left'|'right'|'front'|'rear'}
export interface WoodOutlet {id:string;postId:string;position:WoodPoint;yaw:number;sizeFt:WoodPoint;}
export interface WoodCoordination {editorRuns:RenaissanceWallMeasure[];runs:RenaissanceWallMeasure[];screenRuns:RenaissanceWallMeasure[];eliteRuns:RenaissanceWallMeasure[];project:ConsultationProject;fixtures:LightingFixture[];outlets:WoodOutlet[];parts:WoodSolid[];materials:MaterialItem[];issues:string[];notes:string[];}
export function readWoodCoordination(values:WoodValues){
 const raw=String(values.woodAccessoryPositions??'[]');let positions:WoodAccessoryPosition[]=[];
 try{const a=JSON.parse(raw);if(Array.isArray(a))positions=a.filter(p=>p&&typeof p.id==='string'&&p.id.length<=40&&Number.isFinite(p.x)&&Number.isFinite(p.z)).slice(0,72).map(p=>({id:p.id,x:p.x,z:p.z,postId:typeof p.postId==='string'?p.postId:undefined,face:['left','right','front','rear'].includes(p.face)?p.face:undefined}));}catch{/* no guessed malformed coordinates */}
 const requestedSides=str(values.woodEnclosureSides,'front,left,right,rear').split(',').filter(s=>['front','left','right','rear'].includes(s)) as Side[];
 const finish=str(values.woodEnclosureColor,'White');
 return {sides:[...new Set(requestedSides)],finish:finish in COLORS?finish as keyof typeof COLORS:'White' as const,
  doorBay:str(values.woodEnclosureDoorBay,'none'),doorPercent:num(values.woodEnclosureDoorPercent,50,0,100),maxScreenBayIn:num(values.woodScreenBayIn,48,12,96),
  eliteSystem:values.woodEliteSystem==='2-nonthermal'?'2-nonthermal' as const:'3-thermal' as const,
  kickFt:num(values.woodEnclosureKickFt,2,0,3),mainHeadFt:num(values.woodSunroomMainHeadFt,7,5,14),
  timberFaceIn:num(values.woodGableTimberFaceIn,5.5,3.5,9.25),timberDepthIn:num(values.woodGableTimberDepthIn,3.5,1.5,7.5),timberColor:/^#[0-9a-f]{6}$/i.test(str(values.woodGableTimberColor))?str(values.woodGableTimberColor):'#a87c50',
  fanDiameterIn:num(values.woodFanDiameterIn,52,24,96),fanDropIn:num(values.woodFanDropIn,12,6,48),fanLight:values.woodFanLight===true||values.woodFanLight==='true',
  canDiameterIn:num(values.woodCanDiameterIn,4,3,8),canDepthIn:num(values.woodCanDepthIn,4,2,12),fixtureFinish:values.woodFixtureFinish==='white'?'white':'black',
  outletHeightIn:num(values.woodOutletHeightIn,18,12,60),positions,
  electrical:{fanSku:str(values.woodFanSku),fanBox:str(values.woodFanBoxSku),canSku:str(values.woodCanSku),canBox:str(values.woodCanBoxSku),outletSku:str(values.woodOutletSku),outletBox:str(values.woodOutletBoxSku),outletCover:str(values.woodOutletCoverSku),mountFastener:str(values.woodElectricalMountFastenerSku),mountFasteners:Math.floor(num(values.woodElectricalMountFasteners,0,0,20))},
  scheduleRef:str(values.woodDetailScheduleRef),finishFastenerSku:str(values.woodDetailFastenerSku),fastenersPerTimber:Math.floor(num(values.woodDetailFastenersPerTimber,0,0,100)),
 };
}
/** Exact post faces (including the modeled wraps) delimit each opening. Never
 * use the roof's outside overhang width as the room opening. */
export function measuredWoodWallRuns(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>){
 const c=m.config,d=readWoodLayers(values),issues:string[]=[],runs:RenaissanceWallMeasure[]=[];
 if(!m.faces.length)return {runs,issues:['Unsupported attachment: enclosure measurements withheld until actual attachment geometry is supplied.']};
 const posts=m.parts.filter(p=>p.kind==='post').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));if(!posts.length)return {runs,issues};
 const wrap=c.postWrap==='none'?0:ft(c.postWrap==='coil'?Math.min(d.wrapThicknessIn,.032):d.wrapThicknessIn);
 const beamWrap=c.beamWrap==='none'?0:ft(c.beamWrap==='coil'?Math.min(d.wrapThicknessIn,.032):d.wrapThicknessIn);
 const ceiling=woodCeilingSurface(c,m.faces,m.parts,d);
 const ceilingAt=(x:number,z:number)=>ceiling?.bottomAt(x,z)??Infinity;
 const cx=posts.map(p=>middle(p.lo[0],p.hi[0])),cz=posts.map(p=>middle(p.lo[2],p.hi[2]));
 // Rafter underside slope comes from the same canonical roof planes. No
 // inferred wall height based on pitch alone at a different support station.
 const rd=ft(({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 })[c.rafterSize]);
 const planeAt=(x:number,z:number)=>{const axis=c.shape==='gable'?0:2,u=axis===0?x:z;const face=m.faces.find(f=>u>=Math.min(f.corners[0][axis],f.corners[3][axis])-EPS&&u<=Math.max(f.corners[0][axis],f.corners[3][axis])+EPS);if(!face)return NaN;const [a,,,b]=face.corners;return a[1]+(b[1]-a[1])*(u-a[axis])/(b[axis]-a[axis])-rd*Math.hypot(1,c.pitch/12);};
 const sides:Side[]=['front','rear','left','right'];
 for(const side of sides){if(side==='rear'&&c.mount!=='freestanding')continue;
  const along=side==='front'||side==='rear'?0:2,normal=along===0?2:0;
  const centers=normal===0?cx:cz,axis=(side==='front'||side==='right')?Math.max(...centers):Math.min(...centers);
  const row=posts.filter(p=>near(middle(p.lo[normal],p.hi[normal]),axis)).sort((a,b)=>a.lo[along]-b.lo[along]);
  const spans:{start:number;end:number;headA:number;headB:number}[]=[];
  const eave=(c.shape==='gable'&&along===2)||(c.shape==='lean-to'&&along===0);
  const top=(s:number)=>{const x=along===0?s:axis,z=along===0?axis:s;return Math.min(ceilingAt(x,z),planeAt(x,z));};
  const actualHead=(p:typeof row[number])=>Math.min(ceilingAt(middle(p.lo[0],p.hi[0]),middle(p.lo[2],p.hi[2])),(p.seatY??p.hi[1])-beamWrap);
  if(c.mount!=='freestanding'&&along===2){const first=row[0];if(first){const receiver=m.parts.find(p=>p.kind==='ledger'||(p.kind==='existing-bearing'&&(c.shape==='lean-to'||(axis>=bounds(p).lo[0]-EPS&&axis<=bounds(p).hi[0]+EPS))));if(receiver){const a=bounds(receiver),start=c.shape==='lean-to'?a.hi[2]:c.z,end=first.lo[2]-wrap,head=eave?actualHead(first):undefined;spans.push({start,end,headA:head??top(start),headB:head??top(end)});}}}
  for(let i=1;i<row.length;i++){const a=row[i-1],b=row[i],start=a.hi[along]+wrap,end=b.lo[along]-wrap;
   const headA=eave?actualHead(a):top(start),headB=eave?actualHead(b):top(end);
   spans.push({start,end,headA,headB});}
  // Cross-slope wall head has to be continuous with the actual bearing
  // envelope. A flat ceiling, when chosen, limits every wall at its underside.
  const valid=spans.filter(s=>s.end-s.start>.3&&[s.headA,s.headB].every(h=>Number.isFinite(h)&&h>c.baseY+.5));
  if(valid.length!==spans.length)issues.push(`${side}: a clear opening is too small or has an invalid roof head; omitted.`);
  valid.forEach((s,i)=>{const point=(v:number):[number,number]=>along===0?[v,axis]:[axis,v];runs.push({id:`${side}:bay-${i+1}` as ScreenDoorWall,from:point(s.start),to:point(s.end),widthFt:s.end-s.start,bottomY:c.baseY,topFrom:s.headA,topTo:s.headB});});
 }
 return {runs,issues};
}

function prism(a:WoodPoint[],b:WoodPoint[]){const n=a.length;return {vertices:[...a,...b],faces:[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i),...a.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])]};}
type XY=[number,number];
function clipPolygon(poly:XY[],evalLine:(p:XY)=>number){const result:XY[]=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=evalLine(a),db=evalLine(b);if(da>=-EPS)result.push(a);if((da>EPS&&db< -EPS)||(da< -EPS&&db>EPS)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}return result.filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>EPS);}
function diagonalPolygon(a:XY,b:XY,width:number):XY[]{const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<EPS)return [];const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len,nx=-dy*width/2,ny=dx*width/2;return [[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]];}
/** Applied gable-end feature framing on the face of a supported-ridge roof.
 * The structural center column/beam stays in place for all styles. Members
 * are trimmed to measured bays; the feature framing is not a truss design. */
function gableDetails(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>){const c=m.config,d=readWoodCoordination(values),parts:WoodSolid[]=[],issues:string[]=[];
 if(c.shape!=='gable'||c.gableEnd==='none')return {parts,issues};
 if(!m.faces.length)return {parts,issues};
 const posts=m.parts.filter(p=>p.kind==='post').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));const centerX=c.x+c.width/2,face=ft(d.timberFaceIn),depth=ft(d.timberDepthIn);
 const zc=posts.map(p=>middle(p.lo[2],p.hi[2]));const minZ=Math.min(...zc),maxZ=Math.max(...zc);
 for(const [name,z] of (c.mount==='freestanding'?[['rear',minZ],['front',maxZ]] as const:[['front',maxZ]] as const)){const row=posts.filter(p=>near(middle(p.lo[2],p.hi[2]),z)).sort((a,b)=>a.lo[0]-b.lo[0]);if(row.length!==3){issues.push(`${name} gable: expected three actual supported-ridge columns; decoration withheld.`);continue;}
  const [l,k,r]=row;if(!near(middle(k.lo[0],k.hi[0]),centerX)){issues.push(`${name} gable: ridge column is not centered; decoration withheld.`);continue;}
  const zlo=z-depth/2,zhi=z+depth/2;
  if(zlo<Math.min(...row.map(p=>p.lo[2]))-EPS||zhi>Math.max(...row.map(p=>p.hi[2]))+EPS){issues.push(`${name} gable: feature timber depth exceeds the end column depth.`);continue;}
  const y0=Math.max(l.seatY??l.hi[1],r.seatY??r.hi[1]); // feature timbers above the flat-ceiling/low-beam datum
  const ridgeBottom=k.hi[1];
  const roofHead=(x:number)=>{const f=m.faces.find(f=>x>=Math.min(f.corners[0][0],f.corners[3][0])-EPS&&x<=Math.max(f.corners[0][0],f.corners[3][0])+EPS);if(!f)return NaN;const [a,,,b]=f.corners;const rd=ft(({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 })[c.rafterSize]);return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])-rd*Math.hypot(1,c.pitch/12);};
  const wrap=readWoodLayers(values),postWrap=c.postWrap==='none'?0:ft(c.postWrap==='coil'?Math.min(wrap.wrapThicknessIn,.032):wrap.wrapThicknessIn);
  // The visible existing center support is the king member. Add only the
  // requested distinct pieces; never overlay a duplicate king post.
  const add=(description:string,poly:XY[],axis:XY)=>{const clean=poly.filter((p,i)=>!i||Math.hypot(p[0]-poly[i-1][0],p[1]-poly[i-1][1])>EPS);if(clean.length<3)return;const area=Math.abs(clean.reduce((n,p,i)=>{const q=clean[(i+1)%clean.length];return n+p[0]*q[1]-p[1]*q[0];},0))/2;if(area<EPS)return;const projection=clean.map(p=>p[0]*axis[0]+p[1]*axis[1]);parts.push({id:`WG-${name.toUpperCase()}-${parts.length+1}`,kind:'gable-detail',description,...prism(clean.map(([x,y])=>[x,y,zlo]),clean.map(([x,y])=>[x,y,zhi])),lengthFt:Math.max(...projection)-Math.min(...projection),section:`${d.timberFaceIn} x ${d.timberDepthIn} in actual`,color:d.timberColor});};
  for(const [side,start,end] of [['left',l.hi[0]+postWrap,k.lo[0]-postWrap],['right',k.hi[0]+postWrap,r.lo[0]-postWrap]] as const){if(end-start<face*2){issues.push(`${name} ${side}: insufficient measured gable bay for feature timbers.`);continue;}
   if(c.gableEnd==='tied-kingpost'||c.gableEnd==='queen-king-post'){const full:XY[]=[[start,y0],[end,y0],[end,y0+face],[start,y0+face]];const clipped=clipPolygon(full,p=>roofHead(p[0])-p[1]);if(clipped.length!==full.length||full.some(p=>p[1]>roofHead(p[0])+EPS))issues.push(`${name} ${side}: feature tie clipped by the actual sloping head; review end cut and joinery.`);add(`${name} ${side} decorative tie`,clipped,[1,0]);}
   if(c.gableEnd==='queen-king-post'){const q=(start+end)/2,a=q-face/2,b=q+face/2,topA=roofHead(a),topB=roofHead(b);if(Math.min(topA,topB)>y0+face+EPS)add(`${name} ${side} decorative queen upright`,[[a,y0+face],[b,y0+face],[b,topB],[a,topA]],[0,1]);else issues.push(`${name} ${side}: queen upright has insufficient head clearance.`);}
   if(c.gableEnd==='braced-kingpost'){const a:XY=side==='left'?[start,y0+face*.25]:[end,y0+face*.25],b:XY=side==='left'?[end,ridgeBottom-face]:[start,ridgeBottom-face];const len=Math.hypot(b[0]-a[0],b[1]-a[1]);let poly=diagonalPolygon(a,b,face);for(const clip of [(p:XY)=>p[0]-start,(p:XY)=>end-p[0],(p:XY)=>p[1]-y0,(p:XY)=>roofHead(p[0])-p[1]])poly=clipPolygon(poly,clip);add(`${name} ${side} decorative brace`,poly,[(b[0]-a[0])/len,(b[1]-a[1])/len]);}
  }
 }
 issues.push('Gable-end feature timbers retain the existing supported structural ridge columns. Decorative cuts and actual joinery/fasteners require reviewed detailing; no load-bearing truss substitution.');return {parts,issues};}

function fixturesForWood(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>){const c=m.config,d=readWoodCoordination(values),layer=readWoodLayers(values),issues:string[]=[],fixtures:LightingFixture[]=[],outlets:WoodOutlet[]=[];const posts=m.parts.filter(p=>p.kind==='post').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));const positions=new Map(d.positions.map(p=>[p.id,p]));
 const ceilingSurface=woodCeilingSurface(c,m.faces,m.parts,layer);
 const obstacles=m.parts.filter(p=>['post','post-wrap','beam','ridge','beam-wrap','ledger','gable-detail'].includes(p.kind)).map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));
 const placedCircles:{id:string;x:number;z:number;r:number}[]=[];
 const rafters=m.parts.filter(p=>p.kind==='rafter').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));
 const fanBearing=m.parts.filter(p=>['beam','ridge'].includes(p.kind)).map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));
 // Exposed-ceiling fans must land on a modeled member, not hover at an
 // arbitrary roof-plane point. A rated box and any sloped adapter remain
 // separate engineering/product requirements.
 const exposedMountY=(x:number,z:number)=>{const b=fanBearing.find(b=>x>=b.lo[0]+.02&&x<=b.hi[0]-.02&&z>=b.lo[2]+.02&&z<=b.hi[2]-.02);if(b)return b.lo[1];const r=rafters.find(b=>x>=b.lo[0]+.02&&x<=b.hi[0]-.02&&z>=b.lo[2]+.02&&z<=b.hi[2]-.02);return r?planeAt(x,z):NaN;};
 const planeAt=(x:number,z:number)=>{const axis=c.shape==='gable'?0:2,u=axis===0?x:z;const f=m.faces.find(f=>u>=Math.min(f.corners[0][axis],f.corners[3][axis])-EPS&&u<=Math.max(f.corners[0][axis],f.corners[3][axis])+EPS);if(!f)return NaN;const [a,,,b]=f.corners;const rd=ft(({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 })[c.rafterSize]);return a[1]+(b[1]-a[1])*(u-a[axis])/(b[axis]-a[axis])-rd*Math.hypot(1,c.pitch/12);};
 // Default distribution is deterministic; manually specified stations are
 // never silently clamped or moved to another bay.
 const cols=(n:number)=>Math.max(1,Math.ceil(Math.sqrt(n*c.width/c.depth)));
 function defaultAt(i:number,n:number){const col=cols(n),rows=Math.ceil(n/col);return {x:c.x+c.width*((i%col)+.5)/col,z:c.z+c.depth*(Math.floor(i/col)+.5)/rows};}
 const supported=m.faces.length>0;
 if(!supported&&(c.fans||c.lights||c.outlets))return {fixtures,outlets,issues:['Accessory locations withheld for unresolved fascia/roofline/gable attachment.']};
 for(const [type,count] of [['fan',c.fans],['can-light',c.lights]] as const){for(let i=0;i<count;i++){
  const id=`wood-${type}-${i+1}`,manual=positions.get(id),desired=manual??defaultAt(i,count),radius=ft(type==='fan'?d.fanDiameterIn:d.canDiameterIn)/2,drop=ft(d.fanDropIn);
  const check=(x:number,z:number)=>{
   const y=ceilingSurface?.bottomAt(x,z)??(type==='fan'?exposedMountY(x,z):planeAt(x,z)),bottom=y-(type==='fan'?drop+.22:0),top=y+(type==='can-light'?ft(d.canDepthIn):0);
   if(type==='fan'&&ceilingSurface===null&&!Number.isFinite(y))return {y,issue:'exposed fan must align to a measured beam or rafter; reviewed rated mounting detail required'};
   if(!Number.isFinite(y)||x-radius<c.x-EPS||x+radius>c.x+c.width+EPS||z-radius<c.z-EPS||z+radius>c.z+c.depth+EPS)return {y,issue:'fixture envelope outside measured frame'};
   if(type==='can-light'&&ceilingSurface===null)return {y,issue:'recessed can requires a reviewed ceiling/cavity'};
   if(type==='fan'&&bottom-c.baseY<7)return {y,issue:'modeled fan hangs less than 7 ft above finished floor; confirm selected manufacturer clearance'};
   if(obstacles.some(b=>b.lo[1]<top-EPS&&b.hi[1]>bottom+EPS&&Math.hypot(x-clamp(x,b.lo[0],b.hi[0]),z-clamp(z,b.lo[2],b.hi[2]))<radius-EPS)||placedCircles.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+radius-EPS))return {y,issue:'fixture envelope overlaps a modeled support or another fixture'};
   // A recessed housing cannot occupy a modeled rafter, blocking, roof deck
   // or covering. The rectangular bound is conservative; ambiguous stations
   // require exact manufacturer clearance review rather than a false fit.
   if(type==='can-light'&&m.parts.filter(p=>['rafter','roof-blocking','sheathing','purlin','polycarbonate','roof-panel'].includes(p.kind)).some(p=>{const b=bounds(p);return b.lo[1]<top-EPS&&b.hi[1]>y+EPS&&Math.hypot(x-clamp(x,b.lo[0],b.hi[0]),z-clamp(z,b.lo[2],b.hi[2]))<radius-EPS;}))return {y,issue:'recessed housing intersects modeled roof framing or covering'};
   return {y,issue:''};
  };
  let x=desired.x,z=desired.z,result=check(x,z);
  if(result.issue&&!manual){
   // Search only for automatically placed fixtures, with stable nearest-first
   // stations at a bounded half-foot resolution. Manual coordinates are exact.
   const candidates:{x:number;z:number;distance:number}[]=[];
   const step=.5;
   for(let a=c.x+radius;a<=c.x+c.width-radius+EPS;a+=step)for(let b=c.z+radius;b<=c.z+c.depth-radius+EPS;b+=step)candidates.push({x:a,z:b,distance:(a-x)**2+(b-z)**2});
   if(type==='fan'&&ceilingSurface===null){
    for(const member of [...rafters,...fanBearing]){const longX=member.hi[0]-member.lo[0]>=member.hi[2]-member.lo[2];const midX=middle(member.lo[0],member.hi[0]),midZ=middle(member.lo[2],member.hi[2]);const lo=longX?member.lo[0]:member.lo[2],hi=longX?member.hi[0]:member.hi[2];for(let a=lo+.125;a<hi-.125;a+=.5){const xx=longX?a:midX,zz=longX?midZ:a;candidates.push({x:xx,z:zz,distance:(xx-x)**2+(zz-z)**2});}}
   }
   candidates.sort((a,b)=>a.distance-b.distance||a.x-b.x||a.z-b.z);
   for(const p of candidates){const v=check(p.x,p.z);if(!v.issue){x=p.x;z=p.z;result=v;break;}}
  }
  if(result.issue){issues.push(`${id}: ${result.issue}. Adjust exact station or product dimensions.`);continue;}
  fixtures.push({id,category:type,productId:type==='fan'?'generic-52-inch-fan':'generic-4-inch-can',label:type==='fan'?'Wood roof fan — measured size allowance':'Wood roof recessed light — measured size allowance',tier:'main',position:[x,result.y,z],rotation:[0,0,0],sizeFt:type==='fan'?[2*radius,drop,2*radius]:[2*radius,ft(d.canDepthIn),2*radius],finish:d.fixtureFinish,mounting:'ceiling',geometryFidelity:'generic-concept',hasLight:type==='fan'&&d.fanLight});placedCircles.push({id,x,z,r:radius});
 }}
 const faceDir={left:[-1,0],right:[1,0],front:[0,1],rear:[0,-1]} as const;const wrap=c.postWrap==='none'?0:ft(c.postWrap==='coil'?Math.min(layer.wrapThicknessIn,.032):layer.wrapThicknessIn);
 for(let i=0;i<c.outlets;i++){const id=`wood-outlet-${i+1}`,manual=positions.get(id),post=manual?.postId?posts.find(p=>p.id===manual.postId):posts[i];if(!post){issues.push(`${id}: select an existing structural post; no invented receptacle location.`);continue;}const x=middle(post.lo[0],post.hi[0]),z=middle(post.lo[2],post.hi[2]);const face=manual?.face??(x<c.x+c.width/2?'right':'left'),dir=faceDir[face],size:WoodPoint=[ft(3),ft(5),ft(1.75)],y=c.baseY+ft(d.outletHeightIn);const pos:WoodPoint=[x+dir[0]*((post.hi[0]-post.lo[0])/2+wrap+size[2]/2),y,z+dir[1]*((post.hi[2]-post.lo[2])/2+wrap+size[2]/2)];if(y-size[1]/2<c.baseY||y+size[1]/2>post.hi[1]||outlets.some(o=>o.postId===post.id&&near(o.position[0],pos[0])&&near(o.position[2],pos[2]))){issues.push(`${id}: outlet envelope does not fit or duplicates a station.`);continue;}outlets.push({id,postId:post.id,position:pos,yaw:Math.atan2(dir[0],dir[1]),sizeFt:size});}
 if(c.fans||c.lights||c.outlets)issues.push('Electrical positions are measured design allowances, not a circuit plan. Fan-rated independent boxes, support blocks, selected fixture dimensions, weather protection, GFCI, conductor/raceway and fastening schedule require electrician review. Recessed housings require confirmed ceiling support and clear cavity.');
 return {fixtures,outlets,issues};}

export function planWoodCoordination(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>,schedule:boolean):WoodCoordination{
 const c=m.config,d=readWoodCoordination(values),issues:string[]=[],notes:string[]=[],materials:MaterialItem[]=[];const gable=gableDetails(values,m);const electrical=fixturesForWood(values,{...m,parts:[...m.parts,...gable.parts]});issues.push(...gable.issues,...electrical.issues);
 const wallResult=measuredWoodWallRuns(values,m);let runs=c.enclosure==='none'?[]:wallResult.runs.filter(r=>d.sides.includes(r.id.split(':')[0] as Side));const project=makeConsultationProject('wood-roof-review');project.values=values;project.coverScreenStyle=c.enclosure==='screen'?'dolce-standard':'elite-add-a-room';project.coverScreenColor=d.finish;project.coverScreenRailTreatment='screens-only';project.coverDoorEnabled=d.doorBay!=='none';project.coverDoorSide=d.doorBay as ScreenDoorWall;project.coverDoorPositionPercent=d.doorPercent;project.coverWallSections={};
 const row=(name:string,category:string,quantity:number,unit:string,stockRecommendation:string,detail:string)=>{if(quantity>EPS)materials.push({name,category:'Wood roof / '+category,quantity,unit,stockRecommendation,notes:detail});};
 if(c.enclosure!=='none'){
  issues.push(...wallResult.issues);
  if(!runs.length)issues.push('No selected measurable enclosure bays; no screen/window quantities generated.');
  if(d.doorBay!=='none'&&!runs.some(r=>r.id===d.doorBay))issues.push('Selected entry bay is no longer present; select a current measured bay.');
  if(c.shape==='gable'&&c.gableEnd!=='none'&&(c.ceiling==='none'||readWoodLayers(values).ceilingPlane==='sloped')&&gable.parts.length){const conflicting=runs.filter(r=>r.id.startsWith('front:')||r.id.startsWith('rear:'));if(conflicting.length){issues.push('Gable-end enclosure infill intersects selected decorative feature timbers without a flat ceiling. End wall rendering/quantities withheld until a reviewed divided infill detail is supplied.');runs=runs.filter(r=>!conflicting.includes(r));}}
  const perBay=jsonObject(values.woodScreenWallOptions);
  for(const r of runs){const option=perBay[r.id] as {uprights?:number;chairRail?:boolean}|undefined;project.coverWallSections[r.id]={treatment:'screens-only',uprights:Number.isFinite(option?.uprights)?Math.max(0,Math.min(24,Math.round(option!.uprights!))):Math.max(0,Math.ceil(r.widthFt/ft(d.maxScreenBayIn))-1),chairRail:option?.chairRail===true};}
  if(c.enclosure==='screen'&&d.doorBay!=='none'){const r=runs.find(r=>r.id===d.doorBay);if(r){const start=r.widthFt*d.doorPercent/100-1.5,end=start+3;if(start<.175-EPS||end>r.widthFt-.175+EPS){issues.push(`${r.id}: requested exact PCA entry station is too close to a post/receiver; entry withheld rather than relocated.`);project.coverDoorEnabled=false;}}}

  if(c.base==='deck')issues.push('Existing deck guards remain. Screen/glazing is not a guard approval; verify guard offset, entry/stair alignment and structural backing.');
  if(c.gableEnd!=='none')issues.push('Decorative gable timbers and enclosure head receivers need coordinated joinery/clearance review.');
  issues.push('Enclosure quantities are clear-bay allowances. Review wood receiver backing, head closure, anchors, load transfer, drainage and product-specific fastening.');
 }
 const editorRuns=[...runs];
 // Sunroom uses the actual Elite section planner and Admin calculator, with
 // wooden (not Renaissance aluminum) attachment surfaces and a level main head.
 if(c.enclosure==='sunroom'){
  const settings=currentEliteSunroomSettings(project);settings.roomSystem=d.eliteSystem;const finish=d.finish==='Bronze'?'bronze':d.finish==='Sandstone'?'wheat':'white';settings.framingColor=finish;settings.panelColor=finish;settings.windowColor=finish;
  if(d.finish==='Black')issues.push('Black is not a verified Elite finish option; white reference finish used for review.');
  const saved=jsonObject(values.woodEliteSettings),savedWalls=(saved.walls&&typeof saved.walls==='object'&&!Array.isArray(saved.walls)?saved.walls:{}) as Record<string,unknown>;
  // Match the same supplier finish vocabulary and physical section editor as aluminum covers.
  for(const key of ['framingColor','panelColor','windowColor'] as const){const color=saved[key];if(['white','wheat','clay','bronze'].includes(String(color)))settings[key]=color as typeof settings[typeof key];}
  if(saved.roomSystem==='2-nonthermal'||saved.roomSystem==='3-thermal')settings.roomSystem=saved.roomSystem;
  settings.walls={};const blockedIds=new Set<string>();
  for(const r of runs){const sections=makeDefaultEliteWallSections(r);if(!sections.length){issues.push(`${r.id}: too narrow for configured Elite section.`);continue;}
   const section=sections[0],left=r.topFrom-r.bottomY,right=r.topTo-r.bottomY,low=Math.min(left,right),door=r.id===d.doorBay;
   const head=Math.min(low,Math.max(d.kickFt+1,door?ELITE_PRIME_DOOR_HEIGHT_FT+.05:0,d.mainHeadFt));
   const next={...section,id:'wood-'+r.id,height:Math.max(left,right),width:r.widthFt,mainSection:'horizontal-sliders' as const,kickHeight:Math.min(d.kickFt,Math.max(0,head-1)),leftTransomHeight:left-head,rightTransomHeight:right-head,transomType:Math.max(left,right)-head>.02?'picture-window' as const:'none' as const,doorType:door?'single' as const:'none' as const,doorWidthIn:36 as const,doorPlacement:'custom' as const,doorOffsetInches:r.widthFt*d.doorPercent/100*12-18,bottomAttach:c.base==='deck'?'wood' as const:'concrete' as const,topAttach:'wood' as const,leftAttach:'wood' as const,rightAttach:'wood' as const};
   if(door&&(low<ELITE_PRIME_DOOR_HEIGHT_FT+.05||next.doorOffsetInches<2||next.doorOffsetInches+36>r.widthFt*12-2)){issues.push(`${r.id}: requested Elite entry does not fit the measured width/head. Opening not inserted.`);next.doorType='none';}
   // Preserve explicit edits without stretching a manufactured window. If the
   // opening geometry has changed the shared editor offers a measured reset.
   const raw=savedWalls[r.id],custom=typeof raw==='string'?parseSunroomSections(raw,0):[];
   const candidate=custom.length?custom.map(s=>({...s,bottomAttach:c.base==='deck'?'wood' as const:'concrete' as const,topAttach:'wood' as const,leftAttach:'wood' as const,rightAttach:'wood' as const})): [next];
   settings.walls[r.id]=JSON.stringify(candidate);
   const blocked=eliteWallBlockingIssues(r,candidate);if(blocked.length){issues.push(...blocked);blockedIds.add(r.id);}
  }
  project.eliteSunroom=settings;runs=runs.filter(r=>!!settings.walls[r.id]&&!blockedIds.has(r.id));
  if(runs.length){const elite=eliteSunroomTakeoff(project,runs);materials.push(...elite.estimate.materials.map(p=>({...p,category:'Wood roof / Elite / '+p.category})));issues.push(...elite.dimensionWarnings,...(elite.estimate.validationIssues??[]));notes.push(...elite.estimate.orderNotes);}
 }
 if(c.enclosure==='screen'&&runs.length){const result=screenWallMaterials(project,runs,[],c.baseY);materials.push(...result.materials.map(p=>({...p,category:'Wood roof / screen / '+p.category})));issues.push(...result.issues);}
 for(const p of gable.parts)row(p.description,'gable feature cuts',1,'piece',`${p.section}; ${(p.lengthFt*12).toFixed(3)} in long point`,p.id+'; decorative only, reviewed joinery required.');
 if(gable.parts.length&&schedule&&d.scheduleRef&&d.finishFastenerSku&&d.fastenersPerTimber)row(d.finishFastenerSku,'supplied gable finish fastener allowance',gable.parts.length*d.fastenersPerTimber,'ea',`${d.fastenersPerTimber} per measured feature member`,d.scheduleRef+'; verify actual connection schedule.');
 else if(gable.parts.length)issues.push('No current reviewed decorative timber fastening schedule; quantity withheld.');
 for(const type of ['fan','can-light'] as const){const fs=electrical.fixtures.filter(f=>f.category===type),sku=type==='fan'?d.electrical.fanSku:d.electrical.canSku,box=type==='fan'?d.electrical.fanBox:d.electrical.canBox;row(sku||(type==='fan'?'Patio fan design allowance':'Recessed light design allowance'),'electrical review',fs.length,'ea',type==='fan'?`${d.fanDiameterIn} in diameter / ${d.fanDropIn} in drop`:`${d.canDiameterIn} in cutout / ${d.canDepthIn} in cavity`,fs.map(f=>f.id).join(', ')+'; verify selected products and electrical support.');if(box)row(box,'electrical review',fs.length,'ea','One selected mounting box per placed fixture','Verify suitability and independently supported mounting.');}
 row(d.electrical.outletSku||'Weather-protected receptacle assembly allowance','electrical review',electrical.outlets.length,'ea','Measured post stations',electrical.outlets.map(o=>o.id+' @ '+o.postId).join(', ')+'; specify exact device, cover, box and circuit.');
 for(const sku of [d.electrical.outletBox,d.electrical.outletCover])if(sku)row(sku,'electrical review',electrical.outlets.length,'ea','One selected component per placed receptacle','Confirm weather exposure and product fit.');
 if(d.electrical.mountFastener&&d.electrical.mountFasteners)row(d.electrical.mountFastener,'electrical review',(electrical.fixtures.length+electrical.outlets.length)*d.electrical.mountFasteners,'ea',`${d.electrical.mountFasteners} selected fasteners per placed station`,'Candidate quantity only. Confirm fixture-specific fastening and substrate.');
 return {editorRuns,runs,screenRuns:c.enclosure==='screen'?runs:[],eliteRuns:c.enclosure==='sunroom'?runs:[],project,fixtures:electrical.fixtures,outlets:electrical.outlets,parts:gable.parts,materials,issues:[...new Set(issues)],notes};
}
export function woodRunEntry(run:RenaissanceWallMeasure,coord:WoodCoordination){
 if(coord.screenRuns.some(r=>r.id===run.id)){const pct=screenDoorPercentForRun(coord.project,run,coord.screenRuns);const layout=screenRunPieces(run,run.bottomY,false,0,pct);return layout.opening?{start:layout.opening.startFt,end:layout.opening.endFt,height:80/12}:null;}
 if(coord.eliteRuns.some(r=>r.id===run.id)){const s=eliteWallSections(coord.project,run)[0],door=s&&sunroomDoorRect(s);return door?{start:door.start,end:door.end,height:ELITE_PRIME_DOOR_HEIGHT_FT}:null;}
 return null;
}
export const woodEnclosureFinish=(values:WoodValues)=>COLORS[readWoodCoordination(values).finish];
