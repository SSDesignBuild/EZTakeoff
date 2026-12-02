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
