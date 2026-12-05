import { FinishPhotoMaterial } from './EveningSurfaceMaterial';
import { SKIRT_GATE_HARDWARE,skirtGateHingeStations } from '../../lib/skirtingGateHardware';
import { useEffect,useMemo } from 'react';
import * as THREE from 'three';
import type { DeckModel } from '../../lib/deckModel';
import type { ConsultationProject } from '../../lib/consultationProject';
import type { ConstructionPart,ConstructionConnection } from '../../lib/constructionAssembly';
import { buildConstructionSkirting } from '../../lib/constructionSkirting';
import { buildDeckSkirting,type SkirtSide } from '../../lib/deckSkirting';
import { framingDepthFt } from '../../lib/constructionFraming';
import { Block,type P2 } from './Primitives';

/** The source polygon is the actual cut face. Two ordered profile faces
 * make one physical prism; no full-width replacement board or extra jamb. */
function SkirtPart({part,center,texture}:{part:ConstructionPart;center:P2;texture:THREE.Texture|null}){
 const geometry=useMemo(()=>{
  const vertices=part.vertices??[],profile=part.profile??[],n=profile.length;
  if(n<3||vertices.length!==2*n)return null;
  const shape=profile.map(p=>new THREE.Vector2(p.stationFt,p.elevationFt));
  const faces=THREE.ShapeUtils.triangulateShape(shape,[]);
  const indices:number[]=[];
  for(const [a,b,c]of faces)indices.push(c,b,a,n+a,n+b,n+c);
  for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(i,j,n+j,i,n+j,n+i);}
  const positions:number[]=[],uv:number[]=[];
  const s0=Math.min(...profile.map(p=>p.stationFt)),s1=Math.max(...profile.map(p=>p.stationFt));
  const vertical=Math.hypot(part.axis.to.x-part.axis.from.x,part.axis.to.y-part.axis.from.y)<.001;
  for(const index of indices){
   const p=vertices[index],q=profile[index%n];positions.push(p.x-center[0],p.z,p.y-center[1]);
   const along=(q.stationFt-s0)/Math.max(.001,s1-s0),up=(q.elevationFt-part.zBottom)/Math.max(.001,part.zTop-part.zBottom);
   uv.push(vertical?up:along,vertical?along:up);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
 },[part,center]);
 useEffect(()=>()=>geometry?.dispose(),[geometry]);
 if(!geometry)return null;
 const frame=part.kind==='skirt-support',synthetic=!frame&&!part.material.includes('KDAT');
 const color=frame?'#927654':part.material.includes('PVC')?'#d8dad6':synthetic?'#bcb5aa':'#b19a79';
 return <mesh name={part.id} geometry={geometry} castShadow receiveShadow
   userData={{constructionPartId:part.id,stockReference:part.stockReference}}>
   {synthetic&&texture?<FinishPhotoMaterial map={texture} side={THREE.DoubleSide}/>:
    <meshStandardMaterial color={color} roughness={.82} side={THREE.DoubleSide}/>}
 </mesh>;
}
function GateHardware({connection,parts,center}:{connection:ConstructionConnection;parts:ConstructionPart[];center:P2}){
 const top=parts.find(p=>p.source.notes.some(n=>n.includes(': gate-top;')));
 if(!top?.vertices?.length||!top.profile?.length)return null;
 const n=top.profile.length,a=top.vertices[0],b=top.vertices[n];
 const depth=Math.hypot(b.x-a.x,b.y-a.y),nx=(b.x-a.x)/depth,ny=(b.y-a.y)/depth;
 const bottom=Math.min(...parts.map(p=>p.zBottom)),upper=Math.max(...parts.map(p=>p.zTop));
 const count=connection.hardware.find(h=>h.name.includes('hinge'))?.quantity??2;
 const along=[top.axis.to.x-top.axis.from.x,top.axis.to.y-top.axis.from.y];
 const length=Math.hypot(...along),ux=along[0]/length,uy=along[1]/length;
 const yaw=-Math.atan2(uy,ux);
 const at=(s:number,z:number):[number,number,number]=>[
  connection.point.x+ux*s+nx*.095-center[0],z,connection.point.y+uy*s+ny*.095-center[1]];
 const steel='#242527',inch=1/12;
 const hingeLength=SKIRT_GATE_HARDWARE.hinge.lengthIn*inch,slideLength=SKIRT_GATE_HARDWARE.slide.lengthIn*inch,caneLength=SKIRT_GATE_HARDWARE.cane.lengthIn*inch;
 return <group name="placed-hinged-skirting-access-gate-hardware-concept">
   {skirtGateHingeStations(bottom,upper,count).map((station,i)=><group key={i} position={at(0,station)} rotation={[0,yaw,0]}>
     {/* Nominal 3.5-in T-strap silhouette; other dimensions and holes illustrative. */}
     <Block position={[-.065,0,0]} size={[.12,.23,.012]} color={steel} metalness={.35}/>
     <Block position={[hingeLength/2,0,0]} size={[hingeLength,.075,.012]} color={steel} metalness={.35}/>
     <Block position={[.045,0,0]} size={[.09,.18,.013]} color={steel} metalness={.35}/>
     <mesh position={[0,0,.035]}><cylinderGeometry args={[.034,.034,.265,16]}/><meshStandardMaterial color={steel} metalness={.35} roughness={.45}/></mesh>
   </group>)}
   <group name="slide-bolt-and-keeper-concept" position={at(length,(bottom+upper)/2)} rotation={[0,yaw,0]}>
    <Block position={[-.19,0,0]} size={[slideLength,.12,.025]} color={steel} metalness={.42}/>
    <Block position={[.07,0,0]} size={[.11,.13,.025]} color={steel} metalness={.42}/>
    <mesh position={[-.075,0,.045]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.020,.020,slideLength,12]}/><meshStandardMaterial color={steel} metalness={.4} roughness={.4}/></mesh>
    <Block position={[-.23,.055,.055]} size={[.035,.12,.04]} color={steel} metalness={.4}/>
   </group>
   {connection.hardware.some(h=>h.name.includes('cane bolt'))&&<group name="cane-drop-bolt-with-guides-concept" position={at(length-.14,bottom+caneLength/2)} rotation={[0,yaw,0]}>
    <mesh position={[0,0,.045]}><cylinderGeometry args={[.022,.022,caneLength,12]}/><meshStandardMaterial color={steel} metalness={.4} roughness={.4}/></mesh>
    <Block position={[.07,caneLength/2,.045]} size={[.18,.045,.045]} color={steel} metalness={.42}/>
    {[-caneLength*.3,caneLength*.24].map(z=><Block key={z} position={[0,z,0]} size={[.12,.065,.07]} color={steel} metalness={.42}/>)}
   </group>}
 </group>;
}
function latticeTexture(vinyl:boolean){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const context=canvas.getContext('2d');
 if(context){
  const colors=vinyl?['#e5e8e7','#f8faf9']:['#8d6943','#ba976c'];
  for(const [angle,color] of [[1,colors[0]],[-1,colors[1]]] as const){
   context.strokeStyle=color;context.lineWidth=13;
   for(let shift=-256;shift<=256;shift+=64){
    context.beginPath();
    context.moveTo(shift,angle===1?0:128);
    context.lineTo(shift+128,angle===1?128:0);
    context.stroke();
   }
  }
 }
 const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function LatticePanel({name,points,uv,texture,vinyl}:{
 name:string;points:[number,number,number][];uv:number[];texture:THREE.Texture;vinyl:boolean;
}){
 const geometry=useMemo(()=>{
  const built=new THREE.BufferGeometry();
  built.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  built.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  built.setIndex([0,1,2,0,2,3]);built.computeVertexNormals();return built;
 },[points,uv]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <mesh name={name} geometry={geometry} castShadow receiveShadow>
  <meshStandardMaterial map={texture} transparent alphaTest={.45} side={THREE.DoubleSide}
   roughness={vinyl?.58:.85} metalness={0}/>
 </mesh>;
}
/** Open-weave lattice follows each measured grade and leaves access holes open.
 * The transparent crossed-strip surface is a finish visual, not a supplier BOM. */
function LatticeSkirting3D({model,center,height,values,lowerTier}:{
 model:DeckModel;center:P2;height:number;values:ConsultationProject['values'];lowerTier:boolean;
}){
 const plan=useMemo(()=>buildDeckSkirting(model.edgeSegments,model.exposedSegments,height,
  framingDepthFt(model.joistSize)*12,values,lowerTier?'lower':''),[model,height,values,lowerTier]);
 const vinyl=plan.options.material==='lattice-vinyl';
 const texture=useMemo(()=>latticeTexture(vinyl),[vinyl]);
 useEffect(()=>()=>texture.dispose(),[texture]);
 const topY=height-framingDepthFt(model.joistSize)-model.deckBoardThicknessFt;
 const spans=(side:SkirtSide)=>{
  const result:{start:number;end:number}[]=[];
  let start=0;
  for(const opening of side.openings){
   if(opening.offset>start+.001)result.push({start,end:opening.offset});
   start=Math.max(start,opening.offset+opening.width);
  }
  if(start<side.lengthFt-.001)result.push({start,end:side.lengthFt});
  return result;
 };
 if(!plan.enabled||!plan.sides.length)return null;
 return <group name={vinyl?'vinyl-lattice-skirting':'wood-lattice-skirting'}>
  {plan.sides.flatMap(side=>{
   const edge=model.edgeSegments.find(item=>item.index===side.edgeIndex);
   if(!edge)return [];
   const ux=(edge.end.x-edge.start.x)/edge.length,uz=(edge.end.y-edge.start.y)/edge.length;
   const at=(station:number,y:number):[number,number,number]=>[
    edge.start.x+ux*station-center[0],y,edge.start.y+uz*station-center[1]];
   const bottom=(station:number)=>topY-side.startHeightFt-
    (side.endHeightFt-side.startHeightFt)*station/side.lengthFt;
   return spans(side).map(({start,end},index)=>{
    const points=[at(start,topY),at(end,topY),at(end,bottom(end)),at(start,bottom(start))];
    const uv=[start*2,topY*2,end*2,topY*2,end*2,bottom(end)*2,start*2,bottom(start)*2];
    return <LatticePanel key={side.edgeIndex+'-'+index} name={'lattice-panel-'+side.edgeIndex+'-'+index}
      points={points} uv={uv} texture={texture} vinyl={vinyl}/>;
   });
  })}
 </group>;
}
export function DeckSkirting3D({model,center,height,values,texture,lowerTier=false}:{
 model:DeckModel;center:P2;height:number;lowerTier?:boolean;
 values:ConsultationProject['values'];texture:THREE.Texture|null;
}){
 const selected=String(values[lowerTier?'lowerSkirtingMaterial':'skirtingMaterial']??'kdat');
 const assembly=useMemo(()=>selected.startsWith('lattice-')?{parts:[],connections:[]}:
  buildConstructionSkirting({id:lowerTier?'L':'M',label:lowerTier?'Lower deck':'Main deck',
   deck:model,heightFt:height,values}),[model,height,values,lowerTier,selected]);
 if(selected==='lattice-wood'||selected==='lattice-vinyl')return <LatticeSkirting3D
   model={model} center={center} height={height} values={values} lowerTier={lowerTier}/>;
 if(!assembly.parts.length)return null;
 const partMap=new Map(assembly.parts.map(part=>[part.id,part]));
 return <group name="exact-deck-and-stair-skirting-from-construction-parts">
  {assembly.parts.map(part=><SkirtPart key={part.id} part={part} center={center} texture={texture}/>)}
  {assembly.connections.filter(c=>c.kind==='skirting-access-gate').map(connection=><GateHardware
    key={connection.id} connection={connection} center={center}
    parts={connection.partIds.flatMap(id=>{const part=partMap.get(id);return part?[part]:[];})}/>)}
 </group>;
}
