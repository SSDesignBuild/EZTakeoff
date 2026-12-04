import type {ConsultationProject} from './consultationProject';
import type {DeckModel} from './deckModel';
import {planHouseWalls} from './houseContext';
import {readPhotoHouse,housePlacement,retainedSections} from './photoHouseModel';

type ReceiverFace={edge:number;from:number;to:number;z:number;eave:number};
/** The Renaissance setout currently projects in drawing +Y. Only present house faces it can meet. */
export function receiverFaces(model:DeckModel,p:ConsultationProject):ReceiverFace[]{
 const photo=readPhotoHouse(p.values.housePhotoModel),placement=photo&&housePlacement(photo,model);
 const faces:ReceiverFace[]=[];
 const add=(edge:number,a:{x:number;y:number},b:{x:number;y:number},eave:number,normalY:number)=>{
  if(Math.abs(a.y-b.y)<.001&&normalY<-.999)faces.push({edge,from:Math.min(a.x,b.x),to:Math.max(a.x,b.x),z:(a.y+b.y)/2,eave});
 };
 if(photo&&placement){
  const a=placement.point(0,0),b=placement.point(0,1);
  for(const s of retainedSections(photo))add(photo.edge,placement.point(s.from,s.frontOffsetFt??0),placement.point(s.to,s.frontOffsetFt??0),photo.height,b.y-a.y);
 }
 for(const wall of planHouseWalls(model,p.values)){
  if(placement&&photo?.edge===wall.edgeIndex)continue;
  add(wall.edgeIndex,{x:wall.from[0],y:wall.from[1]},{x:wall.to[0],y:wall.to[1]},wall.heightFt,wall.outward[1]);
 }
 const merged:ReceiverFace[]=[];
 for(const f of faces.sort((a,b)=>a.edge-b.edge||a.from-b.from)){
  const last=merged[merged.length-1];
  if(last&&f.edge===last.edge&&Math.abs(f.from-last.to)<.001&&Math.abs(f.z-last.z)<.001&&Math.abs(f.eave-last.eave)<.001)last.to=f.to;else merged.push({...f});
 }
 return merged;
}

export function resolveCoverReceiver(model:DeckModel,p:ConsultationProject,deckY:number){
 const v=p.values,mode=v.coverReceiverMode;
 if(p.coverMount==='freestanding'||!mode||mode==='design')return {};
 if(!['fascia','wall','roof'].includes(String(mode)))return {issue:'Choose a valid receiving surface in Cover placement.'};
 const face=receiverFaces(model,p).find(f=>f.edge===Number(v.coverReceiverEdge)&&Math.abs(f.from-Number(v.coverReceiverStartFt))<.02);
 if(!face)return {issue:'Select a continuous rear house wall in Cover placement. The cover projects toward the front of the drawing.'};
 const height=Number(v.coverReceiverElevationFt),offset=mode==='wall'?0:Number(v.coverReceiverOffsetFt);
 if(v.coverReceiverElevationFt==null||v.coverReceiverElevationFt===''||!Number.isFinite(height)||height-deckY<4||height-deckY>20)
  return {issue:'Enter a measured receiver elevation between 4 and 20 ft above the deck in Cover placement.'};
 if(mode!=='wall'&&(v.coverReceiverOffsetFt==null||v.coverReceiverOffsetFt===''||!Number.isFinite(offset)||offset<0||offset>20))
  return {issue:'Enter the measured horizontal distance from the house wall to the receiver in Cover placement.'};
 const frameHalf=Math.min(100,p.coverWidthFt&&p.coverWidthFt>0?p.coverWidthFt:model.width)/2;
 const half=frameHalf+Math.max((p.coverLeftOverhangFt??p.coverSideOverhangFt??1)+(p.coverExtendLeftFt??0),(p.coverRightOverhangFt??p.coverSideOverhangFt??1)+(p.coverExtendRightFt??0));
 if(face.to-face.from<half*2-.01)return {issue:'The receiving face is narrower than the roof. Review the cover width and side overhang in Cover placement.'};
 if(mode==='wall'&&height>face.eave+.01)return {issue:'The wall receiver is above the recorded eave. Correct the measured wall or receiver elevation.'};
 return {placement:{x:(face.from+face.to)/2,z:face.z+(mode==='roof'?-offset:offset),postHeight:height-deckY}};
}
