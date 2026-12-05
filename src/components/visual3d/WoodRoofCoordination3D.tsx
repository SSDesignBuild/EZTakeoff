import {useMemo} from 'react';
import type {WoodRoofPlan,WoodValues} from '../../lib/woodRoofModel';
import {woodEnclosureFinish} from '../../lib/woodRoofCoordination';
import {DolceScreenWall} from './RenaissanceCover3D';
import {EliteAddARoomWall3D} from './EliteAddARoomWall3D';
import {currentEliteSunroomSettings,eliteWallSettings,eliteWallSections} from '../../lib/eliteSunroomStudio';
import {wallUprights,wallChairRail,wallTreatment,wallKickHeightFt,wallOpenView,wallScreenFrameColor,wallKickPanelColor,wallScreenFabric,SCREEN_CORNER_WIDTH_FT,SCREEN_CORNER_DEPTH_FT} from '../../lib/enclosurePerimeter';
import {screenEntriesForRun} from '../../lib/screenWallScope';
import {getCoverFinish} from '../../data/visualCatalog';
import {PatioFan,CeilingLight,PreviewLamp} from './LightingAddons3D';
import {planLightingPreviewSources} from '../../lib/lightingAddons';

/** Reuse the actual screen/Elite wall and fixture components instead of a
 * second generic wall renderer. Their opening dimensions come from the
 * canonical wood model. Product fit and engineering are still review items. */
export function WoodRoofCoordination3D({model,values,lightingPreview=false}:{model:WoodRoofPlan;values:WoodValues;lightingPreview?:boolean}){
 const q=model.coordination,finish=woodEnclosureFinish(values),p=q.project;
 const sources=useMemo(()=>planLightingPreviewSources(q.fixtures),[q.fixtures]);
 return <group name="wood-measured-enclosure-and-electrical-review">
  {q.corners.map(c=><mesh key={c.id} name={'wood-room-corner-'+c.id} position={[c.center[0],(c.topY+c.bottomY)/2,c.center[1]]}
   rotation={[0,-c.angle,0]} castShadow receiveShadow>
   <boxGeometry args={[c.widthFt??SCREEN_CORNER_WIDTH_FT,c.topY-c.bottomY,c.depthFt??SCREEN_CORNER_DEPTH_FT]}/>
   <meshStandardMaterial color={c.kind==='sunroom'?({bronze:'#574b40',wheat:'#c6b59a',clay:'#aa9d87',white:'#e7e9e7'}[currentEliteSunroomSettings(p).framingColor]):finish} metalness={.35} roughness={.55}/>
  </mesh>)}
  {q.screenRuns.map(r=>{const entries=screenEntriesForRun(p,r,q.screenRuns);
    const frameColor=wallScreenFrameColor(p,r.id),kickColor=wallKickPanelColor(p,r.id);
    const frame=frameColor==='match'?finish:getCoverFinish(frameColor),kick=kickColor==='match'?finish:getCoverFinish(kickColor);
    return <DolceScreenWall key={r.id} {...r} bottom={r.bottomY} openView={wallOpenView(p,r.id)} finish={frame} kickFinish={kick} fabric={wallScreenFabric(p,r.id)} treatment={wallTreatment(p,r.id)} kickHeightFt={wallKickHeightFt(p,r.id)} center={[model.config.x+model.config.width/2,model.config.z+model.config.depth/2]} uprights={wallUprights(p,r.id)} chairRail={wallChairRail(p,r.id)===true} doors={entries.map(entry=>({...entry,enabled:true,finish:entry.finish==='match'?frame:getCoverFinish(entry.finish==='Clay'?'Sandstone':entry.finish)}))}/>;})}
  {q.eliteRuns.map(r=><EliteAddARoomWall3D key={r.id} run={r} sections={eliteWallSections(p,r)} settings={eliteWallSettings(currentEliteSunroomSettings(p),r.id)}/>)}
  {q.fixtures.map(f=>f.category==='fan'?<PatioFan key={f.id} fixture={f} on={lightingPreview}/>:<CeilingLight key={f.id} fixture={f} on={lightingPreview}/>)}
  {q.outlets.map(o=><group key={o.id} name={o.id+'-weatherproof-receptacle-envelope'} position={o.position} rotation={[0,o.yaw,0]}>
   <mesh castShadow><boxGeometry args={o.sizeFt}/><meshStandardMaterial color="#a1a1a0" metalness={.22} roughness={.6}/></mesh>
   <mesh position={[0,0,o.sizeFt[2]/2+.004]}><boxGeometry args={[o.sizeFt[0]*.84,o.sizeFt[1]*.86,.012]}/><meshStandardMaterial color="#deded8" roughness={.52}/></mesh>
   <mesh position={[0,o.sizeFt[1]*.33,o.sizeFt[2]/2+.012]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.016,.016,o.sizeFt[0]*.82,12]}/><meshStandardMaterial color="#888985" metalness={.45} roughness={.5}/></mesh>
  </group>)}
  {lightingPreview&&sources.map(s=><PreviewLamp key={s.fixtureIds.join('-')} source={s}/>)}
 </group>;
}
