import {useMemo,useEffect} from 'react';
import {DoubleSide,FrontSide} from 'three';
import type {WoodSolid} from '../../lib/woodRoofModel';
import {woodGrainTexture,woodSolidBatches} from '../../lib/woodRoofMesh';
/** One mesh per material group for opaque members. Transparent sheets remain
 * individually sorted; all part IDs remain in the shared solid model. */
export function WoodParts3D({parts}:{parts:WoodSolid[]}){
 const batches=useMemo(()=>woodSolidBatches(parts),[parts]);
 const hasStructuralGrain=batches.some(batch=>batch.grain&&!batch.boardFace);
 const hasCeilingBoards=batches.some(batch=>batch.boardFace);
 const texture=useMemo(()=>hasStructuralGrain?woodGrainTexture():null,[hasStructuralGrain]);
 const boardTexture=useMemo(()=>hasCeilingBoards?woodGrainTexture(true):null,[hasCeilingBoards]);
 useEffect(()=>()=>texture?.dispose(),[texture]);
 useEffect(()=>()=>boardTexture?.dispose(),[boardTexture]);
 useEffect(()=>()=>batches.forEach(b=>b.geometry.dispose()),[batches]);
 return <>{batches.map(b=><mesh key={b.key} name={b.key} userData={{partIds:b.partIds}} geometry={b.geometry} castShadow={!b.transparent} receiveShadow><meshStandardMaterial color={b.color} map={b.boardFace?boardTexture:b.grain?texture:null} vertexColors={b.boardFace} metalness={b.metal?.35:0} roughness={b.metal?.45:.84} transparent={b.transparent} opacity={b.opacity} depthWrite={!b.transparent} side={b.transparent?DoubleSide:FrontSide}/></mesh>)}</>;
}
