import type { ConsultationProject,ScreenWallDoorChoice } from './consultationProject';
import type { PcaDoorModel,PcaPetDoor,ScreenDoorWall } from './pcaScreenDoorGeometry';
import { effectivePcaKickPlateIn,PCA_3068,planPcaDoorOnWall } from './pcaScreenDoorGeometry';
import type { RenaissanceWallRun } from './renaissanceCoverWallLayout';
import { wallBaseId,wallTreatment,wallUprights,wallOpenView,wallChairRail,type CornerFramePiece,type ScreenTreatment } from './enclosurePerimeter';
import { planDolceScreenProfile,showDolceStandardIntermediateRail } from './renaissanceDetailGeometry';
import type { MaterialItem } from './types';
type P=[number,number];
export const screenDoorWallId=(project:ConsultationProject,runs:readonly RenaissanceWallRun[]):ScreenDoorWall|undefined=>{
 const selected=project.coverDoorSide??'front';
 if(runs.some(r=>r.id===selected))return selected;
 const bays=runs.filter(r=>wallBaseId(r.id)===selected);
 if(bays.length)return bays[Math.min(bays.length-1,Math.floor(Math.max(0,Math.min(99.999,project.coverDoorPositionPercent??50))*bays.length/100))]?.id;
 // Legacy cardinal front migrates to the longest front-facing physical run.
 // Explicit removed edge IDs never relocate a saved entry silently.
 if(selected==='front'&&runs.every(r=>r.id.startsWith('edge-')))
  return [...runs].sort((a,b)=>(b.from[1]+b.to[1])-(a.from[1]+a.to[1]))[0]?.id;
 return undefined;
};
export const screenDoorConflictsWithPrivacy=(project:ConsultationProject,id:ScreenDoorWall)=>
 Number(project.coverPrivacyWallGaps?.[id]??project.coverPrivacyWallGaps?.[wallBaseId(id)]??0)>0;
/** Include dormant saved entries hidden while their wall is replaced by privacy. */
export function screenDoorPrivacyConflictWalls(project:ConsultationProject,runs:readonly RenaissanceWallRun[]=[]):ScreenDoorWall[]{
 const selected=project.coverWallDoors!==undefined
  ?Object.entries(project.coverWallDoors).filter(([,choice])=>choice?.enabled).map(([id])=>id as ScreenDoorWall)
  :project.coverDoorEnabled===false?[]:[project.coverDoorSide??screenDoorWallId(project,runs)??'front'];
 return [...new Set(selected.filter(id=>screenDoorConflictsWithPrivacy(project,id)))];
}
export interface ScreenDoorSelection {
 wall:ScreenDoorWall;positionInches:number;positionPercent:number;
 model:PcaDoorModel;finish:NonNullable<ConsultationProject['coverDoorFinish']>;
 hinge:'left'|'right';swing:'in'|'out';pet:PcaPetDoor;kickPlateIn:number;
}
const defaultDoorChoice=(project:ConsultationProject,run:RenaissanceWallRun):ScreenWallDoorChoice=>{
 const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
 const percent=project.coverDoorPositionPercent??50;
 return {enabled:project.coverDoorEnabled!==false,
  positionPercent:percent,positionInches:length*percent/100*12,
  model:project.coverDoorModel??'A-100',finish:project.coverDoorFinish??'match',
  hinge:project.coverDoorHinge??'left',swing:project.coverDoorSwing??'out',
  pet:project.coverDoorPet??'none',kickPlateIn:project.coverDoorKickPlateIn??8};
};
/** Return map values for an editor while migrating the old one-door model in memory. */
export function screenDoorChoicesForEditing(project:ConsultationProject,
 runs:readonly RenaissanceWallRun[]):Partial<Record<ScreenDoorWall,ScreenWallDoorChoice>>{
 if(project.coverWallDoors!==undefined)return {...project.coverWallDoors};
 const selected=screenDoorWallId(project,runs),choices:Partial<Record<ScreenDoorWall,ScreenWallDoorChoice>>={};
 for(const run of runs)choices[run.id]={...defaultDoorChoice(project,run),
  enabled:project.coverDoorEnabled!==false&&run.id===selected};
 return choices;
}
/** Saved independent door settings for a physical wall, including legacy projects. */
export function screenDoorSelectionForRun(project:ConsultationProject,
 run:RenaissanceWallRun,runs:readonly RenaissanceWallRun[]):ScreenDoorSelection|null{
 const saved=project.coverWallDoors!==undefined
  ?project.coverWallDoors[run.id]
  :run.id===screenDoorWallId(project,runs)?defaultDoorChoice(project,run):undefined;
 if(!saved?.enabled)return null;
 const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
 const legacyPercent=saved.positionPercent??project.coverDoorPositionPercent??50;
 const positionInches=Number.isFinite(saved.positionInches)
  ?Number(saved.positionInches):length*legacyPercent/100*12;
 const positionPercent=length>0?positionInches/(length*12)*100:legacyPercent;
 return {wall:run.id,positionInches,positionPercent,
  model:saved.model??project.coverDoorModel??'A-100',
  finish:saved.finish??project.coverDoorFinish??'match',
  hinge:saved.hinge??project.coverDoorHinge??'left',
  swing:saved.swing??project.coverDoorSwing??'out',
  pet:saved.pet??project.coverDoorPet??'none',
  kickPlateIn:saved.kickPlateIn??project.coverDoorKickPlateIn??8};
}
/** Stair entries take priority over a legacy manual default. Use exact station
 * and reject blocked centers rather than moving the door away from the stair. */
export function screenDoorPercentForRun(project:ConsultationProject,run:RenaissanceWallRun,runs:readonly RenaissanceWallRun[]):number|null{
 if(project.coverWallDoors===undefined){
  if(project.coverDoorEnabled===false||screenDoorConflictsWithPrivacy(project,run.id))return null;
  const stairs=runs.some(r=>(r.stairCentersFt?.length??0)>0);
  if(stairs){
   const d=run.stairCentersFt?.[0];if(d===undefined)return null;
   const len=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
   if(d<1.62||len-d<1.62)return null;
   return d/len*100;
  }
  return screenDoorWallId(project,runs)===run.id?project.coverDoorPositionPercent??50:null;
 }
 const selected=screenDoorSelectionForRun(project,run,runs);
 if(!selected||screenDoorConflictsWithPrivacy(project,run.id))return null;
 const stair=run.stairCentersFt?.[0];
 if(stair!==undefined){
  const len=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
  if(stair<1.62||len-stair<1.62)return null;
  return stair/len*100;
 }
 return selected.positionPercent;
}
export function screenWallClearanceOffset(run:RenaissanceWallRun,center:P,treatment:ScreenTreatment):P{
 const offset=run.id.startsWith('edge-')?0:treatment==='inside'?.28:treatment==='outside'?-.28:0;
 const dx=run.to[0]-run.from[0],dy=run.to[1]-run.from[1],l=Math.hypot(dx,dy)||1;
 const n:P=[-dy/l,dx/l],mid:P=[(run.from[0]+run.to[0])/2,(run.from[1]+run.to[1])/2];
 const sign=(center[0]-mid[0])*n[0]+(center[1]-mid[1])*n[1]>=0?1:-1;
 return [n[0]*sign*offset,n[1]*sign*offset];
}
export function screenRunPieces(run:RenaissanceWallRun,bottom:number,openView:boolean,count:number,doorPercent:number|null){
 const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
 const at=(d:number):P=>[run.from[0]+(run.to[0]-run.from[0])*d/Math.max(.01,length),run.from[1]+(run.to[1]-run.from[1])*d/Math.max(.01,length)];
 const top=(d:number)=>run.topFrom+(run.topTo-run.topFrom)*d/Math.max(.01,length);
 const proposed=doorPercent===null?null:planPcaDoorOnWall(length,doorPercent);
 const opening=proposed&&Math.min(top(proposed.startFt),top(proposed.endFt))-bottom>=PCA_3068.heightFt+.08?proposed:null;
 count=openView?0:Math.max(0,Math.min(24,Math.round(count)));
 const piece=(start:number,end:number,uprights:number)=>({from:at(start),to:at(end),topFrom:top(start),topTo:top(end),uprights});
 const remaining=opening?length-opening.widthFt:length;
 const before=opening&&remaining>.05?Math.round(count*opening.startFt/remaining):0;
 const pieces=opening?[piece(0,opening.startFt,before),piece(opening.endFt,length,count-before)].filter(p=>Math.hypot(p.to[0]-p.from[0],p.to[1]-p.from[1])>=.3):[piece(0,length,count)];
 const jambs=opening?[{point:at(opening.startFt),height:top(opening.startFt)-bottom},{point:at(opening.endFt),height:top(opening.endFt)-bottom}]:[];
 return {length,opening,pieces,jambs,doorBlocked:doorPercent!==null&&!opening};
}
/** Both outer clear-run faces receive their own 1 x 2 7/8 jamb. Door jambs are separate. */
export function screenEndReceivers(run:RenaissanceWallRun,bottom:number){
 const l=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
 const w=1/12;if(l<=2*w)return [];
 return [w/2,l-w/2].map((d,i)=>({id:i===0?'start':'end',point:[run.from[0]+(run.to[0]-run.from[0])*d/l,run.from[1]+(run.to[1]-run.from[1])*d/l] as P,height:Math.min(run.topFrom+(run.topTo-run.topFrom)*(d-w/2)/l,run.topFrom+(run.topTo-run.topFrom)*(d+w/2)/l)-bottom})).filter(x=>x.height>0);
}
/** Custom cut allowances from the same clear sloped wall profiles as Studio.
 * Proprietary channel, clips, wind and guard approvals remain separate. */
export function screenWallMaterials(project:ConsultationProject,runs:readonly RenaissanceWallRun[],corners:readonly CornerFramePiece[],bottom:number){
 const materials:MaterialItem[]=[],issues:string[]=[];
 const color=project.coverScreenColor&&project.coverScreenColor!=='match'?project.coverScreenColor:project.coverColor;
 const add=(name:string,quantity:number,unit:string,stockRecommendation:string,notes:string,itemColor:string=color)=>{if(quantity>0)materials.push({name,category:'Screen room - measured allowances',quantity,unit,stockRecommendation,color:itemColor,notes});};
 const cut=(name:string,length:number,id:string)=>add(name,1,'pieces',`${(length*12).toFixed(3)} in custom cut`,id+'; field-verify end cuts and receiver deductions.');
 for(const run of runs){
  const treatment=wallTreatment(project,run.id),openView=wallOpenView(project,run.id);
  const door=screenDoorSelectionForRun(project,run,runs);
  if(door&&screenDoorConflictsWithPrivacy(project,run.id))
   issues.push(run.id+': a screen entry cannot share the same wall as the privacy panel.');
  const layout=screenRunPieces(run,bottom,openView,wallUprights(project,run.id),screenDoorPercentForRun(project,run,runs));
  if(layout.doorBlocked)issues.push(run.id+': PCA door does not fit the clear wall width/height.');
  for(const jamb of screenEndReceivers(run,bottom))cut('1x2 7/8 screen side receiver',jamb.height,run.id+' '+jamb.id);
  let screenArea=0,kickArea=0,pickets=0;
  layout.pieces.forEach((p,i)=>{
   const id=run.id+'-'+(i+1),profile=planDolceScreenProfile({...p,bottomFt:bottom,topFromFt:p.topFrom,topToFt:p.topTo,openView,interiorUprights:p.uprights,screenBottomOffsetFt:treatment==='integrated-kick'?2:0});if(!profile)return;
   const l=profile.lengthFt;cut('1x2 7/8 screen base frame',l,id);cut('1x2 7/8 screen head frame',Math.hypot(l,p.topTo-p.topFrom),id);
   for(const m of profile.mullions.slice(1,-1))cut('2x2 7/8 screen intermediate upright',m.heightFt,id);
   if((wallChairRail(project,run.id)??showDolceStandardIntermediateRail(openView,treatment))&&!['integrated-kick','integrated-picket'].includes(treatment))cut('2x2 7/8 screen chair rail',l,id);
   if(treatment==='integrated-kick'){kickArea+=l*2;cut('2x2 7/8 kick-panel chair rail',l,id);}
   if(treatment==='integrated-picket'){pickets+=Math.max(2,Math.ceil(l/.43)-1);cut('2x2 7/8 integrated picket top rail',l,id);}
   screenArea+=profile.screenAreaFt2;
  });
  if(layout.opening){
   for(const [i,jamb] of layout.jambs.entries())cut('2x2 7/8 screen door jamb',jamb.height,run.id+' jamb '+(i+1));
   const upper=Math.min(...layout.jambs.map(j=>j.height))-PCA_3068.heightFt;
   if(upper>.14){cut('1x2 7/8 screen door head',layout.opening.widthFt,run.id);cut('1x2 7/8 screen head frame',Math.hypot(layout.opening.widthFt,layout.jambs[1].height-layout.jambs[0].height),run.id);screenArea+=layout.opening.widthFt*(layout.jambs.reduce((n,j)=>n+j.height,0)/2-PCA_3068.heightFt);}
   const pet=door?.pet??project.coverDoorPet??'none',kick=door?.kickPlateIn??project.coverDoorKickPlateIn??8;
   const finish=door?.finish??project.coverDoorFinish??'match',doorColor=finish==='match'?color:finish;
   add(`PCA 3068 ${door?.model??project.coverDoorModel??'A-100'} screen entry`,1,'ea','36 x 80 in; verify rough opening',
    run.id+'; finish '+finish+' ('+doorColor+'); hinge '+(door?.hinge??project.coverDoorHinge??'left')+'; '+(door?.swing??project.coverDoorSwing??'out')+' swing; selected pet insert '+pet+'; effective kick panel '+effectivePcaKickPlateIn(pet,kick)+' in; supplier hardware review.',doorColor);
  }
  add('Screen mesh (net modeled area)',Math.round(screenArea*100)/100,'sq ft','Confirm roll width, seams and waste',run.id);add('Aluminum kick panel (net modeled area)',Math.round(kickArea*100)/100,'sq ft','24 in band; confirm sheet cuts',run.id);add('Dolce integrated pickets',pickets,'ea','Verify profile and guard approval',run.id);
 }
 for(const c of corners.filter(c=>c.kind==='screen'))cut('2x2 7/8 corner framing',c.topY-c.bottomY,c.id+'; one of two pieces at unposted corner');
 const grouped=new Map<string,MaterialItem>();
 for(const m of materials){const key=[m.name,m.unit,m.stockRecommendation,m.color].join('|'),old=grouped.get(key);if(old){old.quantity+=m.quantity;old.notes=[old.notes,m.notes].filter(Boolean).join('; ');}else grouped.set(key,{...m});}
 return {materials:[...grouped.values()],issues};
}
