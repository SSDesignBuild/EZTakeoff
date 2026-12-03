import { Component, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { SRGBColorSpace, Texture, TextureLoader } from 'three';
import { generateHouseDepth, readHouseDepth, type HouseDepth } from '../lib/houseDepth';
import { houseDepthSurface, PHOTO_CAMERA_DISTANCE, PHOTO_CAMERA_FOV } from '../lib/houseDepthSurface';

const maxTurn=.30;

function Surface({field,url,angle}:{field:HouseDepth;url:string;angle:{value:number}}){
 const size=useThree(state=>state.size);
 const invalidate=useThree(state=>state.invalidate);
 const surface=useMemo(()=>houseDepthSurface(field,size.width/Math.max(1,size.height)),[field,size.width,size.height]);
 const [texture,setTexture]=useState<Texture|null>(null),[failed,setFailed]=useState(false);
 const controls=useRef<ComponentRef<typeof OrbitControls>>(null);
 useEffect(()=>()=>surface.dispose(),[surface]);
 useEffect(()=>{
  let active=true;
  const image=new TextureLoader().load(url,loaded=>{
   if(!active)return;
   loaded.colorSpace=SRGBColorSpace;
   setTexture(loaded);invalidate();
  },undefined,()=>{if(active)setFailed(true);});
  return ()=>{active=false;image.dispose();};
 },[url,invalidate]);
 useEffect(()=>{
  controls.current?.setAzimuthalAngle(angle.value);
  controls.current?.setPolarAngle(Math.PI/2);
  invalidate();
 },[angle,invalidate]);
 if(failed||!surface.index?.count)throw Error('The photo surface could not be displayed.');
 return <>
  {texture&&<mesh geometry={surface}><meshBasicMaterial map={texture} toneMapped={false}/></mesh>}
  <OrbitControls ref={controls} makeDefault enablePan={false} enableZoom={false}
   minAzimuthAngle={-maxTurn} maxAzimuthAngle={maxTurn} minPolarAngle={Math.PI/2-.17} maxPolarAngle={Math.PI/2+.17}/>
 </>;
}

class PreviewBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<p role="status">The 3D preview could not be displayed. Reopen it in a browser with WebGL support.</p>:this.props.children;}
}

type PreviewProps={projectId:string;photoUrl:string;onDepthReady?:(field:HouseDepth)=>void};
function LocalPreview({projectId,photoUrl,onDepthReady}:PreviewProps){
 const [field,setField]=useState<HouseDepth|null>(null);
 const [phase,setPhase]=useState<'restoring'|'idle'|'generating'|'ready'>('restoring');
 const [status,setStatus]=useState('Checking for a saved preview…');
 const [angle,setAngle]=useState({value:0});
 const task=useRef<AbortController|null>(null);
 useEffect(()=>{
  let active=true;
  readHouseDepth(projectId,photoUrl).then(saved=>{
   if(active){setField(saved);if(saved)onDepthReady?.(saved);setPhase(saved?'ready':'idle');setStatus(saved?'Saved preview restored.':'');}
  }).catch(()=>{
   if(active){setPhase('idle');setStatus('Could not read the saved preview on this device.');}
  });
  return ()=>{active=false;task.current?.abort();task.current=null;};
 },[projectId,photoUrl]);
 async function generate(){
  if(task.current)return;
  const controller=new AbortController();
  task.current=controller;setPhase('generating');setStatus('Preparing on-device rendering…');
  try{
   const result=await generateHouseDepth(projectId,photoUrl,controller.signal,message=>{
    if(!controller.signal.aborted)setStatus(message);
   });
   if(controller.signal.aborted)return;
   setField(result);onDepthReady?.(result);setPhase('ready');setStatus('Preview saved on this device.');
  }catch(error){
   if(controller.signal.aborted)return;
   setPhase('idle');setStatus(error instanceof Error?error.message:'Could not generate the preview.');
  }finally{if(task.current===controller)task.current=null;}
 }
 function cancel(){
  task.current?.abort();task.current=null;
  setPhase('idle');setStatus('Generation canceled.');
 }
 return <section className="photo-house-builder" aria-label="Photo depth preview">
  <h3>Photo depth preview</h3>
  <p>Explore the visible surfaces in the property photo. Depth is estimated for visualization. The measured house supplies dimensions for the drawings and estimate.</p>
  {phase==='idle'&&<><p>Processing stays on this device. The first run downloads about 41 MB of rendering tools.</p>
   <button type="button" className="primary-btn" onClick={generate}>Generate 3D photo preview</button></>}
  {phase==='generating'&&<div className="photo-house-actions"><button className="ghost-btn" type="button" onClick={cancel}>Cancel generation</button></div>}
  {status&&<p role="status">{status}</p>}
  {field&&<p>Choose “Use house in Studio” in the house editor to see this relief on the calibrated walls in your design and presentation.</p>}
  {field&&<PreviewBoundary>
   <div className="photo-house-preview" aria-label="Interactive photo depth surface">
    <Canvas frameloop="demand" dpr={[1,1.5]} gl={{preserveDrawingBuffer:true}} camera={{position:[0,0,PHOTO_CAMERA_DISTANCE],fov:PHOTO_CAMERA_FOV}}
     fallback={<p>WebGL is required to display the 3D preview.</p>}>
     <Surface field={field} url={photoUrl} angle={angle}/>
    </Canvas>
   </div>
   <div className="photo-house-actions">
    <button type="button" className="ghost-btn" onClick={()=>setAngle({value:-maxTurn})}>View from left</button>
    <button type="button" className="ghost-btn" onClick={()=>setAngle({value:0})}>Front view</button>
    <button type="button" className="ghost-btn" onClick={()=>setAngle({value:maxTurn})}>View from right</button>
   </div>
  </PreviewBoundary>}
 </section>;
}

export default function HouseDepthPreview(props:PreviewProps){
 if(!props.photoUrl.startsWith('blob:'))return null;
 return <LocalPreview key={JSON.stringify([props.projectId,props.photoUrl])} {...props}/>;
}
