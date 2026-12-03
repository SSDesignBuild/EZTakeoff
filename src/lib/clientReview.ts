import type {ConsultationProject} from './consultationProject';
import {deckVisualProducts,getDeckVisualProduct,coverFrameColors,coverRoofColors,coverCeilingFinishes} from '../data/visualCatalog';
import {finishDockRailProduct} from './consultationFinishDock';
import {getLightingProduct} from '../data/lightingCatalog';
import {validateBoundary} from './propertySitePlan';
export const REVIEW_FIELDS=['deckingMaterial','railingColor','coverColor','coverRoofColor','coverCeilingFinish','coverScreenColor'] as const;
export type ReviewField=typeof REVIEW_FIELDS[number];
export type ReviewPatch=Partial<Record<ReviewField,string>>;
export type ReviewOptions=Partial<Record<ReviewField,string[]>>;
export type ReviewSession={id:string;expires_at:string;revision:number;snapshot:ConsultationProject;options:ReviewOptions;proposal:ReviewPatch;proposal_version:number;editable:boolean};
export type ReviewLinkRow={id:string;revision:number;expires_at:string;revoked_at:string|null;opened_at:string|null;viewed_at:string|null;submitted_at:string|null;proposal:ReviewPatch;proposal_version:number;editable:boolean};
export const REVIEW_LABELS:Record<ReviewField,string>={deckingMaterial:'Deck board',railingColor:'Railing finish',coverColor:'Patio cover frame',coverRoofColor:'Roof color',coverCeilingFinish:'Ceiling finish',coverScreenColor:'Screen frame'};
function reviewRailDataValid(values:ConsultationProject['values']){
 try{
  return ['railCoverage','manualRailingEdges','houseEdgeIndices'].every(key=>{
   const raw=values[key];if(raw===undefined||raw==='')return true;
   if(typeof raw!=='string'||raw.length>16384)return false;
   const items:unknown=JSON.parse(raw);
   if(!Array.isArray(items)||items.length>128)return false;
   const edge=(n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=999;
   return key==='railCoverage'?items.every(s=>s&&edge(s.edgeIndex)&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&s.end<=3000&&['level','angled'].includes(s.kind??'level')):items.every(edge);
  });
 }catch{return false;}
}
/** Staff preflight uses category names only. The server remains authoritative. */
export function omittedReviewScope(project:ConsultationProject,estimator=false):string[]{
 const v=project.values,flag=(k:string)=>v[k]===true||v[k]==='true';
 const saved=(k:string)=>v[k]!==undefined&&!['','[]','{}','null'].includes(String(v[k]).trim());
 const labels:string[]=[];
 if(project.kind!=='deck'||project.coverFamily!=='none')labels.push('Patio cover and room geometry');
 if(flag('woodRoofEnabled'))labels.push('Wood roof, enclosure and electrical layout');
 if(flag('multiTierEnabled'))labels.push('Lower deck tier');
 let edges=4,unsupportedShape=saved('deckShape');
 if(estimator&&unsupportedShape){
  try{
   const raw=JSON.parse(String(v.deckShape)),points=validateBoundary(raw);
   edges=points.length;
   unsupportedShape=edges!==raw.length||edges>128||points.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>1000);
  }catch{unsupportedShape=true;}
 }
 if(unsupportedShape||['lockedPosts','beamEdits','customBeamYs'].some(saved))labels.push('Drawn perimeter or custom framing');
 if(estimator&&!reviewRailDataValid(v))labels.push('Railing edge layout');
 const count=Number(v.stairCount??0),edge=Number(v.stairEdgeIndex??-1);
 const unsupportedStairs=estimator?!((count===0&&edge===-1)||(count===1&&Number.isInteger(edge)&&edge>=0&&edge<edges)):(count>0||edge!==-1);
 if(unsupportedStairs||['deckGateEntries','additionalStairs'].some(saved))labels.push('Stairs and gates');
 if(estimator&&['stairTreadStyle','stairRiserStyle','stairFasciaMaterial'].some(k=>v[k]!==undefined&&
  !['match','auto','fascia','open','match-fascia'].includes(String(v[k]))&&!getDeckVisualProduct(v[k])))labels.push('Stair finish selection');
 if(flag('skirtingEnabled')||flag('drinkRail'))labels.push('Skirting or drink rail');
 if(flag('houseContextEnabled')||project.photoPresent||saved('housePhotoModel'))labels.push('House and photo context');
 if(saved('siteConcreteAreas')||saved('propertySitePlan')||saved('existingSiteItems'))labels.push('Site layout, concrete or existing items');
 const fixtures={lightingPostFixture:'post',lightingPostCapFixture:'post-cap',lightingStairFixture:'stair',lightingDeckFixture:'deck'};
 if(Object.entries(fixtures).some(([key,category])=>saved(key)&&v[key]!=='none'&&(!estimator||getLightingProduct(v[key])?.category!==category))||Number(v.patioFanCount)>0||Number(v.patioCanLightCount)>0)labels.push('Fixtures and evening lighting');
 return labels;
}
export function reviewLinkActivity(row:ReviewLinkRow,revision:number,now=Date.now()){
 const active=!row.revoked_at&&Date.parse(row.expires_at)>now;
 const changed=REVIEW_FIELDS.filter(k=>typeof row.proposal?.[k]==='string');
 const status=row.revoked_at?'Revoked':active?'Active':'Expired';
 const canAccept=active&&row.editable&&row.revision===revision&&row.proposal_version>0&&!!row.submitted_at&&changed.length>0;
 return {status,changed,canAccept};
}
/** Only visual finish proposals. Preserve structural settings and original job revisions. */
export function reviewOptions(project:ConsultationProject):ReviewOptions{
 const board=getDeckVisualProduct(project.values.deckingMaterial),rail=finishDockRailProduct(project.values),options:ReviewOptions={};
 if(board)options.deckingMaterial=deckVisualProducts.filter(b=>b.collection===board.collection&&b.manufacturer===board.manufacturer).map(b=>b.label);
 if(rail.colors.length)options.railingColor=[...rail.colors];
 if(project.coverFamily!=='none'){options.coverColor=[...coverFrameColors];options.coverRoofColor=[...coverRoofColors];options.coverCeilingFinish=[...coverCeilingFinishes];if(project.coverScreenStyle&&project.coverScreenStyle!=='none')options.coverScreenColor=['match',...coverFrameColors];}
 return options;
}
export function validateReviewPatch(raw:unknown,options:ReviewOptions):ReviewPatch{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid finish proposal.');const p:ReviewPatch={};for(const [k,v] of Object.entries(raw)){const key=k as ReviewField;if(!REVIEW_FIELDS.includes(key)||typeof v!=='string'||!options[key]?.includes(v))throw Error('Unapproved finish option: '+k);p[key]=v;}return p;
}
export function applyReviewPatch(project:ConsultationProject,raw:unknown,options:ReviewOptions):ConsultationProject{
 const patch=validateReviewPatch(raw,options),{deckingMaterial,railingColor,...cover}=patch;return {...project,...cover as Partial<ConsultationProject>,values:{...project.values,...(deckingMaterial!==undefined?{deckingMaterial}:{}),...(railingColor!==undefined?{railingColor}:{})},estimatingResponse:null};
}
export function makeReviewToken(){const bytes=crypto.getRandomValues(new Uint8Array(32));return Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');}
export async function hashReviewToken(token:string){if(!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid review link.');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('');}
// Feature gate lives in a separate browser-only module until the backend is approved.
