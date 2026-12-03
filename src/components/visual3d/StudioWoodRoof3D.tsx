import {Line} from '@react-three/drei';
import {woodAttachmentTargets,type WoodRoofPlan,type WoodPoint} from '../../lib/woodRoofModel';
import {useMemo} from 'react';
import type {ConsultationProject} from '../../lib/consultationProject';
import {planStudioWoodRoof} from '../../lib/studioWoodRoof';
import {WoodParts3D} from './WoodParts3D';
import {WoodRoofCoordination3D} from './WoodRoofCoordination3D';
function SurveyRoofOutline({model}:{model:WoodRoofPlan}){
 const c=model.config,{roofTop}=woodAttachmentTargets(c),xs=c.shape==='gable'?[0,c.width/2,c.width]:[0,c.width];
 const point=(x:number,z:number):WoodPoint=>[c.x+x,roofTop(c.shape==='gable'?x:z),c.z+z];
 const lines=[...xs.map(x=>[point(x,0),point(x,c.depth)]),...[0,c.depth].map(z=>xs.map(x=>point(x,z)))];
 return <group name="Requested roof envelope · field survey pending">{lines.map((points,i)=><Line key={i} points={points} color="#aa873e" lineWidth={2} dashed dashSize={.4} gapSize={.18}/>)}</group>;
}
export function StudioWoodRoof3D({project,center,lightingPreview=false}:{project:ConsultationProject;center:[number,number];lightingPreview?:boolean}){const review=useMemo(()=>planStudioWoodRoof(project),[project.values,project.coverFamily]);if(!review?.model)return null;return <group position={[-center[0],0,-center[1]]} name="wood-roof-review">{review.model.parts.length?<WoodParts3D parts={review.model.parts}/>:<SurveyRoofOutline model={review.model}/>}<WoodRoofCoordination3D model={review.model} values={review.values} lightingPreview={lightingPreview}/></group>;}
