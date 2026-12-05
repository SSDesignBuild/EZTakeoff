import type {ConsultationProject} from './consultationProject';
import {buildDeckModel,buildLowerTierDeckModel,type DeckModel} from './deckModel';
import {planHouseWalls,readHouseSettings} from './houseContext';
import {planSiteConcrete} from './siteConcrete';
import {planWoodRoof,readWoodRoof,readWoodAttachment,woodAttachmentTargets,resolveWoodMemberSchedule,type WoodValues,type WoodRoofPlan,type WoodPoint} from './woodRoofModel';
import type {DeckPoint} from './types';
import {woodRoomRetainsDeckRailing} from './woodRoofCoordination';
import {readWoodLayers} from './woodRoofLayers';
import {subtractRailingOpenings} from './salesRailOpenings';

export const studioWoodEnabled=(values:WoodValues)=>values.woodRoofEnabled===true||values.woodRoofEnabled==='true';
/** A requested translucent cover stays visible for design review when its
 * exact supplier width or Apollo dimensions do not yield an orderable panel
 * schedule. This is visual-only: the measured model, CAD and BOM still refuse
 * to count unsupported cuts. */
export function polycarbonateConceptFaces(model:WoodRoofPlan,values:WoodValues):WoodPoint[][]{
 if(model.config.cover!=='polycarbonate'||model.parts.some(p=>p.kind==='polycarbonate'))return [];
 const d=readWoodLayers(values),lift=d.polySupportDepthIn/12*Math.hypot(1,model.config.pitch/12)+.012;
 return model.faces.map(face=>face.corners.map(p=>[p[0],p[1]+lift,p[2]] as WoodPoint));
}
const postWrapFt=(wrap:WoodRoofPlan['config']['postWrap'],values:WoodValues)=>{
 const thickness=readWoodLayers(values).wrapThicknessIn;
 return wrap==='none'?0:(wrap==='coil'?Math.min(thickness,.032):thickness)/12;
};

export function woodEnclosureDeckRailModel(deck:DeckModel,project:ConsultationProject,lowerTier:boolean):DeckModel {
 const values=project.values;
 if(woodRoomRetainsDeckRailing(values)||values.woodBase!=='deck'||(values.woodDeckTier==='lower')!==lowerTier)return deck;
 const roof=planStudioWoodRoof(project)?.model;
 if(!roof?.coordination.runs.length)return deck;
 const halfPost=(roof.config.postSize==='8x8'?7.5:5.5)/24+postWrapFt(roof.config.postWrap,values);
 const openings=roof.coordination.runs.flatMap(run=>deck.edgeSegments.flatMap(edge=>{
  if(!edge.length)return [];
  const ux=(edge.end.x-edge.start.x)/edge.length,uz=(edge.end.y-edge.start.y)/edge.length;
  const relative=[run.from,run.to].map(([x,z])=>[x-edge.start.x,z-edge.start.y]);
  const normal=relative.map(([x,z])=>x*uz-z*ux);
  if(Math.abs(normal[0]-normal[1])>.002||normal.some(offset=>Math.abs(offset)>.5))return [];
  const [lo,hi]=relative.map(([x,z])=>x*ux+z*uz).sort((a,b)=>a-b);
  if(lo>=edge.length||hi<=0)return [];
  // Include the posts between adjacent enclosed bays and at room corners.
  return [{edgeIndex:edge.index,startFt:Math.max(0,lo-2*halfPost),endFt:Math.min(edge.length,hi+2*halfPost)}];
 }));
 if(!openings.length)return deck;
 const railCoverage=subtractRailingOpenings(deck.railCoverage,openings);
 return {...deck,railCoverage,manualRailingEdges:[...new Set(railCoverage.map(run=>run.edgeIndex))]};
}
function inside(poly:DeckPoint[],p:DeckPoint){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
 const a=poly[j],b=poly[i],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
 if(len>0){const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/len;if(t>=0&&t<=1&&Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<1e-6)return true;}
 if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }return inside;}
// Split a segment at all boundary crossings and test each open interval.
export function segmentInWoodSurface(poly:DeckPoint[],a:DeckPoint,b:DeckPoint){
 const dx=b.x-a.x,dy=b.y-a.y,ts=[0,1],cross=(x:number,y:number,u:number,v:number)=>x*v-y*u;
 for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],ex=q.x-p.x,ey=q.y-p.y,rx=p.x-a.x,ry=p.y-a.y,den=cross(dx,dy,ex,ey);if(Math.abs(den)<1e-10)continue;const t=cross(rx,ry,ex,ey)/den,u=cross(rx,ry,dx,dy)/den;if(t>0&&t<1&&u>=-1e-8&&u<=1+1e-8)ts.push(t);}
 ts.sort((a,b)=>a-b);const at=(t:number)=>inside(poly,{x:a.x+t*dx,y:a.y+t*dy});return ts.every(at)&&ts.slice(1).every((t,i)=>at((ts[i]+t)/2));
}
export interface StudioWoodReview {values:WoodValues;model:WoodRoofPlan|null;issues:string[];}
// Position a design-only roof skin at the drawn fascia or roof plane. The
// measured attachment, drawing set and order still use planStudioWoodRoof.
export function studioWoodAttachmentPreview(values:WoodValues,config:WoodRoofPlan['config']){
 if(config.mount!=='fascia'&&config.mount!=='roofline')return null;
 const house=readHouseSettings(values);
 const wall=planHouseWalls(buildDeckModel(values),values)
  .filter(wall=>wall.outward[1]<-.99&&Math.abs(wall.from[1]-wall.to[1])<1e-6)
  .find(wall=>Math.min(wall.from[0],wall.to[0])<=config.x+1e-6&&Math.max(wall.from[0],wall.to[0])>=config.x+config.width-1e-6);
 if(!wall)return null;
 const offset=config.mount==='fascia'?house.soffitFt:readWoodAttachment(values).rooflineOffsetFt??0;
 const min=-house.roofDepthFt,max=house.soffitFt;
 if(offset<min||offset>max)return null;
 const z=wall.from[1]+offset;
 const depth=config.depth+config.z-z;
 if(depth<1)return null;
 const preview={...config,z,depth,clearHeight:0};
 const bearingTop=wall.heightFt+(house.soffitFt-offset)*house.roofPitch/12;
 const {roofTop}=woodAttachmentTargets(preview);
 const reference=config.shape==='gable'?config.width/2:0;
 const clearHeight=bearingTop-roofTop(reference);
 if(clearHeight<=0)return null;
 return {...preview,clearHeight};
}
// One actual surface elevation for viewer, CAD and takeoff. A surface is NOT
// approval to bear on decking/slab; independent supporting load path required.
export function planStudioWoodRoof(project:Pick<ConsultationProject,'values'|'coverFamily'>):StudioWoodReview|null{
 if(!studioWoodEnabled(project.values))return null;
 const values={...project.values},c=readWoodRoof(values),issues:string[]=[];
 if(project.coverFamily!=='none')return {values,model:null,issues:['Wood roof and Renaissance cover are both selected. Choose one cover system before reviewing wood geometry or material quantities.']};
 let stairs:ReturnType<typeof buildDeckModel>['stairPlacements']=[];
 let polygon:DeckPoint[]|null=null;delete values.woodSurfaceSignature;
 if(c.base==='deck'){
  const tier=values.woodDeckTier==='lower'?'lower':'main',deck=tier==='lower'?buildLowerTierDeckModel(values):buildDeckModel(values);
  if(!deck)return {values,model:null,issues:['Selected lower deck tier does not exist. Select an actual support surface.']};
  stairs=deck.stairPlacements;polygon=deck.points;values.woodBaseY=Math.max(.35,Math.min(26,Number(tier==='lower'?(values.lowerDeckHeight??values.deckHeight??5):(values.deckHeight??5))));values.woodSurfaceSignature=JSON.stringify(['deck',tier,polygon,values.woodBaseY]);
 }else if(c.base==='concrete'){
  const plan=planSiteConcrete(values),area=plan.areas.find(a=>a.id===values.woodConcreteId);
  if(!area||!plan.canQuantify)return {values,model:null,issues:['Select a valid drawn concrete area for the wood structure. Existing slab bearing must be independently checked.']};
  polygon=area.points;values.woodBaseY=area.elevationFt;values.woodSurfaceSignature=JSON.stringify(['concrete',area.id,polygon,area.elevationFt]);
 }
 if(!Number.isFinite(Number(values.woodBaseY??0))||Math.abs(Number(values.woodBaseY??0))>30)return {values,model:null,issues:['Selected base elevation is outside the supported -30 to +30 ft modeling range. No clamped geometry or quantities generated.']};
 if(c.mount!=='freestanding'){const walls=planHouseWalls(buildDeckModel(values),values);values.woodSurfaceSignature=JSON.stringify([values.woodSurfaceSignature??'',walls]);}
 const resolved=resolveWoodMemberSchedule(values);if(resolved.matched)Object.assign(values,resolved.values);
 const model=planWoodRoof(values);
 if(c.mount==='wall'||c.mount==='fascia'){
  const need=Math.max(...woodAttachmentTargets(model.config).seats),available=readHouseSettings(values).wallHeightFt;
  if(need>available+1e-6)issues.push('Requested bearing is '+(need-available).toFixed(2)+' ft above the drawn house wall. In House and deck elevation, enter the measured wall height or adjust the planned deck height, roof clearance or pitch.');
 }
 if(c.mount!=='freestanding'&&c.shape==='lean-to'){
  const ledger=model.parts.find(p=>p.kind==='ledger'||p.kind==='existing-bearing');if(ledger){const lo=Math.min(...ledger.vertices.map(v=>v[1])),hi=Math.max(...ledger.vertices.map(v=>v[1]));const hs=readHouseSettings(values),offset=c.mount==='fascia'?hs.soffitFt:c.mount==='roofline'?readWoodAttachment(values).rooflineOffsetFt??NaN:0;const candidates=planHouseWalls(buildDeckModel(values),values).filter(w=>Math.abs(w.from[1]+offset-c.z)<1e-6&&Math.abs(w.to[1]+offset-c.z)<1e-6&&w.outward[1]<-.99&&Math.min(w.from[0],w.to[0])<=c.x+1e-6&&Math.max(w.from[0],w.to[0])>=c.x+c.width-1e-6&&lo>=0&&(c.mount==='roofline'||hi<=w.heightFt+1e-6));
  const suitable=candidates.some(w=>!w.openings.some(o=>{const x=w.from[0]+(w.to[0]-w.from[0])/w.lengthFt*o.stationFt;return x+o.widthFt/2>c.x&&x-o.widthFt/2<c.x+c.width&&o.bottomFt<hi&&o.bottomFt+o.heightFt>lo;}));if(!suitable)issues.push('Wall ledger does not align with a complete drawn rear house wall free of conflicting openings at this height. Review measured attachment plane; no backing approval.');}
 }
 if(c.mount!=='freestanding'&&c.shape==='gable'&&model.parts.length){const offset=c.mount==='fascia'?readHouseSettings(values).soffitFt:c.mount==='roofline'?readWoodAttachment(values).rooflineOffsetFt??NaN:0;const matches=planHouseWalls(buildDeckModel(values),values).some(w=>Math.abs(w.from[1]+offset-c.z)<1e-6&&Math.abs(w.to[1]+offset-c.z)<1e-6&&Math.min(w.from[0],w.to[0])<=c.x+1e-6&&Math.max(w.from[0],w.to[0])>=c.x+c.width-1e-6);if(!matches)issues.push('Surveyed gable bearing plane does not align with the drawn house facade/offset. Reconcile survey before issuing connection details.');}
 if(polygon){for(const post of model.parts.filter(p=>p.kind==='post')){
  // Test complete post base footprint against selected support surface, not
  // just the center. Also sample each side for concave polygons.
  const lo=Math.min(...post.vertices.map(v=>v[1])),pts=post.vertices.filter(v=>Math.abs(v[1]-lo)<1e-8).map(v=>({x:v[0],y:v[2]}));
  const center={x:pts.reduce((n,p)=>n+p.x,0)/pts.length,y:pts.reduce((n,p)=>n+p.y,0)/pts.length};
  for(const stair of stairs){
   const a=stair.start,b=stair.end;if(!a||!b)continue;
   const dx=b.x-a.x,dz=b.y-a.y,L=Math.hypot(dx,dz);if(!L)continue;
   const ux=dx/L,uz=dz/L,half=(Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)))/2+postWrapFt(model.config.postWrap,values);
   const station=(center.x-a.x)*ux+(center.y-a.y)*uz,normal=Math.abs((center.x-a.x)*uz-(center.y-a.y)*ux),extent=half*(Math.abs(ux)+Math.abs(uz));
   if(station+extent>1e-5&&station-extent<L-1e-5&&normal<=extent+1e-5)issues.push(post.id+' occupies the stair opening on edge '+((stair.edgeIndex??0)+1)+'. In Wood structure, change beam support layout or record a reviewed clear-front transfer.');
  }
  if(!pts.every((p,i)=>{const q=pts[(i+1)%pts.length];return segmentInWoodSurface(polygon!,p,q);}))issues.push(`${post.id} bearing footprint extends beyond the selected ${c.base} surface. Reposition or review an independent support.`);
 }}
 return {values,model,issues:[...new Set([...model.issues,...issues])]};
}
