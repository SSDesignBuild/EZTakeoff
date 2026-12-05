import {buildPatioPanelLayout,type FanSlot} from './patioLayout';
import {planInsulatedRoofPanels} from './renaissanceRoofGeometry';
import type {ConsultationProject} from './consultationProject';
import type {RoofPanelLayout} from './renaissanceRoofGeometry';
import {RENAISSANCE_TRUSS,type RenaissanceFramePlan} from './renaissanceManufacturer';
import type {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';
import type {LightingFixture} from './lightingAddons';
export type FixturePoint=readonly [number,number];
export const PATIO_FAN_DIAMETERS_IN=[52,48] as const;
export type PatioFanDiameterIn=typeof PATIO_FAN_DIAMETERS_IN[number];
export function readPatioFanDiameterIn(value:unknown):PatioFanDiameterIn|'auto'{
 const diameter=Number(value);
 return diameter===52||diameter===48?diameter:'auto';
}
export type RoofPanelFrame = Pick<ReturnType<typeof planRenaissanceCoverWalls>,
  'plan'|'xMid'|'frameLeft'|'frameRight'|'theoreticalBack'|'back'|'frameFront'>;

/** Same inch-accurate 2/4-ft modules, closure cuts, and discrete fan slots as
 * Admin Takeoff. Gable callers use projection as the module span on each
 * roof half. */
export function studioFanBeamLayout(width:number,count:number,preferredPanelFt=4,serializedSelections='',allowed?:(slot:FanSlot)=>boolean){
 const normal=planInsulatedRoofPanels(width,48);
 const panelWidth=preferredPanelFt===2?2:4;
 const targetCount=Math.min(4,Math.max(0,Math.round(Number(count)||0)));
 if(width<2||width>120||Math.abs(width*12-Math.round(width*12))>1e-6)return {roof:normal,slots:[],fanOptions:[],selectedFanOptions:[],pieces:[],notes:[],supported:false};
 const layout=buildPatioPanelLayout(width,panelWidth,targetCount,serializedSelections,allowed);
 const selectedFanOptions=layout.selectedFanOptions.filter(slot=>{
  const p=layout.pieces[slot.pieceIndex];return p?.widthIn===24||p?.widthIn===48;
 });
 const modules=layout.pieces.map(p=>({startFt:p.positionIn/12,endFt:(p.positionIn+p.widthIn)/12,centerFt:(p.positionIn+p.widthIn/2)/12,widthFt:p.widthIn/12}));
 const roof:RoofPanelLayout={spanFt:width,modules,seamsFt:modules.slice(0,-1).map(p=>p.endFt)};
 return {roof,slots:selectedFanOptions,fanOptions:layout.fanOptions,selectedFanOptions,pieces:layout.pieces,notes:layout.notes,supported:true};
}

/** The saved takeoff selections flow through the editable Studio copy. A
 * selected fan always gets a corresponding discrete panel support slot. */
export function studioRoofPanelLayout(project:ConsultationProject,width:number,fallbackFanCount=0,cover?:RoofPanelFrame){
 const values=project.values;
 const trussMounted=project.coverFamily==='Fresco'||(project.coverFamily==='Classico'&&values.patioFanAttachment!=='panel');
 const fixtureCount=trussMounted?0:Math.max(0,Math.round(Number(values.patioFanCount)||0),Math.round(Number(fallbackFanCount)||0));
 const selectedFans=Math.min(4,fixtureCount);
 // A gable station can serve one fan on each of its two separate roof planes.
 // A panel on one plane still receives only one fan pending a manufacturer
 // multiple-fixture load approval.
 const count=cover?.plan.gable?Math.ceil(selectedFans/2):selectedFans;
 const preferred=Number(values.panelWidth??values.patioPanelWidthFt??4)===2?2:4;
 const selections=String(values.fanBeamSelections??values.patioFanBeamSelections??'');
 const frame=cover?.plan;
 const allowed=cover&&frame?.family==='Classico'&&fixtureCount>0?(slot:FanSlot)=>{
  const station=slot.centerIn/12;
  const trussStations=frame.gable?frame.gableTrussStationsFt:frame.projectionTrussStationsFt.map(x=>x+width/2);
  const keepClear=RENAISSANCE_TRUSS.outsideWidthIn/24+.15;
  // Ceiling stem must clear the physical truss. The blade envelope also
  // needs the 18-inch wall clearance used by the fixture layout.
  const selectedDiameter=readPatioFanDiameterIn(values.patioFanDiameterIn);
  const clearance=(selectedDiameter==='auto'?Math.min(...PATIO_FAN_DIAMETERS_IN):selectedDiameter)/24+1.5;
  const origin=frame.gable?cover.theoreticalBack-frame.rearOverhangFt:cover.xMid-width/2;
  const near=(frame.gable?cover.back:cover.frameLeft)-origin;
  const far=(frame.gable?cover.frameFront:cover.frameRight)-origin;
  return station>=near+clearance-1e-8&&station<=far-clearance+1e-8&&trussStations.every(x=>Math.abs(x-station)>keepClear);
 }:undefined;
 return {...studioFanBeamLayout(width,count,preferred,selections,allowed),fixtureCount,count};
}

export function studioPanelStock(project:ConsultationProject,plan:RenaissanceFramePlan,layout:ReturnType<typeof studioRoofPanelLayout>,fixtures:readonly LightingFixture[]){
 type Plane='left'|'right'|'single'|'unassigned';
 const panels:{pieceIndex:number;plane:Plane;fan:boolean;lengthFt:number}[]=[];
 if(!layout.supported)return panels;
 const lengthFt=plan.gable?Math.hypot(plan.roofWidthFt/2,plan.ridgeTopFt-plan.backTopFt):plan.roofProjectionFt*Math.hypot(1,plan.pitchInPerFt/12);
 const occupied=new Map<number,Set<Plane>>();
 for(const f of fixtures){
  const p=f.panelSupport;if(!p)continue;
  const planes=occupied.get(p.pieceIndex)??new Set<Plane>();planes.add(p.plane);occupied.set(p.pieceIndex,planes);
 }
 const active=[...occupied.values()].reduce((n,planes)=>n+planes.size,0);
 let spare=Math.max(0,layout.selectedFanOptions.length-active);
 for(const [i] of layout.pieces.entries()){
  const selected=layout.selectedFanOptions.some(slot=>slot.pieceIndex===i);
  if(!plan.gable){panels.push({pieceIndex:i,plane:'single',fan:selected,lengthFt});continue;}
  const planes=occupied.get(i)??new Set<Plane>();
  if(selected&&!planes.size&&spare>0){
   spare--;
   const side=project.values.gableSpareFanPlane;
   if(side==='left'||side==='right')planes.add(side);
   else {panels.push({pieceIndex:i,plane:'unassigned',fan:true,lengthFt},{pieceIndex:i,plane:'unassigned',fan:false,lengthFt});continue;}
  }
  for(const plane of ['left','right'] as const)panels.push({pieceIndex:i,plane,fan:planes.has(plane),lengthFt});
 }
 return panels;
}
export function studioRoofModules(project:ConsultationProject,width:number,frame?:RoofPanelFrame){
 const panel=project.coverFamily!=='Fresco';
 return panel?studioRoofPanelLayout(project,width,0,frame).roof:planInsulatedRoofPanels(width,48);
}
export function fixtureCustomPosition(values:ConsultationProject['values'],prefix:'patioFan'|'patioCanLight',index:number):FixturePoint|null{
 if(values[`${prefix}Custom${index}`]!==true&&values[`${prefix}Custom${index}`]!=='true')return null;
 const clamp=(n:unknown)=>Number.isFinite(Number(n))?Math.max(0,Math.min(100,Number(n)))/100:.5;
 return [clamp(values[`${prefix}Across${index}`]),clamp(values[`${prefix}Along${index}`])];
}
