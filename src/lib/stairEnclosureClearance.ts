import { wallSystem,wallTreatment,wallIsActive } from './enclosurePerimeter';
import { screenWallClearanceOffset } from './screenWallScope';
import type {DeckModel} from './deckModel';
import type {ConsultationProject} from './consultationProject';
import type {StairRailClearanceWall} from './stairRailVisualGeometry';
import {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';


/** The enclosure and rail meshes use the same seated wall coordinates.
 * Reserve the entire frame depth, including its Renaissance end columns;
 * shifting only the post centre can leave its skirt or cap inside a wall. */
export function stairEnclosureClearanceWalls(model:DeckModel,project:ConsultationProject,
 center:readonly [number,number],deckHeight:number):StairRailClearanceWall[]{
  if(project.coverFamily==='none')return [];
  const cover=planRenaissanceCoverWalls(model,project,[center[0],center[1]],deckHeight);
  return cover.measuredRuns.filter(w=>wallIsActive(project,w.id)).flatMap(wall=>{
    const screen=wallSystem(project,wall.id)==='screen';
    const depth=screen?2.875/12:(project.eliteSunroom?.roomSystem==='2-nonthermal'?2:3)/12;
    const [dx,dz]=screen?screenWallClearanceOffset(wall,[cover.xMid,cover.zMid],wallTreatment(project,wall.id)):[0,0];
    const offset=Math.hypot(dx,dz);
    const moved:StairRailClearanceWall={from:[wall.from[0]+dx,wall.from[1]+dz],
      to:[wall.to[0]+dx,wall.to[1]+dz],
      halfDepthFt:offset?depth/2:Math.max(depth/2,cover.profile.postOutsideIn/24)};
    // Inside/outside screens move independently of their structural end
    // columns. Retain both planes when checking the stair post footprint.
    return offset?[moved,{from:wall.from,to:wall.to,halfDepthFt:cover.profile.postOutsideIn/24}]:[moved];
  });
}
