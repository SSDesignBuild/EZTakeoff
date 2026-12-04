import type {DeckModel} from './deckModel';
import {stairFlightFrame,type StairRailPoint3D} from './stairRailVisualGeometry';

type Values=Record<string,string|number|boolean>;
export type GraspableHandrailSide='left'|'right'|'both';
export type GraspableHandrailColor='black'|'white'|'bronze';
export interface GraspableHandrailRun{
 id:string;placementIndex:number;side:'left'|'right';
 from:StairRailPoint3D;to:StairRailPoint3D;
 lengthFt:number;/** Actual unsupported visual stations, not an approved bracket schedule. */
 supportStationsFt:number[];
}
export interface GraspableHandrailPlan{
 enabled:boolean;side:GraspableHandrailSide;color:GraspableHandrailColor;
 runs:GraspableHandrailRun[];linearFt:number;issues:string[];
}
const flag=(value:unknown)=>value===true||value==='true';
const round=(value:number)=>Math.round(value*1000000)/1000000;
/** A separate 1.5-in round rail, 36 in above the modeled stair nose plane.
 * It is a dimensional sales layout. Final bracket, return, post anchorage and
 * jurisdiction details require the selected handrail system and site review. */
export function planGraspableStairHandrails(model:DeckModel,values:Values,
 deckHeightFt:number,center:readonly [number,number]=[0,0]):GraspableHandrailPlan{
 const enabled=flag(values.graspableHandrailEnabled);
 const rawSide=String(values.graspableHandrailSide??'left');
 const side:GraspableHandrailSide=['left','right','both'].includes(rawSide)?rawSide as GraspableHandrailSide:'left';
 const rawColor=String(values.graspableHandrailColor??'black');
 const color:GraspableHandrailColor=['black','white','bronze'].includes(rawColor)?rawColor as GraspableHandrailColor:'black';
 const empty:GraspableHandrailPlan={enabled,side,color,runs:[],linearFt:0,issues:[]};
 if(!enabled)return empty;
 const issues:string[]=[];
 if(rawSide!==side)issues.push('Select a supported graspable handrail side.');
 if(rawColor!==color)issues.push('Select black, white or bronze graspable handrail finish.');
 if(model.stairPlacements.length===0)return {...empty,issues:[...issues,'Place a stair flight before pricing a graspable handrail.']};
 const selectedSides:('left'|'right')[]=side==='both'?['left','right']:[side];
 const runs:GraspableHandrailRun[]=[];
 for(const [placementIndex,placement] of model.stairPlacements.entries()){
  if(placement.edgeIndex===null)continue;
  const frame=stairFlightFrame(model,placement,center);if(!frame)continue;
  const risers=placement.destination?.risers??model.stairRisers;
  const treads=placement.destination?.treads??model.stairTreadsPerRun;
  const runFt=placement.destination?.runFt??model.stairRunFt;
  if(risers<=0||treads<=0||runFt<=0)continue;
  const descent=(deckHeightFt-(placement.destination?.elevationFt??0))/risers*treads;
  const inset=Math.min(.55,Math.max(.22,frame.widthFt/3));
  for(const chosen of selectedSides){
   const cross=(chosen==='left'?-1:1)*(frame.widthFt/2-inset);
   const x=frame.originX+Math.cos(frame.yaw)*cross;
   const z=frame.originZ-Math.sin(frame.yaw)*cross;
   const from:StairRailPoint3D=[x,deckHeightFt+3,z];
   const to:StairRailPoint3D=[x+frame.outwardX*runFt,deckHeightFt-descent+3,z+frame.outwardZ*runFt];
   const count=Math.max(1,Math.ceil(runFt/6));
   runs.push({id:`graspable-${placement.sourceIndex??placementIndex}-${chosen}`,
    placementIndex,side:chosen,from,to,lengthFt:round(Math.hypot(runFt,descent)),
    supportStationsFt:Array.from({length:count+1},(_,index)=>runFt*index/count)});
  }
 }
 if(!runs.length)issues.push('No placed stair flight has a measurable graspable handrail run.');
 return {enabled,side,color,runs,linearFt:round(runs.reduce((sum,run)=>sum+run.lengthFt,0)),issues};
}

/** Only a verified municipality receives an automatic code trigger here.
 * Clarksville: https://clarksvilletn.gov/1453/Frequently-Asked-Questions
 * Other jurisdictions retain an explicit local-code review without a guessed threshold. */
export function graspableHandrailCodeReview(address:string,model:DeckModel,plan:GraspableHandrailPlan):string[]{
 if(model.stairPlacements.length===0)return [];
 if(/\bclarksville(?:,\s*|\s+)(?:TN|Tennessee)\b/i.test(address)){
  return model.stairPlacements.some(p=>(p.destination?.risers??model.stairRisers)>=4)&&!plan.runs.length?
   ['Clarksville, Tennessee publishes a handrail requirement for flights with four or more risers. Add a graspable handrail or verify an approved existing one.'] : [];
 }
 return ['Confirm the governing stair handrail trigger, continuity, returns and support detail with the project jurisdiction.'];
}
