import {useMemo} from 'react';
import type {WoodRoofPlan,WoodValues} from '../../lib/woodRoofModel';
import {woodEnclosureFinish} from '../../lib/woodRoofCoordination';
import {DolceScreenWall} from './RenaissanceCover3D';
import {EliteAddARoomWall3D} from './EliteAddARoomWall3D';
import {currentEliteSunroomSettings,eliteWallSections} from '../../lib/eliteSunroomStudio';
import {wallUprights,wallChairRail} from '../../lib/enclosurePerimeter';
import {screenDoorPercentForRun} from '../../lib/screenWallScope';
import {PatioFan,CeilingLight,PreviewLamp} from './LightingAddons3D';
import {planLightingPreviewSources} from '../../lib/lightingAddons';

/** Reuse the actual screen/Elite wall and fixture components instead of a
 * second generic wall renderer. Their opening dimensions come from the
 * canonical wood model. Product fit and engineering are still review items. */
export function WoodRoofCoordination3D({model,values,lightingPreview=false}:{model:WoodRoofPlan;values:WoodValues;lightingPreview?:boolean}){
 const q=model.coordination,finish=woodEnclosureFinish(values),p=q.project;
 const sources=useMemo(()=>planLightingPreviewSources(q.fixtures),[q.fixtures]);
 return <group name="wood-measured-enclosure-and-electrical-review">
  {q.screenRuns.map(r=>{const pct=screenDoorPercentForRun(p,r,q.screenRuns);return <DolceScreenWall key={r.id} {...r} bottom={r.bottomY} openView={false} finish={finish} treatment="screens-only" center={[model.config.x+model.config.width/2,model.config.z+model.config.depth/2]} uprights={wallUprights(p,r.id)} chairRail={wallChairRail(p,r.id)===true} door={{enabled:pct!==null,wall:r.id,positionPercent:pct??50,model:'A-100',pet:'none',finish,hinge:'left',swing:'out',kickPlateIn:8}}/>;})}
  {q.eliteRuns.map(r=><EliteAddARoomWall3D key={r.id} run={r} sections={eliteWallSections(p,r)} settings={currentEliteSunroomSettings(p)}/>)}
  {q.fixtures.map(f=>f.category==='fan'?<PatioFan key={f.id} fixture={f} on={lightingPreview}/>:<CeilingLight key={f.id} fixture={f} on={lightingPreview}/>)}
  {q.outlets.map(o=><group key={o.id} name={o.id+'-weatherproof-receptacle-envelope'} position={o.position} rotation={[0,o.yaw,0]}>
   <mesh castShadow><boxGeometry args={o.sizeFt}/><meshStandardMaterial color="#a1a1a0" metalness={.22} roughness={.6}/></mesh>
   <mesh position={[0,0,o.sizeFt[2]/2+.004]}><boxGeometry args={[o.sizeFt[0]*.84,o.sizeFt[1]*.86,.012]}/><meshStandardMaterial color="#deded8" roughness={.52}/></mesh>
   <mesh position={[0,o.sizeFt[1]*.33,o.sizeFt[2]/2+.012]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.016,.016,o.sizeFt[0]*.82,12]}/><meshStandardMaterial color="#888985" metalness={.45} roughness={.5}/></mesh>
  </group>)}
  {lightingPreview&&sources.map(s=><PreviewLamp key={s.fixtureIds.join('-')} source={s}/>)}
 </group>;
}
