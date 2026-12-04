import {Line} from '@react-three/drei';
import {woodAttachmentTargets,type WoodRoofPlan,type WoodPoint} from '../../lib/woodRoofModel';
import {useEffect,useMemo} from 'react';
import {BufferGeometry,DoubleSide,Float32BufferAttribute} from 'three';
import type {ConsultationProject} from '../../lib/consultationProject';
import {planStudioWoodRoof,polycarbonateConceptFaces,studioWoodAttachmentPreview} from '../../lib/studioWoodRoof';
import {readWoodLayers} from '../../lib/woodRoofLayers';
import {WoodParts3D} from './WoodParts3D';
import {WoodRoofCoordination3D} from './WoodRoofCoordination3D';
function PergolaConceptRoofFace({face,color,index,faceId}:{face:WoodPoint[];color:string;index:number;faceId?:string}){
 const geometry=useMemo(()=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute([
   ...face[0],...face[1],...face[2],...face[0],...face[2],...face[3],
  ],3));
  g.computeVertexNormals();
  return g;
 },[face]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 const length=Math.hypot(face[1][0]-face[0][0],face[1][2]-face[0][2]);
 const seams=Math.max(0,Math.floor(length/(23.625/12)));
 const at=(a:WoodPoint,b:WoodPoint,t:number):WoodPoint=>[
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+.014,a[2]+(b[2]-a[2])*t,
 ];
 return <group name={'polycarbonate-concept-roof-'+index} userData={{visualOnly:true,roofFace:faceId}}>
  <mesh name={'polycarbonate-concept-surface-'+index} geometry={geometry}
    userData={{visualOnly:true,roofFace:faceId}} receiveShadow>
   <meshPhysicalMaterial color={color} transparent opacity={color==='#b4d3dc'?.76:.84}
     side={DoubleSide} depthWrite={false} roughness={.26} metalness={0} clearcoat={.32}/>
  </mesh>
  {Array.from({length:seams},(_,i)=>{
   const t=(i+1)*(23.625/12)/length;if(t>=.999)return null;
   return <Line key={i} points={[at(face[0],face[1],t),at(face[3],face[2],t)]}
     color={color==='#b4d3dc'?'#607982':'#777d7e'} lineWidth={1.1}/>;
  })}
 </group>;
}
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
  {concept.map((face,i)=><PergolaConceptRoofFace key={i} face={face} index={i}
    faceId={review.model?.faces[i]?.id} color={color}/>)}
  <WoodRoofCoordination3D model={review.model} values={review.values} lightingPreview={lightingPreview}/>
 </group>;
}
