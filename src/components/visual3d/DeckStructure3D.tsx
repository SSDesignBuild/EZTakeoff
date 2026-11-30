import { oneSidedPostFootprints } from '../../lib/postBearing';
import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import type { DeckModel } from '../../lib/deckModel';
import type { DeckFinishSupportPiece } from '../../lib/deckFinishSupport';
import { Beam, type P2 } from './Primitives';
import { actualPostWidthFt } from '../../lib/visualStructure';
import { planRimPlies,planJoistCuts,type FramingCut,framingDepthFt } from '../../lib/constructionFraming';

const cm=(n:number)=>Number(n.toFixed(4));
function FlatFinishNailer({piece,center,top}:{piece:DeckFinishSupportPiece;center:P2;top:number}){
  const geometry=useMemo(()=>{
    const shape=new THREE.Shape();
    piece.corners.forEach((point,index)=>{
      const x=point.x-center[0],z=point.y-center[1];
      if(index===0)shape.moveTo(x,-z);else shape.lineTo(x,-z);
    });
    shape.closePath();
    const mesh=new THREE.ExtrudeGeometry(shape,{depth:piece.thicknessFt,bevelEnabled:false,steps:1});
    mesh.rotateX(-Math.PI/2);
    return mesh;
  },[piece,center]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh name={'flat-finish-support-'+piece.id} geometry={geometry}
    position={[0,top-piece.thicknessFt,0]} castShadow receiveShadow>
    <meshStandardMaterial color="#b6976d" roughness={.82}/>
  </mesh>;
}
export function DeckStructure3D({model,center,height}:{
  model:DeckModel;center:P2;height:number;
}){
  const boardThickness=model.deckBoardThicknessFt;
  const joistD=framingDepthFt(model.joistSize);
  const beamD=framingDepthFt(model.beamMemberSize);
  const joistTop=height-boardThickness;
  const joistBottom=joistTop-joistD;
  const beamTop=joistBottom;
  const beamBottom=beamTop-beamD;
  const vertical=model.joistDirection==='vertical';
  const rims=useMemo(()=>planRimPlies(model.points,model.edgeSegments),[model.points,model.edgeSegments]);
  const joists=useMemo(()=>planJoistCuts(model.points,model.edgeSegments,model.joistDirection,model.joistPositions,rims),[model.points,model.edgeSegments,model.joistDirection,model.joistPositions,rims]);
  return <group name="actual-framing-joists-double-beams-bearing-posts">
    <group name="continuous-flat-picture-frame-and-breaker-nailers">
      {model.finishSupport.pieces.map(piece=><FlatFinishNailer key={piece.id}
        piece={piece} center={center} top={joistTop}/>)}
    </group>
    <group name="lowered-flat-support-carrier-blocking">
      {model.finishSupport.carriers.map(carrier=><InstalledFramingCut key={carrier.id}
        cut={{...carrier,footprint:carrier.corners}} center={center}
        bottom={joistTop+carrier.topOffsetFt-carrier.depthFt} depth={carrier.depthFt} color="#8c694a"/>)}
    </group>
    {joists.map(cut=><InstalledFramingCut key={cut.id} cut={cut} center={center} bottom={joistBottom} depth={joistD} color="#aa8560"/>)}
    {rims.map(cut=><InstalledFramingCut key={cut.id} cut={cut} center={center} bottom={joistBottom} depth={joistD} color={cut.ply===0?'#957356':'#b28b61'}/>)}
    {model.beamLines.flatMap((line,index)=>line.segments.map((segment,i)=>{
      const a:P2=vertical?[segment.startX-center[0],line.y-center[1]]:[line.y-center[0],segment.startX-center[1]];
      const b:P2=vertical?[segment.endX-center[0],line.y-center[1]]:[line.y-center[0],segment.endX-center[1]];
      // Both 1.5" plies are physical, continuous below joists; end posts
      // carry the bottom of beam, rather than a thin visual bar.
      const delta=(vertical?1:-1)*(.75/12);
      const off=(sign:number,p:P2):P2=>[p[0]+(vertical?0:sign*delta),p[1]+(vertical?sign*delta:0)];
      return <group key={'double-beam-'+index+'-'+i}>
        {[-1,1].map(n=><Beam key={n} start={off(n,a)} end={off(n,b)}
          height={beamTop-beamD/2} thickness={beamD} depth={1.5/12}
          color={model.beamMemberSize==='PSL'?'#a8916c':'#a47b54'}/>)}
      </group>;
    }))}
    {model.angledBeamLines.flatMap((line,i)=>[-1,1].map(ply=>{
      const dx=line.end.x-line.start.x,dy=line.end.y-line.start.y,len=Math.hypot(dx,dy);
      const nx=-dy/len*ply*.75/12,ny=dx/len*ply*.75/12;
      return <Beam key={'angled-member-'+i+'-'+ply}
        start={[line.start.x+nx-center[0],line.start.y+ny-center[1]]}
        end={[line.end.x+nx-center[0],line.end.y+ny-center[1]]}
        height={beamTop-beamD/2} thickness={beamD} depth={1.5/12} color="#a47b54"/>;
    }))}
    {/* Connection-location indicators use the shared physical contact plan.
        They are not supplier-specific connector geometry or hole patterns. */}
    <group name="framing-hardware-contact-symbols-field-verify">
      {model.hardware.joistEnds.map(c=><mesh key={c.id} name="joist-hanger-location" position={[c.point.x-center[0],joistBottom+.055,c.point.y-center[1]]}><boxGeometry args={[.19,.11,.19]}/><meshStandardMaterial color="#858b8c" metalness={.68} roughness={.5}/></mesh>)}
      {model.hardware.beamContacts.map(c=>{
        const joist=joists.find(j=>j.id===c.joistId);if(!joist)return null;
        const dx=joist.to.x-joist.from.x,dz=joist.to.y-joist.from.y,angle=Math.atan2(dz,dx);
        return <group key={c.id} name="hurricane-tie-location-formed-steel-envelope" position={[c.point.x-center[0],joistBottom,c.point.y-center[1]]} rotation={[0,-angle,0]}>
          {/* Sheet-metal tabs at the joist side and beam face; location allowance,
              not a supplier-specific connector or approved fastener pattern. */}
          <mesh position={[0,.125,.067]}><boxGeometry args={[.20,.25,.009]}/><meshStandardMaterial color="#a5acaf" metalness={.65} roughness={.48}/></mesh>
          <mesh position={[.128,-.125,.067]}><boxGeometry args={[.009,.25,.20]}/><meshStandardMaterial color="#a5acaf" metalness={.65} roughness={.48}/></mesh>
          <mesh position={[.063,0,.067]}><boxGeometry args={[.126,.035,.035]}/><meshStandardMaterial color="#a5acaf" metalness={.65} roughness={.48}/></mesh>
        </group>;
      })}
    </group>
    {model.postLocations.map(post=>{
      const x=cm(post.x-center[0]),z=cm(post.y-center[1]);
      const nominal=actualPostWidthFt(model.postSize);
      const clear=Math.max(.1,beamBottom);
      const footerSize=Math.max(.72,model.footingDiameterIn/12);
      return <group key={'support-'+post.reference}>
        <InstalledFramingCut cut={{id:post.reference+'-base',footprint:oneSidedPostFootprints(post,nominal).base,from:post,to:post,lengthFt:nominal,widthFt:nominal}}
          center={center} bottom={0} depth={clear} color="#977651"/>
        {beamBottom>0&&<InstalledFramingCut cut={{id:post.reference+'-notched-shoulder',footprint:oneSidedPostFootprints(post,nominal).shoulder,from:post,to:post,lengthFt:nominal,widthFt:nominal}}
          center={center} bottom={beamBottom} depth={beamD} color="#9a7855"/>}
        {/* Two visible allowance markers, NOT approved screw hole centers. */}
        {[1/3,2/3].map(f=><mesh key={f} name="VersaLOK-6in-connection-symbol-field-verify"
          position={[post.bearingX-post.nx*(1.5/12+.012)-center[0],beamBottom+beamD*f,post.bearingY-post.ny*(1.5/12+.012)-center[1]]}
          quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(post.nx,0,post.ny))}>
          <cylinderGeometry args={[.033,.033,.018,12]}/><meshStandardMaterial color="#686d70" metalness={.7} roughness={.5}/></mesh>)}
        <mesh name="post-base-hardware-location" position={[x,.035,z]} rotation={[0,-Math.atan2(post.uy,post.ux),0]}><boxGeometry args={[nominal+.045,.07,nominal+.045]}/><meshStandardMaterial color="#858b8c" metalness={.65} roughness={.55}/></mesh>
        <mesh position={[x,-model.footingDepthIn/24,z]} receiveShadow>
          <cylinderGeometry args={[footerSize/2,footerSize/2,model.footingDepthIn/12,32]}/>
          <meshStandardMaterial color="#aeb4b2" roughness={.92}/>
        </mesh>

      </group>;
    })}
  </group>;
}

function InstalledFramingCut({cut,center,bottom,depth,color}:{cut:FramingCut;center:P2;bottom:number;depth:number;color:string}){
  const geometry=useMemo(()=>{
    const shape=new THREE.Shape();cut.footprint.forEach((p,i)=>i===0?shape.moveTo(p.x-center[0],-(p.y-center[1])):shape.lineTo(p.x-center[0],-(p.y-center[1])));shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1});g.rotateX(-Math.PI/2);return g;
  },[cut,center,depth]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh name={'installed-framing-'+cut.id} geometry={geometry} position={[0,bottom,0]} castShadow receiveShadow><meshStandardMaterial color={color} roughness={.82}/></mesh>;
}
