import type { DeckModel } from './deckModel';
import type { ConsultationProject } from './consultationProject';
import type { ScreenDoorWall } from './pcaScreenDoorGeometry';
import type { DeckRailCoverage } from './types';
import { postInsideDeck } from './coverDeckPlacement';
export type WallPoint=[number,number];
export type ScreenTreatment=NonNullable<ConsultationProject['coverScreenRailTreatment']>;
export type EnclosureSystem='open'|'screen'|'sunroom';
export interface WallSectionChoice{system?:'inherit'|EnclosureSystem;treatment?:ScreenTreatment;uprights?:number;chairRail?:boolean;openView?:boolean;frameColor?:NonNullable<ConsultationProject['coverScreenColor']>;kickColor?:NonNullable<ConsultationProject['coverScreenColor']>;fabric?:NonNullable<ConsultationProject['coverScreenFabric']>;/** Integrated kick-panel height; legacy walls default to 24 in. */kickHeightFt?:number;}
export interface PerimeterWall {id:ScreenDoorWall;from:WallPoint;to:WallPoint;topFrom:number;topTo:number;edgeIndex?:number;startVertex?:number;endVertex?:number;}
export interface CornerFramePiece{id:string;center:WallPoint;footprint:WallPoint[];angle:number;bottomY:number;topY:number;kind:'screen'|'sunroom';wallId?:ScreenDoorWall;widthFt?:number;depthFt?:number;sku?:string;}
export const SCREEN_CORNER_WIDTH_FT=2/12,SCREEN_CORNER_DEPTH_FT=2.875/12;
export const wallBaseId=(id:ScreenDoorWall)=>id.split(':bay-')[0] as ScreenDoorWall;
export const wallLabel=(id:ScreenDoorWall):string=>{
 const base=wallBaseId(id),label=base.startsWith('edge-')?'Deck edge '+(Number(base.slice(5))+1):base.charAt(0).toUpperCase()+base.slice(1)+' wall';
 return id===base?label:label+' · bay '+id.split(':bay-')[1];
};
/** Human-facing labels only; saved stable edge IDs remain unchanged. */
export function measuredWallLabels(model:DeckModel,runs:readonly PerimeterWall[]):Record<string,string>{
 const area=model.points.reduce((n,p,i)=>{const q=model.points[(i+1)%model.points.length];return n+p.x*q.y-q.x*p.y;},0),sign=area>=0?1:-1;
 const groups=new Map<string,PerimeterWall[]>();for(const r of runs){const edge=model.edgeSegments.find(e=>e.index===r.edgeIndex);if(!edge)continue;const dx=edge.end.x-edge.start.x,dz=edge.end.y-edge.start.y,nx=sign*dz,nz=-sign*dx;const label=Math.abs(nx)>Math.abs(nz)?nx>0?'Right':'Left':nz>0?'Front':'Rear';groups.set(label,[...(groups.get(label)??[]),r]);}
 const result:Record<string,string>={};for(const [label,rs] of groups){const ordered=[...rs].sort((a,b)=>label==='Left'||label==='Right'?(a.from[1]+a.to[1])-(b.from[1]+b.to[1]):(a.from[0]+a.to[0])-(b.from[0]+b.to[0]));ordered.forEach((r,i)=>result[r.id]=label+(ordered.length>1?' '+(i+1):'')+' wall');}return result;
}
const wallChoice=(project:ConsultationProject,id:ScreenDoorWall)=>({...project.coverWallSections?.[wallBaseId(id)],...project.coverWallSections?.[id]});
export function wallSystem(project:ConsultationProject,id:ScreenDoorWall):EnclosureSystem{
 id=wallBaseId(id);
 if(project.coverFamily==='none'||!project.coverScreenStyle||project.coverScreenStyle==='none'||project.coverScreenStyle==='lumino-sunroom'||project.coverPrivacyWallGaps?.[id])return 'open';
 const choice=project.coverWallSections?.[id]?.system;
 if(choice&&choice!=='inherit')return choice;
 return project.coverScreenStyle==='elite-add-a-room'?'sunroom':'screen';
}
export const wallTreatment=(project:ConsultationProject,id:ScreenDoorWall):ScreenTreatment=>wallChoice(project,id).treatment??project.coverScreenRailTreatment??'integrated-kick';
export const wallKickHeightFt=(project:ConsultationProject,id:ScreenDoorWall):number=>{
 if(wallTreatment(project,id)!=='integrated-kick')return 0;
 const saved=wallChoice(project,id).kickHeightFt;
 return saved===undefined?2:Number.isFinite(saved)?Math.max(.5,Math.min(4,saved)):2;
};
export const wallUprights=(project:ConsultationProject,id:ScreenDoorWall)=>Math.max(0,Math.min(24,Math.round(wallChoice(project,id).uprights??project.coverScreenUprights?.[wallBaseId(id)]??(id==='front'||id==='rear'?2:1))));
export const wallOpenView=(project:ConsultationProject,id:ScreenDoorWall)=>wallChoice(project,id).openView??(project.coverScreenStyle==='dolce-open-view'&&wallChoice(project,id).uprights===undefined);
export const wallChairRail=(project:ConsultationProject,id:ScreenDoorWall)=>wallChoice(project,id).chairRail;
export const wallScreenFrameColor=(project:ConsultationProject,id:ScreenDoorWall)=>wallChoice(project,id).frameColor??project.coverScreenColor??'match';
export const wallKickPanelColor=(project:ConsultationProject,id:ScreenDoorWall)=>wallChoice(project,id).kickColor??wallScreenFrameColor(project,id);
export const wallScreenFabric=(project:ConsultationProject,id:ScreenDoorWall):NonNullable<ConsultationProject['coverScreenFabric']>=>wallChoice(project,id).fabric??project.coverScreenFabric??'tuff';
export const wallHasIndependentGuard=(project:ConsultationProject,id:ScreenDoorWall)=>['inside','outside'].includes(wallTreatment(project,id));
export const isSolidEnclosureRoof=(project:ConsultationProject)=>['moderno','contempo','classico'].includes(String(project.coverFamily).toLowerCase());
export function wallIsActive(project:ConsultationProject,id:ScreenDoorWall){const system=wallSystem(project,id);return system==='screen'||system==='sunroom'&&isSolidEnclosureRoof(project);}
export function hasSunroomWalls(project:ConsultationProject){return project.coverFamily!=='none'&&project.coverScreenStyle!=='none'&&(project.coverScreenStyle==='elite-add-a-room'||Object.values(project.coverWallSections??{}).some(w=>w?.system==='sunroom'));}
export function hasScreenWalls(project:ConsultationProject){return project.coverFamily!=='none'&&project.coverScreenStyle!=='none'&&(['dolce-standard','dolce-open-view'].includes(project.coverScreenStyle??'')||Object.values(project.coverWallSections??{}).some(w=>w?.system==='screen'));}
const cross=(a:WallPoint,b:WallPoint)=>a[0]*b[1]-a[1]*b[0];
const distance=(a:WallPoint,b:WallPoint)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const unit=(a:WallPoint,b:WallPoint):WallPoint=>{const l=distance(a,b)||1;return [(b[0]-a[0])/l,(b[1]-a[1])/l];};
const move=(a:WallPoint,u:WallPoint,t:number):WallPoint=>[a[0]+u[0]*t,a[1]+u[1]*t];
const dot=(a:WallPoint,b:WallPoint)=>a[0]*b[0]+a[1]*b[1];
const minus=(a:WallPoint,b:WallPoint):WallPoint=>[a[0]-b[0],a[1]-b[1]];
export function isIrregularEnclosureDeck(model:DeckModel){return model.points.length!==4||model.edgeSegments.some(e=>e.orientation==='angled');}
/** Inset actual polygon edges; never replace a concave deck by its bounding box.
 * Infeasible narrow/acute runs are omitted with a blocking issue, not guessed. */
export function perimeterWallRuns(model:DeckModel,center:WallPoint,inset:number,attached:boolean,topAt:(p:WallPoint)=>number,withinRoof:(p:WallPoint)=>boolean){
 const points=model.points.map(p=>[p.x-center[0],p.y-center[1]] as WallPoint),n=points.length;
 const winding=points.reduce((s,p,i)=>s+cross(p,points[(i+1)%n]),0)>=0?1:-1;
 const dirs=points.map((p,i)=>unit(p,points[(i+1)%n])),normals=dirs.map(([x,y])=>[-y*winding,x*winding] as WallPoint);
 const valid=(p:WallPoint,clearance=0)=>postInsideDeck([p[0]+center[0],p[1]+center[1]],model.points,clearance);
 const vertices=points.map((p,i)=>{
  const prev=(i+n-1)%n,a=move(p,normals[prev],inset),b=move(p,normals[i],inset),den=cross(dirs[prev],dirs[i]);
  const q=Math.abs(den)<1e-8?b:move(a,dirs[prev],cross(minus(b,a),dirs[i])/den);
  if(distance(q,p)>inset*8||!valid(q))return null;
  // Preserve true parallel inset; actual column intersection is trimmed later.
  return q;
 });
 const issues:string[]=[],runs:PerimeterWall[]=[];
 for(const edge of model.edgeSegments){const i=edge.index,j=(i+1)%n;if(attached&&model.houseEdgeIndices.includes(i))continue;
  const a=vertices[i],b=vertices[j];if(!a||!b||distance(a,b)<.3||dot(minus(b,a),dirs[i])<=.3){issues.push(`${wallLabel('edge-'+i as ScreenDoorWall)}: inset wall is too narrow or acute; review setout.`);continue;}
  const samples=Array.from({length:Math.max(3,Math.ceil(distance(a,b)*2)+1)},(_,k)=>move(a,unit(a,b),distance(a,b)*k/Math.max(2,Math.ceil(distance(a,b)*2))));
  if(samples.some(p=>!valid(p)||!withinRoof(p))){issues.push(`${wallLabel('edge-'+i as ScreenDoorWall)}: wall lies outside usable deck/roof; retained open pending cover redesign.`);continue;}
  runs.push({id:`edge-${i}`,from:a,to:b,topFrom:topAt(a),topTo:topAt(b),edgeIndex:i,startVertex:i,endVertex:j});
 }
 return {runs,issues};
}
/** Two full-height 2 x 2-7/8 screen members at each shared unposted corner.
 * Orient the pair with the first adjoining wall; actual clear wall ends are
 * trimmed to the member envelope. A sunroom-only corner uses Elite review
 * envelope and must not be represented as an approved factory extrusion. */
export function planEnclosureCornerFrames(runs:readonly PerimeterWall[],project:ConsultationProject,columns:readonly WallPoint[],postHalf:number,bottomY:number,
 resolveSystem=(id:ScreenDoorWall):EnclosureSystem=>wallIsActive(project,id)?wallSystem(project,id):'open'){
 const points=new Map<string,{point:WallPoint;ends:{run:PerimeterWall;other:WallPoint;top:number}[]}>();
 for(const run of runs.filter(r=>resolveSystem(r.id)!=='open')){for(const [p,other,top] of [[run.from,run.to,run.topFrom],[run.to,run.from,run.topTo]] as [WallPoint,WallPoint,number][]){const key=p.map(v=>v.toFixed(5)).join(',');const entry=points.get(key)??{point:p,ends:[]};entry.ends.push({run,other,top});points.set(key,entry);}}
 const corners:CornerFramePiece[]=[],trim=new Map<string,number>();
 for(const [key,{point,ends}] of points){if(ends.length<2)continue;
  const existing=columns.some(p=>Math.abs(p[0]-point[0])<=postHalf+1e-5&&Math.abs(p[1]-point[1])<=postHalf+1e-5);
  if(existing)continue;
  const [a,b]=ends,u=unit(point,a.other),v=unit(point,b.other);if(Math.abs(cross(u,v))<1e-5)continue;
  const screen=ends.some(e=>resolveSystem(e.run.id)==='screen'),kind=screen?'screen':'sunroom';
  const rightAngle=Math.abs(dot(u,v))<.001;
  const thermal=project.eliteSunroom?.roomSystem!=='2-nonthermal';
  const factory=kind==='sunroom'&&rightAngle;
  const w=factory?(thermal?4.25:3)/12:SCREEN_CORNER_WIDTH_FT;
  const d=factory?(thermal?4.25:3)/12:SCREEN_CORNER_DEPTH_FT;
  const normal:WallPoint=[-u[1],u[0]],top=Math.min(...ends.map(e=>e.top));
  if(top-bottomY<1)continue;
  for(const k of factory?[0]:[-.5,.5]){
   const c=move(point,u,k*w);
   const footprint=[move(move(c,u,-w/2),normal,-d/2),move(move(c,u,w/2),normal,-d/2),move(move(c,u,w/2),normal,d/2),move(move(c,u,-w/2),normal,d/2)];
   corners.push({id:`EC-${corners.length+1}`,center:c,footprint,angle:Math.atan2(u[1],u[0]),bottomY,topY:top,kind,
    wallId:ends.find(e=>resolveSystem(e.run.id)===kind)?.run.id??a.run.id,
    widthFt:w,depthFt:d,sku:factory?(thermal?'60601-7/9':'60601-19/20/21'):undefined});
  }
  for(const e of ends){const dir=unit(point,e.other);const a=Math.abs(dot(dir,u)),b=Math.abs(dot(dir,normal));trim.set(e.run.id+'|'+key,Math.min(a>1e-8?(factory?w/2:w)/a:Infinity,b>1e-8?d/2/b:Infinity));}
 }
 return {corners,trim};
}
/** Exact ray exit from a seated axis-aligned cover column, not a proximity-only snap. */
export function cornerColumnTrim(point:WallPoint,toward:WallPoint,columns:readonly WallPoint[],half:number){
 const col=columns.find(c=>Math.abs(point[0]-c[0])<=half+1e-5&&Math.abs(point[1]-c[1])<=half+1e-5);if(!col)return undefined;
 const u=unit(point,toward),limits=u.map((d,i)=>Math.abs(d)<1e-8?Infinity:(col[i]+Math.sign(d)*half-point[i])/d);
 return Math.max(0,Math.min(...limits));
}
export function enclosureRailCoverage(model:DeckModel,project:ConsultationProject,runs:readonly PerimeterWall[]):DeckRailCoverage[]{
 let result=[...model.railCoverage];
 for(const run of runs){if(!wallIsActive(project,run.id)||wallSystem(project,run.id)==='screen'&&wallHasIndependentGuard(project,run.id)||run.edgeIndex===undefined)continue;
  const edge=model.edgeSegments.find(e=>e.index===run.edgeIndex);if(!edge)continue;
  // runs passed in WORLD coordinates. Remove only the covered portion;
  // permit the typical post setback at either end, not a distant roof.
  const a:WallPoint=[edge.start.x,edge.start.y],u=unit(a,[edge.end.x,edge.end.y]);
  if(Math.max(Math.abs(cross(u,minus(run.from,a))),Math.abs(cross(u,minus(run.to,a))))>.85)continue;
  const positions=[dot(minus(run.from,a),u),dot(minus(run.to,a),u)].sort((a,b)=>a-b);
  const start=Math.max(0,positions[0]<.7?0:positions[0]),end=Math.min(edge.length,positions[1]>edge.length-.7?edge.length:positions[1]);
  result=result.flatMap(r=>r.edgeIndex!==edge.index||r.end<=start||r.start>=end?[r]:[{...r,end:Math.min(r.end,start)},{...r,start:Math.max(r.start,end)}].filter(p=>p.end-p.start>.05));
 }
 return result;
}
