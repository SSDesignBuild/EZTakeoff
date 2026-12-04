import {useHouseRepair} from '../useHouseRepair';
import {useContext} from 'react';
import {PrivateDepthContext} from '../../lib/houseFacadeRelief';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { PhotoHouse3D } from './PhotoHouse3D';
import { retainedSections, type PhotoHouse } from '../../lib/photoHouseModel';

export default function PhotoHousePreview({house,photoUrl,projectId}:{house:PhotoHouse;photoUrl:string;projectId:string}){
 const repairUrl=useHouseRepair(projectId,photoUrl,house);
 const privateDepth=useContext(PrivateDepthContext);
 const depth=Math.max(1,...retainedSections(house).map(s=>s.depthFt??house.depth));
 const extent=Math.max(house.width,house.height+house.rise,depth);
 return <div className="photo-house-preview" aria-label="Orbit the reconstructed house">
  <Canvas frameloop="demand" dpr={[1,1.5]} shadows gl={{preserveDrawingBuffer:true}} camera={{position:[2,1.15,3.5],fov:32}}>
   <ambientLight intensity={.72}/><hemisphereLight args={['#e4ebf2','#b8afa0',.78]}/>
   <directionalLight position={[3,6,4]} intensity={1.5} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
    shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5}/>
   <group scale={2.2/extent}><group position={[-house.width/2,-(house.height+house.rise)/2,depth/2]}>
    <mesh name="house-preview-ground" rotation={[-Math.PI/2,0,0]} position={[house.width/2,-.035,-depth/2]} receiveShadow>
     <planeGeometry args={[Math.max(40,house.width+12),Math.max(40,depth+12)]}/>
     <meshStandardMaterial color="#d8dedb" roughness={1}/>
    </mesh>
    <PhotoHouse3D house={house} photoUrl={photoUrl} repairUrl={repairUrl} depth={privateDepth?.url===photoUrl?privateDepth.field:null}/>
   </group></group>
   <OrbitControls makeDefault enablePan={false} minDistance={1} maxDistance={12}/>
  </Canvas>
 </div>;
}
