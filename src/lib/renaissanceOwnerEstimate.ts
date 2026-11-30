import type { RenaissanceFrameVariant } from './renaissanceManufacturer';
/** One owner-supplied calculated example (30 Nov 2026), not a general span table.
 * Screenshot includes Classico truss limit. Do not infer other families, site
 * load combinations, interior beam capacity, or engineering approval from it. */
export const OWNER_CALC_BASIS={windMph:105,hurricaneZone:'Non-HVHZ',exposure:'B',groundSnowPsf:10,seismicSs:.282,seismicS1:.141,seismicSdc:'C',seismicTl:12,frostDepthIn:12} as const;
export const OWNER_CALC_BEAM_FT:Record<RenaissanceFrameVariant,number>={standard:16,hd:20,wide:24,'wide-insert':30};
export const OWNER_CALC_CLASSICO_TRUSS_FT=22;
// Each record is a distinct panel construction; preserve even equal limits.
export const OWNER_CALC_PANELS=[
 {id:'3-024-1',thicknessIn:3,skinIn:.024,foamLb:1,limitFt:13},
 {id:'4-024-1',thicknessIn:4,skinIn:.024,foamLb:1,limitFt:15},
 {id:'3-032-1',thicknessIn:3,skinIn:.032,foamLb:1,limitFt:16},
 {id:'3-024-2',thicknessIn:3,skinIn:.024,foamLb:2,limitFt:18},
 {id:'6-024-1',thicknessIn:6,skinIn:.024,foamLb:1,limitFt:18},
 {id:'4-032-1',thicknessIn:4,skinIn:.032,foamLb:1,limitFt:19},
 {id:'4-024-2',thicknessIn:4,skinIn:.024,foamLb:2,limitFt:21},
 {id:'3-032-2',thicknessIn:3,skinIn:.032,foamLb:2,limitFt:19},
 {id:'6-032-1',thicknessIn:6,skinIn:.032,foamLb:1,limitFt:23},
 {id:'4-032-2',thicknessIn:4,skinIn:.032,foamLb:2,limitFt:23},
 {id:'6-024-2',thicknessIn:6,skinIn:.024,foamLb:2,limitFt:23},
 {id:'6-032-2',thicknessIn:6,skinIn:.032,foamLb:2,limitFt:24},
] as const;
export type OwnerCalcPanelId=typeof OWNER_CALC_PANELS[number]['id'];
export function ownerCalcComparison(widthFt:number,projectionFt:number,variant:RenaissanceFrameVariant,panelId:OwnerCalcPanelId){
 const panel=OWNER_CALC_PANELS.find(p=>p.id===panelId),beamFt=OWNER_CALC_BEAM_FT[variant];
 if(!panel||!beamFt||!Number.isFinite(widthFt)||!Number.isFinite(projectionFt)||widthFt<=0||projectionFt<=0)return null;
 // Frame centerline-to-centerline comparison ONLY. The provided maximum
 // calculated beam length may not equal clear span. Confirm interpretation.
 const variants=(Object.keys(OWNER_CALC_BEAM_FT) as RenaissanceFrameVariant[]).map(profile=>({profile,limitFt:OWNER_CALC_BEAM_FT[profile],posts:Math.max(2,Math.ceil(widthFt/OWNER_CALC_BEAM_FT[profile])+1)}));
 const front=variants.find(v=>v.profile===variant)!;
 const maxProjectionFt=panel.limitFt;
 const bays=Math.max(1,Math.ceil(projectionFt/maxProjectionFt));
 // These are conceptual equal-division stations, not approved support rows.
 // A middle beam has different tributary loads. Do NOT use edge-beam limits
 // to size it, add purchasing counts, or assert construction-ready geometry.
 return {panel,front,variants,maxProjectionFt,trussLimitFt:OWNER_CALC_CLASSICO_TRUSS_FT,trussLengthComparisonExceeds:projectionFt>OWNER_CALC_CLASSICO_TRUSS_FT,minimumIntermediateRows:bays-1,conceptRowStationsFt:Array.from({length:bays-1},(_,i)=>projectionFt*(i+1)/bays),alternativePanels:OWNER_CALC_PANELS.filter(p=>projectionFt<=p.limitFt)};
}
