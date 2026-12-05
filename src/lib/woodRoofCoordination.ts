import type { WoodRoofPlan, WoodSolid, WoodValues, WoodPoint } from './woodRoofModel';
import type { MaterialItem } from './types';
import type { RenaissanceWallMeasure, ReceiverSurfaces } from './renaissanceCoverWallLayout';
import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {measureInsetWoodRoom,woodRoomSetbacks} from './woodPartialRoom';
import type {CornerFramePiece,WallPoint} from './enclosurePerimeter';
import type { ScreenDoorWall } from './pcaScreenDoorGeometry';
import { makeConsultationProject, type ConsultationProject } from './consultationProject';
import { screenRunPieces, screenWallMaterials, screenEntriesForRun } from './screenWallScope';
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
export interface WoodCoordination {corners:CornerFramePiece[];gableOpenings:WoodGableOpening[];editorRuns:RenaissanceWallMeasure[];runs:RenaissanceWallMeasure[];screenRuns:RenaissanceWallMeasure[];eliteRuns:RenaissanceWallMeasure[];project:ConsultationProject;fixtures:LightingFixture[];outlets:WoodOutlet[];parts:WoodSolid[];materials:MaterialItem[];issues:string[];notes:string[];}
export const GABLE_INFILL=['open','screen','fixed-glazing','siding','lap-siding','fiber-cement','cedar','tongue-groove','coil'] as const;
type Infill=typeof GABLE_INFILL[number];
export interface WoodGableOpening {id:string;end:Side;areaSqFt:number;infill:Infill|'follow-wall';canFollowWall:boolean;kind:'gable'|'upper';outline:WoodPoint[];}
const gableInfill=(v:unknown,fallback:Infill='open'):Infill=>GABLE_INFILL.includes(v as Infill)?v as Infill:fallback;
export const woodRoomRetainsDeckRailing=(values:WoodValues)=>values.woodRoomDeckRailing!=='hide';
export function woodScreenFabric(values:WoodValues):NonNullable<ConsultationProject['coverScreenFabric']>{
 return values.woodScreenFabric==='suntex-80'||values.woodScreenFabric==='suntex-90'?values.woodScreenFabric:'tuff';
}
export function readWoodCoordination(values:WoodValues){
 const raw=String(values.woodAccessoryPositions??'[]');let positions:WoodAccessoryPosition[]=[];
 try{const a=JSON.parse(raw);if(Array.isArray(a))positions=a.filter(p=>p&&typeof p.id==='string'&&p.id.length<=40&&Number.isFinite(p.x)&&Number.isFinite(p.z)).slice(0,72).map(p=>({id:p.id,x:p.x,z:p.z,postId:typeof p.postId==='string'?p.postId:undefined,face:['left','right','front','rear'].includes(p.face)?p.face:undefined}));}catch{/* no guessed malformed coordinates */}
 const requestedSides=str(values.woodEnclosureSides,'front,left,right,rear').split(',').filter(s=>['front','left','right','rear'].includes(s)) as Side[];
 const finish=str(values.woodEnclosureColor,'White');
 const defaultClosure=values.woodCeilingPlane!=='sloped'&&['tongue-groove','vinyl-beadboard'].includes(String(values.woodCeiling))?'siding':'open';
 const openingFinishes=jsonObject(values.woodGableOpeningFinishes);
 const setbacks=woodRoomSetbacks(values);
 return {...(setbacks?{setbacks}:{}),sides:[...new Set(requestedSides)],finish:finish in COLORS?finish as keyof typeof COLORS:'White' as const,
  doorBay:str(values.woodEnclosureDoorBay,'none'),doorPercent:num(values.woodEnclosureDoorPercent,50,0,100),maxScreenBayIn:num(values.woodScreenBayIn,48,12,96),
  eliteSystem:values.woodEliteSystem==='2-nonthermal'?'2-nonthermal' as const:'3-thermal' as const,
  kickFt:num(values.woodEnclosureKickFt,2,0,3),mainHeadFt:num(values.woodSunroomMainHeadFt,7,5,14),
  siding:['lap-fiber-cement','vinyl','board-and-batten'].includes(String(values.woodClosureSiding))?String(values.woodClosureSiding):'lap-fiber-cement',
  leftClosure:gableInfill(values.woodLeftUpperClosure,defaultClosure),rightClosure:gableInfill(values.woodRightUpperClosure,defaultClosure),
  frontInfill:gableInfill(values.woodFrontGableInfill,defaultClosure),rearInfill:gableInfill(values.woodRearGableInfill,defaultClosure),
  ...(Object.keys(openingFinishes).length?{openingFinishes}:{}),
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
export function measuredWoodWallRuns(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>,outerFrame=false){
 const c=m.config,d=readWoodLayers(values),issues:string[]=[],runs:RenaissanceWallMeasure[]=[],corners:CornerFramePiece[]=[];
 if(!m.faces.length)return {runs,corners,issues:['Unsupported attachment: enclosure measurements withheld until actual attachment geometry is supplied.']};
 const posts=m.parts.filter(p=>p.kind==='post').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));if(!posts.length)return {runs,corners,issues};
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
   const gableHeader=c.shape==='gable'&&!eave;
   const headerY=Math.min(...row.map(p=>p.seatY??p.hi[1]))-beamWrap;
   const head=(post:typeof a,pos:number)=>eave?actualHead(post):Math.min(top(pos),gableHeader?headerY:Infinity);
   const headA=head(a,start),headB=head(b,end);
   spans.push({start,end,headA,headB});}
  // Cross-slope wall head has to be continuous with the actual bearing
  // envelope. A flat ceiling, when chosen, limits every wall at its underside.
  const valid=spans.filter(s=>s.end-s.start>.3&&[s.headA,s.headB].every(h=>Number.isFinite(h)&&h>c.baseY+.5));
  if(valid.length!==spans.length)issues.push(`${side}: a clear opening is too small or has an invalid roof head; omitted.`);
  valid.forEach((s,i)=>{
   const point=(v:number):[number,number]=>along===0?[v,axis]:[axis,v];
   const houseEnd=c.mount!=='freestanding'&&along===2&&i===0;
   const receiverSurfaces:ReceiverSurfaces={bottomAttach:c.base==='deck'?'wood':c.base==='concrete'?'concrete':'unverified',topAttach:'wood',leftAttach:houseEnd&&values.attachment==='brick'?'concrete':'wood',rightAttach:'wood'};
   runs.push({id:`${side}:bay-${i+1}` as ScreenDoorWall,from:point(s.start),to:point(s.end),widthFt:s.end-s.start,bottomY:c.baseY,topFrom:s.headA,topTo:s.headB,receiverSurfaces});
  });
 }
 const setbacks=!outerFrame&&c.enclosure!=='none'&&woodRoomSetbacks(values);
 if(setbacks){
  const outerRuns=[...runs],settings=readWoodCoordination(values),columns:WallPoint[]=cx.map((x,i)=>[x,cz[i]]);
  const postHalf=(posts[0].hi[0]-posts[0].lo[0])/2+wrap;
  const beams=m.parts.filter(p=>['beam','ridge','transfer-beam','ledger','existing-bearing'].includes(p.kind)).map(bounds);
  const roomHead=(x:number,z:number)=>{
   let top=Math.min(ceilingAt(x,z),planeAt(x,z));
   for(const beam of beams)if(x>=beam.lo[0]-EPS&&x<=beam.hi[0]+EPS&&z>=beam.lo[2]-EPS&&z<=beam.hi[2]+EPS)top=Math.min(top,beam.lo[1]-beamWrap);
   for(const r of outerRuns){
    const dx=(r.to[0]-r.from[0])/r.widthFt,dz=(r.to[1]-r.from[1])/r.widthFt;
    const s=(x-r.from[0])*dx+(z-r.from[1])*dz;
    if(Math.abs((x-r.from[0])*dz-(z-r.from[1])*dx)<.001&&s>=-postHalf-EPS&&s<=r.widthFt+postHalf+EPS)
     top=Math.min(top,r.topFrom+(r.topTo-r.topFrom)*clamp(s/r.widthFt,0,1));
   }
   return top;
  };
  const savedSystem=jsonObject(values.woodEliteSettings).roomSystem;
  const measured=measureInsetWoodRoom(values,m,setbacks,columns,postHalf,settings.sides,
   savedSystem==='2-nonthermal'||savedSystem==='3-thermal'?savedSystem:settings.eliteSystem,roomHead);
  runs.splice(0,runs.length,...measured.runs);corners.push(...measured.corners);issues.push(...measured.issues);
 }
 if(c.enclosure!=='none'&&c.base==='deck'&&values.deckShape){
  const deck=values.woodDeckTier==='lower'?buildLowerTierDeckModel(values):buildDeckModel(values);
  const edgeOffset=Math.max(...posts.map(p=>Math.max(p.hi[0]-p.lo[0],p.hi[2]-p.lo[2])))/2+.02;
  for(const stair of deck?.stairPlacements??[]){
   if(!stair.start||!stair.end)continue;
   const sx=(stair.start.x+stair.end.x)/2,sz=(stair.start.y+stair.end.y)/2;
   const ex=stair.end.x-stair.start.x,ez=stair.end.y-stair.start.y,edgeLen=Math.hypot(ex,ez);
   for(const r of runs){
    const dx=(r.to[0]-r.from[0])/r.widthFt,dz=(r.to[1]-r.from[1])/r.widthFt;
    if(Math.abs(dx*ez-dz*ex)>.001*edgeLen)continue;
    const x=sx-r.from[0],z=sz-r.from[1];
    if(Math.abs(dx*z-dz*x)>edgeOffset)continue;
    const station=x*dx+z*dz;
    if(station<0||station>r.widthFt){if(station>=-edgeOffset&&station<=r.widthFt+edgeOffset)issues.push(r.id+': stair center intersects a post. Review the entry before ordering.');continue;}
    r.stairCentersFt=[...(r.stairCentersFt??[]),station];
    if(station<1.62||r.widthFt-station<1.62)issues.push(r.id+': stair-centered entry does not clear the wood post.');
    break;
   }
  }
 }
 return {runs,corners,issues};
}

function prism(a:WoodPoint[],b:WoodPoint[]){const n=a.length;return {vertices:[...a,...b],faces:[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i),...a.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])]};}
type XY=[number,number];
function clipPolygon(poly:XY[],evalLine:(p:XY)=>number){const result:XY[]=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=evalLine(a),db=evalLine(b);if(da>=-EPS)result.push(a);if((da>EPS&&db< -EPS)||(da< -EPS&&db>EPS)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}return result.filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>EPS);}
function addUpperPanel(values:ReturnType<typeof readWoodCoordination>,trim:ReturnType<typeof readWoodLayers>,parts:WoodSolid[],openings:WoodGableOpening[],
 id:string,end:Side,defaultFinish:WoodGableOpening['infill'],pane:XY[],toWorld:(point:XY,offset:number)=>WoodPoint){
 const clean=pane.filter((p,i)=>Math.hypot(p[0]-pane[(i+1)%pane.length][0],p[1]-pane[(i+1)%pane.length][1])>EPS);
 const area=Math.abs(clean.reduce((total,[x,y],i)=>{const q=clean[(i+1)%clean.length];return total+x*q[1]-y*q[0];},0))/2;
 if(clean.length<3||area<EPS)return;
 const saved=values.openingFinishes?.[id];
 const infill=GABLE_INFILL.includes(saved as Infill)?saved as Infill:defaultFinish;
 const kind=id.includes(':bay-')?'upper':'gable';
 openings.push({id,end,infill,areaSqFt:area,canFollowWall:defaultFinish==='follow-wall',kind,outline:clean.map(p=>toWorld(p,0))});
 if(infill==='open'||infill==='follow-wall')return infill;
 const colors={screen:'#566465','fixed-glazing':'#aac8cf',siding:trim.trimColor,'lap-siding':trim.trimColor,'fiber-cement':trim.trimColor,cedar:'#aa7852','tongue-groove':trim.ceilingColor,coil:trim.wrapColor};
 const stations=clean.map(p=>p[0]);
 const label=kind==='gable'?end+' '+id.split(':')[1]:id;
 parts.push({id:'WI-'+id.toUpperCase().replace(/:/g,'-'),kind:'gable-infill',description:`${label} ${infill==='siding'?values.siding:infill} ${kind==='gable'?'gable infill':'upper closure'}`,section:infill,
  ...prism(clean.map(p=>toWorld(p,-.005)),clean.map(p=>toWorld(p,.005))),areaSqFt:area,lengthFt:Math.max(...stations)-Math.min(...stations),color:colors[infill]});
 return infill;
}
/** Applied gable-end feature framing on the face of a supported-ridge roof.
 * The structural center column/beam stays in place for all styles. Members
 * are trimmed to measured bays; the feature framing is not a truss design. */
export function planWoodGableDetails(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>){const c=m.config,d=readWoodCoordination(values),parts:WoodSolid[]=[],issues:string[]=[],openings:WoodGableOpening[]=[];
 if(c.shape!=='gable'||!m.faces.length)return {parts,issues,openings};
 const posts=m.parts.filter(p=>p.kind==='post'||p.kind==='king-post').map(p=>({...bounds(p),id:p.id,seatY:p.postSeatY}));const centerX=c.x+c.width/2,face=ft(d.timberFaceIn),depth=ft(d.timberDepthIn);
  const roofHead=(x:number)=>{const f=m.faces.find(f=>x>=Math.min(f.corners[0][0],f.corners[3][0])-EPS&&x<=Math.max(f.corners[0][0],f.corners[3][0])+EPS);if(!f)return NaN;const [a,,,b]=f.corners;const rd=ft(({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 })[c.rafterSize]);return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])-rd*Math.hypot(1,c.pitch/12);};
 const wrap=readWoodLayers(values);
 const addPanel=(name:'front'|'rear',side:string,endFinish:Infill,pane:XY[],z:number)=>{
  const prefix=name+':'+side+':';
  const id=prefix+(openings.filter(opening=>opening.id.startsWith(prefix)).length+1);
  addUpperPanel(d,wrap,parts,openings,id,name,endFinish,pane,([x,y],offset)=>[x,y,z+offset]);
 };
 if(c.mount!=='freestanding'){
  const receivers=m.parts.filter(p=>p.kind==='existing-bearing').map(bounds).sort((a,b)=>a.lo[0]-b.lo[0]);
  if(receivers.length===3){const [left,ridge,right]=receivers,sill=Math.max(left.hi[1],right.hi[1]),z=Math.max(...receivers.map(p=>p.hi[2]))+.005;
   for(const [side,start,end] of [['left',left.hi[0],ridge.lo[0]],['right',ridge.hi[0],right.lo[0]]] as const){
    const pane=clipPolygon([[start,sill],[end,sill],[end,roofHead(end)],[start,roofHead(start)]],p=>p[1]-sill);
    addPanel('rear',side,d.rearInfill,pane,z);
   }
   if(openings.some(opening=>opening.end==='rear'&&opening.infill!=='open'))issues.push('Rear gable closure follows the three surveyed receiving faces. Verify the existing wall finish, opening clearance, flashing and attachment before fabricating panels.');
  }
 }
 const zc=posts.map(p=>middle(p.lo[2],p.hi[2]));const minZ=Math.min(...zc),maxZ=Math.max(...zc);
 for(const [name,z] of (c.mount==='freestanding'?[['rear',minZ],['front',maxZ]] as const:[['front',maxZ]] as const)){const row=posts.filter(p=>near(middle(p.lo[2],p.hi[2]),z)).sort((a,b)=>a.lo[0]-b.lo[0]);if(row.length!==3){issues.push(`${name} gable: expected three actual supported-ridge columns; decoration withheld.`);continue;}
  const infill=name==='front'?d.frontInfill:d.rearInfill;
  const [l,k,r]=row;if(!near(middle(k.lo[0],k.hi[0]),centerX)){issues.push(`${name} gable: ridge column is not centered; decoration withheld.`);continue;}
  const zlo=z-depth/2,zhi=z+depth/2;
  if(zlo<Math.min(...row.map(p=>p.lo[2]))-EPS||zhi>Math.max(...row.map(p=>p.hi[2]))+EPS){issues.push(`${name} gable: feature timber depth exceeds the end column depth.`);continue;}
  const transfer=name==='front'?m.parts.find(p=>p.kind==='transfer-beam'):undefined;
  const y0=transfer?bounds(transfer).hi[1]:Math.max(l.seatY??l.hi[1],r.seatY??r.hi[1]); // feature timbers above the flat-ceiling/low-beam datum
  const postWrap=c.postWrap==='none'?0:ft(c.postWrap==='coil'?Math.min(wrap.wrapThicknessIn,.032):wrap.wrapThicknessIn);
  // The visible existing center support is the king member. Add only the
  // requested distinct pieces; never overlay a duplicate king post.
  const add=(description:string,poly:XY[],axis:XY)=>{
   const clean=poly.filter((p,i)=>!i||Math.hypot(p[0]-poly[i-1][0],p[1]-poly[i-1][1])>EPS);if(clean.length<3)return;
   const area=Math.abs(clean.reduce((n,p,i)=>{const q=clean[(i+1)%clean.length];return n+p[0]*q[1]-p[1]*q[0];},0))/2;if(area<EPS)return;
   const projection=clean.map(p=>p[0]*axis[0]+p[1]*axis[1]),lengthFt=Math.max(...projection)-Math.min(...projection);
   const id='WG-'+name.toUpperCase()+'-'+(parts.length+1),faceAt=(z:number)=>clean.map(([x,y]):WoodPoint=>[x,y,z]);
   parts.push({id,kind:'gable-detail',description,...prism(faceAt(zlo),faceAt(zhi)),lengthFt,section:d.timberFaceIn+' x '+d.timberDepthIn+' in actual',color:d.timberColor});
   const upright=description.includes('upright'),finish=upright?c.postWrap:c.beamWrap;
   if(finish==='none')return;
   const thickness=ft(finish==='coil'?Math.min(wrap.wrapThicknessIn,.032):wrap.wrapThicknessIn),kind=upright?'post-wrap':'beam-wrap';
   for(const [side,z,outer] of [['outer',zhi,zhi+thickness],['inner',zlo,zlo-thickness]] as const){
    parts.push({id:id+'-WRAP-'+side.toUpperCase(),kind,description:finish.toUpperCase()+' '+description+' face wrap',...prism(faceAt(z),faceAt(outer)),lengthFt,areaSqFt:area,section:finish,color:wrap.wrapColor});
   }
   // The exposed lower edge of the crossbeam closes between its two face wraps.
   if(description.endsWith('crossbeam')){const base=clean.filter(p=>Math.abs(p[1]-y0)<EPS).map(p=>p[0]);
    if(base.length>=2){const x0=Math.min(...base),x1=Math.max(...base),underside=(y:number):WoodPoint[]=>[[x0,y,zlo-thickness],[x1,y,zlo-thickness],[x1,y,zhi+thickness],[x0,y,zhi+thickness]];
     parts.push({id:id+'-WRAP-SOFFIT',kind,description:finish.toUpperCase()+' '+description+' underside wrap',...prism(underside(y0),underside(y0-thickness)),lengthFt:x1-x0,areaSqFt:(x1-x0)*(depth+2*thickness),section:finish,color:wrap.wrapColor});}
   }
  };
  for(const [side,start,end] of [['left',l.hi[0]+postWrap,k.lo[0]-postWrap],['right',k.hi[0]+postWrap,r.lo[0]-postWrap]] as const){if(end-start<face*2){issues.push(`${name} ${side}: insufficient measured gable bay for feature timbers.`);continue;}
   const sill=transfer?y0:y0+face;
   const crossbeam:XY[]=[[start,y0],[end,y0],[end,sill],[start,sill]];
   if(!transfer)add(name+' '+side+' gable crossbeam',clipPolygon(crossbeam,p=>roofHead(p[0])-p[1]),[1,0]);
   let panes:XY[][]=[clipPolygon([[start,sill],[end,sill],[end,roofHead(end)],[start,roofHead(start)]],p=>p[1]-sill)];
   const divide=(distance:(p:XY)=>number)=>{panes=panes.flatMap(poly=>[clipPolygon(poly,p=>distance(p)-face/2),clipPolygon(poly,p=>-distance(p)-face/2)]);};
   const member=(label:string,distance:(p:XY)=>number,axis:XY)=>{
    const polygon=clipPolygon(clipPolygon(panes[0],p=>face/2-distance(p)),p=>face/2+distance(p));
    add(name+' '+side+' '+label,polygon,axis);divide(distance);
   };
   if(c.gableEnd==='queen-king-post')member('decorative queen upright',p=>p[0]-(start+end)/2,[0,1]);
   if(c.gableEnd==='braced-kingpost'||c.gableEnd==='tied-kingpost'){
    const outer=side==='left'?start:end,inner=side==='left'?end:start,tied=c.gableEnd==='tied-kingpost';
    const x=outer+(inner-outer)*(tied ? .5 : .68);
    const origin:XY=[inner,sill+(tied?0:Math.max(0,roofHead(inner)-sill)*.42)];
    const dx=x-inner,dy=roofHead(x)-origin[1],length=Math.hypot(dx,dy);
    if(dy>EPS){const axis:XY=[dx/length,dy/length];member(tied?'tied king-post brace':'raised king-post brace',p=>(p[1]-origin[1])*axis[0]-(p[0]-inner)*axis[1],axis);}
    else issues.push(name+' '+side+': increase pitch or reduce the timber face to fit the selected brace.');
   }
   panes.sort((a,b)=>Math.min(...a.map(p=>p[0]))-Math.min(...b.map(p=>p[0])));
   for(const pane of panes)addPanel(name,side,infill,pane,z);
  }
 }
 issues.push('Verify the gable crossbeam, decorative joinery and fastening against the project detail. The selected ridge support provides the structural bearing.');return {parts,issues,openings};}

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

export function planWoodCoordination(values:WoodValues,m:Pick<WoodRoofPlan,'config'|'parts'|'faces'>,schedule:boolean,gable=planWoodGableDetails(values,m)):WoodCoordination{
 const c=m.config,d=readWoodCoordination(values),issues:string[]=[],notes:string[]=[],materials:MaterialItem[]=[];const electrical=fixturesForWood(values,{...m,parts:[...m.parts,...gable.parts]});issues.push(...gable.issues,...electrical.issues);
 const wallResult=measuredWoodWallRuns(values,m);
 if(c.shape==='lean-to'&&c.ceiling!=='none'&&m.faces.length){
  const face=m.faces[0],trim=readWoodLayers(values),[a,,,b]=face.corners;
  const rd=ft(({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 })[c.rafterSize]);
  const roofY=(z:number)=>a[1]+(b[1]-a[1])*(z-a[2])/(b[2]-a[2])-rd*Math.hypot(1,c.pitch/12);
  const flat=trim.ceilingPlane==='flat';
  const levelHead=woodCeilingSurface(c,m.faces,m.parts,{...trim,ceilingPlane:'flat',ceilingDropIn:0})!.bottomAt(c.x,c.z);
  const beamFaces=m.parts.filter(part=>part.kind==='beam').map(bounds);
  const exteriorRuns=d.setbacks?measuredWoodWallRuns(values,m,true).runs:wallResult.runs;
  for(const r of exteriorRuns){
   const side=r.id.split(':')[0] as Side;
   const alongSide=side==='left'||side==='right';
   if(!flat&&!alongSide)continue;
   const axis=alongSide?1:0,u0=r.from[axis],u1=r.to[axis],origin=r.from[1-axis];
   const eaveHead=Math.min(...beamFaces.filter(beam=>origin>=beam.lo[2]-EPS&&origin<=beam.hi[2]+EPS).map(beam=>beam.lo[1]))-
    (c.beamWrap==='none'?0:ft(c.beamWrap==='coil'?Math.min(trim.wrapThicknessIn,.032):trim.wrapThicknessIn));
   const h0=!flat?r.topFrom:alongSide?roofY(u0):Math.min(eaveHead,roofY(origin));
   const h1=!flat?r.topTo:alongSide?roofY(u1):Math.min(eaveHead,roofY(origin));
   const sill0=flat?r.topFrom:levelHead,sill1=flat?r.topTo:levelHead;
   const pane=clipPolygon([[u0,sill0],[u1,sill1],[u1,h1],[u0,h0]],([u,y])=>y-sill0-(sill1-sill0)*(u-u0)/(u1-u0));
   const fallback={left:d.leftClosure,right:d.rightClosure,front:d.frontInfill,rear:d.rearInfill}[side];
   const finish=addUpperPanel(d,trim,gable.parts,gable.openings,r.id,side,flat?fallback:'follow-wall',pane,([u,y],offset)=>alongSide?[origin+offset,y,u]:[u,y,origin+offset]);
   if(!flat&&finish&&finish!=='follow-wall'){
    r.topFrom=Math.min(r.topFrom,levelHead);
    r.topTo=Math.min(r.topTo,levelHead);
   }
  }
 }
 let runs=c.enclosure==='none'?[]:wallResult.runs.filter(r=>d.sides.includes(r.id.split(':')[0] as Side));const project=makeConsultationProject('wood-roof-review');project.values=values;project.coverScreenStyle=c.enclosure==='screen'?'dolce-standard':'elite-add-a-room';project.coverScreenFabric=woodScreenFabric(values);project.coverScreenColor=d.finish;project.coverScreenRailTreatment='screens-only';project.coverDoorEnabled=d.doorBay!=='none';project.coverDoorSide=d.doorBay as ScreenDoorWall;project.coverDoorPositionPercent=d.doorPercent;project.coverWallSections={};
 if(typeof values.woodScreenEntries==='string'){
  try{const saved=JSON.parse(values.woodScreenEntries);if(saved&&typeof saved==='object'&&!Array.isArray(saved))project.coverWallDoors=saved;}
  catch{issues.push('The saved wood screen entries could not be read. Reconfigure the measured entries.');}
 }
 if(project.coverWallDoors===undefined&&c.enclosure==='screen'&&runs.some(r=>r.stairCentersFt?.length)){
  project.coverWallDoors={};
  for(const r of runs){
   const stations=r.stairCentersFt??[];
   if(stations.length||r.id===d.doorBay)project.coverWallDoors[r.id]={enabled:true,positionInches:(stations[0]??r.widthFt*d.doorPercent/100)*12,
    additionalEntries:stations.slice(1).map(station=>({enabled:true,positionInches:station*12}))};
  }
 }
 const row=(name:string,category:string,quantity:number,unit:string,stockRecommendation:string,detail:string,color?:string)=>{if(quantity>EPS)materials.push({name,category:'Wood roof / '+category,quantity,unit,stockRecommendation,notes:detail,color});};
 if(c.enclosure!=='none'){
  issues.push(...wallResult.issues);
  if(!runs.length)issues.push('No selected measurable enclosure bays; no screen/window quantities generated.');
  if(project.coverWallDoors===undefined&&d.doorBay!=='none'&&!runs.some(r=>r.id===d.doorBay))issues.push('Selected entry bay is no longer present; select a current measured bay.');
  const perBay=jsonObject(values.woodScreenWallOptions);
  for(const r of runs){
   const option = perBay[r.id] as { uprights?: number; chairRail?: boolean; treatment?: string; kickHeightFt?:number } | undefined;
   const treatment = option?.treatment === 'integrated-kick' || option?.treatment === 'integrated-picket' ? option.treatment : 'screens-only';
   const defaultUprights = Math.max(0, Math.ceil(r.widthFt / ft(d.maxScreenBayIn)) - 1);
   project.coverWallSections[r.id] = {
    treatment,
    uprights: typeof option?.uprights === 'number' && Number.isFinite(option.uprights)
      ? Math.max(0, Math.min(24, Math.round(option.uprights))) : defaultUprights,
    chairRail: option?.chairRail === true,
    kickHeightFt:typeof option?.kickHeightFt==='number'&&Number.isFinite(option.kickHeightFt)
      ?Math.max(.5,Math.min(4,option.kickHeightFt)):undefined,
   };
  }
  if(project.coverWallDoors===undefined&&c.enclosure==='screen'&&d.doorBay!=='none'){const r=runs.find(r=>r.id===d.doorBay);if(r){const start=r.widthFt*d.doorPercent/100-1.5,end=start+3;if(start<.175-EPS||end>r.widthFt-.175+EPS){issues.push(`${r.id}: requested exact PCA entry station is too close to a post/receiver; entry withheld rather than relocated.`);project.coverDoorEnabled=false;}}}

  if(c.base==='deck')issues.push(woodRoomRetainsDeckRailing(values)
   ?'Verify existing deck guard clearances and the receiver backing at each entry.'
   :'Independent railing removed from the proposed room perimeter. Verify the guard requirement and a suitable guard assembly before installation.');
  if(c.base==='ground')issues.push('Confirm the base substrate for each ground-level enclosure before ordering receiver fasteners.');
  for(const r of runs.filter(r=>r.stairCentersFt?.length)){
   const entryCount=screenEntriesForRun(project,r,runs).length;
   if(c.enclosure==='screen'&&entryCount<(r.stairCentersFt?.length??0))issues.push(r.id+': provide a screen entry for each measured stair.');
   if(c.enclosure==='sunroom'&&(r.stairCentersFt?.length??0)>1)issues.push(r.id+': confirm separate Elite entry openings for the measured stairs.');
  }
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
   const next={...section,id:'wood-'+r.id,height:Math.max(left,right),width:r.widthFt,mainSection:'horizontal-sliders' as const,kickHeight:Math.min(d.kickFt,Math.max(0,head-1)),leftTransomHeight:left-head,rightTransomHeight:right-head,transomType:Math.max(left,right)-head>.02?'picture-window' as const:'none' as const,doorType:door?'single' as const:'none' as const,doorWidthIn:36 as const,doorPlacement:'custom' as const,doorOffsetInches:r.widthFt*d.doorPercent/100*12-18,...r.receiverSurfaces};
   if(door&&(low<ELITE_PRIME_DOOR_HEIGHT_FT+.05||next.doorOffsetInches<2||next.doorOffsetInches+36>r.widthFt*12-2)){issues.push(`${r.id}: requested Elite entry does not fit the measured width/head. Opening not inserted.`);next.doorType='none';}
   // Preserve explicit edits without stretching a manufactured window. If the
   // opening geometry has changed the shared editor offers a measured reset.
   const raw=savedWalls[r.id],custom=typeof raw==='string'?parseSunroomSections(raw,0):[];
   const candidate=custom.length?custom.map(s=>({...s,...r.receiverSurfaces})): [next];
   settings.walls[r.id]=JSON.stringify(candidate);
   const blocked=eliteWallBlockingIssues(r,candidate);if(blocked.length){issues.push(...blocked);blockedIds.add(r.id);}
  }
  project.eliteSunroom=settings;runs=runs.filter(r=>!!settings.walls[r.id]&&!blockedIds.has(r.id));
  if(runs.length){const elite=eliteSunroomTakeoff(project,runs);materials.push(...elite.estimate.materials.map(p=>({...p,category:'Wood roof / Elite / '+p.category})));issues.push(...elite.dimensionWarnings,...(elite.estimate.validationIssues??[]));notes.push(...elite.estimate.orderNotes);}
 }
 if(runs.length&&(c.enclosure==='screen'||wallResult.corners.length)){
  const result=screenWallMaterials(project,c.enclosure==='screen'?runs:[],wallResult.corners,c.baseY);
  materials.push(...result.materials.map(p=>({...p,category:'Wood roof / '+(c.enclosure==='screen'?'screen':'Elite')+' / '+p.category})));issues.push(...result.issues);
 }
 const gableTimbers=gable.parts.filter(p=>p.kind==='gable-detail');
 for(const panel of gable.parts.filter(p=>p.kind==='gable-infill'))row(panel.description,'gable infill',panel.areaSqFt??0,'sq ft','Net face area between timbers',panel.id+'; confirm panel stock, frame deductions and fastening.',panel.color);
 for(const p of gable.parts.filter(p=>p.kind==='beam-wrap'||p.kind==='post-wrap'))row(p.description,'gable finish wraps',p.areaSqFt??0,'sq ft','Net face area',p.id+'; confirm trim stock and seam detail.',p.color);
 for(const p of gableTimbers)row(p.description,'gable feature cuts',1,'piece',`${p.section}; ${(p.lengthFt*12).toFixed(3)} in long point`,p.id+'; reviewed joinery required.',p.color);
 if(gableTimbers.length&&schedule&&d.scheduleRef&&d.finishFastenerSku&&d.fastenersPerTimber)row(d.finishFastenerSku,'supplied gable finish fastener allowance',gableTimbers.length*d.fastenersPerTimber,'ea',`${d.fastenersPerTimber} per measured feature member`,d.scheduleRef+'; verify actual connection schedule.');
 else if(gableTimbers.length)issues.push('No current reviewed decorative timber fastening schedule; quantity withheld.');
 for(const type of ['fan','can-light'] as const){const fs=electrical.fixtures.filter(f=>f.category===type),sku=type==='fan'?d.electrical.fanSku:d.electrical.canSku,box=type==='fan'?d.electrical.fanBox:d.electrical.canBox;row(sku||(type==='fan'?'Patio fan design allowance':'Recessed light design allowance'),'electrical review',fs.length,'ea',type==='fan'?`${d.fanDiameterIn} in diameter / ${d.fanDropIn} in drop`:`${d.canDiameterIn} in cutout / ${d.canDepthIn} in cavity`,fs.map(f=>f.id).join(', ')+'; verify selected products and electrical support.');if(box)row(box,'electrical review',fs.length,'ea','One selected mounting box per placed fixture','Verify suitability and independently supported mounting.');}
 row(d.electrical.outletSku||'Weather-protected receptacle assembly allowance','electrical review',electrical.outlets.length,'ea','Measured post stations',electrical.outlets.map(o=>o.id+' @ '+o.postId).join(', ')+'; specify exact device, cover, box and circuit.');
 for(const sku of [d.electrical.outletBox,d.electrical.outletCover])if(sku)row(sku,'electrical review',electrical.outlets.length,'ea','One selected component per placed receptacle','Confirm weather exposure and product fit.');
 if(d.electrical.mountFastener&&d.electrical.mountFasteners)row(d.electrical.mountFastener,'electrical review',(electrical.fixtures.length+electrical.outlets.length)*d.electrical.mountFasteners,'ea',`${d.electrical.mountFasteners} selected fasteners per placed station`,'Candidate quantity only. Confirm fixture-specific fastening and substrate.');
 return {corners:wallResult.corners,gableOpenings:gable.openings,editorRuns,runs,screenRuns:c.enclosure==='screen'?runs:[],eliteRuns:c.enclosure==='sunroom'?runs:[],project,fixtures:electrical.fixtures,outlets:electrical.outlets,parts:gable.parts,materials,issues:[...new Set(issues)],notes};
}
export function woodRunEntry(run:RenaissanceWallMeasure,coord:WoodCoordination){
 if(coord.screenRuns.some(r=>r.id===run.id)){const pct=screenEntriesForRun(coord.project,run,coord.screenRuns);const layout=screenRunPieces(run,run.bottomY,false,0,pct);return layout.opening?{start:layout.opening.startFt,end:layout.opening.endFt,height:80/12}:null;}
 if(coord.eliteRuns.some(r=>r.id===run.id)){const s=eliteWallSections(coord.project,run)[0],door=s&&sunroomDoorRect(s);return door?{start:door.start,end:door.end,height:ELITE_PRIME_DOOR_HEIGHT_FT}:null;}
 return null;
}
export const woodEnclosureFinish=(values:WoodValues)=>COLORS[readWoodCoordination(values).finish];
