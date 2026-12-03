/** Device-local S&S estimating defaults. Never store site measurements,
 * accepted engineering schedules, approval references or order authorization. */
export type PreferenceValues=Record<string,string|number|boolean>;
export const PREFERENCE_KEY='sns-construction-preferences-v1';
export const DECK_FRAMING_STOCK_FT=[8,10,12,16,20] as const;
const choices:Record<string,readonly string[]>={joistSizeChoice:['auto','2x8','2x10','2x12'],beamSizeChoice:['auto','2x10','2x12','PSL'],postSizeChoice:['6x6','8x8'],frameFastenerChoice:['framing-screws','collated-nails'],connectorFastenerChoice:['hanger-nails','approved-screws'],woodPostSize:['6x6','8x8'],woodPostBearing:['top','notched'],woodBeamSize:['2x8','2x10','2x12'],woodRafterSize:['2x6','2x8','2x10','2x12'],woodRafterSpacing:['12','16','24']};
const ranges:Record<string,readonly [number,number]>={footingDiameterIn:[8,60],footingDepthIn:[8,120],beamCantilever:[0,5],woodBeamPlies:[2,3],woodSawKerfIn:[0,.5],woodStockTrimIn:[0,12]};
export const WOOD_STOCK_SECTIONS=['2x6','2x8','2x10','2x12','6x6','8x8'] as const;
export function sanitizeConstructionPreferences(raw:unknown):PreferenceValues{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 const source=raw as Record<string,unknown>,out:PreferenceValues={};
 for(const [key,options] of Object.entries(choices))if(options.includes(String(source[key])))out[key]=String(source[key]);
 for(const [key,[lo,hi]] of Object.entries(ranges)){const n=source[key];if(typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi)out[key]=key==='woodBeamPlies'?Math.round(n):n;}
 for(const section of WOOD_STOCK_SECTIONS){const key='woodStock'+section,input=source[key];if(typeof input==='string'&&input.trim().length){const lengths=input.trim().split(/[,;\s]+/).map(Number);if(lengths.every(n=>Number.isFinite(n)&&n>0&&n<=80))out[key]=[...new Set(lengths)].sort((a,b)=>a-b).join(',');}}
 return out;
}
export function readConstructionPreferences(){try{return typeof window==='undefined'?{}:sanitizeConstructionPreferences(JSON.parse(window.localStorage.getItem(PREFERENCE_KEY)??'{}'));}catch{return {};}}
export function saveConstructionPreferences(raw:unknown){const validated=sanitizeConstructionPreferences(raw);window.localStorage.setItem(PREFERENCE_KEY,JSON.stringify(validated));return validated;}
export function woodPurchasePreferences(){return Object.fromEntries(WOOD_STOCK_SECTIONS.map(s=>['woodStock'+s,DECK_FRAMING_STOCK_FT.join(',')]));}
export function projectConstructionPreferences(overrides:PreferenceValues=readConstructionPreferences()){return {woodCeilingPlane:'sloped',woodPostBearing:'notched',...woodPurchasePreferences(),...sanitizeConstructionPreferences(overrides)};}
