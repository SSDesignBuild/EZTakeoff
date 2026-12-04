import type {DeckInputs,StairPlacement} from './deckModel';
import type {DeckPoint} from './types';
import {slabOutline,type SlabCorner} from './siteConcreteOutline';

export type StairDestinationKind='lower-deck'|'drawn-concrete'|'bare-ground-pad'|'existing-concrete'|'unresolved';
export interface StairDestination {
 kind:StairDestinationKind;
 id?:string;
 /** Finished top of the receiving surface relative to the scene grade datum. */
 elevationFt:number;
 riseFt:number;
 risers:number;
 treads:number;
 runFt:number;
}
type Surface={kind:'lower-deck'|'drawn-concrete';id:string;elevationFt:number;points:DeckPoint[]};
type Resolved={placements:StairPlacement[];issues:string[];warnings:string[]};
const TREAD_DEPTH_FT=11/12;
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const metric=(heightFt:number,elevationFt:number):Omit<StairDestination,'kind'|'id'>=>{
 const riseFt=heightFt-elevationFt,risers=Math.max(1,Math.ceil(riseFt*12/7.5)),treads=Math.max(1,risers-1);
 return {elevationFt,riseFt,risers,treads,runFt:treads*TREAD_DEPTH_FT};
};
function polygon(raw:unknown):DeckPoint[]{
 if(!Array.isArray(raw)||raw.length<3||raw.length>128)return [];
 const corners:SlabCorner[]=raw.map(p=>({
  x:Number(p?.x),y:Number(p?.y),
  ...(p?.bowFt!==undefined?{bowFt:Number(p.bowFt)}:{}),
  ...(p?.roundFt!==undefined?{roundFt:Number(p.roundFt)}:{}),
  ...(p?.curveControl?{curveControl:{x:Number(p.curveControl.x),y:Number(p.curveControl.y)}}:{})
 }));
 if(!corners.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&
  (p.bowFt===undefined||Number.isFinite(p.bowFt))&&
  (p.roundFt===undefined||Number.isFinite(p.roundFt))&&
  (!p.curveControl||(Number.isFinite(p.curveControl.x)&&Number.isFinite(p.curveControl.y)))))return [];
 const last=corners[corners.length-1];
 if(corners.length>3&&Math.hypot(corners[0].x-last.x,corners[0].y-last.y)<1e-7)corners.pop();
 return slabOutline(corners);
}
function drawnConcrete(raw:unknown):Surface[]{
 try{
  const data=typeof raw==='string'?JSON.parse(raw):raw;
  if(!Array.isArray(data))return [];
  return data.flatMap((area:Record<string,unknown>)=>{
   const points=polygon(area?.points),elevationFt=Number(area?.elevationFt);
   return area&&typeof area.id==='string'&&area.id&&points.length>=3&&finite(elevationFt)?
    [{kind:'drawn-concrete' as const,id:area.id,elevationFt,points}]:[];
  });
 }catch{return [];}
}
function contains(points:readonly DeckPoint[],p:DeckPoint){
 let inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[i],b=points[j],cross=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
  if(Math.abs(cross)<1e-6&&p.x>=Math.min(a.x,b.x)-1e-6&&p.x<=Math.max(a.x,b.x)+1e-6&&p.y>=Math.min(a.y,b.y)-1e-6&&p.y<=Math.max(a.y,b.y)+1e-6)return true;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
/** A receiving surface must cover the full stair width just beyond the toe. */
function receives(points:readonly DeckPoint[],placement:StairPlacement,runFt:number,winding:number){
 if(!placement.start||!placement.end)return false;
 const start=placement.start,end=placement.end,dx=end.x-start.x,dy=end.y-start.y,width=Math.hypot(dx,dy);
 if(width<.1)return false;
 const nx=(winding>=0?dy:-dy)/width,ny=(winding>=0?-dx:dx)/width;
 return [.04,.5,.96].every(u=>[.08,.35].every(extra=>contains(points,{
  x:start.x+dx*u+nx*(runFt+extra),y:start.y+dy*u+ny*(runFt+extra)})));
}
/** Resolve only visible drawn destinations. An unresolved flight keeps provisional
 * geometry for editing but must block its final quantity/quote downstream. */
export function resolveStairDestinations(points:DeckPoint[],placements:StairPlacement[],inputs:DeckInputs,
 tier:'main'|'lower',lowerPoints:DeckPoint[]=[]):Resolved{
 const issues:string[]=[],warnings:string[]=[],heightFt=Number(inputs.deckHeight??0);
 const winding=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;},0);
 const lowerHeightFt=Number(inputs.lowerDeckHeight??0);
 const selected=String(inputs.stairLandingSurface??'unknown');
 const surfaces:Surface[]=[...(tier==='main'&&lowerPoints.length>=3&&finite(lowerHeightFt)?
  [{kind:'lower-deck' as const,id:'lower-deck',elevationFt:lowerHeightFt,points:lowerPoints}]:[]),
  ...(selected==='site-plan'?drawnConcrete(inputs.siteConcreteAreas):[])];
 return {placements:placements.map((placement,index)=>{
  const label=(tier==='lower'?'Lower':'Main')+' stair '+((placement.sourceIndex??index)+1);
  const candidates=surfaces.filter(surface=>surface.elevationFt<heightFt-.1)
   .map(surface=>({surface,geometry:metric(heightFt,surface.elevationFt)}))
   .filter(candidate=>receives(candidate.surface.points,placement,candidate.geometry.runFt,winding))
   .sort((a,b)=>a.geometry.runFt-b.geometry.runFt||b.surface.elevationFt-a.surface.elevationFt);
  let destination:StairDestination;
  if(candidates.length){const {surface,geometry}=candidates[0];destination={...geometry,kind:surface.kind,id:surface.id};}
  else if(selected==='bare-ground-pad'||selected==='bare-ground')destination={...metric(heightFt,.055),kind:'bare-ground-pad'};
  else if(selected==='existing'){
   destination={...metric(heightFt,0),kind:'existing-concrete'};
   warnings.push(`${label}: verify the existing lower bearing elevation and clear landing footprint on site.`);
  }else{
   destination={...metric(Math.max(.1,heightFt),0),kind:'unresolved'};
   issues.push(`${label}: no lower deck or drawn concrete receives the full stair toe. Move the flight or receiving surface, or select the explicit ground pad/existing landing before quoting.`);
  }
  const enteredRise=Number(inputs.stairRise??0);
  if(destination.kind!=='unresolved'&&enteredRise>0&&Math.abs(enteredRise-destination.riseFt)>1/12)
   warnings.push(`${label}: the entered stair rise differs from the measured receiving elevation; the drawn destination controls this flight.`);
  return {...placement,landingProjection:destination.runFt,destination};
 }),issues,warnings};
}
