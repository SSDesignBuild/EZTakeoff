import type { ConsultationProject } from './consultationProject';
import type { SunroomSectionConfig } from './types';
import type { RenaissanceWallMeasure,CoverWallSide } from './renaissanceCoverWallLayout';
import { createSunroomSection,parseSunroomSections } from './sectioning';
import { SERVICES } from '../data/services';
import { calculateEstimate } from './estimate';
import { sunroomDoorRect,sunroomRoofTopFtAt,sunroomDoorWidthFeet,sunroomOversizeWindows,SUNROOM_WINDOW_MAX_FT } from './sunroomSectionGeometry';
import { ELITE_PRIME_DOOR_HEIGHT_FT } from './elitePrimeDoorGeometry';

export type EliteSunroomFinish='white'|'wheat'|'clay'|'bronze';
export type EliteSystem='3-thermal'|'2-nonthermal';
export type EliteWallFinishes={framingColor:EliteSunroomFinish;panelColor:EliteSunroomFinish;windowColor:EliteSunroomFinish};
export interface EliteSunroomSettings{
 roomSystem:EliteSystem;
 framingColor:EliteSunroomFinish;
 panelColor:EliteSunroomFinish;
 windowColor:EliteSunroomFinish;
 glassType:'clear-insulated';
 // With a Renaissance cover we are enclosing EXISTING structural posts.
 // No independent Elite corner posts; the Admin service retains its own
 // optional full-new-structure workflow.
 buildMode:'existing-structure';
 walls:Partial<Record<CoverWallSide,string>>;
 wallFinishes?:Partial<Record<CoverWallSide,Partial<EliteWallFinishes>>>;
}
const adminSunroom=SERVICES.find(service=>service.slug==='sunrooms');
export function defaultEliteSunroomSettings():EliteSunroomSettings{
 const d=adminSunroom?.defaults;
 return {
  roomSystem:d?.roomSystem==='2-nonthermal'?'2-nonthermal':'3-thermal',
  framingColor:(d?.framingColor??'white') as EliteSunroomFinish,
  panelColor:(d?.panelColor??'white') as EliteSunroomFinish,
  windowColor:(d?.windowColor??'white') as EliteSunroomFinish,
  glassType:'clear-insulated',buildMode:'existing-structure',walls:{},wallFinishes:{},
 };
}
export function currentEliteSunroomSettings(project:ConsultationProject):EliteSunroomSettings{
 const defaults=defaultEliteSunroomSettings(),saved=project.eliteSunroom;
 return {...defaults,...saved,buildMode:'existing-structure',
  glassType:'clear-insulated',walls:{...saved?.walls},wallFinishes:{...saved?.wallFinishes}};
}
/** A selected wall inherits the room finish until it is explicitly changed. */
export function eliteWallSettings(settings:EliteSunroomSettings,id:CoverWallSide):EliteSunroomSettings{
 return {...settings,...settings.wallFinishes?.[id]};
}
const roundFt=(ft:number)=>Math.round(ft*1000)/1000;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export function eliteDoorExceedsRoof(section:SunroomSectionConfig):boolean{
 const door=sunroomDoorRect(section);
 return !!door&&Math.min(sunroomRoofTopFtAt(section,door.start),
  sunroomRoofTopFtAt(section,door.end))<ELITE_PRIME_DOOR_HEIGHT_FT+.05;
}
/**
 * In Admin Sunrooms a SECTION is the entire physical opening between posts
 * (e.g. a single 11'6" side). Uprights partition that ONE opening into
 * multiple manufactured windows. Never auto-split one wall into "sections"
 * for each glazing bay: that duplicates DRC/receivers/fasteners and destroys
 * the one-piece triangular transom slope.
 *
 * The total height is measured at the TALLER end. A sloped wall's left/right
 * transom rises are the amount above the common horizontal main-window head:
 * 9-ft rear -> 8-ft front means a 1-ft-to-0-ft transom, not three
 * independently sloping main-window sections.
 */
export function makeDefaultEliteWallSections(run:RenaissanceWallMeasure):SunroomSectionConfig[]{
 const available=run.widthFt;
 if(!Number.isFinite(available)||available<2)return [];
 const leftHeight=Math.max(0,run.topFrom-run.bottomY);
 const rightHeight=Math.max(0,run.topTo-run.bottomY);
 const lower=Math.min(leftHeight,rightHeight);
 const upper=Math.max(leftHeight,rightHeight);
 const kickHeight=Math.min(2,Math.max(0,lower-5));
 // New defaults split off a level transom to respect the gross window limit.
 const head=Math.min(lower,kickHeight+SUNROOM_WINDOW_MAX_FT);
 const hasTransom=upper-head>.05;
 const includeDoor=run.id==='front'&&available>=7&&lower>=ELITE_PRIME_DOOR_HEIGHT_FT+.05;
 // Around 4-ft glazing bays: 11'6" side => two internal uprights => 3 lites.
 // For a front entry the door jambs already create two additional boundaries.
 const usable=available-(includeDoor?3:0);
 const glazingBays=Math.max(1,Math.ceil(usable/4));
 const uprights=Math.max(0,glazingBays-(includeDoor?2:1));
 return [createSunroomSection(0,{
   id:'elite-'+run.id+'-opening-1',
   label:run.id+' opening',width:roundFt(available),widthSource:'measured',height:roundFt(upper),
   uprights,mainSection:'horizontal-sliders',
   kickSection:'insulated',kickHeight,
   transomType:hasTransom?'picture-window':'none',
   leftTransomHeight:hasTransom?roundFt(leftHeight-head):0,
   rightTransomHeight:hasTransom?roundFt(rightHeight-head):0,
   doorType:includeDoor?'single':'none',
   doorWidthIn:36,doorHinge:'left',doorPlacement:'center',
   doorAboveSection:'window',uprightMode:'all',electricChase:false,
   bottomAttach:'wood',topAttach:'metal',leftAttach:'metal',rightAttach:'metal',...run.receiverSurfaces,
 })];
}
/** A wall's two transom rises share ONE level head. An edit to either end
 * is constrained by the actual roof elevations, never an independent slope. */
export function fitEliteTransom(run:RenaissanceWallMeasure,section:SunroomSectionConfig,
 end:'left'|'right',riseFt:number):SunroomSectionConfig{
 const left=Math.max(0,run.topFrom-run.bottomY),right=Math.max(0,run.topTo-run.bottomY);
 if(![left,right,riseFt].every(Number.isFinite)||Math.min(left,right)<=0)return section;
 const anchor=end==='left'?left:right;
 const minimumHead=Math.min(Math.min(left,right),Math.max(section.kickHeight+1,
  section.doorType==='none'?1:ELITE_PRIME_DOOR_HEIGHT_FT+.05));
 const head=Math.max(minimumHead,Math.min(left,right,anchor-Math.max(0,riseFt)));
 return {...section,height:roundFt(Math.max(left,right)),
  transomType:section.transomType==='none'||section.transomType==='auto'?'picture-window':section.transomType,
  leftTransomHeight:roundFt(left-head),rightTransomHeight:roundFt(right-head)};
}
/** Copy appearance and assembly options, not another wall's dimensions or
 * door geometry. Use the target roof slope for the copied transom. */
export function copyEliteSectionStyle(source:SunroomSectionConfig,target:SunroomSectionConfig,
 run:RenaissanceWallMeasure):SunroomSectionConfig{
 const next={...target,mainSection:source.mainSection,kickSection:source.kickSection,
  kickHeight:source.kickHeight,transomType:source.transomType,uprightMode:source.uprightMode,
  electricChase:source.electricChase,uprights:source.uprights,
  bottomAttach:source.bottomAttach,topAttach:source.topAttach,leftAttach:source.leftAttach,rightAttach:source.rightAttach};
 if(source.transomType==='none'&&Math.abs(run.topFrom-run.topTo)<.001)return {...next,leftTransomHeight:0,rightTransomHeight:0};
 const lowerEnd=run.topFrom<=run.topTo?'left':'right';
 return fitEliteTransom(run,next,lowerEnd,source.transomType==='none'?0:Math.min(source.leftTransomHeight,source.rightTransomHeight));
}
export function eliteWallSections(project:ConsultationProject,run:RenaissanceWallMeasure):SunroomSectionConfig[]{
 const raw=project.eliteSunroom?.walls?.[run.id];
 const saved=typeof raw==='string'&&raw.trim()?parseSunroomSections(raw,0):makeDefaultEliteWallSections(run);
 // Earlier Studio defaults did not save widthSource. Their generated opening
 // ID is the only provenance available, so follow the current seated posts.
 // Explicit custom widths and legacy multi-section layouts remain unchanged.
 const measured=saved.length===1&&saved[0].widthSource!=='custom'&&
   (saved[0].widthSource==='measured'||saved[0].id==='elite-'+run.id+'-opening-1');
 const fitted=measured?[{...saved[0],width:roundFt(run.widthFt),widthSource:'measured' as const}]:saved;
 const sections=run.receiverSurfaces?fitted.map(s=>({...s,...run.receiverSurfaces})):fitted;
 if(sections.length!==1||run.stairCentersFt?.length!==1)return sections;
 const center=run.stairCentersFt[0],s=sections[0];
 if(Math.abs(s.width-run.widthFt)>.065)return sections;
 const door={...s,doorType:s.doorType==='none'?'single' as const:s.doorType};
 const width=sunroomDoorWidthFeet(door),left=center-width/2;
 if(left<.12||left+width>s.width-.12)return sections;
 return [{...door,doorPlacement:'custom',doorOffsetInches:Math.round(left*12000)/1000}];
}
export function eliteWallDimensionWarnings(run:RenaissanceWallMeasure,
 sections:readonly SunroomSectionConfig[]):string[]{
 const warnings:string[]=[];
 if(!sections.length)return ['No valid Elite sections for '+run.id+' wall'];
 if(sections.length!==1)
   warnings.push(run.id+' wall has '+sections.length+
     ' saved window-sized sections from the earlier Studio layout. Review the '+
     'saved sections and confirm one measured opening with internal uprights before quoting.');
 const measured=sections.reduce((sum,section)=>sum+section.width,0);
 if(Math.abs(measured-run.widthFt)>.065)
  warnings.push(run.id+' Elite sections total '+measured.toFixed(2)+
   ' ft but Renaissance wall between seated posts measures '+run.widthFt.toFixed(2)+
   ' ft. Match widths before rendering/quoting; sections are never stretched.');
 let offset=0;
 for(const section of sections){
  const begin=offset/Math.max(.1,run.widthFt);
  const finish=(offset+section.width)/Math.max(.1,run.widthFt);
  const expectedLeft=lerp(run.topFrom,run.topTo,begin)-run.bottomY;
  const expectedRight=lerp(run.topFrom,run.topTo,finish)-run.bottomY;
  const hasTransom=section.transomType!=='none'&&
    (section.transomType!=='auto'||(section.height>10&&section.mainSection!=='picture-window'));
  const transomLeft=hasTransom?Math.max(0,section.leftTransomHeight):0;
  const transomRight=hasTransom?Math.max(0,section.rightTransomHeight):0;
  const mainTop=section.height-Math.max(transomLeft,transomRight);
  const actualLeft=mainTop+transomLeft,actualRight=mainTop+transomRight;
  if(!Number.isFinite(actualLeft)||!Number.isFinite(actualRight)||
     Math.abs(expectedLeft-actualLeft)>.20||Math.abs(expectedRight-actualRight)>.20)
   warnings.push(run.id+' / '+section.label+
    ': transom/roof mismatch. Left '+actualLeft.toFixed(2)+' vs measured '+
    expectedLeft.toFixed(2)+' ft, right '+actualRight.toFixed(2)+
    ' vs measured '+expectedRight.toFixed(2)+
    ' ft. Set one section to the measured high opening height and independently '+
    'set the left/right transom rise above the common horizontal window head.');
  if(!Number.isFinite(section.width)||section.width<.5||section.height<6)
   warnings.push(run.id+' / '+section.label+': incomplete or invalid width/height.');
  if(eliteDoorExceedsRoof(section))
   warnings.push(run.id+' / '+section.label+
    ': door head exceeds the measured roof opening. Increase the cover clearance '+
    'or remove the door before rendering/quoting this wall.');
  if(sunroomOversizeWindows(section).length)warnings.push(run.id+' / '+section.label+': Window exceeds the 6 ft gross design height/width limit. Adjust the head, kick or transom before ordering.');
  offset+=section.width;
 }
 return warnings;
}
/** A visibly mismatched roof is a warning (sales may adjust it interactively),
 * but a wrong wall WIDTH or legacy window-as-section layout cannot render. */
export function eliteWallBlockingIssues(run:RenaissanceWallMeasure,
 sections:readonly SunroomSectionConfig[]):string[]{
 return eliteWallDimensionWarnings(run,sections).filter(issue=>
   issue.includes('sections total')||
   issue.includes('saved window-sized sections')||
   issue.includes('door head exceeds')||
   issue.includes('incomplete or invalid')||
   issue.includes('No valid Elite sections'));
}
export function eliteSunroomTakeoff(project:ConsultationProject,runs:readonly RenaissanceWallMeasure[]){
 const settings=currentEliteSunroomSettings(project);
 const list=runs.flatMap(run=>eliteWallSections(project,run).map((section,i)=>({
  ...section,id:run.id+'-'+section.id,label:run.id+' / '+(i+1),
 })));
 // Reuse EXACT Admin calculations: receiving/DRC/H, base, top cap, every
 // custom window, 24ft stock packing, fasteners, panels and Elite Prime door.
 const values:Record<string,string|number|boolean>={
  roomSystem:settings.roomSystem,
  framingColor:settings.framingColor,
  panelColor:settings.panelColor,
  windowColor:settings.windowColor,
  glassType:settings.glassType,
  buildMode:'existing-structure',
  sunroomSections:JSON.stringify(list),
 };
 const groups=new Map<string,{finishes:EliteWallFinishes;sections:SunroomSectionConfig[]}>();
 for(const run of runs){
  const finishes=eliteWallSettings(settings,run.id);
  const colors={framingColor:finishes.framingColor,panelColor:finishes.panelColor,windowColor:finishes.windowColor};
  const key=JSON.stringify(colors),group=groups.get(key)??{finishes:colors,sections:[]};
  group.sections.push(...eliteWallSections(project,run).map((section,i)=>({
   ...section,id:run.id+'-'+section.id,label:run.id+' / '+(i+1),
  })));
  groups.set(key,group);
 }
 const calculated=[...groups.values()].map(group=>calculateEstimate('sunrooms',{
  ...values,...group.finishes,sunroomSections:JSON.stringify(group.sections),
 }));
 const estimate=calculated.length===1?calculated[0]:{
  summary:calculated.flatMap(result=>result.summary),
  materials:calculated.flatMap(result=>result.materials),
  orderNotes:calculated.flatMap(result=>result.orderNotes),
  validationIssues:calculated.flatMap(result=>result.validationIssues??[]),
 };
 return {values,sections:list,estimate:estimate??calculateEstimate('sunrooms',values),
  dimensionWarnings:runs.flatMap(run=>eliteWallDimensionWarnings(
   run,eliteWallSections(project,run)))};
}
