/**
 * Product-envelope dimensions in inches, transcribed from seven S&S-supplied
 * Renaissance drawing packages (profile sheets).
 * No customer records, copyrighted drawing images or proprietary span matrices.
 * Nominal outside dimensions are render geometry, NOT an engineered BOM.
 */
import {buildPatioPanelLayout} from './patioLayout';
export type RenaissanceFrameVariant='standard'|'hd'|'wide'|'wide-insert';
export interface RenaissanceExtrusionProfile {
  id:RenaissanceFrameVariant;
  postOutsideIn:number;postWallIn:number;
  headerHeightIn:number;headerDepthIn:number;headerWallIn:number;
  postCapOutsideIn:number;
  postInternalSleeveIn:number|null;
}
// S&S owner confirmed 2.75-in SD/HD header depth on 2026-11-30.
// The 2-in estimating screenshot dimension is a typo, not a new extrusion.
const SD:RenaissanceExtrusionProfile={
  id:'standard',postOutsideIn:3.875,postWallIn:.090,
  headerHeightIn:7,headerDepthIn:2.75,headerWallIn:.080,
  postCapOutsideIn:3.313,postInternalSleeveIn:null,
};
const HD:RenaissanceExtrusionProfile={
  id:'hd',postOutsideIn:3.875,postWallIn:.188,
  headerHeightIn:7,headerDepthIn:2.75,headerWallIn:.125,
  postCapOutsideIn:3.125,postInternalSleeveIn:3.125,
};
const WD:RenaissanceExtrusionProfile={
  id:'wide',postOutsideIn:6,postWallIn:.125,
  headerHeightIn:7,headerDepthIn:4.875,headerWallIn:.125,
  postCapOutsideIn:5.375,postInternalSleeveIn:5.375,
};
const WD_INSERT:RenaissanceExtrusionProfile={
  ...WD,id:'wide-insert',
};
export function getRenaissanceExtrusion(variant:RenaissanceFrameVariant|string|undefined):
  RenaissanceExtrusionProfile{
  if(variant==='hd')return HD;
  if(variant==='wide')return WD;
  if(variant==='wide-insert')return WD_INSERT;
  return SD;
}
export const inchToFoot=(inches:number)=>inches/12;
export const RENAISSANCE_SHADE_TUBE={
  outsideWidthIn:2,outsideHeightIn:2,wallIn:.040,clearGapIn:4,
} as const;
/** Stations measured from the rear roof edge, with an equal end setback. */
export function ariaShadeTubeStations(projectionFt: number, shadePercent = 65): number[] {
  const gapIn = clamp(RENAISSANCE_SHADE_TUBE.clearGapIn + (65 - shadePercent) * .08, 2, 6);
  const count = Math.max(2, Math.ceil(projectionFt * 12 / (RENAISSANCE_SHADE_TUBE.outsideWidthIn + gapIn)));
  return Array.from({ length: count }, (_, index) => projectionFt * (index + .5) / count);
}
export const RENAISSANCE_TRUSS={
  outsideWidthIn:2,outsideHeightIn:6,wallIn:.060,spacingFt:2,
} as const;
export const RENAISSANCE_INSULATED_ROOF={
  defaultThicknessIn:3,standardPanelWidthIn:48,
} as const;
/** Visible architectural 6-1/2 x 3-9/16in roof edge extrusion, slope-faced. */
export const RENAISSANCE_ARCHITECTURAL_GUTTER={
  outsideWidthIn:6.5,outsideHeightIn:3.5625,wallIn:.065,
} as const;
/** Manufacturer 3in roof receiving-channel envelope; physical finish matches frame. */
export const RENAISSANCE_ROOF_C_CHANNEL={
  outsideWidthIn:2.0625,outsideHeightIn:3.5625,wallIn:.070,
} as const;
export const RENAISSANCE_STRUCTURAL_GUTTER={
  outsideWidthIn:5,outsideHeightIn:5,wallIn:.072,
} as const;
/** Representative estimating layout, never an approved beam-span capacity. */
export const SAMPLE_POST_BAY_FT:Record<RenaissanceFrameVariant,number>={
  standard:16,hd:14,wide:18,'wide-insert':18,
};
export interface RenaissancePlanInput {
  family:string;variant:RenaissanceFrameVariant;
  mount:'wall-attached'|'freestanding';
  roofStyle:'studio'|'gable';
  frameWidthFt:number;frameProjectionFt:number;
  deckHeightFt:number;postHeightFt:number;
  sideOverhangFt:number;leftOverhangFt?:number;rightOverhangFt?:number;frontOverhangFt:number;
  requestedFrontPosts:number;
  approvedBeamBayFt?:number;
}
export interface RenaissanceFramePlan {
  family:string;variant:RenaissanceFrameVariant;
  frameWidthFt:number;frameProjectionFt:number;
  roofWidthFt:number;roofProjectionFt:number;
  roofStartOffsetFt:number;
  sideOverhangFt:number;leftOverhangFt?:number;rightOverhangFt?:number;frontOverhangFt:number;rearOverhangFt:number;
  postHeightFt:number;deckHeightFt:number;
  backTopFt:number;frontTopFt:number;ridgeTopFt:number;
  pitchInPerFt:number;gable:boolean;
  attached:boolean;postCountPerRow:number;
  frontPostXsFt:number[];rearPostXsFt:number[];
  projectionTrussStationsFt:number[];
  /** Gable courses run from ridge to eave; stations are offsets along the full roof projection. */
  gableTrussStationsFt:number[];
}
const finite=(n:number,fallback:number)=>Number.isFinite(n)?n:fallback;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
/**
 * Position exposed framing from *frame dimensions*, not deck footprint or roof
 * overhang. Freestanding Fresco example has an additional 1-ft REAR overhang.
 */
export function makeRenaissanceFramePlan(input:RenaissancePlanInput):RenaissanceFramePlan{
  const profile=getRenaissanceExtrusion(input.variant);
  const frameWidthFt=clamp(finite(input.frameWidthFt,12),1,100);
  const frameProjectionFt=clamp(finite(input.frameProjectionFt,10),1,80);
  const postHeightFt=clamp(finite(input.postHeightFt,9),4,20);
  const deckHeightFt=finite(input.deckHeightFt,0);
  const attached=input.mount!=='freestanding';
  const maxOverhang=input.family==='Solé'?5:1;
  const sideOverhangFt=clamp(finite(input.sideOverhangFt,1),0,maxOverhang);
  const frontOverhangFt=clamp(finite(input.frontOverhangFt,1),0,maxOverhang);
  const rearOverhangFt=attached?0:Math.min(maxOverhang,1);
  const leftOverhangFt=clamp(finite(input.leftOverhangFt??sideOverhangFt,sideOverhangFt),0,maxOverhang);
  const rightOverhangFt=clamp(finite(input.rightOverhangFt??sideOverhangFt,sideOverhangFt),0,maxOverhang);
  const roofWidthFt=frameWidthFt+leftOverhangFt+rightOverhangFt;
  const roofProjectionFt=frameProjectionFt+rearOverhangFt+frontOverhangFt;
  const gable=input.roofStyle==='gable'&&
    ['Moderno','Contempo','Classico'].includes(input.family);
  const pitchInPerFt=input.family==='Aria'?0:gable?3.43:.5;
  // The supplied Moderno 14ft gable drawing has a 2ft ridge rise.
  const ridgeRiseFt=gable?(frameWidthFt/2)*pitchInPerFt/12:0;
  const backTopFt=deckHeightFt+postHeightFt;
  const frontTopFt=gable?backTopFt:backTopFt-(frameProjectionFt*pitchInPerFt/12);
  const ridgeTopFt=gable?backTopFt+ridgeRiseFt:backTopFt;
  const requested=Math.floor(finite(input.requestedFrontPosts,0));
  const approved=typeof input.approvedBeamBayFt==='number'&&Number.isFinite(input.approvedBeamBayFt)&&input.approvedBeamBayFt>0;
  const automatic=Math.max(2,Math.ceil(frameWidthFt/(approved?input.approvedBeamBayFt!:SAMPLE_POST_BAY_FT[profile.id]))+1);
  // Never permit a manual count to undershoot a project-specific bay limit.
  const postCountPerRow=clamp(approved?Math.max(requested,automatic):requested>=2?requested:automatic,2,18);
  const postXs=Array.from({length:postCountPerRow},(_,i)=>
    frameWidthFt*(i/(postCountPerRow-1))-frameWidthFt/2);
  return {
    family:input.family,variant:profile.id,frameWidthFt,frameProjectionFt,
    roofWidthFt,roofProjectionFt,roofStartOffsetFt:-rearOverhangFt,
    sideOverhangFt,leftOverhangFt,rightOverhangFt,frontOverhangFt,rearOverhangFt,
    postHeightFt,deckHeightFt,backTopFt,frontTopFt,ridgeTopFt,
    pitchInPerFt,gable,attached,postCountPerRow,
    frontPostXsFt:postXs,rearPostXsFt:attached?[]:postXs,
    // Stations are offsets from the ROOF CENTER, never the frame's left edge.
    // SD example with 10ft roof centers at -5 to +5ft, minus half truss width.
    ...roofTrussStations(roofWidthFt,roofProjectionFt,gable),
  };
}
export function roofTrussStations(roofWidthFt:number,roofProjectionFt:number,gable:boolean){
  return {gableTrussStationsFt:gable?gableTrussStations(roofProjectionFt):[],
    projectionTrussStationsFt:seamAwareTrussStations(roofWidthFt).map(station=>station-roofWidthFt/2)};
}
export const RENAISSANCE_ANONYMIZED_REFERENCE_CASES=[
  {id:'aria-hd',family:'Aria',variant:'hd',mount:'wall-attached',roofStyle:'studio',
    frameWidthFt:12,frameProjectionFt:14,postHeightFt:9,roofWidthFt:14,roofProjectionFt:15,frontPosts:2},
  {id:'contempo-sd',family:'Contempo',variant:'standard',mount:'wall-attached',roofStyle:'studio',
    frameWidthFt:8,frameProjectionFt:11,postHeightFt:9,roofWidthFt:10,roofProjectionFt:12,frontPosts:2},
  {id:'fresco-wd-free',family:'Fresco',variant:'wide',mount:'freestanding',roofStyle:'studio',
    frameWidthFt:12,frameProjectionFt:10,postHeightFt:9,roofWidthFt:14,roofProjectionFt:12,frontPosts:2},
  {id:'fresco-wd-attached',family:'Fresco',variant:'wide',mount:'wall-attached',roofStyle:'studio',
    frameWidthFt:18,frameProjectionFt:14,postHeightFt:10,roofWidthFt:20,roofProjectionFt:15,frontPosts:2},
  {id:'moderno-hd-gable',family:'Moderno',variant:'hd',mount:'wall-attached',roofStyle:'gable',
    frameWidthFt:14,frameProjectionFt:9,postHeightFt:9,roofWidthFt:16,roofProjectionFt:10,frontPosts:2},
  {id:'moderno-sd-studio',family:'Moderno',variant:'standard',mount:'wall-attached',roofStyle:'studio',
    frameWidthFt:18,frameProjectionFt:10,postHeightFt:9,roofWidthFt:20,roofProjectionFt:11,frontPosts:3},
  {id:'moderno-sd-dolce',family:'Moderno',variant:'standard',mount:'wall-attached',roofStyle:'studio',
    frameWidthFt:12,frameProjectionFt:10,postHeightFt:10,roofWidthFt:14,roofProjectionFt:11,frontPosts:2},
] as const;

/** Two-foot centers start beyond the gutter envelope. Prefer a symmetric
 * station sequence that clears the modular panel seams instead of putting a
 * truss on a joint. This is a visual/setout pattern, not a span approval. */
function seamAwareTrussStations(spanFt:number):number[]{
 const inset=inchToFoot(RENAISSANCE_ARCHITECTURAL_GUTTER.outsideWidthIn+
   RENAISSANCE_TRUSS.outsideWidthIn/2+.5);
 if(!Number.isFinite(spanFt)||spanFt<2*inset)return [];
 const maxCount=Math.max(1,Math.floor((spanFt-2*inset)/RENAISSANCE_TRUSS.spacingFt)+1);
 const seams=spanFt>=2&&spanFt<=120&&Math.abs(spanFt*12-Math.round(spanFt*12))<1e-6?
   buildPatioPanelLayout(spanFt,4,0).pieces.slice(0,-1).map(piece=>(piece.positionIn+piece.widthIn)/12):[];
 const candidates=[maxCount,Math.max(1,maxCount-1)].map(count=>{
  const edge=(spanFt-(count-1)*RENAISSANCE_TRUSS.spacingFt)/2;
  const stations=Array.from({length:count},(_,i)=>edge+i*RENAISSANCE_TRUSS.spacingFt);
  const clearance=seams.length?Math.min(...stations.flatMap(station=>seams.map(seam=>Math.abs(station-seam)))):1;
  return {stations,clearance,edge};
 }).filter(candidate=>candidate.edge>=inset-1e-8);
 candidates.sort((a,b)=>b.clearance-a.clearance||b.stations.length-a.stations.length);
 return candidates[0]?.stations??[];
}
/** Symmetric two-foot gable courses clear the gutter and panel seams.
 * Units are feet from the rear roof edge. */
export function gableTrussStations(depthFt:number):number[]{
 return seamAwareTrussStations(depthFt);
}
