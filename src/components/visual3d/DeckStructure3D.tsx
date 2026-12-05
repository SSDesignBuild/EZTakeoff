import {straightHanger} from '../../lib/supplierHardware';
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
export function DeckStructure3D({model,center,height,selectedHanger}:{
  model:DeckModel;center:P2;height:number;selectedHanger?:string;
}){
  const boardThickness=model.deckBoardThicknessFt;
  const joistD=framingDepthFt(model.joistSize);
  const standard=straightHanger(model.joistSize);
  const catalogHanger=!selectedHanger || selectedHanger.trim().toUpperCase()===standard?.sku ? standard : null;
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
      {model.hardware.joistEnds.map(c=>{
        const joist=joists.find(j=>j.id===c.joistId);if(!joist)return null;
        const p=c.point,atFrom=Math.hypot(p.x-joist.from.x,p.y-joist.from.y)<Math.hypot(p.x-joist.to.x,p.y-joist.to.y),other=atFrom?joist.to:joist.from;
        const a=Math.atan2(other.y-p.y,other.x-p.x),seat=Math.min((catalogHanger?.seatIn??2)/12,joist.lengthFt/4),w=catalogHanger?catalogHanger.widthIn/12:joist.widthFt,th=.05/12,h=catalogHanger?catalogHanger.heightIn/12:joistD*.82,flange=.9/12;
        // Generic formed U-seat with side and face flanges, sized to actual
        // members. Skewed members keep a location marker, not a square hanger.
        if(c.angled)return <mesh key={c.id} name="skewed-hanger-location" position={[p.x-center[0],joistBottom+.055,p.y-center[1]]}><boxGeometry args={[.19,.11,.19]}/><meshStandardMaterial color="#929b9e" metalness={.7} roughness={.48}/></mesh>;
        return <group key={c.id} name="joist-hanger-location-formed-seat" userData={{candidateModel:catalogHanger?.sku,geometry:catalogHanger?"catalog seat width, depth and height; schematic flanges":"schematic connection location"}} position={[p.x-center[0],joistBottom,p.y-center[1]]} rotation={[0,-a,0]}>
          <mesh position={[seat/2,-th/2,0]}><boxGeometry args={[seat,th,w+2*th]}/><meshStandardMaterial color="#aab2b6" metalness={.7} roughness={.45}/></mesh>
          {[-1,1].map(sign=><group key={sign}><mesh position={[seat/2,h/2,sign*(w+th)/2]}><boxGeometry args={[seat,h,th]}/><meshStandardMaterial color="#aab2b6" metalness={.7} roughness={.45}/></mesh><mesh position={[th/2,h/2,sign*(w/2+flange/2)]}><boxGeometry args={[th,h,flange]}/><meshStandardMaterial color="#b1b9bd" metalness={.7} roughness={.45}/></mesh></group>)}
        </group>;
      })}
      {model.hardware.beamContacts.map(c=>{
        const joist=joists.find(j=>j.id===c.joistId);if(!joist)return null;
        const beamDefs=model.beamLines.flatMap((line,i)=>line.segments.map((segment,j)=>({id:`B${i+1}-S${j+1}`,from:vertical?{x:segment.startX,y:line.y}:{x:line.y,y:segment.startX},to:vertical?{x:segment.endX,y:line.y}:{x:line.y,y:segment.endX}}))).concat(model.angledBeamLines.map(line=>({id:`BA${line.edgeIndex+1}`,from:line.start,to:line.end})));
        const beam=beamDefs.find(b=>b.id===c.beamId);if(!beam)return null;
        const dx=joist.to.x-joist.from.x,dz=joist.to.y-joist.from.y,jl=Math.hypot(dx,dz),bx=beam.to.x-beam.from.x,bz=beam.to.y-beam.from.y,bl=Math.hypot(bx,bz);if(jl<1e-6||bl<1e-6)return null;
        const ux=dx/jl,uz=dz/jl,vx=bx/bl,vz=bz/bl,nx=-vz,nz=vx;
        // Exact outer beam face on the side nearest the contact and actual
        // joist side face. No claim of an H-series part or nail hole pattern.
        const s=(c.point.x-beam.from.x)*nx+(c.point.y-beam.from.y)*nz,side=s<0?-1:1,delta=side*1.5/12-s;
        const denom=ux*nx+uz*nz;if(Math.abs(denom)<.12)return null;
        const x=c.point.x+ux*delta/denom,z=c.point.y+uz*delta/denom,th=.05/12,w=joist.widthFt/2;
        const along=(x-joist.from.x)*ux+(z-joist.from.y)*uz;if(along<-.001||along>jl+.001)return null;
        const jt=Math.min(3/12,joistD),bt=Math.min(3/12,beamD),tab=1.5/12;
        return <group key={c.id} name="hurricane-tie-location-formed-steel-envelope">
          <mesh position={[x-uz*(w+th/2)-center[0],joistBottom+jt/2,z+ux*(w+th/2)-center[1]]} rotation={[0,-Math.atan2(uz,ux),0]}><boxGeometry args={[tab,jt,th]}/><meshStandardMaterial color="#a5acaf" metalness={.65} roughness={.48}/></mesh>
          <mesh position={[x+nx*side*th/2-center[0],beamTop-bt/2,z+nz*side*th/2-center[1]]} rotation={[0,-Math.atan2(vz,vx),0]}><boxGeometry args={[tab,bt,th]}/><meshStandardMaterial color="#a5acaf" metalness={.65} roughness={.48}/></mesh>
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
