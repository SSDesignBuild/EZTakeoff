import {buildPatioPanelLayout} from './patioLayout';
import {planInsulatedRoofPanels} from './renaissanceRoofGeometry';
import type {ConsultationProject} from './consultationProject';
import type {RoofPanelLayout} from './renaissanceRoofGeometry';
export type FixturePoint=readonly [number,number];

/** Same inch-accurate 2/4-ft modules, closure cuts, and discrete fan slots as
 * Admin Takeoff. Gable callers use projection as the module span on each
 * roof half. */
export function studioFanBeamLayout(width:number,count:number,preferredPanelFt=4,serializedSelections=''){
 const normal=planInsulatedRoofPanels(width,48);
 const panelWidth=preferredPanelFt===2?2:4;
 const targetCount=Math.min(4,Math.max(0,Math.round(Number(count)||0)));
 if(width<2||width>120||Math.abs(width*12-Math.round(width*12))>1e-6)return {roof:normal,slots:[],fanOptions:[],selectedFanOptions:[],pieces:[],notes:[],supported:false};
 const layout=buildPatioPanelLayout(width,panelWidth,targetCount,serializedSelections);
 const selectedFanOptions=layout.selectedFanOptions.filter(slot=>{
  const p=layout.pieces[slot.pieceIndex];return p?.widthIn===24||p?.widthIn===48;
 });
 const modules=layout.pieces.map(p=>({startFt:p.positionIn/12,endFt:(p.positionIn+p.widthIn)/12,centerFt:(p.positionIn+p.widthIn/2)/12,widthFt:p.widthIn/12}));
 const roof:RoofPanelLayout={spanFt:width,modules,seamsFt:modules.slice(0,-1).map(p=>p.endFt)};
 return {roof,slots:selectedFanOptions,fanOptions:layout.fanOptions,selectedFanOptions,pieces:layout.pieces,notes:layout.notes,supported:true};
}

/** The saved takeoff selections flow through the editable Studio copy. A
 * selected fan always gets a corresponding discrete panel support slot. */
export function studioRoofPanelLayout(project:ConsultationProject,width:number,fallbackFanCount=0){
 const values=project.values;
 const configured=Math.max(0,Math.round(Number(values.fanBeamCount)||0));
 const trussMounted=project.coverFamily==='Fresco'||(project.coverFamily==='Classico'&&values.patioFanAttachment!=='panel');
 const fixtureCount=trussMounted?0:Math.max(0,Math.round(Number(values.patioFanCount)||0),Math.round(Number(fallbackFanCount)||0));
 const count=Math.min(4,Math.max(configured,fixtureCount));
 const preferred=Number(values.panelWidth??values.patioPanelWidthFt??4)===2?2:4;
 const selections=String(values.fanBeamSelections??values.patioFanBeamSelections??'');
 return {...studioFanBeamLayout(width,count,preferred,selections),fixtureCount,count};
}

export function studioRoofModules(project:ConsultationProject,width:number){
 const panel=project.coverFamily!=='Fresco';
 return panel?studioRoofPanelLayout(project,width).roof:planInsulatedRoofPanels(width,48);
}
export function fixtureCustomPosition(values:ConsultationProject['values'],prefix:'patioFan'|'patioCanLight',index:number):FixturePoint|null{
 if(values[`${prefix}Custom${index}`]!==true&&values[`${prefix}Custom${index}`]!=='true')return null;
 const clamp=(n:unknown)=>Number.isFinite(Number(n))?Math.max(0,Math.min(100,Number(n)))/100:.5;
 return [clamp(values[`${prefix}Across${index}`]),clamp(values[`${prefix}Along${index}`])];
}
