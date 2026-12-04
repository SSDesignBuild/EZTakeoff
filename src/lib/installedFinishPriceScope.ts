import type {ConsultationProject} from './consultationProject';
import type {DeckModel} from './deckModel';
import {planConstructionRailing} from './constructionRailing';
import {lowerTierEffectiveValues,lowerTierRailType} from './lowerTierSelection';
import {buildDeckSkirting,type SkirtPlan,type SkirtSide} from './deckSkirting';
import {buildDeckStairSkirting} from './deckStairSkirting';
import {framingDepthFt} from './constructionFraming';
import {stairSkirtRoof} from './stairSkirtingPhysical';
import type {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';
import {planRenaissancePrivacyInfill,planTcAluminumSlatPrivacy,planWoodSlatPrivacy,privacyWallExtent} from './renaissancePrivacyWallGeometry';

/** Selling prices and the catalog mapping belong to Estimator. These are measured service quantities only. */
export type InstalledFinishCode=
 'premium-glass-railing'|'composite-railing'|'pvc-railing'|'wood-picket-railing'|
 'railing-gate'|'pt-skirting'|'composite-pvc-skirting'|'lattice-skirting'|'skirting-gate'|
 'renaissance-tube-privacy'|'pt-privacy'|'tc-aluminum-slat-privacy';
export type InstalledFinishUnit='linear ft'|'sq ft'|'4-ft gate equivalent'|'9-sq-ft gate equivalent';
export interface InstalledFinishLine{
 code:InstalledFinishCode;
 quantity:number;
 unit:InstalledFinishUnit;
 tier?:'main'|'lower';
}
export interface InstalledFinishScope{finishLines:InstalledFinishLine[];finishReview:string[]}
export interface InstalledFinishGeometry{
 deck:DeckModel;
 lowerDeck:DeckModel|null;
 cover:ReturnType<typeof planRenaissanceCoverWalls>|null;
 mainRailPlan:ReturnType<typeof planConstructionRailing>;
}

const round=(value:number)=>Math.round(value*1000000)/1000000;
const positive=(value:number)=>Number.isFinite(value)&&value>0;
const invalidSkirt=(plan:SkirtPlan)=>plan.issues.some(issue=>
 /invalid|overlap|leave the side|unavailable|zero length|at least one side|must be at least|positive, measured grade|lattice gate or removable panel|lattice stair skirting/i.test(issue));

/** Face area under the actual selected rim/grade, with access openings removed.
 * A short gate leaves its fixed upper infill in the skirting area. */
export function perimeterSkirtingFaceSqFt(side:SkirtSide){
 if(!positive(side.lengthFt)||!positive(side.startHeightFt)||!positive(side.endHeightFt))return 0;
 const at=(station:number)=>side.startHeightFt+(side.endHeightFt-side.startHeightFt)*station/side.lengthFt;
 let area=side.lengthFt*(side.startHeightFt+side.endHeightFt)/2;
 for(const opening of side.openings){
  const start=opening.offset,end=start+opening.width;
  if(!Number.isFinite(start)||!positive(opening.width)||start<0||end>side.lengthFt+.0001)return 0;
  const low=Math.min(at(start),at(end));
  if(opening.kind==='hinged-gate'){
   const maxLeaf=Math.max(.3,low-.18);
   const leafHeight=Math.max(.3,Math.min(maxLeaf,opening.heightFt??maxLeaf));
   // The gate occupies a lower opening; leave any measured fixed header above it.
   area-=opening.width*(low-maxLeaf+leafHeight);
  }else area-=opening.width*(at(start)+at(end))/2;
 }
 return Math.max(0,area);
}

/** Integrate the same fascia-bounded, piecewise sloped side profile used by stair CAD. */
export function stairSkirtingFaceSqFt(deck:DeckModel,flight:number,heightFt:number,
 values:ConsultationProject['values']){
 const placement=deck.stairPlacements[flight];
 const roof=placement?stairSkirtRoof(deck,placement,heightFt,values):null;
 if(!roof)return 0;
 const end=roof.stair.runFt;
 const floorFt=roof.floorFt;
 const cuts=[0,end];
 for(const line of roof.lines){
  if(Math.abs(line.slope)>1e-9){const root=(floorFt-line.intercept)/line.slope;if(root>0&&root<end)cuts.push(root);}
 }
 for(let i=0;i<roof.lines.length;i++)for(let j=i+1;j<roof.lines.length;j++){
  const a=roof.lines[i],b=roof.lines[j],difference=a.slope-b.slope;
  if(Math.abs(difference)>1e-9){const station=(b.intercept-a.intercept)/difference;
   if(station>0&&station<end)cuts.push(station);}
 }
 const stations=[...new Set(cuts)].sort((a,b)=>a-b);
 return stations.slice(1).reduce((area,right,i)=>{
  const left=stations[i];
  return area+(right-left)*(Math.max(0,roof.roofAt(left)-floorFt)+Math.max(0,roof.roofAt(right)-floorFt))/2;
 },0);
}

export function installedFinishPriceScope(project:ConsultationProject,
 geometry:InstalledFinishGeometry):InstalledFinishScope{
 const {deck,lowerDeck,cover,mainRailPlan}=geometry,values=project.values;
 const finishLines:InstalledFinishLine[]=[],finishReview:string[]=[];
 const add=(code:InstalledFinishCode,quantity:number,unit:InstalledFinishUnit,tier?:'main'|'lower')=>{
  if(!positive(quantity))return;
  const previous=finishLines.find(line=>line.code===code&&line.unit===unit&&line.tier===tier);
  if(previous)previous.quantity+=quantity;
  else finishLines.push({code,quantity,unit,...(tier?{tier}:{})});
 };
 const railing=(plan:ReturnType<typeof planConstructionRailing>,tier:'main'|'lower',requestedType:string)=>{
  const actualType=plan.style.family==='wood'?'wood':plan.style.family==='metal'?'aluminum':
   ['pvc','composite','vinyl'].includes(plan.style.family)?'vinyl-composite':'';
  const selected=String((tier==='lower'?lowerTierEffectiveValues(values):values).railingVisualId??'');
  if(requestedType!==actualType||selected&&selected!==plan.style.id){
   finishReview.push(tier+' deck railing selection conflicts with its modeled style; verify the selected product before pricing.');
   return;
  }
  const length=plan.levels.reduce((sum,run)=>sum+run.lengthFt,0)+
   plan.stairs.reduce((sum,run)=>sum+run.slopedLengthFt,0);
  const style=plan.style;
  const code:InstalledFinishCode|null=style.family==='metal'&&plan.infill==='glass'?'premium-glass-railing':
   style.family==='composite'?'composite-railing':style.family==='pvc'?'pvc-railing':
   style.family==='wood'?'wood-picket-railing':null;
  if(code)add(code,length,'linear ft',tier);
 };
 railing(mainRailPlan,'main',String(values.railingType??'aluminum'));
 const deckY=Math.max(.35,Math.min(26,Number(values.deckHeight??5)));
 if(lowerDeck){
  const lowerType=lowerTierRailType(values);
  const lowerValues=lowerTierEffectiveValues(values);
  const lowerHeight=Math.max(.35,Math.min(26,Number(values.lowerDeckHeight??deckY)));
  railing(planConstructionRailing(lowerDeck,lowerValues,lowerHeight,{project,lowerTier:true}),
   'lower',lowerType);
 }
 // Gate entries are main-tier selections. Use active, placed gate geometry,
 // not every saved entry; the lower tier has no separate gate editor/IDs.
 for(const gate of mainRailPlan.gates){
  const width=gate.end-gate.start;
  const placed=gate.placement!=='stairs'||deck.stairPlacements.some(stair=>stair.edgeIndex===gate.edgeIndex);
  if(placed&&positive(width))add('railing-gate',width/4,'4-ft gate equivalent','main');
  else finishReview.push(gate.label+': locate the railing gate on a valid guard or stair opening before pricing.');
 }
 const skirting=(model:DeckModel,tier:'main'|'lower',heightFt:number)=>{
  const lower=tier==='lower';
  const perimeter=buildDeckSkirting(model.edgeSegments,model.exposedSegments,heightFt,
   framingDepthFt(model.joistSize)*12,values,lower?'lower':'');
  const stairs=buildDeckStairSkirting(model,values,lower);
  for(const plan of [perimeter,stairs]){
   if(!plan.enabled)continue;
   if(invalidSkirt(plan)){
    finishReview.push(tier+' deck skirting has invalid measured sides or openings; correct them before pricing.');
    continue;
   }
   const code=plan.options.material==='kdat'?'pt-skirting':
    ['pvc','composite'].includes(plan.options.material)?'composite-pvc-skirting':
    ['lattice-wood','lattice-vinyl'].includes(plan.options.material)?'lattice-skirting':null;
   if(!code){finishReview.push(tier+' deck skirting finish has no confirmed installed service: '+plan.options.material+'.');continue;}
   let area=0;
   for(const side of plan.sides){
    if(side.kind==='stair'){
     const flight=Math.floor((side.edgeIndex-1000-(lower?200:0))/2);
     area+=stairSkirtingFaceSqFt(model,flight,heightFt,values);
    }else{
     area+=perimeterSkirtingFaceSqFt(side);
     for(const opening of side.openings.filter(item=>item.kind==='hinged-gate')){
      const at=(s:number)=>side.startHeightFt+
       (side.endHeightFt-side.startHeightFt)*s/side.lengthFt;
      const maxLeaf=Math.max(.3,Math.min(at(opening.offset),at(opening.offset+opening.width))-.18);
      const leafHeight=Math.max(.3,Math.min(maxLeaf,opening.heightFt??maxLeaf));
      add('skirting-gate',opening.width*leafHeight/9,'9-sq-ft gate equivalent',tier);
     }
    }
   }
   add(code,area,'sq ft',tier);
  }
 };
 skirting(deck,'main',deckY);
 if(lowerDeck)skirting(lowerDeck,'lower',Math.max(.35,Math.min(26,Number(values.lowerDeckHeight??deckY))));
 if(cover){
  for(const wall of cover.wallRuns){
   const gap=Number(project.coverPrivacyWallGaps?.[wall.id]??0);
   if(![2,4,6].includes(gap))continue;
   const extent=privacyWallExtent(wall,cover.bottomY,project.coverPrivacyWallExtents?.[wall.id]);
   if(!extent){finishReview.push(wall.id+' privacy wall has no valid measured extent.');continue;}
   const length=Math.hypot(extent.to[0]-extent.from[0],extent.to[1]-extent.from[1]);
   const area=length*((extent.topFrom+extent.topTo)/2-extent.bottom);
   const material=project.coverPrivacyMaterial?.[wall.id]??'aluminum';
   if(material==='wood-1x6'){
    const built=planWoodSlatPrivacy(wall,cover.bottomY,gap as 2|4|6,
     project.coverPrivacyWallExtents?.[wall.id],project.coverPrivacyWoodPostSize?.[wall.id],
     project.coverPrivacyWoodBayFt?.[wall.id]);
    if(built)add('pt-privacy',area,'sq ft');
    else finishReview.push(wall.id+' PT privacy wall has no valid measured support and slat layout.');
   }else if(material==='tc-1x5'){
    if(planTcAluminumSlatPrivacy(extent,gap as 2|4|6))add('tc-aluminum-slat-privacy',area,'sq ft');
    else finishReview.push(wall.id+' T&C privacy wall has no valid measured slat layout.');
   }else if(material==='aluminum'&&gap===2){
    if(planRenaissancePrivacyInfill(extent,2))add('renaissance-tube-privacy',area,'sq ft');
    else finishReview.push(wall.id+' Renaissance privacy wall has no valid measured tube layout.');
   }else finishReview.push(wall.id+' privacy material or tube spacing has no confirmed installed service.');
  }
 }
 finishLines.forEach(line=>{line.quantity=round(line.quantity);});
 return {finishLines:finishLines.filter(line=>line.quantity>0),finishReview};
}
