import {useMemo,useEffect} from 'react';
import type {WoodSolid} from '../../lib/woodRoofModel';
import {woodSolidBatches} from '../../lib/woodRoofMesh';
/** One mesh per material group for opaque members. Transparent sheets remain
 * individually sorted; all part IDs remain in the shared solid model. */
export function WoodParts3D({parts}:{parts:WoodSolid[]}){
 const batches=useMemo(()=>woodSolidBatches(parts),[parts]);
 useEffect(()=>()=>batches.forEach(b=>b.geometry.dispose()),[batches]);
 return <>{batches.map(b=><mesh key={b.key} name={b.key} userData={{partIds:b.partIds}} geometry={b.geometry} castShadow={!b.transparent} receiveShadow><meshStandardMaterial color={b.color} metalness={b.metal?.35:0} roughness={b.metal?.45:.84} transparent={b.transparent} opacity={b.transparent?.58:1} depthWrite={!b.transparent}/></mesh>)}</>;
}
