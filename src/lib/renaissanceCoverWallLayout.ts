import {planWoodSlatPrivacy,privacyGuardGeometryKey} from './renaissancePrivacyWallGeometry';
import {resolveCoverReceiver} from './coverReceiver';
import type { ScreenDoorWall } from './pcaScreenDoorGeometry';
import { cornerColumnTrim,hasSunroomWalls,wallHasIndependentGuard,isIrregularEnclosureDeck,perimeterWallRuns,planEnclosureCornerFrames,wallIsActive,wallSystem,enclosureRailCoverage,type PerimeterWall } from './enclosurePerimeter';
import type { DeckModel } from './deckModel';
import type { ConsultationProject } from './consultationProject';
import { getCoverVisualProduct } from '../data/visualCatalog';
import { maxReferenceOverhangFt } from './renaissanceGuidance';
import { postInsideDeck,seatCanopyPost } from './coverDeckPlacement';
import { getRenaissanceExtrusion,makeRenaissanceFramePlan,
 inchToFoot,roofTrussStations,RENAISSANCE_INSULATED_ROOF } from './renaissanceManufacturer';
import { renaissanceRoofPanelUndersideAtPost } from './renaissancePostClearance';
import { ELITE_CATALOG_PROFILES } from './eliteAddARoomExtrusions';
import { woodEnclosureDeckRailModel } from './studioWoodRoof';

export type CoverWallSide=ScreenDoorWall;
export type PlanarPoint=[number,number];
export type ReceiverSurface='wood'|'concrete'|'metal'|'unverified';
export interface ReceiverSurfaces {bottomAttach:ReceiverSurface;topAttach:ReceiverSurface;leftAttach:ReceiverSurface;rightAttach:ReceiverSurface}
export interface RenaissanceWallRun extends PerimeterWall{
 receiverSurfaces?:ReceiverSurfaces;
 id:CoverWallSide;
 from:PlanarPoint;
 to:PlanarPoint;
 topFrom:number;
 topTo:number;
 /** Center of stair opening in feet along this measured run. */
 stairCentersFt?:number[];
}
export interface RenaissanceWallMeasure extends RenaissanceWallRun{
 widthFt:number;
 bottomY:number;
}

/**
 * Single roof/post placement authority for all Renaissance 3D enclosure
 * systems AND Sales wall controls. Column positions are the *actual* seated
 * coordinates after footprint/cap safety checks, not an assumed roof width.
 */
/** Split measured screen walls at the actual square column faces. No inferred posts. */
export function splitScreenRunAtPosts(run:RenaissanceWallMeasure,columns:readonly PlanarPoint[],half:number):RenaissanceWallMeasure[]{
 const len=run.widthFt;if(len<.3)return [];
 const dx=(run.to[0]-run.from[0])/len,dz=(run.to[1]-run.from[1])/len;
 const cuts:[number,number][]=[];
 for(const col of columns){
  let lo=0,hi=len;
  for(const [origin,dir,c] of [[run.from[0],dx,col[0]],[run.from[1],dz,col[1]]]){
   if(Math.abs(dir)<1e-8){if(Math.abs(origin-c)>half+1e-6){hi=-1;break;}continue;}
   const a=(c-half-origin)/dir,b=(c+half-origin)/dir;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
  }
  if(hi-lo>.02)cuts.push([lo,hi]);
 }
 if(!cuts.length)return [run];
 const clear:[number,number][]=[];let cursor=0;
 for(const [a,b] of cuts.sort((a,b)=>a[0]-b[0])){if(a-cursor>.3)clear.push([cursor,a]);cursor=Math.max(cursor,b);}
 if(len-cursor>.3)clear.push([cursor,len]);
 const at=(t:number):PlanarPoint=>[run.from[0]+dx*t,run.from[1]+dz*t];
 const top=(t:number)=>run.topFrom+(run.topTo-run.topFrom)*t/len;
 return clear.map(([a,b],i)=>({...run,id:clear.length>1?(run.id+':bay-'+(i+1)) as CoverWallSide:run.id,
  from:at(a),to:at(b),widthFt:b-a,topFrom:top(a),topTo:top(b),
  receiverSurfaces:run.receiverSurfaces&&{...run.receiverSurfaces,leftAttach:a>0?'metal':run.receiverSurfaces.leftAttach,rightAttach:b<len?'metal':run.receiverSurfaces.rightAttach}}));
}
export function spanConfigurationKey(project:ConsultationProject,projection:number):string{
 const v=project.values;
 const receiver=project.coverMount!=='freestanding'&&v?.coverReceiverMode&&v.coverReceiverMode!=='design'?
  [v.coverReceiverMode,v.coverReceiverEdge,v.coverReceiverStartFt,v.coverReceiverElevationFt,v.coverReceiverOffsetFt,v.deckHeight]:[];
 const edgeSettings=[project.coverLeftOverhangFt,project.coverRightOverhangFt,project.coverExtendLeftFt,project.coverExtendRightFt,project.coverExtendFrontFt];
 const extents=edgeSettings.some(v=>v!==undefined)||project.coverFlushFront?
  [project.coverLeftOverhangFt??project.coverSideOverhangFt??1,project.coverRightOverhangFt??project.coverSideOverhangFt??1,...edgeSettings.slice(2).map(x=>x??0),project.coverFlushFront===true]:[];
 return JSON.stringify([project.coverFamily,project.coverFraming??'standard',project.coverMount??'wall-attached',project.coverRoofStyle??'studio',projection,project.coverHeightFt??9,project.coverFrontOverhangFt??1,project.coverSideOverhangFt??1,...extents,...receiver]);
}
export function planRenaissanceCoverWalls(model:DeckModel,project:ConsultationProject,
 center:PlanarPoint,deckHeight:number){
 const variant=project.coverFraming??'standard';
 const profile=getRenaissanceExtrusion(variant);
 const distance=(value:number|undefined,max:number)=>Number.isFinite(value)?Math.max(0,Math.min(max,value!)):0;
 const extendLeft=distance(project.coverExtendLeftFt,40),extendRight=distance(project.coverExtendRightFt,40),extendFront=distance(project.coverExtendFrontFt,40);
 const groundLayout=extendLeft+extendRight+extendFront>0;
 const projection=(project.coverProjectionFt&&project.coverProjectionFt>0?project.coverProjectionFt:model.depth)+extendFront;
 const limits=project.coverSpanLimits;
 const approved=limits&&limits.configurationKey===spanConfigurationKey(project,projection)&&limits.family===project.coverFamily&&limits.variant===variant&&Math.abs(limits.projectionFt-projection)<.001&&
  Number.isFinite(limits.maxBeamBayFt)&&limits.maxBeamBayFt>0&&Number.isFinite(limits.maxProjectionFt)&&limits.maxProjectionFt>0&&typeof limits.reference==='string'&&limits.reference.trim();
 const receiver=resolveCoverReceiver(model,project,deckHeight);
 const plan=makeRenaissanceFramePlan({
  family:project.coverFamily,variant,mount:project.coverMount??'wall-attached',
  roofStyle:project.coverRoofStyle??'studio',
  frameWidthFt:(project.coverWidthFt&&project.coverWidthFt>0?project.coverWidthFt:model.width)+extendLeft+extendRight,
  frameProjectionFt:projection,
  leftOverhangFt:project.coverLeftOverhangFt,rightOverhangFt:project.coverRightOverhangFt,
  deckHeightFt:deckHeight,postHeightFt:receiver.placement?.postHeight??project.coverHeightFt??9,
  sideOverhangFt:Math.min(maxReferenceOverhangFt(project.coverFamily),project.coverSideOverhangFt??1),
  frontOverhangFt:Math.min(maxReferenceOverhangFt(project.coverFamily),project.coverFrontOverhangFt??1),
  requestedFrontPosts:project.coverPostCount??0,
  approvedBeamBayFt:approved?limits!.maxBeamBayFt:undefined,
 });
 const frameWidth=plan.frameWidthFt,frameDepth=plan.frameProjectionFt;
 const frameMid=(receiver.placement?.x??(model.minX+model.maxX)/2)-center[0]+(extendRight-extendLeft)/2;
 let xMid=frameMid+((plan.rightOverhangFt??0)-(plan.leftOverhangFt??0))/2;
 const zMid=(receiver.placement?receiver.placement.z+frameDepth/2:(model.minY+model.maxY+extendFront)/2)-center[1];
 const theoreticalBack=zMid-frameDepth/2;
 let theoreticalFront=theoreticalBack+frameDepth;
 const footprint=inchToFoot(profile.postOutsideIn+1.8);
 const groundPosts:PlanarPoint[]=[];
 const seat=(x:number,z:number):PlanarPoint|null=>{
  const wx=x+center[0],wz=z+center[1],half=footprint/2+.10;
  if(groundLayout&&(wx<model.minX-half||wx>model.maxX+half||wz>model.maxY+half)){
   // Keep the outer face of the column/base inside its requested roof perimeter.
   const sx=Math.min(Math.max(x,frameMid-frameWidth/2+half),frameMid+frameWidth/2-half);
   const sz=Math.min(Math.max(z,theoreticalBack+half),theoreticalFront-half);
   groundPosts.push([sx,sz]);return [sx,sz];
  }
  const placed=seatCanopyPost([x+center[0],z+center[1]],model.points,footprint);
  return placed?[placed[0]-center[0],placed[1]-center[1]]:null;
 };
 const frontPosts=plan.frontPostXsFt.map(x=>seat(frameMid+x,theoreticalFront))
  .filter((p):p is PlanarPoint=>p!==null);
 const rearPosts=plan.rearPostXsFt.map(x=>seat(frameMid+x,theoreticalBack))
  .filter((p):p is PlanarPoint=>p!==null);
 const frameLeft=frontPosts.length?Math.min(...frontPosts.map(p=>p[0])):xMid-frameWidth/2;
 const frameRight=frontPosts.length?Math.max(...frontPosts.map(p=>p[0])):xMid+frameWidth/2;
 const back=rearPosts.length?rearPosts.reduce((sum,p)=>sum+p[1],0)/rearPosts.length:theoreticalBack;
 const frameFront=frontPosts.length?frontPosts.reduce((sum,p)=>sum+p[1],0)/frontPosts.length:theoreticalFront;
 // Set an explicitly flush edge against the outside support face after seating the columns.
 // Historic projects without edge-specific setout retain their saved roof envelope.
 if(project.coverLeftOverhangFt===0||project.coverRightOverhangFt===0||project.coverFlushFront){
  const halfFace=inchToFoot(Math.max(profile.postOutsideIn,profile.postCapOutsideIn))/2;
  const left=project.coverLeftOverhangFt===0?frameLeft-halfFace:xMid-plan.roofWidthFt/2;
  const right=project.coverRightOverhangFt===0?frameRight+halfFace:xMid+plan.roofWidthFt/2;
  xMid=(left+right)/2;plan.roofWidthFt=right-left;
  if(project.coverFlushFront&&plan.frontOverhangFt===0)theoreticalFront=frameFront+Math.max(halfFace,inchToFoot(profile.headerDepthIn)/2);
  plan.roofProjectionFt=theoreticalFront+plan.frontOverhangFt-theoreticalBack+plan.rearOverhangFt;
  Object.assign(plan,roofTrussStations(plan.roofWidthFt,plan.roofProjectionFt,plan.gable));
 }
 const roofFrontY=plan.frontTopFt-plan.frontOverhangFt*plan.pitchInPerFt/12;
 const roofRearY=plan.gable?plan.frontTopFt:
  plan.backTopFt+plan.rearOverhangFt*plan.pitchInPerFt/12;
 const product=getCoverVisualProduct(project.coverFamily);
 const isSolid=['solid-studio','solid-truss-ends','full-trusses'].includes(product.family);
 const roofPanelThicknessFt=inchToFoot(RENAISSANCE_INSULATED_ROOF.defaultThicknessIn);
 // Measure at the actual wall stations after seating the posts on the
 // deck. The theoretical overhanging roof edge is not a wall endpoint.
 // Using its higher rear elevation could push a freestanding receiver
 // into the panel even after its own sloped cut was corrected.
 const soffitAt=(x:number,z:number)=>isSolid?
  renaissanceRoofPanelUndersideAtPost({
   xFt:x,zFt:z,headerCrownFt:plan.frontTopFt,
   roofRearZFt:theoreticalBack-plan.rearOverhangFt,
   roofFrontZFt:theoreticalFront+plan.frontOverhangFt,
   roofRearCenterFt:roofRearY,
   roofFrontCenterFt:plan.gable?plan.frontTopFt:roofFrontY,
   roofPanelThicknessFt,gable:plan.gable,midXFt:xMid,
   roofWidthFt:plan.roofWidthFt,eaveCenterFt:plan.frontTopFt,
   gableRiseFt:plan.ridgeTopFt-plan.backTopFt,
  }):roofRearY+(roofFrontY-roofRearY)*
    (z-(theoreticalBack-plan.rearOverhangFt))/plan.roofProjectionFt-.10;
 const screenRearSoffit=Math.min(soffitAt(frameLeft,back),soffitAt(frameRight,back));
 const screenFrontSoffit=Math.min(soffitAt(frameLeft,frameFront),soffitAt(frameRight,frameFront));
 const elite=hasSunroomWalls(project);
 const eliteSystem=project.eliteSunroom?.roomSystem==='2-nonthermal'?'2-nonthermal':'3-thermal';
 const wallCapHalfDepth=elite?inchToFoot(ELITE_CATALOG_PROFILES[eliteSystem].topOutsideIn)/2:0;
 // A level cap across the wall thickness must clear the downhill edge of
 // a gable panel, not just the roof height at its center. This is the real
 // profile envelope, including its catalog overhang, with 1/8in fit space.
 const sideSoffitAt=(x:number,z:number)=>Math.min(
  soffitAt(x-wallCapHalfDepth,z),soffitAt(x+wallCapHalfDepth,z))-
  (elite?.125/12:0);
 const partial=!!(project.roomLeftInsetFt||project.roomRightInsetFt||project.roomFrontInsetFt||groundLayout);
 const minRoomX=partial?Math.max(frameLeft,model.minX-center[0]+footprint/2+.10):frameLeft;
 const maxRoomX=partial?Math.min(frameRight,model.maxX-center[0]-footprint/2-.10):frameRight;
 const roomLeft=minRoomX+distance(project.roomLeftInsetFt,Math.max(0,maxRoomX-minRoomX-1));
 const roomRight=maxRoomX-distance(project.roomRightInsetFt,Math.max(0,maxRoomX-roomLeft-1));
 const maxRoomFront=partial?Math.min(frameFront,model.maxY-center[1]-footprint/2-.10):frameFront;
 const roomFront=maxRoomFront-distance(project.roomFrontInsetFt,Math.max(0,maxRoomFront-back-1));
 const rectangleRuns:RenaissanceWallRun[]=[
  {id:'front',from:[roomLeft,roomFront],to:[roomRight,roomFront],
   topFrom:partial?sideSoffitAt(roomLeft,roomFront):screenFrontSoffit,topTo:partial?sideSoffitAt(roomRight,roomFront):screenFrontSoffit},
  {id:'left',from:[roomLeft,back],to:[roomLeft,roomFront],
   topFrom:sideSoffitAt(roomLeft,back),topTo:sideSoffitAt(roomLeft,roomFront)},
  {id:'right',from:[roomRight,back],to:[roomRight,roomFront],
   topFrom:sideSoffitAt(roomRight,back),topTo:sideSoffitAt(roomRight,roomFront)},
  ...(!plan.attached?[{id:'rear' as const,from:[roomLeft,back] as PlanarPoint,
   to:[roomRight,back] as PlanarPoint,
   topFrom:screenRearSoffit,topTo:screenRearSoffit}]:[]),
 ];
 // deckHeight is the finished deck-board surface. Base channel and door
 // threshold thickness are modeled by the enclosure, not a floating datum.
 const bottomY=deckHeight;
 // The solid roof soffit is NOT the top of a wall placed directly
 // underneath a structural main header. Front/rear glazing and all factory
 // cuts must stop at the UNDERSIDE of the actual Renaissance beam. Side
 // walls continue to follow the pitched roof where no main header runs.
 // Dolce screen/roof connectors retain their separate wallRuns authority.
 const mainHeaderHeightFt=inchToFoot(profile.headerHeightIn);
 const gableDrop=plan.gable?roofPanelThicknessFt/2*Math.hypot(1,(plan.ridgeTopFt-plan.backTopFt)/(plan.roofWidthFt/2)):0;
 const frontHeaderCrownFt=plan.frontTopFt-gableDrop,rearHeaderCrownFt=plan.backTopFt-gableDrop;
 const frontBeamBottomFt=frontHeaderCrownFt-mainHeaderHeightFt;
 const rearBeamBottomFt=rearHeaderCrownFt-mainHeaderHeightFt;
 const irregular=isIrregularEnclosureDeck(model)&&!partial,columns=[...frontPosts,...rearPosts],postHalf=inchToFoot(profile.postOutsideIn)/2;
 const legacyEdge=(w:RenaissanceWallRun)=>{
  const horizontal=w.id==='front'||w.id==='rear';
  const line=horizontal?w.from[1]+center[1]:w.from[0]+center[0];
  const target=w.id==='front'?model.maxY:w.id==='rear'?model.minY:w.id==='left'?model.minX:model.maxX;
  if(partial&&Math.abs(line-target)>footprint/2+.15)return undefined;
  return model.edgeSegments.find(e=>horizontal?e.orientation==='horizontal'&&Math.abs(e.start.y-target)<.02:e.orientation==='vertical'&&Math.abs(e.start.x-target)<.02)?.index;
 };
 const perimeter=irregular?perimeterWallRuns(model,center,footprint/2+.10,plan.attached,
  p=>sideSoffitAt(...p),p=>p[0]>=xMid-plan.roofWidthFt/2&&p[0]<=xMid+plan.roofWidthFt/2&&p[1]>=theoreticalBack-plan.rearOverhangFt&&p[1]<=theoreticalFront+plan.frontOverhangFt):null;
 const usable=(w:RenaissanceWallRun)=>{
  if(!partial||!isIrregularEnclosureDeck(model))return true;
  const steps=Math.ceil(Math.hypot(w.to[0]-w.from[0],w.to[1]-w.from[1])*6);
  for(let i=0;i<=steps;i++){const t=i/Math.max(1,steps);if(!postInsideDeck([w.from[0]+(w.to[0]-w.from[0])*t+center[0],w.from[1]+(w.to[1]-w.from[1])*t+center[1]],model.points,.04))return false;}
  return true;
 };
 const sourceRuns:RenaissanceWallRun[]=perimeter?.runs??rectangleRuns.filter(usable).map(r=>({...r,edgeIndex:legacyEdge(r)}));
 const beamHalf=inchToFoot(profile.headerDepthIn)/2;
 const rawRuns=sourceRuns.map(w=>{const parallel=Math.abs(w.to[1]-w.from[1])<.02;const atHeader=(z:number)=>parallel&&Math.max(Math.abs(w.from[1]-z),Math.abs(w.to[1]-z))<=beamHalf+.02;const cap=atHeader(frameFront)?frontBeamBottomFt:(!plan.attached&&atHeader(back))?rearBeamBottomFt:null;return cap===null?w:{...w,topFrom:Math.min(w.topFrom,cap),topTo:Math.min(w.topTo,cap)};});
 const {corners,trim}=planEnclosureCornerFrames(rawRuns,project,columns,postHalf,bottomY);
 const key=(p:PlanarPoint)=>p.map(v=>v.toFixed(5)).join(',');
 const measuredRuns:RenaissanceWallMeasure[]=rawRuns.map(wall=>{
  const dx=wall.to[0]-wall.from[0],dz=wall.to[1]-wall.from[1];
  const centerSpan=Math.hypot(dx,dz);
  const startTrim=cornerColumnTrim(wall.from,wall.to,columns,postHalf)??trim.get(wall.id+'|'+key(wall.from))??0;
  const endTrim=cornerColumnTrim(wall.to,wall.from,columns,postHalf)??trim.get(wall.id+'|'+key(wall.to))??0;
  const at=(distance:number):PlanarPoint=>[wall.from[0]+dx*distance/Math.max(.01,centerSpan),wall.from[1]+dz*distance/Math.max(.01,centerSpan)];
  const topAt=(distance:number)=>wall.topFrom+(wall.topTo-wall.topFrom)*distance/Math.max(.01,centerSpan);
  const from=at(startTrim),to=at(Math.max(startTrim,centerSpan-endTrim));
  const topFrom=topAt(startTrim),topTo=topAt(centerSpan-endTrim);
  const adjacent=(offset:number)=>wall.edgeIndex!==undefined&&model.houseEdgeIndices.includes((wall.edgeIndex+offset+model.points.length)%model.points.length);
  const houseSurface=model.attachment==='brick'?'concrete':'wood';
  const atHouseStart=plan.attached&&(irregular?adjacent(-1):wall.id==='left'||wall.id==='right');
  const atHouseEnd=plan.attached&&irregular&&adjacent(1);
  const receiverSurfaces:ReceiverSurfaces={bottomAttach:'wood',topAttach:'metal',leftAttach:atHouseStart?houseSurface:'metal',rightAttach:atHouseEnd?houseSurface:'metal'};
  return {...wall,from,to,topFrom,topTo,bottomY,receiverSurfaces,widthFt:Math.hypot(to[0]-from[0],to[1]-from[1])};
 }).filter(r=>r.widthFt>.3);
 // Legacy rectangle screen runs retain seated endpoints for existing projects.
 const wallRuns=irregular?measuredRuns:rawRuns;
 const screenBaseRuns=measuredRuns.filter(w=>wallIsActive(project,w.id)&&wallSystem(project,w.id)==='screen');
 const screenRuns=screenBaseRuns.flatMap(w=>splitScreenRunAtPosts(w,columns,postHalf));
 const eliteRuns=measuredRuns.filter(w=>wallIsActive(project,w.id)&&wallSystem(project,w.id)==='sunroom');
 const issues=[...(perimeter?.issues??[])];
 if(partial&&sourceRuns.length<rectangleRuns.length)issues.push('Room wall falls outside the deck. Adjust the room setbacks.');
 if(receiver.issue)issues.push(receiver.issue);
 if(plan.gable)issues.push('Gable ridge/eave support and receiving connections require the manufacturer project schedule; shown section envelopes are review proposals, not a verified connection or purchasing schedule.');
 if(project.coverFamily!=='none'&&limits&&!approved)issues.push('Saved span limits do not match the active family, extrusion and projection. Update the approved schedule values.');
 if(approved){
  if(plan.frameWidthFt/(plan.postCountPerRow-1)>limits!.maxBeamBayFt+.001||frontPosts.length<plan.postCountPerRow||(!plan.attached&&rearPosts.length<plan.postCountPerRow))issues.push('Required cover support stations cannot be seated within this deck. Do not order or build from this layout.');
  if(plan.frameProjectionFt>limits!.maxProjectionFt+.001)issues.push('Projection exceeds the entered approved unsupported projection. A separately engineered intermediate beam and support row is required; not modeled or included in this takeoff.');
 }

 for(const stair of model.stairPlacements){
  if(!stair.start||!stair.end)continue;
  const runs=[...screenRuns,...eliteRuns].filter(r=>r.edgeIndex===stair.edgeIndex);
  if(!runs.length)continue;
  const x=(stair.start.x+stair.end.x)/2-center[0],z=(stair.start.y+stair.end.y)/2-center[1];
  const located=runs.map(r=>({r,d:((x-r.from[0])*(r.to[0]-r.from[0])+(z-r.from[1])*(r.to[1]-r.from[1]))/r.widthFt})).find(({r,d})=>d>=0&&d<=r.widthFt);
  if(!located){issues.push('Stair entry intersects a cover column or lies outside the clear enclosure bay. Review the stair/cover setout.');continue;}
  const {r,d}=located;
  if(eliteRuns.includes(r)){
   const doorX=r.from[0]+(r.to[0]-r.from[0])*d/r.widthFt,doorZ=r.from[1]+(r.to[1]-r.from[1])*d/r.widthFt;
   if(columns.some(col=>Math.abs(doorX-col[0])<postHalf+1.62&&Math.abs(doorZ-col[1])<postHalf+1.62)){
    issues.push(r.id+': stair entry conflicts with a structural column. Review the Elite opening before placing a door.');continue;
   }
  }
  if(screenRuns.includes(r)){
   const entryEnabled=project.coverWallDoors!==undefined
    ?project.coverWallDoors[r.id]?.enabled===true:project.coverDoorEnabled!==false;
   if(!entryEnabled)issues.push(r.id+': stair has no enabled screen entry. Enable a door before using this enclosure.');
  }
  r.stairCentersFt=[...(r.stairCentersFt??[]),d];
  if(d<1.62||r.widthFt-d<1.62)issues.push(r.id+': stair centered door does not clear the column or receiver. Move stair or revise layout.');
  if(r.stairCentersFt.length>1){
   const door=project.coverWallDoors?.[r.id];
   const extras=Array.isArray(door?.additionalEntries)?door.additionalEntries.filter(e=>e?.enabled).length:0;
   if(eliteRuns.includes(r)||!door?.enabled||1+extras<r.stairCentersFt.length)
    issues.push(r.id+': provide an entry for each measured stair in this bay.');
  }
 }

 if(irregular&&screenRuns.some(r=>wallHasIndependentGuard(project,r.id)))issues.push('Irregular independent-guard layouts retain the shared joined screen inset; review guard clearance and selected inside/outside mounting detail.');
 if(irregular&&rawRuns.some(r=>wallIsActive(project,r.id)))issues.push('Irregular enclosure is a perimeter setout. Confirm engineered roof/header support and corner receiver attachment before ordering.');
 return {plan,profile,xMid,zMid,theoreticalBack,theoreticalFront,groundPosts,partial,
  frontPosts,rearPosts,frameLeft,frameRight,back,frameFront,
  screenRearSoffit,screenFrontSoffit,frontHeaderCrownFt,rearHeaderCrownFt,soffitRuns:sourceRuns,wallRuns,rawRuns,measuredRuns,screenRuns,eliteRuns,corners,issues,irregular,bottomY};
}
/** Exact proposed privacy/guard transition. The independent guard is retained
 * unless the design records a current measured candidate; a candidate does
 * not approve load capacity or authorize purchasing. No stair/entry crossings. */
export function privacyGuardTransitions(model:DeckModel,project:ConsultationProject,deckHeight:number,cover:ReturnType<typeof planRenaissanceCoverWalls>){
 const result:{edgeIndex:number;start:number;end:number;id:string}[]=[],issues:string[]=[];
 for(const w of cover.wallRuns){const record=project.coverPrivacyGuardProposal?.[w.id];if(!record)continue;
  const gap=project.coverPrivacyWallGaps?.[w.id]??0,extent=project.coverPrivacyWallExtents?.[w.id],post=project.coverPrivacyWoodPostSize?.[w.id]??'4x4',bay=project.coverPrivacyWoodBayFt?.[w.id]??6,guardIn=Math.max(36,Math.min(42,Number(project.values.railingHeightIn??36))),key=privacyGuardGeometryKey(w,deckHeight,gap,extent,post,bay,guardIn);
  if(!record.reference.trim()||record.geometryKey!==key||project.coverPrivacyMaterial?.[w.id]!=='wood-1x6'||gap!==2||w.edgeIndex===undefined){issues.push(`${w.id}: privacy guard transition record is stale or not a two-inch-gap wood panel; independent railing retained.`);continue;}
  const edge=model.edgeSegments.find(e=>e.index===w.edgeIndex),p=planWoodSlatPrivacy(w,deckHeight,gap,extent,post,bay);
  if(!edge||!p||!p.slats.length||Math.abs(p.extent.bottom-deckHeight)>1e-6||project.coverDoorEnabled!==false&&(project.coverDoorSide??'front')===w.id||model.stairPlacements.some(s=>s.edgeIndex===w.edgeIndex)){issues.push(`${w.id}: privacy transition conflicts with entry/stairs or does not start at deck elevation; independent railing retained.`);continue;}
  const high=Math.min(...p.posts.map(s=>s.heightFt))+deckHeight,highest=Math.max(...p.slats.map(s=>s.centerY+p.faceFt/2));
  if(high<deckHeight+guardIn/12-1e-6||highest<deckHeight+guardIn/12-1e-6){issues.push(`${w.id}: measured privacy panel is below selected guard height; independent railing retained.`);continue;}
  const dx=edge.end.x-edge.start.x,dz=edge.end.y-edge.start.y,L=edge.length,ux=dx/L,uz=dz/L;
  const relative=(q:[number,number])=>[q[0]-edge.start.x,q[1]-edge.start.y],positions=[p.extent.from,p.extent.to].map(relative);
  if(positions.some(q=>Math.abs(q[0]*uz-q[1]*ux)>.85)){issues.push(`${w.id}: privacy wall is not at deck guard line; independent railing retained.`);continue;}
  const [lo,hi]=positions.map(q=>q[0]*ux+q[1]*uz).sort((a,b)=>a-b),start=Math.max(0,lo),end=Math.min(L,hi);
  if(end-start>.1)result.push({edgeIndex:edge.index,start,end,id:w.id});
 }
 return {result,issues};
}
export function visibleEnclosureRailModel(model:DeckModel,project:ConsultationProject,deckHeight:number,lowerTier=false):DeckModel{
 if(project.coverFamily==='none')return woodEnclosureDeckRailModel(model,project,lowerTier);
 if(lowerTier)return model;
 const cover=planRenaissanceCoverWalls(model,project,[0,0],deckHeight);
 const hasEnclosure=(project.coverScreenStyle&&project.coverScreenStyle!=='none')||Object.values(project.coverPrivacyGuardProposal??{}).some(Boolean);
 let railCoverage=hasEnclosure?enclosureRailCoverage(model,project,cover.rawRuns):model.railCoverage;
 if(hasEnclosure)for(const p of privacyGuardTransitions(model,project,deckHeight,cover).result)railCoverage=railCoverage.flatMap(r=>r.edgeIndex!==p.edgeIndex||r.end<=p.start||r.start>=p.end?[r]:[{...r,end:Math.min(r.end,p.start)},{...r,start:Math.max(r.start,p.end)}].filter(q=>q.end-q.start>1e-6));
 // Only positioned openings can participate in the per-edge guard layout.
 const v=project.values,visual=String(v.railingVisualId??''),profile=String(v.railingTopProfile??'classic');
 let gatesLocated=false;
 try{const gates:unknown=JSON.parse(String(v.deckGateEntries??'[]'));gatesLocated=Array.isArray(gates)&&gates.every(g=>g&&Number.isInteger(g.edgeIndex)&&model.edgeSegments.some(e=>e.index===g.edgeIndex)&&(Number.isFinite(g.offsetFt)||g.placement==='stairs'&&model.stairPlacements.some(s=>s.edgeIndex===g.edgeIndex)));}catch{/* A malformed legacy gate needs setout first. */}
 const reuse=v.coverGuardReuse!==false&&v.coverGuardReuse!=='false'&&!hasEnclosure&&gatesLocated&&String(v.railingType??'aluminum')==='aluminum'&&['classic','modern'].includes(profile)&&(!visual||['tt-ire-classic','tt-ire-modern'].includes(visual))&&String(v.railingInfill??'aluminum')==='aluminum';
 const coverGuardColumns=reuse?[...cover.frontPosts,...cover.rearPosts].map((p,i)=>({id:'CC-'+(i+1),x:p[0],y:p[1],widthFt:inchToFoot(cover.profile.postOutsideIn)})):undefined;
 return {...model,railCoverage,manualRailingEdges:[...new Set(railCoverage.map(r=>r.edgeIndex))],coverGuardColumns};
}
