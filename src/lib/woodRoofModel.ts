import {roofHangerIssue} from './supplierHardware';
import {planWoodBraces,planWoodDrainage,readWoodBracing,readWoodDrainage} from './woodRoofServices';
import type {EstimateResult, MaterialItem} from './types';
import type {WoodSheathingFastener} from './woodSheathingFasteners';
import {planWoodRoofEdges,type WoodRoofEdgePlan} from './woodRoofEdges';
import {planWoodFramingStock,readWoodStock} from './woodRoofStock';
import {addWoodRoofLayers,readWoodLayers} from './woodRoofLayers';
import {planWoodCoordination,planWoodGableDetails,readWoodCoordination,type WoodCoordination} from './woodRoofCoordination';
import {UNION_PROFILES,UNION_SIGNATURE_200,woodRoofProductIssues,type UnionColor,type UnionProfile} from './woodRoofCatalog';
export type WoodValues=Record<string,string|number|boolean>;
export type WoodPoint=[number,number,number]; // x, vertical y, plan z, feet
export type WoodPartKind='post'|'beam'|'ridge'|'rafter'|'roof-panel'|'ceiling'|'fascia'|'soffit'|'post-wrap'|'beam-wrap'|'gutter'|'sheathing'|'roof-blocking'|'underlayment'|'roof-cover'|'purlin'|'polycarbonate'|'footing'|'ledger'|'gable-detail'|'existing-bearing'|'brace'|'ceiling-backing'|'rake-backing'|'downspout'|'downspout-strap'|'gable-infill'|'gutter-cap'|'transfer-beam'|'king-post';
export interface WoodSolid {id:string;kind:WoodPartKind;description:string;vertices:WoodPoint[];faces:number[][];lengthFt:number;section:string;areaSqFt?:number;color:string;postSeatY?:number;gutterSetout?:{eave:string;startFt:number;lengthFt:number;outletFt?:number};}
export interface WoodContact{ id:string;kind:'post-base'|'beam-post'|'rafter-bearing'|'existing-bearing'|'transfer-bearing';partIds:string[];at:WoodPoint; }
export interface WoodRoofFace {id:string;corners:[WoodPoint,WoodPoint,WoodPoint,WoodPoint];slopeLengthFt:number;lengthFt:number;areaSqFt:number;}
export interface WoodRoofPlan {config:ReturnType<typeof readWoodRoof>;parts:WoodSolid[];contacts:WoodContact[];faces:WoodRoofFace[];issues:string[];notes:string[];materials:MaterialItem[];areaSqFt:number;footprint:[number,number][];coordination:WoodCoordination;sheathingFasteners:WoodSheathingFastener[];proposedSheathingFasteners:WoodSheathingFastener[];edgePlan:WoodRoofEdgePlan;drainage:ReturnType<typeof planWoodDrainage>['routes'];}
const numeric=(v:unknown,d:number,lo:number,hi:number)=>Number.isFinite(Number(v))?Math.min(hi,Math.max(lo,Number(v))):d;
const choice=<T extends string>(v:unknown,a:readonly T[],d:T):T=>a.includes(v as T)?v as T:d;
const bool=(v:unknown)=>v===true||v==='true';
export function readWoodAttachment(v:WoodValues){
 const measured=(key:string)=>{const raw=v[key];return raw===undefined||String(raw).trim()===''?null:Number.isFinite(Number(raw))?Number(raw):null;};
 return {reference:String(v.woodAttachmentSurveyRef??'').trim(),seatDepthIn:measured('woodReceiverSeatDepthIn'),seatWidthIn:measured('woodReceiverSeatWidthIn'),receiverDepthIn:measured('woodReceiverDepthIn'),leanSeatY:measured('woodReceiverLeanSeatY'),leftSeatY:measured('woodReceiverLeftSeatY'),ridgeSeatY:measured('woodReceiverRidgeSeatY'),rightSeatY:measured('woodReceiverRightSeatY'),hardwareSku:String(v.woodReceiverHardwareSku??'').trim(),fastenerSku:String(v.woodReceiverFastenerSku??'').trim(),fastenersEach:Math.floor(numeric(v.woodReceiverFasteners,0,0,100)),rooflineOffsetFt:measured('woodRooflineOffsetFt')};
}
export function readWoodTransfer(v:WoodValues){
 const section=choice(v.woodTransferSection,['2x10','2x12','LVL'] as const,'2x12');
 return {requested:bool(v.woodClearFrontGable),section,plies:Math.round(numeric(v.woodTransferPlies,2,1,4)),
  faceIn:section==='LVL'?numeric(v.woodTransferPlyWidthIn,0,0,12):1.5,depthIn:section==='LVL'?numeric(v.woodTransferDepthIn,0,0,30):section==='2x12'?11.25:9.25,
  product:String(v.woodTransferProduct??'').trim(),reference:String(v.woodTransferRef??'').trim(),spanFt:numeric(v.woodTransferSpanFt,0,0,60)};
}
export function readWoodRoof(v:WoodValues){
 const shape=choice(v.woodRoofShape,['lean-to','gable'] as const,'lean-to');
 const legacyEave=numeric(v.woodEaveFt,1,0,3),legacyRake=numeric(v.woodRakeFt,1,0,3);
 const left=numeric(v.woodLeftOverhangFt,shape==='gable'?legacyEave:legacyRake,0,3),right=numeric(v.woodRightOverhangFt,shape==='gable'?legacyEave:legacyRake,0,3);
 const front=numeric(v.woodFrontOverhangFt,shape==='gable'?legacyRake:legacyEave,0,3);
 const rear=numeric(v.woodRearOverhangFt,shape==='gable'?legacyRake:legacyEave,0,3);
 const rakeStart=shape==='gable'?rear:left,rakeEnd=shape==='gable'?front:right;
 const eaveStart=shape==='gable'?left:rear,eaveEnd=shape==='gable'?right:front;
 return {enabled:bool(v.woodRoofEnabled),shape,left,right,front,rear,rakeStart,rakeEnd,eaveStart,eaveEnd,mount:choice(v.woodRoofMount,['freestanding','wall','fascia','roofline'] as const,'freestanding'),
 width:numeric(v.woodWidthFt,16,4,48),depth:numeric(v.woodDepthFt,12,4,40),clearHeight:numeric(v.woodClearHeightFt,8,6,16),pitch:numeric(v.woodPitch,3,.25,12),
 eave:Math.max(eaveStart,eaveEnd),rake:Math.max(rakeStart,rakeEnd),postSize:choice(v.woodPostSize,['6x6','8x8'] as const,'6x6'),
 rafterSize:choice(v.woodRafterSize,['2x6','2x8','2x10','2x12'] as const,'2x8'),beamSize:choice(v.woodBeamSize,['2x8','2x10','2x12'] as const,'2x10'),
 postBearing:choice(v.woodPostBearing,['top','notched'] as const,'top'),beamPlies:numeric(v.woodBeamPlies,2,2,3)===3?3:2,spacingIn:choice(String(v.woodRafterSpacing??'16'),['12','16','24'] as const,'16'),
 bays:Math.round(numeric(v.woodPostBays,2,1,8)),cover:choice(v.woodRoofCover,['metal','shingles','membrane','polycarbonate'] as const,'metal'),
 metalProfile:choice(v.woodMetalProfile,Object.keys(UNION_PROFILES) as UnionProfile[],'MasterRib-29'),metalColor:choice(v.woodMetalColor,Object.keys(UNION_SIGNATURE_200) as UnionColor[],'Charcoal Gray'),
 ceiling:choice(v.woodCeiling,['none','tongue-groove','vinyl-beadboard'] as const,'none'),postWrap:choice(v.woodPostWrap,['none','coil','cedar','pvc'] as const,'none'),beamWrap:choice(v.woodBeamWrap,['none','coil','cedar','pvc'] as const,'none'),
 fascia:bool(v.woodFascia),soffit:bool(v.woodSoffit),gutter:bool(v.woodGutter),gableEnd:choice(v.woodGableEnd,['none','king-post','braced-kingpost','tied-kingpost','queen-king-post'] as const,'none'),
 enclosure:choice(v.woodEnclosure,['none','screen','sunroom'] as const,'none'),fans:Math.round(numeric(v.woodFans,0,0,12)),lights:Math.round(numeric(v.woodLights,0,0,40)),outlets:Math.round(numeric(v.woodOutlets,0,0,20)),
 base:choice(v.woodBase,['ground','deck','concrete'] as const,'ground'),x:numeric(v.woodOriginX,0,-200,200),z:numeric(v.woodOriginZ,0,-200,200),baseY:numeric(v.woodBaseY,0,-30,30),
 ledgerSize:choice(v.woodLedgerSize,['2x8','2x10','2x12'] as const,'2x10'),ledgerRef:String(v.woodLedgerBackingRef??'').trim(),
 species:String(v.woodSpecies??'').trim(),grade:String(v.woodGrade??'').trim(),approvedRef:String(v.woodApprovedRef??'').trim(),scheduleKey:String(v.woodScheduleKey??''),
 rafterSpan:numeric(v.woodApprovedRafterSpan,0,0,60),beamSpan:numeric(v.woodApprovedBeamSpan,0,0,60),ridgeSpan:numeric(v.woodApprovedRidgeSpan,0,0,60),
 postBaseSku:String(v.woodPostBaseSku??'').trim(),postBaseFastener:String(v.woodPostBaseFastener??'').trim(),postBaseFasteners:Math.floor(numeric(v.woodPostBaseFasteners,0,0,100)),beamPostSku:String(v.woodBeamPostSku??'').trim(),beamPostFastener:String(v.woodBeamPostFastener??'').trim(),beamPostFasteners:Math.floor(numeric(v.woodBeamPostFasteners,0,0,100)),rafterSku:String(v.woodRafterSku??'').trim(),rafterFastener:String(v.woodRafterFastener??'').trim(),rafterFasteners:Math.floor(numeric(v.woodRafterFasteners,0,0,100)),
 };
}
export function woodScheduleKey(v:WoodValues){const c=readWoodRoof(v);return JSON.stringify([readWoodTransfer(v),c.shape,c.mount,c.width,c.depth,c.clearHeight,c.pitch,c.eave,c.rake,...(c.eaveStart!==c.eaveEnd||c.rakeStart!==c.rakeEnd?[c.eaveStart,c.eaveEnd,c.rakeStart,c.rakeEnd]:[]),c.postSize,c.rafterSize,c.beamSize,c.beamPlies,c.postBearing,c.spacingIn,c.bays,c.cover,c.metalProfile,c.ceiling,c.postWrap,c.beamWrap,c.gableEnd,c.enclosure,c.base,c.x,c.z,c.baseY,c.species,c.grade,c.ledgerSize,c.ledgerRef,String(v.woodSurfaceSignature??''),c.fans,c.lights,c.outlets,c.fascia,c.soffit,c.gutter,c.approvedRef,c.rafterSpan,c.beamSpan,c.ridgeSpan,c.postBaseSku,c.postBaseFastener,c.postBaseFasteners,c.beamPostSku,c.beamPostFastener,c.beamPostFasteners,c.rafterSku,c.rafterFastener,c.rafterFasteners,String(v.woodDesignLoads??''),String(v.woodJurisdiction??''),readWoodLayers(v),readWoodStock(v),readWoodCoordination(v),String(v.woodEliteSettings??''),String(v.woodScreenWallOptions??''),String(v.woodScreenEntries??''),readWoodAttachment(v),readWoodDrainage(v),readWoodBracing(v)]);}
// Store only the member choices and their reviewed reference. Every other project
// input must reproduce the captured schedule key before the selection can be reused.
const memberFields=['woodRafterSize','woodBeamSize','woodBeamPlies','woodPostSize','woodApprovedRef','woodApprovedRafterSpan','woodApprovedBeamSpan','woodApprovedRidgeSpan'] as const;
type MemberRecord={key:string;values:WoodValues};
function memberRecords(v:WoodValues):MemberRecord[]{try{const list:unknown=JSON.parse(String(v.woodMemberSchedules??'[]'));return Array.isArray(list)?list.filter(r=>r&&typeof r.key==='string'&&r.values&&typeof r.values==='object').map(r=>({key:r.key,values:Object.fromEntries(memberFields.filter(k=>['string','number'].includes(typeof r.values[k])).map(k=>[k,r.values[k]]))})):[];}catch{return [];}}
export function recordWoodMemberSchedule(v:WoodValues):WoodValues{
 const c=readWoodRoof(v);if(!(c.approvedRef&&c.species&&c.grade&&String(v.woodDesignLoads??'').trim()&&String(v.woodJurisdiction??'').trim()))return v;
 const key=woodScheduleKey(v),values=Object.fromEntries(memberFields.filter(k=>v[k]!==undefined).map(k=>[k,v[k]]));
 return {...v,woodScheduleKey:key,woodMemberSchedules:JSON.stringify([...memberRecords(v).filter(r=>r.key!==key),{key,values}])};
}
export function resolveWoodMemberSchedule(v:WoodValues){
 if(!bool(v.woodAutomaticMembers))return {values:v,matched:false};
 const candidates=memberRecords(v).flatMap(r=>{
  const proposed={...v};for(const k of memberFields)delete proposed[k];Object.assign(proposed,r.values);
  if(r.key!==woodScheduleKey(proposed))return [];
  const c=readWoodRoof(proposed),postWidth=(c.postSize==='8x8'?7.5:5.5)/12,half=Math.max(postWidth,c.beamPlies*1.5/12)/2;
  const along=c.shape==='gable'?c.depth:c.width,bay=(along-2*half)/c.bays,rafter=c.shape==='gable'?c.width/2-half:c.depth-half-(c.mount==='freestanding'?half:1.5/24);
  if(c.beamSpan<bay||c.rafterSpan<rafter||(c.shape==='gable'&&c.ridgeSpan<bay))return [];
  return [{values:{...proposed,woodScheduleKey:r.key},rank:dressed(c.rafterSize)/Number(c.spacingIn)*(c.shape==='gable'?c.width:c.depth)+dressed(c.beamSize)*c.beamPlies*(c.shape==='gable'?3:2)}];
 }).sort((a,b)=>a.rank-b.rank);
 return {values:candidates[0]?.values??v,matched:!!candidates.length};
}
const FACES=[[0,1,2,3],[7,6,5,4],[4,5,1,0],[5,6,2,1],[6,7,3,2],[7,4,0,3]];
const box=(a:WoodPoint,b:WoodPoint):WoodPoint[]=>[[a[0],a[1],a[2]],[b[0],a[1],a[2]],[b[0],a[1],b[2]],[a[0],a[1],b[2]],[a[0],b[1],a[2]],[b[0],b[1],a[2]],[b[0],b[1],b[2]],[a[0],b[1],b[2]]];
const dist=(a:WoodPoint,b:WoodPoint)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const dressed=(s:string)=>({ '2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25 }[s]??0)/12;
export function woodAttachmentTargets(c:ReturnType<typeof readWoodRoof>){
 const p=c.pitch/12,bd=dressed(c.beamSize),bw=c.beamPlies*1.5/12,half=Math.max(c.postSize==='8x8'?7.5/12:5.5/12,bw)/2;
 const underside=(u:number)=>c.clearHeight+bd-p*bw/2+(c.shape==='gable'?p*Math.min(u-half,c.width-half-u):p*(c.depth-half-u));
 const seat=(u:number)=>c.baseY+Math.max(underside(u-bw/2),underside(u+bw/2),underside(u))-bd;
 const seats=c.shape==='gable'?[half,c.width/2,c.width-half].map(seat):[c.baseY+underside(0)];
 const roofTop=(u:number)=>c.baseY+underside(u)+dressed(c.rafterSize)*Math.hypot(1,p);
 return {seats,roofTop};
}
const stations=(a:number,b:number,max:number)=>{const n=Math.max(1,Math.ceil((b-a)/max));return Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);};
/** Canonical measured solid/connection set. All numbers are feet. Beam/post
 * envelope and rafter bearing seats are explicit; no guessed span tables. */
export function planWoodRoof(values:WoodValues):WoodRoofPlan{
 const selected=resolveWoodMemberSchedule(values);values=selected.values;
 const c=readWoodRoof(values),parts:WoodSolid[]=[],contacts:WoodContact[]=[],faces:WoodRoofFace[]=[],materials:MaterialItem[]=[],issues=woodRoofProductIssues(c.cover,c.pitch,c.metalProfile,c.metalColor),notes:string[]=[];
 if(bool(values.woodAutomaticMembers)&&!selected.matched)issues.push('Automatic member sizing has no matching reviewed section set for this configuration. In Engineering, record the job-specific size and span schedule.');
 const W=c.width,D=c.depth,H=c.clearHeight,p=c.pitch/12,cos=1/Math.hypot(1,p),ps=(c.postSize==='8x8'?7.5:5.5)/12,rd=dressed(c.rafterSize),bd=dressed(c.beamSize),bw=c.beamPlies*1.5/12,tw=1.5/12;
 // Never show a freestanding substitute under a requested unsupported
 // attachment. The requested outline remains available for scope review.
 const attached=c.mount!=='freestanding',needsSurvey=c.mount==='fascia'||c.mount==='roofline'||(c.mount==='wall'&&c.shape==='gable'),survey=readWoodAttachment(values);
 const half=Math.max(ps,bw)/2;
 // S&S side-notch option: move the actual eave beam to the outside face
 // of the post, retaining a cheek on the inward face. Never alter a measured
 // surveyed receiver or ridge-bearing geometry without a new detail.
 const requestedNotch=c.postBearing==='notched',canNotch=requestedNotch&&!needsSurvey&&ps-bw>=1.5/12-1e-8;
 if(requestedNotch&&!canNotch)issues.push('Requested notched post requires a compatible side bearing width and a reviewed attachment detail. Top-bearing preview retained; revise notch configuration before ordering.');
 if(canNotch)issues.push('Side-notched eave posts are measured proposal cuts; remaining cheek, bearing, bolts, uplift and lateral capacity require project-specific review. Ridge posts retain full top bearing.');
 const roofBottom=(u:number)=>H+bd-p*bw/2+(c.shape==='gable'?p*Math.min(u-half,W-half-u):p*(D-half-u));
 const beamTopAt=(u:number)=>Math.max(roofBottom(u-bw/2),roofBottom(u+bw/2),roofBottom(u));
 const expectedSeats=woodAttachmentTargets(c).seats;
 const surveySeats=c.shape==='gable'?[survey.leftSeatY,survey.ridgeSeatY,survey.rightSeatY]:[survey.leanSeatY];
 // Surveyed receiving members are existing interfaces, not new lumber or an
 // assumed structural house. Input elevations are in the same datum as baseY.
 const validSurvey=!!survey.reference&&survey.seatDepthIn!==null&&survey.seatDepthIn>=1.5&&survey.seatDepthIn<=12&&survey.receiverDepthIn!==null&&survey.receiverDepthIn>=1.5&&survey.receiverDepthIn<=24&&surveySeats.every((y,i)=>y!==null&&Math.abs(y-expectedSeats[i])<=1/192)&&(c.shape!=='lean-to'||survey.seatDepthIn/12*p<rd/cos-1/192)&&(c.shape!=='gable'||(c.rakeStart===0&&survey.seatDepthIn/12<=(D-2*half)/c.bays+half-ps/2&&survey.seatWidthIn!==null&&survey.seatWidthIn>=c.beamPlies*1.5&&survey.seatWidthIn<=24));
 if(needsSurvey&&!validSurvey){
  issues.push('Requested attachment geometry and load path are unresolved. No substitute freestanding framing or order quantities generated. Supply surveyed bearing dimensions/reference and matching absolute receiving elevations. '+expectedSeats.map(y=>y.toFixed(4)+' ft').join(' / ')+(c.shape==='gable'?'; set rake to 0 for rear wall attachment.':'')+'.');
  const coordination=planWoodCoordination(values,{config:c,parts,faces},false);
  return {config:c,parts,contacts,faces,materials,issues:[...new Set([...issues,...coordination.issues])],notes,areaSqFt:0,coordination,sheathingFasteners:[],proposedSheathingFasteners:[],edgePlan:{edges:[],materials:[],issues:[],notes:[]},drainage:[],footprint:[[c.x,c.z],[c.x+W,c.z],[c.x+W,c.z+D],[c.x,c.z+D]]};
 }
 const detail=readWoodTransfer(values),currentSchedule=!!(c.approvedRef&&c.species&&c.grade&&String(values.woodDesignLoads??'').trim()&&String(values.woodJurisdiction??'').trim()&&c.scheduleKey===woodScheduleKey(values));
 const spansCoverRidge=c.rafterSpan>=W/2-half&&Math.min(c.beamSpan,c.ridgeSpan)>=(D-2*half)/c.bays;
 const clearFront=c.shape==='gable'&&detail.requested&&currentSchedule&&spansCoverRidge&&!!detail.reference&&!!detail.product&&detail.spanFt>=W-ps&&detail.depthIn>0&&detail.faceIn>0&&detail.plies*detail.faceIn<=ps*12&&c.postBearing==='top';
 if(c.shape==='gable'&&detail.requested&&!clearFront)issues.push('Front ridge column retained. In Clear front gable, enter the reviewed transfer section, product, connection detail and allowable centerline span. Use top bearing, fit the ply pack on the end posts and record the current reviewed roof schedule.');
 const local=(x:number,y:number,z:number):WoodPoint=>[x+c.x,y+c.baseY,z+c.z];
 const add=(kind:WoodPartKind,description:string,vertices:WoodPoint[],lengthFt:number,section:string,color='#b99566',faceList=FACES,areaSqFt?:number)=>{const part:WoodSolid={id:'W-'+kind.toUpperCase()+'-'+String(parts.filter(p=>p.kind===kind).length+1).padStart(3,'0'),kind,description,vertices:vertices.map(v=>local(...v)),faces:faceList,lengthFt,section,color,areaSqFt};parts.push(part);return part;};
 const addBox=(kind:WoodPartKind,description:string,a:WoodPoint,b:WoodPoint,l:number,section:string,color?:string)=>add(kind,description,box(a,b),l,section,color);
 const link=(kind:WoodContact['kind'],partIds:string[],at:WoodPoint)=>contacts.push({id:'WC-'+String(contacts.length+1).padStart(4,'0'),kind,partIds,at:local(...at)});
 // Elevation convention: beam crown meets the higher edge of the sloped
 // rafter bearing seat; all seats cut upward into the member, never below it.
 const supportRows:{u:number;lo:number;hi:number;top:number;id:string}[]=[];
 const direction=c.shape==='gable'?'x':'z';
 const along=direction==='x'?D:W;
 const vec=(u:number,y:number,t:number):WoodPoint=>direction==='x'?[u,y,t]:[t,y,u];
 const wall=c.shape==='lean-to'&&attached;
 const supportU=c.shape==='gable'?[half,W/2,W-half]:[half,D-half];
 // A reviewed transfer carries the short king and both longitudinal eave beams. End posts bear directly beneath it.
 const front=D-half,transferTop=beamTopAt(half)-bd,transferWidth=detail.plies*detail.faceIn/12;
 const transferIds:string[]=[];
 if(clearFront)for(let i=0;i<detail.plies;i++){
  const z=front-transferWidth/2+i*detail.faceIn/12;
  transferIds.push(addBox('transfer-beam','Front gable transfer beam ply · '+detail.product,[0,transferTop-detail.depthIn/12,z],[W,transferTop,z+detail.faceIn/12],W,detail.section==='LVL'?detail.product+' LVL '+detail.faceIn+' x '+detail.depthIn+' in':detail.section).id);
 }
 for(let ri=0;ri<supportU.length;ri++){
  const u=supportU[ri],ridge=c.shape==='gable'&&ri===1,kind=ridge?'ridge':'beam';
  if(wall&&ri===0){const lo=0,hi=needsSurvey?survey.seatDepthIn!/12:tw,top=roofBottom(lo),depth=needsSurvey?survey.receiverDepthIn!/12:dressed(c.ledgerSize);const ledger=addBox(needsSurvey?'existing-bearing':'ledger',needsSurvey?`Surveyed ${c.mount} high-side receiver`:'Wall-mounted top-bearing ledger (review)',vec(lo,top-depth,0),vec(hi,top,along),along,needsSurvey?`${survey.seatDepthIn} x ${survey.receiverDepthIn} in measured receiver`:c.ledgerSize,needsSurvey?'#8a9093':undefined);supportRows.push({u:hi/2,lo,hi,top,id:ledger.id});continue;}
  const notched=canNotch&&!ridge,notchLow=ri===0;
  const low=notched?(notchLow?u-ps/2:u+ps/2-bw):u-bw/2,high=low+bw,top=Math.max(roofBottom(low),roofBottom(high),roofBottom(u));
  const tStations=Array.from({length:c.bays+1},(_,i)=>half+(along-2*half)*i/c.bays);
  // Single continuous built-up beam envelope; split plies counted explicitly.
  const beamIds:string[]=[];
  for(let j=0;j<c.beamPlies;j++){
   const lo=low+j*tw,hi=lo+tw;
   const a=vec(lo,top-bd,0),b=vec(hi,top,along);
   beamIds.push(addBox(kind,ridge?'Structural ridge beam ply':'Eave support beam ply',a.map((x,i)=>Math.min(x,b[i])) as WoodPoint,a.map((x,i)=>Math.max(x,b[i])) as WoodPoint,along,c.beamSize).id);
  }
  supportRows.push({u,lo:low,hi:high,top,id:beamIds[0]});
  if(attached&&c.shape==='gable'){
   const depth=survey.receiverDepthIn!/12,seat=survey.seatDepthIn!/12,width=survey.seatWidthIn!/12;
   if(seat>tStations[1]-ps/2){issues.push('Surveyed rear seat overlaps next support post; revise bearing depth.');}
   const receiver=addBox('existing-bearing',`Surveyed ${c.mount} ${ridge?'ridge':'eave'} rear beam bearing`,vec(u-width/2,top-bd-depth,0),vec(u+width/2,top-bd,seat),seat,`${survey.seatWidthIn} x ${survey.receiverDepthIn} in measured seat`,'#8a9093');
   link('existing-bearing',[receiver.id,...beamIds],vec(u,top-bd,seat/2));
  }
  for(const t of (attached&&c.shape==='gable'?tStations.slice(1):tStations)){
   const transferSeat=clearFront&&Math.abs(t-front)<1e-7;
   if(transferSeat&&ridge){
    const king=addBox('king-post','Short ridge support on reviewed front transfer',vec(u-ps/2,transferTop,t-transferWidth/2),vec(u+ps/2,top-bd,t+transferWidth/2),top-bd-transferTop,ps*12+' x '+detail.plies*detail.faceIn+' in cut');
    link('transfer-bearing',[king.id,...transferIds],vec(u,transferTop,t));link('transfer-bearing',[king.id,...beamIds],vec(u,top-bd,t));continue;
   }
   const postTop=transferSeat?transferTop-detail.depthIn/12:top-bd;
   const a=vec(u-ps/2,0,t-ps/2),b=vec(u+ps/2,postTop,t+ps/2);let post:WoodSolid;
   if(notched){const outerLo=u-ps/2,outerHi=u+ps/2,seat=top-bd,cheekLo=notchLow?high:outerLo,cheekHi=notchLow?outerHi:low,cheekTop=Math.min(top,roofBottom(cheekLo),roofBottom(cheekHi));
    // The cheek is one connected solid, not a decorative attached block.
    const outline:[number,number][]=notchLow?[[outerLo,0],[outerHi,0],[outerHi,cheekTop],[high,cheekTop],[high,seat],[outerLo,seat]]:[[outerLo,0],[outerHi,0],[outerHi,seat],[low,seat],[low,cheekTop],[outerLo,cheekTop]];
    const n=outline.length,verts=[...outline.map(q=>vec(q[0],q[1],t-ps/2)),...outline.map(q=>vec(q[0],q[1],t+ps/2))],polyFaces=[Array.from({length:n},(_,i)=>n-i-1),Array.from({length:n},(_,i)=>n+i),...outline.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])];
    post=add('post','Side-notched eave support post',verts,cheekTop,c.postSize,'#b99566',polyFaces);post.postSeatY=c.baseY+seat;
   }else post=addBox('post',ridge?'Ridge support post':'Eave support post',a.map((x,i)=>Math.min(x,b[i])) as WoodPoint,a.map((x,i)=>Math.max(x,b[i])) as WoodPoint,postTop,c.postSize);
   link('post-base',[post.id],vec(u,0,t));
   if(transferSeat){link('transfer-bearing',[post.id,...transferIds],vec(u,postTop,t));link('transfer-bearing',[...transferIds,...beamIds],vec(u,transferTop,t));}
   else link('beam-post',[post.id,...beamIds],vec((low+high)/2,top-bd,t));
  }
 }
 const roofRanges=c.shape==='gable'?[[-c.eaveStart,W/2],[W/2,W+c.eaveEnd]]:[[wall?0:-c.eaveStart,D+c.eaveEnd]];
 const rafters=stations(tw/2,along-tw/2,Number(c.spacingIn)/12);
 // Individual solid rafters with plumb ends and exact flat bearing seats.
 for(const t of rafters)for(const [u0,u1] of roofRanges){
  const plane=(u:number)=>roofBottom(u)+rd/cos;
  const bearings=supportRows.filter(r=>r.hi>u0+1e-8&&r.lo<u1-1e-8);
  const steps=[u0,u1,...bearings.flatMap(r=>[Math.max(u0,r.lo),Math.min(u1,r.hi)])].sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>1e-8);
  const lower:[number,number][]=[];
  for(let i=0;i<steps.length-1;i++){const a=steps[i],b=steps[i+1],mid=(a+b)/2,r=bearings.find(s=>mid>s.lo-1e-8&&mid<s.hi+1e-8);const h=(x:number)=>r?Math.max(roofBottom(x),r.top):roofBottom(x);lower.push([a,h(a)],[b,h(b)]);}
  const outline:[[number,number],...[number,number][]]=[[u0,plane(u0)],[u1,plane(u1)],...lower.reverse()];
  const clean=outline.filter((q,i)=>i===0||Math.hypot(q[0]-outline[i-1][0],q[1]-outline[i-1][1])>1e-8);
  const verts=[...clean.map(q=>vec(q[0],q[1],t-tw/2)),...clean.map(q=>vec(q[0],q[1],t+tw/2))],n=clean.length;
  const faceList=[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i),...clean.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])];
  const slope=(plane(u1)-plane(u0))/(u1-u0),axisLength=Math.hypot(1,slope),projections=clean.map(([u,y])=>(u+slope*y)/axisLength);
  const rafter=add('rafter','Plumb-cut rafter with measured bearing seats',verts,Math.max(...projections)-Math.min(...projections),c.rafterSize,'#bd986a',faceList);
  for(const r of bearings){const u=(Math.max(u0,r.lo)+Math.min(u1,r.hi))/2;link('rafter-bearing',[rafter.id,r.id],vec(u,r.top,t));if(r.top-Math.min(roofBottom(Math.max(u0,r.lo)),roofBottom(Math.min(u1,r.hi)))>rd/cos*.25)issues.push('Bearing seat exceeds 1/4 of modeled rafter depth; revise approved notch detail.');}
 }
 // Sloped rectangular roof faces, distinct from horizontal projected area.
 // Panel cut pieces share the face station geometry. Profile side-lap and
 // flashing are supplier schedule items, not guessed stock allowances.
 for(const [u0,u1] of roofRanges){
  const top=(u:number)=>roofBottom(u)+rd/cos;
  const corners=[vec(u0,top(u0),-c.rakeStart),vec(u0,top(u0),along+c.rakeEnd),vec(u1,top(u1),along+c.rakeEnd),vec(u1,top(u1),-c.rakeStart)] as WoodRoofFace['corners'];
  const length=along+c.rakeStart+c.rakeEnd,slopeLen=dist(corners[0],corners[3]),face={id:'WR-'+(faces.length+1),corners:corners.map(v=>local(...v)) as WoodRoofFace['corners'],lengthFt:length,slopeLengthFt:slopeLen,areaSqFt:length*slopeLen};faces.push(face);

 }
 const areaSqFt=faces.reduce((n,f)=>n+f.areaSqFt,0);
 const addMat=(name:string,category:string,quantity:number,unit:string,stockRecommendation:string,notes?:string)=>{if(quantity>0)materials.push({name,category:'Wood roof / '+category,quantity,unit,stockRecommendation,notes});};
 const stock=planWoodFramingStock(values,parts);materials.push(...stock.items);issues.push(...stock.issues);
 const grouped=new Map<string,WoodSolid[]>();
 for(const part of parts.filter(p=>p.kind!=='roof-panel'&&p.kind!=='existing-bearing'&&!stock.packed.has(p.id))){const key=JSON.stringify([part.description,part.section,part.lengthFt.toFixed(6)]);grouped.set(key,[...(grouped.get(key)??[]),part]);}
 for(const group of grouped.values()){const a=group[0];addMat(`${a.section} ${a.description}`,'member cuts',group.length,'pieces',`${(a.lengthFt*12).toFixed(3)} in modeled long length`,`${group.map(x=>x.id).join(', ')}; Final stock/splice/trim and connection cuts not included.`);}
 const schedule=currentSchedule;
 if(clearFront)notes.push('Front ridge carried through a short king, transverse transfer and two end posts. Apply reviewed detail '+detail.reference+' to continuous stock, ply fastening, bearing, uplift and end-post foundations.');
 const proposal=String(values.woodProposalScheduleKey??'')===woodScheduleKey(values);
 const gable=planWoodGableDetails(values,{config:c,parts,faces});
 const ceilingStops=gable.parts.filter(part=>part.description.includes('gable crossbeam'));
 const layers=addWoodRoofLayers(values,c,faces,parts,schedule,proposal,ceilingStops);
 parts.push(...layers.parts);materials.push(...layers.materials);issues.push(...layers.issues);notes.push(...layers.notes);
 const edgePlan=planWoodRoofEdges(values,c,faces);materials.push(...edgePlan.materials);issues.push(...edgePlan.issues);notes.push(...edgePlan.notes);
 const bay=(along-2*half)/c.bays,rafterSpan=c.shape==='gable'?W/2-half:D-half-(wall?tw/2:half);
 if(!schedule)issues.push('No current project-specific approved span/connection schedule. Select species, grade, loads, member sizes and attachment details with a qualified designer.');
 else {if(c.rafterSpan<rafterSpan-1e-8)issues.push('Rafter bearing span exceeds supplied approved schedule.');if(c.beamSpan<bay-1e-8)issues.push('Eave beam bay exceeds supplied approved schedule.');if(c.shape==='gable'&&c.ridgeSpan<bay-1e-8)issues.push('Structural ridge beam bay exceeds supplied approved schedule.');}
 for(const [kind,sku,fastener,count] of [['post-base',c.postBaseSku,c.postBaseFastener,c.postBaseFasteners],['beam-post',c.beamPostSku,c.beamPostFastener,c.beamPostFasteners],['rafter-bearing',c.rafterSku,c.rafterFastener,c.rafterFasteners]] as const){const n=contacts.filter(x=>x.kind===kind).length;
  if(kind==='rafter-bearing' && n){
    const fit=roofHangerIssue(sku,c.rafterSize,c.pitch,'top-bearing',bd*12,bw*12);
    if(fit){issues.push(fit);continue;}
  }
  if(schedule&&sku&&fastener&&count){addMat(sku,'approved connectors',n,'ea',kind+' — '+c.approvedRef);addMat(fastener,'approved fasteners',n*count,'ea',`${count} per ${kind} connector per supplied schedule`);}else issues.push('Missing approved '+kind+' connector and fastener schedule; no fabricated quantity.');}
 if(wall){issues.push(`${c.mount} attachment uses ${needsSurvey?'surveyed existing receiver':'a proposed high-side top-bearing ledger'} and front support row. Verify backing, anchorage, flashing and lateral/uplift path. Do not anchor to brick veneer or siding. Receiving structure is not a purchase quantity.`);if(!needsSurvey){issues.push('Ledger anchor quantity is withheld pending a selected anchor layout, embedment and substrate.');if(!c.ledgerRef)issues.push('Existing structural backing and surveyed wall attachment reference not supplied.');}}
 if(attached&&c.shape==='gable'){issues.push('Rear eave and ridge beam ends use measured receiving seats, not unsupported rear columns. Existing roof intersection, backing, flashing, valley/roofline tie-in and uplift/lateral connection details remain separate project items.');const count=contacts.filter(r=>r.kind==='existing-bearing').length;if(schedule&&survey.hardwareSku&&survey.fastenerSku&&survey.fastenersEach){addMat(survey.hardwareSku,'approved connectors',count,'ea','Surveyed rear bearing connector per supplied schedule');addMat(survey.fastenerSku,'approved fasteners',count*survey.fastenersEach,'ea',`${survey.fastenersEach} per surveyed rear bearing`);}else issues.push('Rear receiving-seat connector and fastener schedule to specify.');}
 if(c.base!=='ground')issues.push('Roof posts impose concentrated loads on deck/slab. Verify continuous independent foundation load path; no assumed support from surface boards or slab.');
 if(c.rake>0&&!parts.some(p=>p.kind==='rake-backing'))issues.push('Select a rake ladder-frame layout or specify another lookout detail for the overhang.');
 issues.push('Footings, uplift/lateral load path, beam-ply splice/fastening, bracing and roof diaphragm/sheathing require project-specific design; order remains blocked.');
 issues.push('Roof profile seams, flashings, closures, sheathing cuts and roof fastener schedule remain unverified; no purchasing approval.');
 const braces=planWoodBraces(values,c,parts,contacts);parts.push(...braces.parts);materials.push(...braces.materials);issues.push(...braces.issues);notes.push(...braces.notes);
 const drainage=planWoodDrainage(values,c,parts.filter(p=>p.kind==='gutter'),parts);parts.push(...drainage.parts);materials.push(...drainage.materials);issues.push(...drainage.issues);notes.push(...drainage.notes);
 const coordination=planWoodCoordination(values,{config:c,parts,faces},schedule,gable);parts.push(...coordination.parts);materials.push(...coordination.materials);issues.push(...coordination.issues);notes.push(...coordination.notes);
 notes.push('All spans are horizontal bearing distances; roof area and cuts use actual pitch. Member quantities are measured cuts, not optimized lumber stock or engineered fabrication lengths.');
 notes.push('Ridge is a supported structural beam, not an unbraced ridge board. Surveyed receiving interfaces describe geometry, not structural capacity. Irregular footprints and structural truss joinery require separate verified details.');
 return {config:c,parts,contacts,faces,materials,issues:[...new Set(issues)],notes,areaSqFt,coordination,sheathingFasteners:layers.sheathingFasteners,proposedSheathingFasteners:layers.proposedSheathingFasteners,edgePlan,drainage:drainage.routes,footprint:[[c.x,c.z],[c.x+W,c.z],[c.x+W,c.z+D],[c.x,c.z+D]]};
}
export function woodRoofEstimate(v:WoodValues):EstimateResult{const m=planWoodRoof(v);return {summary:[{label:'Roof geometry',value:m.config.shape==='gable'?'Gable / supported ridge':'Lean-to'},{label:'Sloped roof area',value:m.areaSqFt.toFixed(2)+' sq ft'},{label:'Modeled members',value:String(m.parts.length)},{label:'Connection stations',value:String(m.contacts.length)}],materials:m.materials,validationIssues:m.issues,orderNotes:m.notes};}
