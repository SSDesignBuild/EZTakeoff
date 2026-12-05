import type {DeckModel} from '../../lib/deckModel';
import {planGraspableStairHandrails} from '../../lib/graspableStairHandrail';
import {Rod,type P2,type P3} from './Primitives';

type Values=Record<string,string|number|boolean>;
const finishColor={black:'#222629',white:'#f1f3f1',bronze:'#55463a'} as const;
/** Separate round stair handrail and dimensional support concept.
 * Selected supplier brackets and anchors remain to be verified. */
export function GraspableStairHandrail3D({model,values,center,deckHeight}:{
 model:DeckModel;values:Values;center:P2;deckHeight:number;
}){
 const plan=planGraspableStairHandrails(model,values,deckHeight,center);
 if(!plan.runs.length)return null;
 const color=finishColor[plan.color];
 return <group name={'graspable-stair-handrail-'+plan.color}>
  {plan.runs.map(run=>{
   const direction:[number,number,number]=[run.to[0]-run.from[0],run.to[1]-run.from[1],run.to[2]-run.from[2]];
   const horizontal=Math.hypot(direction[0],direction[2]);
   return <group key={run.id} name={run.id}>
    <Rod from={run.from} to={run.to} radius={.75/12} color={color} metalness={.16} segments={18}/>
    {run.supportStationsFt.map((station,index)=>{
     const t=station/Math.max(.001,horizontal);
     const top:P3=[run.from[0]+direction[0]*t,run.from[1]+direction[1]*t,run.from[2]+direction[2]*t];
     const foot:P3=[top[0],top[1]-3,top[2]];
     return <Rod key={index} from={foot} to={[top[0],top[1]-.11,top[2]]}
       radius={.65/12} color={color} metalness={.15} segments={12}/>;
    })}
  </group>;
  })}
 </group>;
}
