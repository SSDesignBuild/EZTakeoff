import type {ConsultationProject} from './consultationProject';
import {deckVisualProducts,getDeckVisualProduct,coverFrameColors,coverRoofColors,coverCeilingFinishes} from '../data/visualCatalog';
import {finishDockRailProduct} from './consultationFinishDock';
export const REVIEW_FIELDS=['deckingMaterial','railingColor','coverColor','coverRoofColor','coverCeilingFinish','coverScreenColor'] as const;
export type ReviewField=typeof REVIEW_FIELDS[number];
export type ReviewPatch=Partial<Record<ReviewField,string>>;
export type ReviewOptions=Partial<Record<ReviewField,string[]>>;
export type ReviewSession={id:string;expires_at:string;revision:number;snapshot:ConsultationProject;options:ReviewOptions;proposal:ReviewPatch;proposal_version:number;editable:boolean};
export type ReviewLinkRow={id:string;revision:number;expires_at:string;revoked_at:string|null;opened_at:string|null;viewed_at:string|null;submitted_at:string|null;proposal:ReviewPatch;proposal_version:number;editable:boolean};
export const REVIEW_LABELS:Record<ReviewField,string>={deckingMaterial:'Deck board',railingColor:'Railing finish',coverColor:'Patio cover frame',coverRoofColor:'Roof color',coverCeilingFinish:'Ceiling finish',coverScreenColor:'Screen frame'};
/** Staff preflight uses category names only. The server remains authoritative. */
export function omittedReviewScope(project:ConsultationProject):string[]{
 const v=project.values,flag=(k:string)=>v[k]===true||v[k]==='true';
 const saved=(k:string)=>v[k]!==undefined&&!['','[]','{}','null'].includes(String(v[k]).trim());
 const labels:string[]=[];
 if(project.kind!=='deck'||project.coverFamily!=='none')labels.push('Patio cover and room geometry');
 if(flag('woodRoofEnabled'))labels.push('Wood roof, enclosure and electrical layout');
 if(flag('multiTierEnabled'))labels.push('Lower deck tier');
 if(['deckShape','lockedPosts','beamEdits','customBeamYs'].some(saved))labels.push('Drawn perimeter or custom framing');
 if(Number(v.stairCount??0)>0||Number(v.stairEdgeIndex??-1)!==-1||['deckGateEntries','additionalStairs'].some(saved))labels.push('Stairs and gates');
 if(flag('skirtingEnabled')||flag('drinkRail'))labels.push('Skirting or drink rail');
 if(flag('houseContextEnabled')||project.photoPresent||saved('housePhotoModel'))labels.push('House and photo context');
 if(saved('siteConcreteAreas')||saved('propertySitePlan')||saved('existingSiteItems'))labels.push('Site layout, concrete or existing items');
 if(['lightingPostFixture','lightingPostCapFixture','lightingStairFixture','lightingDeckFixture'].some(k=>saved(k)&&v[k]!=='none')||Number(v.patioFanCount)>0||Number(v.patioCanLightCount)>0)labels.push('Fixtures and evening lighting');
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
