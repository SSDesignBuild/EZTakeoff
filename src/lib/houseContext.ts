import type {DeckModel} from './deckModel';
type Values=Record<string,string|number|boolean>;
export const HOUSE_SIDINGS=['lap-fiber-cement','brick','stucco','vinyl','board-and-batten'] as const;
export type HouseSiding=typeof HOUSE_SIDINGS[number];
const num=(v:unknown,d:number,min:number,max:number)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
const color=(v:unknown,d:string)=>/^#[0-9a-f]{6}$/i.test(String(v))?String(v):d;
export interface HouseOpening {measurement?:'photo-inferred'|'field-verified';kind:'door'|'window';stationFt:number;widthFt:number;bottomFt:number;heightFt:number;}
export interface HouseWall {edgeIndex:number;from:[number,number];to:[number,number];lengthFt:number;originalLengthFt:number;extensionStartFt:number;extensionEndFt:number;outward:[number,number];heightFt:number;openings:HouseOpening[];rejected:number;}
export function houseWallPlanReference(wall:HouseWall,depthFt:number,soffitFt:number){
 const station=(distance:number,offset:number)=>({
  x:wall.from[0]+(wall.to[0]-wall.from[0])*distance/wall.lengthFt+wall.outward[0]*offset,
  y:wall.from[1]+(wall.to[1]-wall.from[1])*distance/wall.lengthFt+wall.outward[1]*offset,
 });
 return {edgeIndex:wall.edgeIndex,from:station(0,0),to:station(wall.lengthFt,0),
  roof:[station(0,-soffitFt),station(wall.lengthFt,-soffitFt),station(wall.lengthFt,depthFt),station(0,depthFt)],
  openings:wall.openings.map(o=>({kind:o.kind,measurement:o.measurement,from:station(o.stationFt-o.widthFt/2,0),to:station(o.stationFt+o.widthFt/2,0)}))};
}
export function readHouseSettings(values:Values){return {enabled:values.houseContextEnabled===true||values.houseContextEnabled==='true',siding:HOUSE_SIDINGS.includes(values.houseSiding as HouseSiding)?values.houseSiding as HouseSiding:'lap-fiber-cement',sidingColor:color(values.houseSidingColor,'#d8d5cb'),soffitColor:color(values.houseSoffitColor,'#f1f0e9'),roofColor:color(values.houseRoofColor,'#47484a'),roofMaterial:values.houseRoofMaterial==='metal'?'metal':'shingle',wallHeightFt:num(values.houseWallHeightFt,Math.max(8,Number(values.deckHeight||0)+9),8,35),fasciaIn:num(values.houseFasciaIn,6,3,12),soffitFt:num(values.houseSoffitFt,1.5,0,4),roofDepthFt:num(values.houseRoofDepthFt,6,2,20),roofPitch:num(values.houseRoofPitch,4,0,12)};}
export function readHouseOpeningMap(values:Values):Record<string,Partial<HouseOpening>[]> {try{const parsed=JSON.parse(String(values.houseOpenings??'{}'));return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?Object.fromEntries(Object.entries(parsed).filter(([k,v])=>/^\d+$/.test(k)&&Array.isArray(v)).map(([k,v])=>[k,(v as unknown[]).filter((a):a is Partial<HouseOpening>=>!!a&&typeof a==='object'&&!Array.isArray(a)).slice(0,12)])):{};}catch{return {};}}
export function readHouseExtensionMap(values:Values):Record<string,{startFt:number;endFt:number}>{try{const parsed=JSON.parse(String(values.houseExtensions??'{}'));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {};return Object.fromEntries(Object.entries(parsed).filter(([k,v])=>/^\d+$/.test(k)&&v&&typeof v==='object').map(([k,v])=>{const e=v as Record<string,unknown>;return [k,{startFt:num(e.startFt,0,0,40),endFt:num(e.endFt,0,0,40)}];}));}catch{return {};}}
export function planHouseWalls(model:DeckModel,values:Values):HouseWall[]{
 const settings=readHouseSettings(values);if(!settings.enabled)return [];
 const signed=model.points.reduce((n,p,i)=>{const q=model.points[(i+1)%model.points.length];return n+p.x*q.y-q.x*p.y;},0);
 const saved=readHouseOpeningMap(values),extensions=readHouseExtensionMap(values);
 return model.edgeSegments.filter(e=>model.houseEdgeIndices.includes(e.index)).map(e=>{
  const dx=e.end.x-e.start.x,dy=e.end.y-e.start.y,L=Math.hypot(dx,dy)||1,sign=signed>=0?1:-1;
  const ex=extensions[String(e.index)]??{startFt:0,endFt:0},full=L+ex.startFt+ex.endFt;
  const openings:HouseOpening[]=[],raw=Array.isArray(saved[String(e.index)])?saved[String(e.index)].slice(0,12):[];let rejected=0;
  for(const item of raw){if(!item||!['door','window'].includes(String(item.kind))){rejected++;continue;}
   const door=item.kind==='door',w=num(item.widthFt,door?3:4,.5,12),h=num(item.heightFt,door?6.67:3,.5,10),x=num(item.stationFt,L/2,-ex.startFt,L+ex.endFt)+ex.startFt,z=num(item.bottomFt,Number(values.deckHeight||0)+(door?0:3),0,settings.wallHeightFt);
   if(x-w/2<.05||x+w/2>full-.05||z+h>settings.wallHeightFt-.05||openings.some(a=>Math.abs(x-a.stationFt)<(a.widthFt+w)/2+.05&&z<a.bottomFt+a.heightFt+.05&&z+h>a.bottomFt-.05)){rejected++;continue;}
   openings.push({kind:door?'door':'window',stationFt:x,widthFt:w,bottomFt:z,heightFt:h,
    ...(item.measurement==='photo-inferred'||item.measurement==='field-verified'?{measurement:item.measurement}:{})});
  }
  return {edgeIndex:e.index,from:[e.start.x-dx/L*ex.startFt,e.start.y-dy/L*ex.startFt],to:[e.end.x+dx/L*ex.endFt,e.end.y+dy/L*ex.endFt],lengthFt:full,originalLengthFt:L,extensionStartFt:ex.startFt,extensionEndFt:ex.endFt,outward:[sign*dy/L,-sign*dx/L],heightFt:settings.wallHeightFt,openings,rejected};
 });
}
