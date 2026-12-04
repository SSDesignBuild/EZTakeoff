import {planRenaissanceGableTrusses} from '../../lib/renaissanceGableGeometry';
import { screenEndReceivers } from '../../lib/screenWallScope';
import {studioRoofModules} from '../../lib/studioOverheadLayout';
import { paintedMetalness } from './Primitives';
import { wallTreatment,wallKickHeightFt,wallUprights,wallOpenView,wallChairRail,wallScreenFrameColor,wallKickPanelColor,wallScreenFabric,SCREEN_CORNER_WIDTH_FT,SCREEN_CORNER_DEPTH_FT } from '../../lib/enclosurePerimeter';
import { offsetPrivacyWallRun,privacyWallExtent } from '../../lib/renaissancePrivacyWallGeometry';
import { screenEntriesForRun,screenRunPieces,screenWallClearanceOffset } from '../../lib/screenWallScope';
import type { DeckModel } from '../../lib/deckModel';
import type { ConsultationProject } from '../../lib/consultationProject';
import { getCoverVisualProduct, getCoverFinish } from '../../data/visualCatalog';
import { planSideConnectedHeader,trussMountLiftFt } from '../../lib/renaissanceTrussConnections';
import { Beam, Block, SlopedBeam, type P2 } from './Primitives';
import * as THREE from 'three';
import {useEffect,useMemo} from 'react';
import {houseSurfaceTexture} from '../../lib/houseSurfaceTexture';
import { dolceScreenStyleSetout, planDolceScreenProfile, roofLineAtX } from '../../lib/renaissanceDetailGeometry';
import { planDolceGableInfill } from '../../lib/renaissanceRoofGeometry';
import { planWrapAroundGutter } from '../../lib/renaissanceGutterGeometry';
import { planRenaissanceDownspout,deckFrontExitZ } from '../../lib/renaissanceDownspoutRouting';
import { actualPostWidthFt } from '../../lib/visualStructure';
import { planRenaissanceCoverWalls } from '../../lib/renaissanceCoverWallLayout';
import { renaissanceVisiblePostTopFt } from '../../lib/renaissancePostClearance';
import { planRenaissanceTrussEndFit, renaissancePostRoofFootprintFt } from '../../lib/renaissanceCoverFit';
import { effectivePcaKickPlateIn, type PcaDoorModel,type PcaPetDoor,type ScreenDoorWall } from '../../lib/pcaScreenDoorGeometry';
import { PcaScreenDoor3D } from './PcaScreenDoor3D';
import { RenaissancePrivacyWall3D,TcAluminumSlatPrivacy3D,WoodSlatPrivacy3D } from './RenaissancePrivacyWall3D';

import { EliteAddARoomWall3D } from './EliteAddARoomWall3D';
import { currentEliteSunroomSettings,eliteWallSettings,eliteWallSections } from '../../lib/eliteSunroomStudio';
import { RenaissancePanelMaterials } from './RenaissanceRoofMaterials3D';
import {
  ariaShadeTubeStations,inchToFoot,
  RENAISSANCE_INSULATED_ROOF,RENAISSANCE_TRUSS,
} from '../../lib/renaissanceManufacturer';
import {
  RenaissancePost,RenaissanceHeader,RenaissanceGutter,RenaissanceShadeTube,
  RenaissanceCurvedTrussEnd,RenaissanceContinuousProjectionTruss,RenaissanceReceivingChannel,RenaissanceDownspout,
} from './RenaissanceExtrusions';

function RenaissanceShingleOverlay({width,depth,xMid,eaveY,gableRise,roofBackEdge,panelThickness,color}:{
  width:number;depth:number;xMid:number;eaveY:number;gableRise:number;roofBackEdge:number;panelThickness:number;color:string;
}){
  const slope=Math.atan2(gableRise,width/2);
  const slopedWidth=Math.hypot(width/2,gableRise);
  const map=useMemo(()=>{
    const texture=houseSurfaceTexture('shingle',color);
    texture.repeat.set(Math.max(1,slopedWidth/4),Math.max(1,depth/4));
    texture.needsUpdate=true;
    return texture;
  },[color,slopedWidth,depth]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <group name="renaissance-shingle-roof-overlay">
    {([-1,1] as const).map(sign=><mesh key={sign} name={'renaissance-shingle-roof-'+sign}
      position={[xMid+sign*width/4,eaveY+gableRise/2+(panelThickness/2+.045)*Math.cos(slope),roofBackEdge+depth/2]}
      rotation={[0,0,-sign*slope]} castShadow receiveShadow>
      <boxGeometry args={[slopedWidth,.06,depth]}/>
      <meshStandardMaterial color="white" map={map} roughness={.96} side={THREE.DoubleSide}/>
    </mesh>)}
    <mesh name="renaissance-shingle-ridge-cap" position={[xMid,eaveY+gableRise+panelThickness/2+.09,roofBackEdge+depth/2]}
      castShadow receiveShadow>
      <boxGeometry args={[.22,.075,depth]}/>
      <meshStandardMaterial color={color} roughness={.95}/>
    </mesh>
  </group>;
}

function RenaissanceLeanToShingleOverlay({width,depth,xMid,roofBackEdge,roofRearY,roofFrontY,panelThickness,color}:{
  width:number;depth:number;xMid:number;roofBackEdge:number;roofRearY:number;roofFrontY:number;panelThickness:number;color:string;
}){
  const slope=Math.atan2(roofRearY-roofFrontY,depth),slopedDepth=Math.hypot(depth,roofRearY-roofFrontY);
  const map=useMemo(()=>{
    const texture=houseSurfaceTexture('shingle',color);
    texture.repeat.set(Math.max(1,width/4),Math.max(1,slopedDepth/4));texture.needsUpdate=true;
    return texture;
  },[color,width,slopedDepth]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <mesh name="renaissance-lean-to-shingle-roof-overlay"
    position={[xMid,(roofRearY+roofFrontY)/2+(panelThickness/2+.045)*Math.cos(slope),roofBackEdge+depth/2]}
    rotation={[slope,0,0]} castShadow receiveShadow>
    <boxGeometry args={[width,.06,slopedDepth]}/>
    <meshStandardMaterial color="white" map={map} roughness={.96} side={THREE.DoubleSide}/>
  </mesh>;
}

function RenaissanceMetalOverlay({width,depth,xMid,eaveY,gableRise,roofBackEdge,roofRearY,roofFrontY,panelThickness,color,style,gable}:{
  width:number;depth:number;xMid:number;eaveY:number;gableRise:number;roofBackEdge:number;roofRearY:number;roofFrontY:number;panelThickness:number;
  color:string;style:'standing-seam'|'ribbed';gable:boolean;
}){
  const ridgeSpacing=style==='ribbed'?.75:1.5,ridgeHeight=style==='ribbed'?.045:.09;
  const ridgeCount=Math.max(1,Math.ceil((gable?depth:width)/ridgeSpacing));
  if(gable){
    const slope=Math.atan2(gableRise,width/2),slopedWidth=Math.hypot(width/2,gableRise);
    return <group name="renaissance-metal-gable-roof-overlay">
      {([-1,1] as const).map(sign=><group key={sign}
        position={[xMid+sign*width/4,eaveY+gableRise/2+(panelThickness/2+.045)*Math.cos(slope),roofBackEdge+depth/2]}
        rotation={[0,0,-sign*slope]}>
        <mesh name={'renaissance-metal-roof-'+sign} castShadow receiveShadow>
          <boxGeometry args={[slopedWidth,.045,depth]}/><meshStandardMaterial color={color} metalness={.68} roughness={.29}/>
        </mesh>
        {Array.from({length:ridgeCount-1},(_,i)=><mesh key={i} position={[0,.045,-depth/2+(i+1)*depth/ridgeCount]} castShadow>
          <boxGeometry args={[slopedWidth,ridgeHeight,.035]}/><meshStandardMaterial color={color} metalness={.72} roughness={.3}/>
        </mesh>)}
      </group>)}
      <mesh name="renaissance-metal-ridge-cap" position={[xMid,eaveY+gableRise+panelThickness/2+.095,roofBackEdge+depth/2]} castShadow>
        <boxGeometry args={[.20,.07,depth]}/><meshStandardMaterial color={color} metalness={.68} roughness={.3}/>
      </mesh>
    </group>;
  }
  const slope=Math.atan2(roofRearY-roofFrontY,depth),slopedDepth=Math.hypot(depth,roofRearY-roofFrontY);
  return <group name="renaissance-metal-lean-to-roof-overlay"
    position={[xMid,(roofRearY+roofFrontY)/2+(panelThickness/2+.045)*Math.cos(slope),roofBackEdge+depth/2]}
    rotation={[slope,0,0]}>
    <mesh name="renaissance-metal-roof-field" castShadow receiveShadow>
      <boxGeometry args={[width,.045,slopedDepth]}/><meshStandardMaterial color={color} metalness={.68} roughness={.29}/>
    </mesh>
    {Array.from({length:ridgeCount-1},(_,i)=><mesh key={i} position={[-width/2+(i+1)*width/ridgeCount,.045,0]} castShadow>
      <boxGeometry args={[.035,ridgeHeight,slopedDepth]}/><meshStandardMaterial color={color} metalness={.72} roughness={.3}/>
    </mesh>)}
  </group>;
}

/** Roof-following Dolce screen wall with real triangular mesh at sloping eaves. */
function DolceScreenRun({from,to,bottom,topFrom,topTo,openView,finish,kickFinish, minClearHeightFt,treatment='screens-only',uprights,chairRail,fabric='tuff',kickHeightFt=2}:{
  from:P2;to:P2;bottom:number;topFrom:number;topTo:number;
  openView:boolean;finish:string;kickFinish?:string;minClearHeightFt?:number;uprights?:number;chairRail?:boolean;fabric?:'tuff'|'suntex-80'|'suntex-90';kickHeightFt?:number;
  treatment?:'integrated-kick'|'integrated-picket'|'inside'|'outside'|'screens-only';
}){
  const dx=to[0]-from[0],dz=to[1]-from[1];
  const style=dolceScreenStyleSetout(Math.hypot(dx,dz),openView,treatment,chairRail,kickHeightFt);
  const profile=planDolceScreenProfile({
    from,to,bottomFt:bottom,topFromFt:topFrom,topToFt:topTo,openView,
    interiorUprights:uprights,
    screenBottomOffsetFt:style.kickHeightFt,minClearHeightFt,
  });
  if(!profile)return null;
  const actualKick=profile.screenBottomOffsetFt;
  const railHeightFt=treatment==='integrated-kick'?actualKick:style.railHeightFt;
  const shape=new THREE.Shape();
  profile.screenContour.forEach((point,i)=>{
    if(i===0)shape.moveTo(point.alongFt,point.riseFt);
    else shape.lineTo(point.alongFt,point.riseFt);
  });
  shape.closePath();
  return <group name={openView?'Dolce-open-view-wall':'Dolce-screened-wall'}>
    <mesh name="dolce-screen-mesh-stops-at-chair-rail-above-kick"
      position={[from[0],bottom,from[1]]}
      rotation={[0,-Math.atan2(dz,dx),0]} receiveShadow>
      <shapeGeometry args={[shape]}/>
      <meshPhysicalMaterial color="#27383d" side={THREE.DoubleSide}
        transparent opacity={fabric==='suntex-90'?.82:fabric==='suntex-80'?.65:.35} roughness={.88} metalness={0}
        depthWrite={false}/>
    </mesh>
    <Beam start={from} end={to} height={bottom+.065}
      thickness={.13} depth={.09} color={finish}/>
    <SlopedBeam start={[from[0],topFrom-.06,from[1]]}
      end={[to[0],topTo-.06,to[1]]}
      thickness={.12} depth={.10} color={finish}/>
    {/* Integrated Dolce pickets already have their own guardrail top; do not
        draw the extra Standard mid-rail across the upper picket field. */}
    {railHeightFt>0&&<Beam start={from} end={to}
      height={bottom+railHeightFt} thickness={.12} depth={treatment==='integrated-picket'?.12:.10} color={finish}/>}
    {profile.mullions.slice(1,-1).map((m,i)=>{
      const t=m.alongFt/profile.lengthFt,x=from[0]+dx*t,z=from[1]+dz*t;
      return <group key={'Dolce-mullion-'+i} position={[x,bottom+m.heightFt/2,z]} rotation={[0,-Math.atan2(dz,dx),0]}><Block position={[0,0,0]} size={[2/12,m.heightFt,2.875/12]} color={finish}/></group>;
    })}
    {actualKick>0&&<group name="integrated-Dolce-aluminum-kick-panel">
      <mesh position={[(from[0]+to[0])/2,bottom+actualKick/2,(from[1]+to[1])/2]}
        rotation={[0,-Math.atan2(dz,dx),0]}>
        <planeGeometry args={[profile.lengthFt,actualKick]}/>
        <meshStandardMaterial color={kickFinish??finish} metalness={paintedMetalness(kickFinish??finish,.38)} roughness={.34}
          side={THREE.DoubleSide}/>
      </mesh>
    </group>}
    {treatment==='integrated-picket'&&<group name="integrated-Dolce-guard-picket-panel">
      {style.picketStationsFt.map((station,i)=>{
        const t=station/profile.lengthFt;
        return <Block key={'Dolce-integrated-picket-'+i}
          position={[from[0]+dx*t,bottom+1.55,from[1]+dz*t]}
          size={[.055,2.88,.055]} color={finish}/>;
      })}
    </group>}
  </group>;
}

type DolceTreatment='integrated-kick'|'integrated-picket'|'inside'|'outside'|'screens-only';
type ScreenDoorDetail={
  enabled:boolean;wall:ScreenDoorWall;positionPercent:number;kind?:'single'|'french';
  model:PcaDoorModel;pet:PcaPetDoor;finish:string;hinge:'left'|'right';
  swing:'in'|'out';kickPlateIn:number;
};
export function DolceScreenWall({id,from,to,bottom,topFrom,topTo,openView,finish,kickFinish,treatment,
  door,doors,center,uprights=0,chairRail,fabric='tuff',kickHeightFt=2}:{id:ScreenDoorWall;from:P2;to:P2;bottom:number;topFrom:number;topTo:number;
  openView:boolean;finish:string;kickFinish?:string;treatment:DolceTreatment;
  door?:ScreenDoorDetail;doors?:ScreenDoorDetail[];center:P2;uprights?:number;chairRail?:boolean;fabric?:'tuff'|'suntex-80'|'suntex-90';kickHeightFt?:number;
}){
  const dx=to[0]-from[0],dz=to[1]-from[1],length=Math.hypot(dx,dz);
  if(length<.05)return null;
  const displacement=screenWallClearanceOffset({id,from,to,topFrom,topTo},center,treatment);
  const f:P2=[from[0]+displacement[0],from[1]+displacement[1]],t:P2=[to[0]+displacement[0],to[1]+displacement[1]];
  const along=(v:number):P2=>[f[0]+(t[0]-f[0])*v,f[1]+(t[1]-f[1])*v];
  const atTop=(v:number)=>topFrom+(topTo-topFrom)*v;
  const choices=doors??(door?.enabled&&door.wall===id?[door]:[]);
  const layout=screenRunPieces({id,from:f,to:t,topFrom,topTo},bottom,openView,uprights,choices);
  const opening=layout.opening;
  const common={bottom,openView,finish,kickFinish,treatment,chairRail,fabric,kickHeightFt};
  const receivers=screenEndReceivers({id,from:f,to:t,topFrom,topTo},bottom).map(j=><group key={j.id} position={[j.point[0],bottom+j.height/2,j.point[1]]} rotation={[0,-Math.atan2(dz,dx),0]}><Block name="screen-side-receiver-1x2-7-8" position={[0,0,0]} size={[1/12,j.height,2.875/12]} color={finish}/></group>);
  if(!opening)return <group name={layout.doorBlocked?'PCA-door-height-blocked-by-cover-clearance':'screen-wall-'+id}>{receivers}{layout.pieces.map((piece,i)=><DolceScreenRun key={i} {...piece} {...common}/>)}</group>;
  const doorHeight=80/12;
  return <group name={'screen-wall-'+id+'-with-PCA-3068-door-cutout'}>
    {receivers}
    {layout.pieces.map((piece,i)=><DolceScreenRun key={i} {...piece} {...common}/>)}
    {layout.entries.map(opening=>{
      const door=choices[opening.index],a=opening.startFt/length,b=opening.endFt/length;
      const start=along(a),end=along(b),middle=along((a+b)/2);
      const french=door.kind==='french';
      return <group key={opening.index} name={french?'french-screen-door-pair':'single-screen-door'}>
        {[start,end].map((point,i)=>{
          const upper=atTop(i===0?a:b);
          return <group key={'PCA-door-side-upright-'+i} position={[point[0],bottom+(upper-bottom)/2,point[1]]} rotation={[0,-Math.atan2(dz,dx),0]}><Block position={[0,0,0]} size={[2/12,upper-bottom,2.875/12]} color={finish} metalness={.35}/></group>;
        })}
        <PcaScreenDoor3D {...door} from={start} to={french?middle:end} bottom={bottom} hinge={french?'left':door.hinge} pet={french&&door.hinge==='right'?'none':door.pet}/>
        {french&&<PcaScreenDoor3D {...door} from={middle} to={end} bottom={bottom} hinge="right" pet={door.hinge==='right'?door.pet:'none'}/>}
        {(Math.min(atTop(a),atTop(b))-bottom-doorHeight)>.14&&<DolceScreenRun from={start} to={end}
          bottom={bottom+doorHeight} topFrom={atTop(a)} topTo={atTop(b)} openView={true} finish={finish} treatment="screens-only" fabric={fabric} minClearHeightFt={.14}/>}
      </group>;
    })}
  </group>;
}

/**
 * Gable front-screen infill above the horizontal header. Includes the
 * open gable geometry instead of leaving a triangular hole in the render.
 * Field-cut screen triangulation / structural extrusions are provisional.
 */
function DolceGableInfill({leftX,rightX,z,beamTopY,roofWidthFt,
  ridgeRiseFt,panelThicknessFt,headerDropFt,finish}:{
  leftX:number;rightX:number;z:number;beamTopY:number;
  roofWidthFt:number;ridgeRiseFt:number;panelThicknessFt:number;headerDropFt?:number;finish:string;
}){
  const plan=planDolceGableInfill({
    frameWidthFt:rightX-leftX,roofWidthFt,ridgeRiseFt,
    roofPanelThicknessFt:panelThicknessFt,headerDropFt,
  });
  if(!plan)return null;
  const shape=new THREE.Shape();
  plan.contour.forEach((p,i)=>{
    if(i===0)shape.moveTo(p.alongFt,p.riseFt);
    else shape.lineTo(p.alongFt,p.riseFt);
  });
  shape.closePath();
  const midX=(leftX+rightX)/2;
  const sideY=beamTopY+plan.sideRiseFt,peakY=beamTopY+plan.peakRiseFt;
  return <group name="dolce-gable-upper-screen-infill-concept">
    <mesh position={[leftX,beamTopY,z]} receiveShadow>
      <shapeGeometry args={[shape]}/>
      <meshPhysicalMaterial color="#7c959e" side={THREE.DoubleSide}
        transparent opacity={.18} depthWrite={false} roughness={.88}/>
    </mesh>
    <SlopedBeam start={[leftX,sideY,z]} end={[midX,peakY,z]}
      thickness={.095} depth={.095} color={finish}/>
    <SlopedBeam start={[midX,peakY,z]} end={[rightX,sideY,z]}
      thickness={.095} depth={.095} color={finish}/>
    <Block position={[midX,(beamTopY+peakY)/2,z]}
      size={[.092,plan.peakRiseFt,.092]} color={finish}/>
  </group>;
}

export function RenaissanceCover3D({model,project,center,deckHeight}:{
  model:DeckModel;project:ConsultationProject;center:P2;deckHeight:number;
}){
  const product=getCoverVisualProduct(project.coverFamily);
  if(project.coverFamily==='none')return null;
  const wallAnchors=planRenaissanceCoverWalls(model,project,center,deckHeight);
  const {plan,profile,xMid,zMid,theoreticalBack,theoreticalFront,
    frontPosts,rearPosts,frameLeft,frameRight,back,frameFront}=wallAnchors;
  const width=plan.roofWidthFt,depth=plan.roofProjectionFt;
  const left=xMid-width/2,right=xMid+width/2;
  const allPosts=[...frontPosts,...rearPosts];
  // The same seated column stations now drive ALL screen, privacy and Elite
  // wall dimensions, as well as the consultant's wall section editor.
  const headerLeft=Math.min(left,frameLeft),headerRight=Math.max(right,frameRight);
  const roofBackEdge=theoreticalBack-plan.rearOverhangFt;
  const front=theoreticalFront+plan.frontOverhangFt;
  const trussEndFit=planRenaissanceTrussEndFit({roofFrontZFt:front,headerCenterZFt:frameFront,
    headerDepthFt:inchToFoot(profile.headerDepthIn)});
  const exposedTrussTailFt=trussEndFit.availableTailFt;
  const roofMidZ=(roofBackEdge+front)/2;
  const powder=getCoverFinish(project.coverColor);
  const screenPowder=getCoverFinish(project.coverScreenColor&&project.coverScreenColor!=='match'
    ?project.coverScreenColor:project.coverColor);
  const screenWallPowder=(id:ScreenDoorWall)=>{
    const color=wallScreenFrameColor(project,id);
    return getCoverFinish(color==='match'?project.coverColor:color);
  };
  const kickWallPowder=(id:ScreenDoorWall)=>{
    const color=wallKickPanelColor(project,id);
    return getCoverFinish(color==='match'?project.coverColor:color);
  };
  const shadowColor=powder;
  const shape=plan.gable?'gable':'studio';
  const attached=plan.attached;
  const headerHeight=inchToFoot(profile.headerHeightIn);
  // Raised vs flush is a manufacturer connection at the truss/header, not
  // the wall-versus-freestanding cover mounting selection.
  const trussLift=trussMountLiftFt(project.coverFamily,project.coverTrussMount??'flush');
  const frontHeaderSpans=planSideConnectedHeader(headerLeft,headerRight,
    frontPosts.map(post=>post[0]),inchToFoot(profile.postOutsideIn));
  const rearHeaderSpans=planSideConnectedHeader(headerLeft,headerRight,
    rearPosts.map(post=>post[0]),inchToFoot(profile.postOutsideIn));
  const roofBack=plan.backTopFt,roofFront=plan.frontTopFt;
  const eaveY=roofFront;
  const roofRearY=shape==='gable'?eaveY:roofBack+plan.rearOverhangFt*plan.pitchInPerFt/12;
  const roofFrontY=shape==='gable'?eaveY:roofFront-plan.frontOverhangFt*plan.pitchInPerFt/12;
  const roofY=(roofRearY+roofFrontY)/2;
  const slopeRise=roofRearY-roofFrontY;
  const gableRise=plan.ridgeTopFt-plan.backTopFt;
  const isSolid=product.family==='solid-studio'||product.family==='solid-truss-ends'||product.family==='full-trusses';
  const requestedAccentEnd=project.coverAccentEnd??(['Contempo','Classico'].includes(project.coverFamily)?'curved':'straight');
  const accentEnd=trussEndFit.hasExposedTail?requestedAccentEnd:'straight';
  const isTranslucent=product.family==='translucent';
  const isLattice=product.family==='lattice';
  const isLouvered=product.family==='louvered';
  const countRafters=plan.projectionTrussStationsFt.length;
  const louverCount=Math.max(4,Math.ceil(depth/.7));
  const roofPanelThicknessFt=inchToFoot(RENAISSANCE_INSULATED_ROOF.defaultThicknessIn);
  // Screens rise into the canopy soffit behind the structural header.
  // For translucent Fresco, leave space below the snap profile.
  const studioPanels=studioRoofModules(project,width,plan.gable?undefined:wallAnchors);
  const gablePanels=studioRoofModules(project,depth,plan.gable?wallAnchors:undefined);
  const gutterRuns=planWrapAroundGutter({
    leftFt:left,rightFt:right,rearFt:roofBackEdge,frontFt:front,
    rearTopFt:shape==='gable'?eaveY:roofRearY,
    frontTopFt:shape==='gable'?eaveY:roofFrontY,
    ...(shape==='gable'?{ridgeTopFt:eaveY+gableRise}:{}),
  });
  const gableTrusses=planRenaissanceGableTrusses(plan,profile,xMid,roofBackEdge,frameLeft,frameRight);
  const gableDrop=roofPanelThicknessFt/2*Math.hypot(1,gableRise/Math.max(.01,width/2));
  const gableCrown=wallAnchors.frontHeaderCrownFt;
  const ridgeHalf=inchToFoot(profile.headerDepthIn)/2;
  const ridgeCrown=eaveY+gableRise-gableDrop-ridgeHalf*gableRise/(width/2);

  const deckSupportPosts=model.postLocations.map(post=>
    [post.x-center[0],post.y-center[1]] as P2);
  const selectedDownspouts=project.coverDownspoutPosts??(frontPosts.length>1?[0,frontPosts.length-1]:[0]);
  const skirt=project.values.skirtingEnabled===true||project.values.skirtingEnabled==='true';

  const downspouts=isSolid?[...new Set(selectedDownspouts)].flatMap(index=>{
    const post=frontPosts[index];if(!post)return [];
    const edge=deckFrontExitZ(model.points.map(p=>[p.x-center[0],p.y-center[1]]),post);
    if(edge===null)return [];
    const deckOutsideZFt=edge+model.fasciaThicknessFt;
    const layout=planRenaissanceDownspout({
      outlet:[post[0],roofFrontY+(plan.gable?gableRise*(1-Math.abs(post[0]-xMid)/(width/2)):0)-inchToFoot(1.5),front],
      coverPosts:[post],deckPosts:deckSupportPosts,
      coverPostWidthFt:inchToFoot(profile.postOutsideIn),deckPostWidthFt:actualPostWidthFt(model.postSize),
      deckHeightFt:deckHeight,groundFt:0,exitDirection:[0,1],deckOutsideZFt,
      deckRimDepthFt:Math.max(model.fasciaFaceFt,Number(model.joistSize.slice(2))/12),
      ...(skirt?{skirtingFaceZFt:deckOutsideZFt+.125}:{})
    });return layout?[layout]:[];
  }):[];
  // One wall layout is shared by screen and privacy renderers so the two
  // incompatible assemblies can NEVER occupy the same selected side.
  const coverWallRuns=wallAnchors.wallRuns;
  const privacyGap=(side:ScreenDoorWall)=>project.coverPrivacyWallGaps?.[side]??0;
  return <group name={'Renaissance-'+product.id} position={[0,0,0]}>
    {/* Manufacturer outside dimensions: SD/HD 3.875-in hollow columns,
        WD 6-in columns; SD/HD 7x2.75 and WD 7x4.875 headers. */}
    {allPosts.map(([x,z],i)=>{
      const rear=i>=frontPosts.length;
      const postBase=wallAnchors.groundPosts.some(([gx,gz])=>gx===x&&gz===z)?0:deckHeight;
      // Columns extend to the header CROWN. In the manufacturer post/beam
      // drawing the main header is side-clipped INTO each continuous post,
      // never perched above a truncated post.
      const structuralHeaderCrownY=plan.gable?gableCrown:rear?roofBack:roofFront;
      const topY=isSolid?renaissanceVisiblePostTopFt({
        xFt:x,zFt:z,headerCrownFt:structuralHeaderCrownY,
        roofRearZFt:roofBackEdge,roofFrontZFt:front,
        roofRearCenterFt:roofRearY,roofFrontCenterFt:roofFrontY,
        roofPanelThicknessFt,postWidthFt:renaissancePostRoofFootprintFt(profile.postOutsideIn,profile.postCapOutsideIn), gable:shape==='gable',
        midXFt:xMid,roofWidthFt:width,
        eaveCenterFt:eaveY,gableRiseFt:gableRise,
      }):structuralHeaderCrownY;
      const baseOutside=inchToFoot(profile.postOutsideIn+1.8);
      const postCap=inchToFoot(profile.postCapOutsideIn);
      return <group key={'renaissance-column-'+i}>
        <RenaissancePost x={x} z={z} bottom={postBase} top={topY}
          profile={profile} color={powder}/>
        <Block position={[x,postBase+.009,z]}
          size={[baseOutside,.018,baseOutside]} color={shadowColor} metalness={.42}/>
        {/* The supplied Renaissance sample has an exterior stepped post
            base boot; the earlier 1/4in flat plate looked unfinished.
            This is a visual trim skirt over the existing structural base,
            NOT a replacement anchorage or new material-order item. */}
        <Block name="renaissance-four-sided-post-base-skirt"
          position={[x,postBase+.10,z]}
          size={[baseOutside,.19,baseOutside]} color={powder} metalness={.36}/>
        <mesh name="renaissance-tapered-post-base-skirt"
          position={[x,postBase+.27,z]} rotation={[0,Math.PI/4,0]}
          castShadow receiveShadow>
          <cylinderGeometry args={[baseOutside*.43,baseOutside*.68,.17,4]}/>
          <meshStandardMaterial color={powder} metalness={paintedMetalness(powder,.38)} roughness={.34}/>
        </mesh>
        <Block name="renaissance-upper-base-boot-collar"
          position={[x,postBase+.375,z]}
          size={[inchToFoot(profile.postOutsideIn+.45),.045,
            inchToFoot(profile.postOutsideIn+.45)]}
          color={powder} metalness={.36}/>
        {/* The structural cap is nested UNDER the roof skin. Earlier the
            visible cap sat on the roof mid-plane and showed as gray blocks
            sticking through the white roof panel in client presentations. */}
        <Block name="renaissance-post-cap-below-roof-underside"
          position={[x,topY-.029,z]}
          size={[postCap,.05,postCap]} color={powder} metalness={.38}/>
        {/* Physical header clips and fastener head placements, not fake oversized collars. */}
        {[-1,1].map(side=>[-1,1].map(level=>
          <mesh key={'clip-screw-'+side+'-'+level}
            position={[x+(inchToFoot(profile.postOutsideIn)/2+.002)*side,
              topY-.12+level*.065,z]} rotation={[0,Math.PI/2,0]} castShadow>
            <circleGeometry args={[.018,10]}/>
            <meshStandardMaterial color={shadowColor} metalness={.68} roughness={.26}/>
          </mesh>))}
      </group>;
    })}
    {frontHeaderSpans.map((span,i)=><RenaissanceHeader key={'front-side-clipped-header-'+i}
      start={[span.startFt,frameFront]} end={[span.endFt,frameFront]}
      midY={(plan.gable?gableCrown:roofFront)-headerHeight/2} profile={profile} color={powder}
      capStart={i===0&&span.startFt<headerLeft+.01}
      capEnd={i===frontHeaderSpans.length-1&&span.endFt>headerRight-.01}/>) }
    {!attached&&rearHeaderSpans.map((span,i)=><RenaissanceHeader
      key={'rear-side-clipped-header-'+i}
      start={[span.startFt,back]} end={[span.endFt,back]}
      midY={(plan.gable?gableCrown:roofBack)-headerHeight/2} profile={profile} color={powder}
      capStart={i===0&&span.startFt<headerLeft+.01}
      capEnd={i===rearHeaderSpans.length-1&&span.endFt>headerRight-.01}/> )}
    {/* 'wide-insert' keeps the SAME outside extrusion dimensions as Wide.
        Reinforcement resides inside the profiles and is not an exterior bar. */}
    {/* Rectangular canopy is anchored to the deck's footprint bounding box.
        A custom L-shaped roof and its supporting load paths still require
        a separately approved engineered Renaissance layout. */}
    {/* Studio/lean-to: individual 48-inch insulated panel modules with a
        trimmed last module and visible seam-cover lines. No continuous slab. */}
    {isSolid&&shape==='studio'&&<group name="renaissance-modular-studio-roof">
      {studioPanels.modules.map((panel,i)=><mesh key={'studio-insulated-panel-'+i}
        position={[left+panel.centerFt,roofY,roofMidZ]}
        rotation={[Math.atan2(slopeRise,depth),0,0]} castShadow receiveShadow>
        <boxGeometry args={[panel.widthFt,roofPanelThicknessFt,Math.hypot(depth,slopeRise)]}/>
        <RenaissancePanelMaterials roof={project.coverRoofColor??'White'}
          ceiling={project.coverCeilingFinish??'White'}/>
      </mesh>)}
      {studioPanels.seamsFt.map((station,i)=>{
        const x=left+station;
        return <SlopedBeam key={'studio-panel-closure-'+i}
          start={[x,roofRearY+roofPanelThicknessFt/2+.015,roofBackEdge]}
          end={[x,roofFrontY+roofPanelThicknessFt/2+.015,front]}
          thickness={.025} depth={.065} color={shadowColor}/>;
      })}

    </group>}
    {/* Gable: insulated panel courses run from ridge to each side eave.
        Each 48-inch roof module is measured along the FRONT/BACK projection;
        the last is visibly cut. Main roof width and ridge rise are unchanged. */}
    {isSolid&&shape==='gable'&&<group name="renaissance-modular-gable-roof">
      {[-1,1].map(sign=>{
        const slope=Math.atan2(gableRise,width/2);
        const slopedWidthFt=Math.hypot(width/2,gableRise);
        return <group key={'gable-half-'+sign}>
          {gablePanels.modules.map((panel,i)=><mesh key={'gable-insulated-panel-'+sign+'-'+i}
            position={[xMid+sign*width/4,eaveY+gableRise/2,roofBackEdge+panel.centerFt]}
            rotation={[0,0,-sign*slope]} castShadow receiveShadow>
            <boxGeometry args={[slopedWidthFt,roofPanelThicknessFt,panel.widthFt]}/>
            <RenaissancePanelMaterials roof={project.coverRoofColor??'White'}
              ceiling={project.coverCeilingFinish??'White'}/>
          </mesh>)}
          {gablePanels.seamsFt.map((station,i)=>{
            const z=roofBackEdge+station;
            return <SlopedBeam key={'gable-panel-closure-'+sign+'-'+i}
              start={[xMid,eaveY+gableRise+roofPanelThicknessFt/2+.02,z]}
              end={[xMid+sign*width/2,eaveY+roofPanelThicknessFt/2+.02,z]}
              thickness={.027} depth={.07} color={shadowColor}/>;
          })}
        </group>;
      })}
      <Beam start={[xMid,roofBackEdge]} end={[xMid,front]}
        height={eaveY+gableRise+roofPanelThicknessFt/2+.04}
        thickness={.07} depth={.11} color={shadowColor} metalness={.34}/>

    </group>}
    {isSolid&&shape==='gable'&&project.coverRoofFinish==='shingles'&&
      <RenaissanceShingleOverlay width={width} depth={depth} xMid={xMid}
        eaveY={eaveY} gableRise={gableRise} roofBackEdge={roofBackEdge}
        panelThickness={roofPanelThicknessFt} color={project.coverShingleColor??'#4c4b49'}/>}
    {isSolid&&shape==='studio'&&project.coverRoofFinish==='shingles'&&
      <RenaissanceLeanToShingleOverlay width={width} depth={depth} xMid={xMid}
        roofBackEdge={roofBackEdge} roofRearY={roofRearY} roofFrontY={roofFrontY}
        panelThickness={roofPanelThicknessFt} color={project.coverShingleColor??'#4c4b49'}/>}
    {isSolid&&project.coverRoofFinish==='metal'&&
      <RenaissanceMetalOverlay width={width} depth={depth} xMid={xMid}
        eaveY={eaveY} gableRise={gableRise} roofBackEdge={roofBackEdge}
        roofRearY={roofRearY} roofFrontY={roofFrontY} panelThickness={roofPanelThicknessFt}
        color={project.coverMetalColor??'#57595b'} style={project.coverMetalStyle??'standing-seam'} gable={shape==='gable'}/>}
    {/* A connected 3-sided visible Renaissance gutter follows the left,
        front and right eaves, with true 45-degree outside miters. No rear
        gutter on wall-attached studio roofs: the C channel is at the wall. */}
    {isSolid&&<group name="renaissance-left-front-right-wrapped-architectural-gutter">
      {gutterRuns.map(run=><RenaissanceGutter key={'gutter-'+run.id}
        run={run} color={powder}/>)}
      {downspouts.map((layout,index)=><RenaissanceDownspout key={index} layout={layout} color={powder}/>)}
      {attached&&shape==='studio'&&isSolid&&<RenaissanceReceivingChannel
        fromX={left} toX={right} z={roofBackEdge}
        y={roofRearY} color={powder}/>}
    </group>}
    {isSolid&&shape==='gable'&&<group name="gable-ridge-and-front-tie">
      {/* A continuous ridge below the roof skin, with a proposed front king
          post. The actual supplier ridge/eave connection schedule is open. */}
      <RenaissanceHeader start={[xMid,roofBackEdge]} end={[xMid,front]} midY={ridgeCrown-headerHeight/2} profile={profile} color={powder}/>
      <RenaissancePost x={xMid} z={frameFront} bottom={gableCrown} top={ridgeCrown-headerHeight} profile={profile} color={powder}/>
      {product.family!=='full-trusses'&&[-1,1].map(sign=><RenaissanceContinuousProjectionTruss key={'gable-web-'+sign}
        rear={[xMid+sign*ridgeHalf,ridgeCrown-inchToFoot(RENAISSANCE_TRUSS.outsideHeightIn)/2,frameFront]}
        nose={[xMid+sign*width/2,gableCrown-inchToFoot(RENAISSANCE_TRUSS.outsideHeightIn)/2,frameFront]}
        color={powder} endStyle="straight"/>) }
    </group>}
    {gableTrusses.map(t=><RenaissanceContinuousProjectionTruss key={t.id} rear={t.rear} nose={t.nose}
      availableTailFt={t.availableTailFt} color={powder} endStyle={requestedAccentEnd==='curved'?'classico-s':'straight'}/>) }
    {/* Contempo: the source system is a solid roof with sculpted decorative
        truss ends at 2-ft visual stations; it is NOT a full truss pergola. */}
    {product.family==='solid-truss-ends'&&trussEndFit.hasExposedTail&&shape==='studio'&&
      plan.projectionTrussStationsFt.map((station,i)=>{
        const x=xMid+station;
        const roofAtFront=roofLineAtX({
          xFt:x,midXFt:xMid,roofWidthFt:width,eaveFt:eaveY,
          gableRiseFt:gableRise,gable:false,
          studioRearFt:roofRearY,studioFrontFt:roofFrontY,rear:false,
        });
        // Start the decorative tail at the OUTSIDE face of the front header.
        // Its silhouette must never protrude into the screened room.
        const outsideFaceZ=trussEndFit.decorativeStartZFt;
        const visibleOverhang=trussEndFit.decorativeLengthFt;
        return <RenaissanceCurvedTrussEnd key={'contempo-end-'+i}
          x={x} frontZ={outsideFaceZ}
          topY={roofAtFront-((outsideFaceZ-frameFront)*plan.pitchInPerFt/12)-
            roofPanelThicknessFt/2}
          pitchInPerFt={plan.pitchInPerFt}
          projectionFt={visibleOverhang} color={powder} endStyle={accentEnd}/>;
      })}
    {/* Classico: full-length projection trusses BELOW the insulated panels,
        with sculpted tails. They must run front-to-back at width stations,
        not left-to-right at arbitrary projection stations. */}
    {product.family==='full-trusses'&&shape==='studio'&&
      plan.projectionTrussStationsFt.map((station,i)=>{
        const x=xMid+station;
        const yBack=roofLineAtX({
          xFt:x,midXFt:xMid,roofWidthFt:width,eaveFt:eaveY,
          gableRiseFt:gableRise,gable:false,
          studioRearFt:roofRearY,studioFrontFt:roofFrontY,rear:true,
        });
        const yFront=roofLineAtX({
          xFt:x,midXFt:xMid,roofWidthFt:width,eaveFt:eaveY,
          gableRiseFt:gableRise,gable:false,
          studioRearFt:roofRearY,studioFrontFt:roofFrontY,rear:false,
        });
        const drop=inchToFoot(RENAISSANCE_INSULATED_ROOF.defaultThicknessIn)/2+
          inchToFoot(RENAISSANCE_TRUSS.outsideHeightIn)/2;
        // Classico has a FULL, continuous factory 2x6 truss beneath the
        // insulated panel. The former straight section stopped 3.24in
        // SHORT of the header and a second free-floating S tip started on
        // the opposite side. One sweep must pass through the real header
        // bearing station, not stop before the beam.
        return <RenaissanceContinuousProjectionTruss
          key={'classico-continuous-projection-truss-'+i}
          rear={[x,yBack-drop,roofBackEdge]}
          nose={[x,yFront-drop,front]}
          availableTailFt={exposedTrussTailFt} color={powder} endStyle={accentEnd==='curved'?'classico-s':'straight'}/>;
      })}
    {/* Fresco: correctly oriented translucent polycarbonate sheets captured by
        aluminum projection trusses and snap-cover channels, not glass or rods. */}
    {isTranslucent&&<group name="fresco-polycarbonate-snap-channel-roof">
      {Array.from({length:Math.max(1,countRafters-1)},(_,i)=>{
        const x1=xMid+plan.projectionTrussStationsFt[i];
        const x2=xMid+plan.projectionTrussStationsFt[i+1];
        return <mesh key={'fresco-polycarbonate-'+i} castShadow receiveShadow
          position={[(x1+x2)/2,roofY+.075+trussLift,roofMidZ]}
          rotation={[Math.atan2(slopeRise,depth),0,0]}>
          <boxGeometry args={[Math.max(.06,x2-x1-.055),.032,depth]}/>
          <meshPhysicalMaterial color="#dde5e3" metalness={0} roughness={.32}
            transparent opacity={.82} depthWrite={false} side={2}/>
        </mesh>;
      })}
      {/* Each translucent Fresco bay needs a separate exposed front closure
          at the eave. Exact manufacturer snap cap cross section unverified. */}
      {Array.from({length:Math.max(0,countRafters-1)},(_,i)=>{
        const x1=xMid+plan.projectionTrussStationsFt[i];
        const x2=xMid+plan.projectionTrussStationsFt[i+1];
        return <Block key={'fresco-front-polycarbonate-end-cap-'+i}
          position={[(x1+x2)/2,roofFrontY+.068+trussLift,front-.05]}
          size={[Math.max(.06,x2-x1-.035),.115,.15]}
          color={powder} metalness={.35}/>;
      })}
      {plan.projectionTrussStationsFt.map((localX,i)=>{
        const x=xMid+localX;
        return <group key={'fresco-tube-and-snap-'+i}>
          <RenaissanceContinuousProjectionTruss
            rear={[x,roofRearY-.24+trussLift,roofBackEdge]}
            nose={[x,roofFrontY-.24+trussLift,front]}
            availableTailFt={exposedTrussTailFt} color={powder} endStyle={accentEnd==='curved'?'fresco-s':'straight'}/>
          <SlopedBeam start={[x,roofRearY+.115+trussLift,roofBackEdge]}
            end={[x,roofFrontY+.115+trussLift,front]}
            thickness={.07} depth={.09} color={powder}/>
          <SlopedBeam start={[x,roofRearY+.16+trussLift,roofBackEdge]}
            end={[x,roofFrontY+.16+trussLift,front]}
            thickness={.024} depth={.055} color={shadowColor}/>
        </group>;
      })}
    </group>}
    {/* Aria: 6x2-inch trusses at 2ft OC; 2x2-in shade tubes with
        4-inch default CLEAR spacing (the source uses actual 2-in tube height). */}
    {isLattice&&<group name="aria-projection-trusses-and-shade-tubes">
      {plan.projectionTrussStationsFt.map((localX,i)=>{
        const x=xMid+localX;
        return <group key={'aria-truss-'+i}>
          <RenaissanceContinuousProjectionTruss
            rear={[x,roofRearY-.25+trussLift,roofBackEdge]}
            nose={[x,roofFrontY-.25+trussLift,front]}
            availableTailFt={exposedTrussTailFt} color={powder} endStyle={accentEnd==='curved'?'aria-scallop':'straight'}/>
        </group>;
      })}
      {ariaShadeTubeStations(depth,project.coverShadePercent).map((offset,i)=>{
        const station=roofBackEdge+offset;
        return <RenaissanceShadeTube key={'aria-shade-tube-'+i}
          from={[left,roofY+1/12+trussLift,station]} to={[right,roofY+1/12+trussLift,station]}
          color={powder}/>;
      })}
    </group>}
    {/* Solé: separated full-width pivoting louvers. Angle is user-controlled. */}
    {isLouvered&&<>
      {[[left,back],[right,back],[left,front],[right,front]].map(([x,z],i)=>
        <Block key={'sole-corner-'+i} position={[x,roofY-.12,z]}
          size={[.3,.32,.3]} color={powder} metalness={.4}/>)}
      <Beam start={[left,back]} end={[right,back]} height={roofY-.15} thickness={.33} depth={.34} color={powder} metalness={.47}/>
      <Beam start={[left,front]} end={[right,front]} height={roofY-.15} thickness={.33} depth={.34} color={powder} metalness={.47}/>
      <Beam start={[left,back]} end={[left,front]} height={roofY-.15} thickness={.33} depth={.34} color={powder} metalness={.47}/>
      <Beam start={[right,back]} end={[right,front]} height={roofY-.15} thickness={.33} depth={.34} color={powder} metalness={.47}/>
      {Array.from({length:louverCount},(_,i)=>
        <mesh key={'motorized-louver-'+i} castShadow
          position={[xMid,roofY+.03,back+depth*(i+.5)/louverCount]}
          rotation={[(project.coverLouverAngle??12)*Math.PI/180,0,0]}>
          <boxGeometry args={[width-.5,.085,Math.min(.62,depth/louverCount-.025)]}/>
          <meshStandardMaterial color={powder} metalness={paintedMetalness(powder,.43)} roughness={.3}/>
        </mesh>)}
    </>}
    {wallAnchors.screenRuns.length>0&&<group name="Dolce-integrated-screen-room-with-actual-access">
      {wallAnchors.screenRuns.map(wall=>{
        const entries=screenEntriesForRun(project,wall,wallAnchors.screenRuns);
        return <DolceScreenWall key={'Dolce-wall-'+wall.id} {...wall}
          bottom={deckHeight}
          openView={wallOpenView(project,wall.id)}
          finish={screenWallPowder(wall.id)} kickFinish={kickWallPowder(wall.id)} center={[xMid,zMid]} fabric={wallScreenFabric(project,wall.id)}
          treatment={wallTreatment(project,wall.id)}
          kickHeightFt={wallKickHeightFt(project,wall.id)}
          chairRail={wallChairRail(project,wall.id)} uprights={wallUprights(project,wall.id)}
          doors={entries.map(entry=>({...entry,enabled:true,finish:entry.finish==='match'?screenWallPowder(wall.id):getCoverFinish(entry.finish==='Clay'?'Sandstone':entry.finish),kickPlateIn:effectivePcaKickPlateIn(entry.pet,entry.kickPlateIn)}))}/>
      })}
    </group>}

    {/* Real Elite Add-A-Room 2/3-inch wall system. Unlike the older Lumino
        concept, these units share the Admin Sunroom section geometry/BOM.
        No extra Elite corner posts are fabricated on Renaissance columns. */}
    {isSolid&&
      wallAnchors.eliteRuns.map(wall=>
        <EliteAddARoomWall3D key={'elite-sunroom-'+wall.id}
          run={wall} sections={eliteWallSections(project,wall)}
          settings={eliteWallSettings(currentEliteSunroomSettings(project),wall.id)}/>)}
    {wallAnchors.corners.map(c=><group key={c.id} name={'enclosure-corner-'+c.id} position={[c.center[0],(c.bottomY+c.topY)/2,c.center[1]]} rotation={[0,-c.angle,0]}>
      <Block position={[0,0,0]} size={[c.widthFt??SCREEN_CORNER_WIDTH_FT,c.topY-c.bottomY,c.depthFt??SCREEN_CORNER_DEPTH_FT]}
        color={c.kind==='screen'&&c.wallId?screenWallPowder(c.wallId):c.kind==='sunroom'&&c.wallId
          ?({bronze:'#574b40',wheat:'#c6b59a',clay:'#aa998d',white:'#e7e9e7'}[eliteWallSettings(currentEliteSunroomSettings(project),c.wallId).framingColor])
          :c.kind==='screen'?screenPowder:powder} metalness={.35}/>
    </group>)}
    {/* Privacy wall physically REPLACES screen mesh on the same edge. */}
    {coverWallRuns.filter(wall=>privacyGap(wall.id)>0).map(wall=>{
      const mounted=offsetPrivacyWallRun(wall,[xMid,zMid],project.coverPrivacyMount?.[wall.id]??'center',model);
      if(project.coverPrivacyMaterial?.[wall.id]==='wood-1x6')return <WoodSlatPrivacy3D key={'wood-privacy-'+wall.id} run={mounted} deckY={deckHeight} gapIn={privacyGap(wall.id)} extent={project.coverPrivacyWallExtents?.[wall.id]} postSize={project.coverPrivacyWoodPostSize?.[wall.id]} bayFt={project.coverPrivacyWoodBayFt?.[wall.id]}/>;
      const extent=privacyWallExtent(mounted,deckHeight,project.coverPrivacyWallExtents?.[wall.id]);
      if(project.coverPrivacyMaterial?.[wall.id]==='tc-1x5')return extent&&<TcAluminumSlatPrivacy3D key={'tc-privacy-'+wall.id}
        id={wall.id} {...extent} gapIn={privacyGap(wall.id) as 2|4|6} color={powder}/>;
      return extent&&<RenaissancePrivacyWall3D key={'privacy-wall-'+wall.id}
        id={wall.id} {...extent} gapIn={privacyGap(wall.id)} color={powder}/>;
    })}
    {isSolid&&plan.gable&&!wallAnchors.irregular&&!wallAnchors.partial&&wallAnchors.screenRuns.some(w=>w.id==='front')&&
      <DolceGableInfill leftX={frameLeft} rightX={frameRight} z={frameFront}
        beamTopY={gableCrown} roofWidthFt={width} ridgeRiseFt={gableRise}
        panelThicknessFt={roofPanelThicknessFt} headerDropFt={eaveY-gableCrown} finish={screenPowder}/>}
    {/* Solid-roof gutter is included above; Fresco uses its own snap channels. */}
  </group>;
}
