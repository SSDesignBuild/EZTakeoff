import {buildPatioPanelLayout} from './patioLayout';
import {planInsulatedRoofPanels} from './renaissanceRoofGeometry';
import type {ConsultationProject} from './consultationProject';
import type {RoofPanelLayout} from './renaissanceRoofGeometry';
export type FixturePoint=readonly [number,number];
/** Same 2/4-ft fan-beam slot rules as Admin. Only exact supported modular
 * widths use this calculation; odd closures need supplier review.
 * Gable callers use projection as the module span on each roof half. */
export function studioFanBeamLayout(width:number,count:number){
 const normal=planInsulatedRoofPanels(width,48);
 if(!count||width<2||width>120||Math.abs(width*2-Math.round(width*2))>1e-6)return {roof:normal,slots:[],pieces:[],supported:false};
 const layout=buildPatioPanelLayout(width,4,count);
 const modules=layout.pieces.map(p=>({startFt:p.positionIn/12,endFt:(p.positionIn+p.widthIn)/12,centerFt:(p.positionIn+p.widthIn/2)/12,widthFt:p.widthIn/12}));
 const roof:RoofPanelLayout={spanFt:width,modules,seamsFt:modules.slice(0,-1).map(p=>p.endFt)};
 return {roof,slots:layout.fanOptions.filter(slot=>{const p=layout.pieces[slot.pieceIndex];return p.widthIn===24||p.widthIn===48;}),pieces:layout.pieces,supported:true};
}
export function studioRoofModules(project:ConsultationProject,width:number){
 const count=Math.min(4,Math.max(0,Math.round(Number(project.values.patioFanCount)||0))),panel=project.coverFamily!=='Fresco'&&(project.coverFamily!=='Classico'||project.values.patioFanAttachment==='panel');
 return panel&&count?studioFanBeamLayout(width,count).roof:planInsulatedRoofPanels(width,48);
}
export function fixtureCustomPosition(values:ConsultationProject['values'],prefix:'patioFan'|'patioCanLight',index:number):FixturePoint|null{
 if(values[`${prefix}Custom${index}`]!==true&&values[`${prefix}Custom${index}`]!=='true')return null;
 const clamp=(n:unknown)=>Number.isFinite(Number(n))?Math.max(0,Math.min(100,Number(n)))/100:.5;
 return [clamp(values[`${prefix}Across${index}`]),clamp(values[`${prefix}Along${index}`])];
}
