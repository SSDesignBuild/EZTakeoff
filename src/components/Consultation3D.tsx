import {useHouseRepair} from './useHouseRepair';
import {MatchedPropertyPhoto} from './visual3d/MatchedPropertyPhoto';
import {readPhotoHouse,type PhotoHouse} from '../lib/photoHouseModel';
import {StudioWoodRoof3D} from './visual3d/StudioWoodRoof3D';
import {studioWoodEnabled} from '../lib/studioWoodRoof';
import {HouseContext3D} from './visual3d/HouseContext3D';
import {PrivateDepthContext} from '../lib/houseFacadeRelief';
import type {HouseDepth} from '../lib/houseDepth';
import { Suspense,useContext,useEffect,useLayoutEffect,useMemo,useRef } from 'react';
import { Canvas,useFrame,useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { buildDeckModel, buildLowerTierDeckModel } from '../lib/deckModel';
import type { ConsultationProject } from '../lib/consultationProject';
import { getDeckVisualProduct, getCoverVisualProduct, getRailVisualProduct } from '../data/visualCatalog';
import { ManufacturerDeck3D } from './visual3d/ManufacturerDeck3D';
import { SiteConcrete3D } from './visual3d/SiteConcrete3D';
import { EveningSurfaceContext } from './visual3d/EveningSurfaceMaterial';
import { LightingAddons3D } from './visual3d/LightingAddons3D';
import { StudioCameraFit } from './visual3d/StudioCameraFit';
import { planSiteConcrete, siteConcreteSceneBounds } from '../lib/siteConcrete';
import {sceneLightingAt} from '../lib/solarLighting';
import {captureConstructionRenderPasses,type ClientRenderPassCapture} from '../lib/clientRenderPasses';

function PresentationSky({darkness}:{darkness:number}){
 const {gl,scene,invalidate}=useThree();
 useEffect(()=>{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const color=(day:string,night:string)=>new THREE.Color(day).lerp(new THREE.Color(night),darkness).getStyle();
  const sky=ctx.createLinearGradient(0,0,0,256);
  sky.addColorStop(0,color('#8cadc4','#18243b'));sky.addColorStop(.46,color('#e0e9e6','#65717c'));
  sky.addColorStop(.52,color('#e9dcc4','#8e7e74'));sky.addColorStop(1,color('#847e6e','#202c32'));
  ctx.fillStyle=sky;ctx.fillRect(0,0,512,256);
  const sun=ctx.createRadialGradient(160,88,2,160,88,52);
  sun.addColorStop(0,darkness>.7?'rgba(238,178,124,.25)':'#fff7e6');sun.addColorStop(1,'rgba(255,236,205,0)');
  ctx.fillStyle=sun;ctx.fillRect(105,30,110,118);
  const texture=new THREE.CanvasTexture(canvas);texture.mapping=THREE.EquirectangularReflectionMapping;texture.colorSpace=THREE.SRGBColorSpace;
  const generator=new THREE.PMREMGenerator(gl),env=generator.fromEquirectangular(texture);
  const oldSky=scene.background,oldEnv=scene.environment;
  scene.background=texture;scene.environment=env.texture;invalidate();
  return ()=>{scene.background=oldSky;scene.environment=oldEnv;texture.dispose();env.dispose();generator.dispose();};
 },[darkness,gl,scene,invalidate]);
 return null;
}
function Scene({project,photoMode,presentation,focusHeight,fitRequest,onFirstFrame,onRenderedTime,onPassCaptureReady,timeOfDay,photoUrl,depth,matched,repairUrl}:{repairUrl:string|null;matched:PhotoHouse|null;depth:HouseDepth|null;project:ConsultationProject;photoMode:boolean;presentation:boolean;focusHeight:number;fitRequest:number;onFirstFrame?:()=>void;onRenderedTime?:(hour:number,photoMatched:boolean)=>void;onPassCaptureReady?:(capture:ClientRenderPassCapture|null)=>void;timeOfDay:number;photoUrl:string|null}){
 const {gl,scene,camera}=useThree();
 const reported=useRef(false),photoReady=useRef(!matched);
 useLayoutEffect(()=>{photoReady.current=!matched;reported.current=false;},[matched,photoUrl]);
 useFrame(()=>{
  if(document.visibilityState!=='visible'||!photoReady.current)return;
  if(onFirstFrame&&!reported.current){reported.current=true;queueMicrotask(onFirstFrame);}
  if(onRenderedTime)queueMicrotask(()=>onRenderedTime(timeOfDay,!!matched));
 });
  const content=useRef<THREE.Group>(null);
  useEffect(()=>{
    if(!presentation||!onPassCaptureReady||!content.current)return;
    const group=content.current;
    onPassCaptureReady(frame=>captureConstructionRenderPasses(gl,scene,camera,group,frame));
    return ()=>onPassCaptureReady(null);
  },[camera,gl,onPassCaptureReady,presentation,scene]);
  const initialTarget=useRef<[number,number,number]>([0,focusHeight,0]);
  const model=useMemo(()=>buildDeckModel(project.values),[project.values]);
  const lower=useMemo(()=>buildLowerTierDeckModel(project.values),[project.values]);
  const bounds=useMemo(()=>siteConcreteSceneBounds(project.values),[project.values]);
  const concrete=useMemo(()=>planSiteConcrete(project.values),[project.values]);
  const center=bounds.center;
  const height=Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)));
  const span=Math.max(bounds.width,bounds.depth,12);
  const light=sceneLightingAt(timeOfDay,span),lightingPreview=light.evening;
  const geometryKey=JSON.stringify([
    model.points,model.stairPlacements,height,lower?.points,lower?.stairPlacements,project.values.lowerDeckHeight,
    project.coverFamily,project.coverRoofStyle,project.coverRoofFinish,project.coverWidthFt,project.coverProjectionFt,
    project.coverHeightFt,project.coverMount,project.coverSideOverhangFt,project.coverFlushFront,project.coverLeftOverhangFt,project.coverRightOverhangFt,project.coverExtendLeftFt,project.coverExtendRightFt,project.coverExtendFrontFt,project.roomLeftInsetFt,project.roomRightInsetFt,project.roomFrontInsetFt,project.coverFrontOverhangFt,
    project.coverTrussMount,project.coverAccentEnd,
    concrete.areas.map(area=>[area.points,area.thicknessIn,area.elevationFt]),
    photoMode,Object.entries(project.values).filter(([key])=>key.startsWith('house')||key.startsWith('wood')),
  ]);
  return <>
    {presentation&&!matched&&<PresentationSky darkness={light.darkness}/>}
    <ambientLight intensity={light.ambientIntensity}/>
    <hemisphereLight args={['#e0ebfb','#b5a58e',light.hemisphereIntensity]}/>
    <directionalLight position={light.sunPosition} intensity={light.sunIntensity} color={light.sunColor}
      castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048}
      shadow-camera-near={.5} shadow-camera-far={span*5}
      shadow-camera-left={-span*1.5} shadow-camera-right={span*1.5}
      shadow-camera-top={span*1.5} shadow-camera-bottom={-span*1.5}/>
    <EveningSurfaceContext.Provider value={lightingPreview}>
    <group ref={content} name="studio-design-content">
    <ManufacturerDeck3D model={model} project={project} center={center} deckHeight={height}/>
    {lower&&<ManufacturerDeck3D model={lower} project={project} center={center}
      deckHeight={Math.max(.35,Math.min(26,Number(project.values.lowerDeckHeight??3)))}
      covered={false} lowerTier/>}
    <SiteConcrete3D areas={concrete.areas} center={center}/>
    {studioWoodEnabled(project.values)&&<StudioWoodRoof3D project={project} center={center} lightingPreview={lightingPreview}/>}
    {!photoMode&&<HouseContext3D model={model} values={project.values} center={center} photoUrl={photoUrl} repairUrl={repairUrl} depth={depth}/>}
    <LightingAddons3D project={project} center={center} lightingPreview={lightingPreview}/>
    </group>
    </EveningSurfaceContext.Provider>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.11,0]} receiveShadow>
      <planeGeometry args={[Math.max(70,span*3),Math.max(70,span*3)]}/>
      {photoMode
        ? <shadowMaterial transparent opacity={.17}/>
        : <meshStandardMaterial color={new THREE.Color('#e9e8e3').lerp(new THREE.Color('#929a9c'),light.darkness)} roughness={1}/>}
    </mesh>
    {matched&&photoUrl?<MatchedPropertyPhoto house={matched} url={photoUrl} repairUrl={repairUrl} model={model} center={center}
      darkness={light.darkness} exposure={light.photoExposure} onReady={()=>{photoReady.current=true;}}/>:<>
    <OrbitControls makeDefault enableDamping dampingFactor={.08}
      minDistance={Math.max(5,span*.45)} maxDistance={span*6}
      maxPolarAngle={Math.PI*.492}
      target={initialTarget.current}/>
    <StudioCameraFit content={content} geometryKey={geometryKey} request={fitRequest}/></>}
  </>;
}
export function Consultation3D({project,photoUrl,photoMode=false,viewportHeight=740,lightingPreview=false,timeOfDay,presentation=false,fitRequest=0,onFirstFrame,onRenderedTime,onPassCaptureReady}:{
  project:ConsultationProject;photoUrl:string|null;photoMode?:boolean;
  viewportHeight?:number;
  lightingPreview?:boolean;
  timeOfDay?:number;
  presentation?:boolean;
  fitRequest?:number;
  onFirstFrame?:()=>void;
  onRenderedTime?:(hour:number,photoMatched:boolean)=>void;
  onPassCaptureReady?:(capture:ClientRenderPassCapture|null)=>void;
}){
  const bounds=useMemo(()=>siteConcreteSceneBounds(project.values),[project.values]);
  const house=useMemo(()=>readPhotoHouse(project.values.housePhotoModel),[project.values.housePhotoModel]);
  const repairUrl=useHouseRepair(project.id,photoUrl,house);
  const matched=photoMode&&photoUrl?.startsWith('blob:')&&house?.photoAspect&&house.photoDigest?house:null;
  const privateDepth=useContext(PrivateDepthContext);
  const depth=photoUrl&&privateDepth?.url===photoUrl?privateDepth.field:null;
  const dimension=Math.max(bounds.width,bounds.depth,12);
  const height=Math.max(1,Number(project.values.deckHeight??5));
  const board=getDeckVisualProduct(project.values.deckingMaterial);
  const rail=getRailVisualProduct(project.values.railingVisualId);
  const cover=getCoverVisualProduct(project.coverFamily);
  const sceneHeight=height+(project.coverFamily==='none'?3.5:Math.max(6,Number(project.coverHeightFt??9)));
  const focusHeight=sceneHeight*.45;
  const framingSpan=Math.max(dimension,sceneHeight*1.5);
  // Keep the actual camera instance stable. The fit component handles later
  // geometry/viewport changes without discarding the user's orbit direction.
  const camera=useRef({position:[framingSpan*.64,focusHeight+framingSpan*.54,framingSpan*.88] as [number,number,number],
    fov:45,near:.1,far:Math.max(900,framingSpan*10)}).current;
  const hour=timeOfDay??(lightingPreview?19:14),light=sceneLightingAt(hour,dimension);
  return <div className={'consultation-3d-frame'+(photoMode?' with-photo':'')+(light.evening?' studio-evening':'')}
    data-time-hour={light.hour} data-photo-aspect={matched?.photoAspect} data-photo-view={matched?'calibrated':undefined}
    style={{height:Math.max(presentation?280:180,Math.min(1200,viewportHeight)),
      background:photoMode?'transparent':`linear-gradient(180deg,${new THREE.Color('#d7e3ee').lerp(new THREE.Color('#22354b'),light.darkness).getStyle()},${new THREE.Color('#e9e8e3').lerp(new THREE.Color('#72818d'),light.darkness).getStyle()})`}}>
    {photoMode&&!matched&&photoUrl&&<img className="consultation-house-background" src={photoUrl}
      alt="Client property used as the background for a manually aligned concept model"
      style={{filter:`brightness(${light.photoExposure}) sepia(${light.darkness*.1})`}}/>}
    <div className="consultation-3d-canvas" style={photoMode&&!matched?{
      transform:'translate('+project.calibration.offsetX+'%,'+project.calibration.offsetY+
        '%) scale('+project.calibration.scale+') rotate('+project.calibration.rotationDeg+'deg)',
    }:undefined}>
      <Suspense fallback={<div className="consultation-canvas-placeholder">Loading manufacturer materials and 3D geometry…</div>}>
        <Canvas frameloop="demand" dpr={[1,presentation?2:1.5]} shadows
          onCreated={({gl})=>gl.setClearColor('#000000',0)}
          camera={camera}
          gl={{antialias:true,alpha:true,preserveDrawingBuffer:true,
            toneMapping:THREE.ACESFilmicToneMapping,toneMappingExposure:1.25}}>
          <Scene project={project} repairUrl={repairUrl} matched={matched} depth={depth} photoMode={photoMode} presentation={presentation}
            focusHeight={focusHeight} fitRequest={fitRequest} onFirstFrame={onFirstFrame} onRenderedTime={onRenderedTime}
            onPassCaptureReady={onPassCaptureReady} timeOfDay={light.hour} photoUrl={photoUrl}/>
        </Canvas>
      </Suspense>
    </div>
    <div className="consultation-render-stamp">
      {studioWoodEnabled(project.values)?'Wood roof coordination review · not for construction':matched?'Photo placement · verify on site':photoMode?'Concept photo overlay · align to site':
        light.evening?'Evening lighting preview':'Design preview · confirm physical samples'}
    </div>
    <div className="consultation-render-specs">
      <span>{board?board.collection+' · '+board.color:'Deck finish preview'}</span>
      <span>{rail.label}</span>
      {project.coverFamily!=='none'&&<span>Renaissance {cover.name} · Frame: {project.coverColor}
        {['solid-studio','solid-truss-ends','full-trusses'].includes(cover.family)
          ?project.coverRoofFinish==='shingles'?' · Roof: shingles (assembly review)'
            :project.coverRoofFinish==='metal'?' · Roof: '+(project.coverMetalStyle==='ribbed'?'ribbed metal':'standing seam')+' (assembly review)'
            :` · Roof: ${project.coverRoofColor??'White'}`:''}</span>}
    </div>
  </div>;
}
