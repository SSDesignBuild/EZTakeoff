import {useMemo,useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {OrbitControls,Bounds} from '@react-three/drei';
import {planWoodRoof,woodRoofEstimate,type WoodValues} from '../lib/woodRoofModel';
import {WoodRoofControls} from './WoodRoofControls';
import {ProjectDrawingStatus} from './ProjectDrawingStatus';
import {WoodParts3D} from './visual3d/WoodParts3D';
import {WoodRoofCoordination3D} from './visual3d/WoodRoofCoordination3D';
import {buildWoodRoofReviewDrawings} from '../lib/woodRoofCad';
import {constructionSheetSvg} from '../lib/constructionCadScene';
import {constructionDxf,constructionVectorPdf} from '../lib/constructionCadExport';
import {MaterialTable} from './MaterialTable';
import {engineeringReviewSet,projectStatusRegister,validReviewGeometry} from '../lib/constructionEngineeringReview';
import {TakeoffPreview} from './TakeoffPreview';
import {TakeoffServiceTabs} from './TakeoffServiceTabs';
import {RoomIcon} from './RoomConfiguration';
function download(data:BlobPart,name:string,mime:string){const url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function WoodRoofReview({values,onValuesChange}:{values:WoodValues;onValuesChange:(f:(v:WoodValues)=>WoodValues)=>void}){
 const model=useMemo(()=>planWoodRoof(values),[values]),est=useMemo(()=>woodRoofEstimate(values),[values]),cad=useMemo(()=>buildWoodRoofReviewDrawings(values,model),[values,model]);const [sheetIndex,setSheetIndex]=useState(0);const [show3d,setShow3d]=useState(false);const [roof,setRoof]=useState(false); const visibleParts=useMemo(()=>model.parts.filter(p=>roof||['post','beam','ridge','rafter','roof-blocking','purlin','footing','ledger','gable-detail'].includes(p.kind)),[model,roof]);const sheet=cad.sheets[Math.min(sheetIndex,cad.sheets.length-1)];
 return <section className="page-stack" aria-label="Wood roof dimensional review">
 <TakeoffPreview>
  {show3d ? <div className="takeoff-wood-canvas">
    <Canvas camera={{position:[25,22,30],fov:42}} dpr={[1,1.5]} frameloop="demand" shadows>
      <ambientLight intensity={.75}/><directionalLight position={[15,25,12]} intensity={1.5} castShadow/>
      <Bounds fit clip observe margin={1.3}>
        <WoodParts3D parts={visibleParts}/><WoodRoofCoordination3D model={model} values={values}/>
      </Bounds>
      <OrbitControls makeDefault/>
    </Canvas>
  </div> : sheet && <div className="takeoff-wood-sheet" dangerouslySetInnerHTML={{__html:constructionSheetSvg(sheet,cad.blocks)}}/>}
 </TakeoffPreview>
 <TakeoffServiceTabs/>
 <div className="takeoff-heading">
  <RoomIcon name="layers"/>
  <div><h2>Wood roof framing</h2><p className="muted">Measured members and roof assembly</p></div>
 </div>
 <div className="takeoff-project-summary">
   <label>Review sheet<select disabled={show3d} value={sheetIndex >= cad.sheets.length ? Math.max(cad.sheets.length-1,0) : sheetIndex}
     onChange={event => setSheetIndex(Number(event.target.value))}>
     {cad.sheets.map((entry,index)=><option key={entry.id} value={index}>{entry.id} — {entry.title}</option>)}
   </select></label>
   <button className="secondary-btn" type="button" aria-pressed={show3d} onClick={()=>setShow3d(value=>!value)}>{show3d?'Show drawing':'Inspect in 3D'}</button>
 </div>
 {show3d&&<label><input type="checkbox" checked={roof} onChange={e=>setRoof(e.target.checked)}/> Show roof coverings and finish layers</label>}
 <WoodRoofControls values={values} model={model} onValuesChange={onValuesChange}/>
 <ProjectDrawingStatus values={values} onValuesChange={onValuesChange}/>
 <div id="wood-roof-materials" className="page-stack">
  <div className="consultation-quick-inputs"><button className="ghost-btn" type="button" disabled={!validReviewGeometry(cad)} onClick={()=>download(constructionVectorPdf(engineeringReviewSet(cad,values)).slice().buffer as ArrayBuffer,'wood-roof-project-drawings.pdf','application/pdf')}>Project drawings PDF</button><button className="ghost-btn" type="button" disabled={!validReviewGeometry(cad)} onClick={()=>download(constructionDxf(engineeringReviewSet(cad,values)),'wood-roof-project-drawings.dxf','application/dxf')}>Project drawings DXF</button><button className="ghost-btn" type="button" disabled={!validReviewGeometry(cad)} onClick={()=>download(constructionVectorPdf(projectStatusRegister(cad,values,!!model.issues.length)).slice().buffer as ArrayBuffer,'wood-roof-project-status-register.pdf','application/pdf')}>Project status register PDF</button></div>
  <MaterialTable items={est.materials} values={values} onValuesChange={onValuesChange} validationIssues={est.validationIssues??[]} orderNotes={est.orderNotes}/>
 </div>
 </section>;
}
