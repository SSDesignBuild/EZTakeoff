import {Line} from '@react-three/drei';
import {woodAttachmentTargets,type WoodRoofPlan,type WoodPoint} from '../../lib/woodRoofModel';
import {useMemo} from 'react';
import {DoubleSide} from 'three';
import type {ConsultationProject} from '../../lib/consultationProject';
import {planStudioWoodRoof,polycarbonateConceptFaces,studioWoodAttachmentPreview} from '../../lib/studioWoodRoof';
import {readWoodLayers} from '../../lib/woodRoofLayers';
import {WoodParts3D} from './WoodParts3D';
import {WoodRoofCoordination3D} from './WoodRoofCoordination3D';
function SurveyRoofOutline({model,values}:{model:WoodRoofPlan;values:ConsultationProject['values']}){
 const preview=studioWoodAttachmentPreview(values,model.config);
 const c=preview??model.config,{roofTop}=woodAttachmentTargets(c),xs=c.shape==='gable'?[0,c.width/2,c.width]:[0,c.width];
 const point=(x:number,z:number):WoodPoint=>[c.x+x,roofTop(c.shape==='gable'?x:z),c.z+z];
 const lines=[...xs.map(x=>[point(x,0),point(x,c.depth)]),...[0,c.depth].map(z=>xs.map(x=>point(x,z)))];
 const panels=xs.slice(1).map((right,i)=>{
  const left=xs[i];
  return new Float32Array([point(left,0),point(left,c.depth),point(right,c.depth),
   point(left,0),point(right,c.depth),point(right,0)].flat());
 });
 return <group name="Roof attachment concept · survey pending">
  {preview&&panels.map((positions,i)=><mesh key={i}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
    <meshBasicMaterial color="#80694f" transparent opacity={.62} side={DoubleSide} depthWrite={false}/>
  </mesh>)}
  {lines.map((points,i)=><Line key={i} points={points} color="#aa873e" lineWidth={2} dashed dashSize={.4} gapSize={.18}/>)}
 </group>;
}
export function StudioWoodRoof3D({project,center,lightingPreview=false}:{project:ConsultationProject;center:[number,number];lightingPreview?:boolean}){
 const review=useMemo(()=>planStudioWoodRoof(project),[project.values,project.coverFamily]);
 const concept=useMemo(()=>review?.model?polycarbonateConceptFaces(review.model,review.values):[],[review]);
 if(!review?.model)return null;
 const d=readWoodLayers(review.values),color=d.polyColor==='Bronze'?'#957f61':d.polyColor==='Ice White'?'#e1e7e8':'#b4d3dc';
 return <group position={[-center[0],0,-center[1]]} name="wood-roof-review">
  {review.model.parts.length?<WoodParts3D parts={review.model.parts}/>:<SurveyRoofOutline model={review.model} values={review.values}/>}
  {concept.map((face,i)=><mesh key={i} name={'polycarbonate-concept-roof-'+i} userData={{visualOnly:true,roofFace:review.model?.faces[i]?.id}} receiveShadow>
   <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array([face[0],face[1],face[2],face[0],face[2],face[3]].flat()),3]}/></bufferGeometry>
   <meshStandardMaterial color={color} transparent opacity={.66} side={DoubleSide} depthWrite={false} roughness={.38}/>
  </mesh>)}
  <WoodRoofCoordination3D model={review.model} values={review.values} lightingPreview={lightingPreview}/>
 </group>;
}
