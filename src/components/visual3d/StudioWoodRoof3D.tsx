import {useMemo} from 'react';
import type {ConsultationProject} from '../../lib/consultationProject';
import {planStudioWoodRoof} from '../../lib/studioWoodRoof';
import {WoodParts3D} from './WoodParts3D';
import {WoodRoofCoordination3D} from './WoodRoofCoordination3D';
export function StudioWoodRoof3D({project,center,lightingPreview=false}:{project:ConsultationProject;center:[number,number];lightingPreview?:boolean}){const review=useMemo(()=>planStudioWoodRoof(project),[project.values,project.coverFamily]);if(!review?.model)return null;return <group position={[-center[0],0,-center[1]]} name="wood-roof-review"><WoodParts3D parts={review.model.parts}/><WoodRoofCoordination3D model={review.model} values={review.values} lightingPreview={lightingPreview}/></group>;}
