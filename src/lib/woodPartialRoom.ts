import {cornerColumnTrim,planEnclosureCornerFrames,type CornerFramePiece,type PerimeterWall,type WallPoint} from './enclosurePerimeter';
import {splitScreenRunAtPosts,type RenaissanceWallMeasure,type ReceiverSurface} from './renaissanceCoverWallLayout';
import {currentEliteSunroomSettings} from './eliteSunroomStudio';
import {makeConsultationProject} from './consultationProject';
import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {planSiteConcrete} from './siteConcrete';
import {segmentInWoodSurface} from './studioWoodRoof';
import type {WoodRoofPlan,WoodValues} from './woodRoofModel';

export function woodRoomSetbacks(values:WoodValues) {
 const feet=(value:unknown)=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
 const left=feet(values.woodRoomLeftInsetFt),right=feet(values.woodRoomRightInsetFt),front=feet(values.woodRoomFrontInsetFt);
 return left||right||front?{left,right,front}:undefined;
}

type RoomSide='front'|'rear'|'left'|'right';
type RoofModel=Pick<WoodRoofPlan,'config'|'parts'|'faces'>;

export function measureInsetWoodRoom(values:WoodValues,model:RoofModel,setbacks:NonNullable<ReturnType<typeof woodRoomSetbacks>>,
 columns:WallPoint[],postHalf:number,selectedSides:RoomSide[],eliteSystem:'2-nonthermal'|'3-thermal',topAt:(x:number,z:number)=>number) {
 const c=model.config;
 const runs:RenaissanceWallMeasure[]=[],issues:string[]=[],empty:CornerFramePiece[]=[];
 const attached=c.mount!=='freestanding';
 const xs=columns.map(p=>p[0]),zs=columns.map(p=>p[1]);
 const x0=Math.min(...xs)+setbacks.left,x1=Math.max(...xs)-setbacks.right;
 const receiver=model.parts.find(p=>p.kind==='ledger'||p.kind==='existing-bearing');
 const z0=!attached?Math.min(...zs):c.shape==='lean-to'&&receiver?Math.max(...receiver.vertices.map(v=>v[2])):c.z;
 const z1=Math.max(...zs)-setbacks.front;
 if(x1-x0<1||z1-z0<1)return {runs,corners:empty,issues:['Room setbacks leave less than one foot of usable width or depth. Reduce the setbacks.']};

 const basePolygon=c.base==='deck'?(values.woodDeckTier==='lower'?buildLowerTierDeckModel(values):buildDeckModel(values))?.points:
  c.base==='concrete'?planSiteConcrete(values).areas.find(a=>a.id===values.woodConcreteId)?.points:undefined;
 const raw:PerimeterWall[]=[];
 const add=(id:RoomSide,from:WallPoint,to:WallPoint)=>{
  if(basePolygon&&!segmentInWoodSurface(basePolygon,{x:from[0],y:from[1]},{x:to[0],y:to[1]})){
   if(selectedSides.includes(id))issues.push(id+' room wall crosses the edge of the selected floor. Adjust its setbacks.');
   return;
  }
  const a=topAt(...from),b=topAt(...to);
  if(![a,b].every(h=>Number.isFinite(h)&&h>c.baseY+.5)){
   if(selectedSides.includes(id))issues.push(id+' room head does not clear the measured roof.');
   return;
  }
  raw.push({id,from,to,topFrom:a,topTo:b});
 };
 add('front',[x0,z1],[x1,z1]);
 if(!attached)add('rear',[x0,z0],[x1,z0]);
 add('left',[x0,z0],[x0,z1]);add('right',[x1,z0],[x1,z1]);
 const project=makeConsultationProject('wood-room-layout');
 project.eliteSunroom={...currentEliteSunroomSettings(project),roomSystem:eliteSystem};
 const resolve=(id:PerimeterWall['id'])=>selectedSides.includes(id as RoomSide)&&c.enclosure!=='none'?c.enclosure:'open';
 const {corners,trim}=planEnclosureCornerFrames(raw,project,columns,postHalf,c.baseY,resolve);
 for(const wall of raw){
  const span=Math.hypot(wall.to[0]-wall.from[0],wall.to[1]-wall.from[1]);
  const dx=(wall.to[0]-wall.from[0])/span,dz=(wall.to[1]-wall.from[1])/span;
  const end=(point:WallPoint,toward:WallPoint)=>{
   const post=cornerColumnTrim(point,toward,columns,postHalf);
   if(post!==undefined)return {trim:post,surface:'wood' as ReceiverSurface};
   const length=trim.get(wall.id+'|'+point.map(n=>n.toFixed(5)).join(','));
   if(length!==undefined)return {trim:length,surface:'metal' as ReceiverSurface};
   const atHouse=attached&&Math.abs(point[1]-z0)<1e-7;
   return {trim:0,surface:(atHouse?(values.attachment==='brick'?'concrete':'wood'):'unverified') as ReceiverSurface};
  };
  const a=end(wall.from,wall.to),b=end(wall.to,wall.from),widthFt=span-a.trim-b.trim;
  if(widthFt<.3){issues.push(wall.id+' room wall lacks clearance between its end receivers.');continue;}
  const at=(s:number):WallPoint=>[wall.from[0]+dx*s,wall.from[1]+dz*s];
  const height=(s:number)=>topAt(...at(s));
  const base:RenaissanceWallMeasure={...wall,widthFt,from:at(a.trim),to:at(span-b.trim),topFrom:height(a.trim),topTo:height(span-b.trim),
   bottomY:c.baseY,receiverSurfaces:{bottomAttach:c.base==='deck'?'wood':c.base==='concrete'?'concrete':'unverified',
   topAttach:'wood',leftAttach:a.surface,rightAttach:b.surface}};
  const clear=splitScreenRunAtPosts(base,columns,postHalf);
  const bays=clear.flatMap(bay=>{
   const ridge=c.x+c.width/2;
   const headA=topAt(...bay.from),headB=topAt(...bay.to);
   const measured={...bay,topFrom:headA,topTo:headB};
   if(c.shape!=='gable'||dx===0||ridge-bay.from[0]<.3||bay.to[0]-ridge<.3)return [measured];
   const middle:WallPoint=[ridge,bay.from[1]],peak=topAt(...middle),leftWidth=ridge-bay.from[0];
   if(Math.abs(peak-(headA+(headB-headA)*leftWidth/bay.widthFt))<.01)return [measured];
   return [{...measured,to:middle,topTo:peak,widthFt:leftWidth},{...measured,from:middle,topFrom:peak,widthFt:bay.widthFt-leftWidth}];
  });
  const endsAtPost=(p:WallPoint)=>columns.some(col=>Math.abs(p[0]-col[0])<=postHalf+.001&&Math.abs(p[1]-col[1])<=postHalf+.001);
  const surface=(point:WallPoint,original:WallPoint,outer:ReceiverSurface):ReceiverSurface=>
   Math.hypot(point[0]-original[0],point[1]-original[1])<.001?outer:endsAtPost(point)?'wood':'metal';
  for(const [index,bay] of bays.entries())runs.push({...bay,id:`${wall.id}:bay-${index+1}` as RenaissanceWallMeasure['id'],
   receiverSurfaces:{...base.receiverSurfaces!,leftAttach:surface(bay.from,base.from,a.surface),
    rightAttach:surface(bay.to,base.to,b.surface)}});
 }
 if(runs.length)issues.push('Verify continuous wood backing above inset wall heads and the fastening of each free return.');
 return {runs,corners,issues};
}
