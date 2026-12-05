import {SERVICES} from '../data/services';
import type {ConsultationProject} from './consultationProject';
import {deckVisualProducts,railVisualProducts,getDeckVisualProduct,coverFrameColors,coverRoofColors,coverCeilingFinishes} from '../data/visualCatalog';
import {finishDockRailProduct} from './consultationFinishDock';
import {getLightingProduct} from '../data/lightingCatalog';
import {validateBoundary} from './propertySitePlan';
export const REVIEW_FIELDS=['deckingMaterial','railingColor','coverColor','coverRoofColor','coverCeilingFinish','coverScreenColor'] as const;
export type ReviewField=typeof REVIEW_FIELDS[number];
export type ReviewPatch=Partial<Record<ReviewField,string>>;
export type ReviewOptions=Partial<Record<ReviewField,string[]>>;
export type ReviewSession={id:string;expires_at:string;revision:number;snapshot:ConsultationProject;options:ReviewOptions;proposal:ReviewPatch;proposal_version:number;editable:boolean};
export type ReviewLinkRow={id:string;revision:number;expires_at:string;revoked_at:string|null;opened_at:string|null;viewed_at:string|null;submitted_at:string|null;proposal:ReviewPatch;proposal_version:number;editable:boolean;can_revoke?:boolean};
export const REVIEW_LABELS:Record<ReviewField,string>={deckingMaterial:'Deck board',railingColor:'Railing finish',coverColor:'Patio cover frame',coverRoofColor:'Roof color',coverCeilingFinish:'Ceiling finish',coverScreenColor:'Screen frame'};
const fields=SERVICES.find(s=>s.slug==='decks')!.fields;
const publicValues=(key:string)=>fields.find(f=>f.key===key)?.options?.map(o=>String(o.value))??[];
const materialLabels=[...new Set([...deckVisualProducts.map(p=>p.label),...publicValues('deckingMaterial')])];
export const reviewDeckChoices:Record<string,readonly string[]>={
 ...Object.fromEntries(['attachment','boardRun','deckingType','deckingSurface','finishSupportMethod','joistSizeChoice','beamSizeChoice',
  'postSizeChoice','railingType','railingSystem','railingTopProfile','railingPostSize','railingPostTermination','railingPostCap'].map(k=>[k,publicValues(k)])),
 spindleType:[...publicValues('spindleType'),'wood-pickets'],railingVisualId:railVisualProducts.map(r=>r.id),
 railingColor:[...new Set([...publicValues('railingColor'),...railVisualProducts.flatMap(r=>r.colors)])],
 railingInfill:[...new Set([...publicValues('railingInfill'),...railVisualProducts.flatMap(r=>r.infills)])],
 graspableHandrailSide:publicValues('graspableHandrailSide'),
 graspableHandrailColor:publicValues('graspableHandrailColor'),
 stairProposalBeamSize:['2x8','2x10','2x12'],stairProposalPostSize:['6x6','8x8'],stairFasciaStyle:['profiled','straight'],
 stairLandingSurface:['unknown','existing','bare-ground','site-plan'],lightingPostPattern:['all','alternating'],
 lightingPostCapPattern:['all','alternating'],lightingStairPattern:['all','alternating'],lightingTier:['all','main','lower'],
 deckingMaterial:materialLabels,
 ...Object.fromEntries(['breakerBoardMaterial','breakerBoardMaterial2','breakerBoardMaterial3','pictureFrameMaterial',
  'pictureFrameMaterial2','pictureFrameMaterial3','fasciaMaterial','stairTreadStyle'].map(key=>[key,[...materialLabels,'match']])),
 stairFasciaMaterial:[...materialLabels,'match','match-fascia'],stairRiserStyle:[...materialLabels,'match','auto','open','fascia'],
};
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
 const openCover=estimator&&['Moderno','Contempo','Classico','Fresco','Aria','Solé'].includes(project.coverFamily)
  &&(project.coverScreenStyle??'none')==='none'&&!Object.keys(project.coverWallSections??{}).length
  &&!Object.values(project.coverPrivacyWallGaps??{}).some(gap=>gap!==0)&&!Object.keys(project.coverPrivacyGuardProposal??{}).length&&!project.coverSpanLimits
  &&(!v.coverReceiverMode||v.coverReceiverMode==='design')&&!saved('fanBeamSelections')&&!saved('patioFanBeamSelections');
 if(!openCover&&(project.kind!=='deck'||project.coverFamily!=='none'))labels.push('Patio cover and room geometry');
 if(flag('woodRoofEnabled'))labels.push('Wood roof, enclosure and electrical layout');
 if(estimator&&Object.entries(reviewDeckChoices).some(([key,choices])=>v[key]!==undefined&&!choices.includes(String(v[key]))))labels.push('Unrecognized deck or railing selection');
 const measured=['quickWidth','quickProjection','deckHeight','beamCantilever','footingDiameterIn','footingDepthIn','railingHeightIn','perimeterRailingFt',
  'pictureFrameCount','breakerBoardCount','deckBoardFaceIn','deckBoardThicknessIn','fasciaFaceIn','fasciaThicknessIn','railingMaxPanelFt','stairCount','stairEdgeIndex',
  'stairOffset','stairWidth','stairRise','stairTreadFaceIn','stairTreadThicknessIn','stairRiserFaceIn','stairRiserThicknessIn','stairLandingWidthFt',
  'stairLandingDepthFt','stairLandingThicknessIn','stairLandingAllowancePercent','stairProposalGradeFt','stairProposalFootingDiaIn','stairProposalFootingDepthIn',
  'lightingDeckSpacingFt','lightingStairPerRiser'];
 const switches=['pictureFrameHouseSide','borderSameBoard','fasciaHouseSide','coverGuardReuse','stairRailingLeft','stairRailingRight','stairProposalVisible','graspableHandrailEnabled'];
 if(estimator&&(measured.some(k=>v[k]!==undefined&&!/^-?[0-9]{1,5}([.][0-9]{1,14})?$/.test(String(v[k])))||
  switches.some(k=>v[k]!==undefined&&!['true','false'].includes(String(v[k])))))labels.push('Invalid deck measurement or setting');
 const polygonEdges=(key:string,optional:boolean)=>{
  if(v[key]!==undefined&&typeof v[key]!=='string')return 0;
  if(!saved(key))return optional?4:0;
  try{
   const raw=JSON.parse(String(v[key])),points=validateBoundary(raw);
   return points.length>=3&&points.length===raw.length&&points.length<=128&&points.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<=1000)?points.length:0;
  }catch{return 0;}
 };
 const edges=polygonEdges('deckShape',true);
 if(flag('multiTierEnabled')){
  const lowerEdges=polygonEdges('lowerDeckShape',false);
  const lowerStair=Number(v.lowerStairEdgeIndex??-1);
  const lowerRails=reviewRailDataValid({manualRailingEdges:v.lowerManualRailingEdges,houseEdgeIndices:v.lowerHouseEdgeIndices,railCoverage:v.lowerRailCoverage});
  if(!estimator||!lowerEdges||!lowerRails||!Number.isInteger(lowerStair)||lowerStair< -1||lowerStair>=lowerEdges||flag('lowerSkirtingEnabled')||
   ['lowerAdditionalStairs','lowerLockedPosts','lowerCustomBeamYs','lowerPostLayouts','lowerBeamEdits'].some(saved))labels.push('Lower deck tier');
 }
 if((estimator?!edges:saved('deckShape'))||['postLayouts','lockedPosts','beamEdits','customBeamYs'].some(saved))labels.push('Drawn perimeter or custom framing');
 if(estimator&&!reviewRailDataValid(v))labels.push('Railing edge layout');
 const count=Number(v.stairCount??0),edge=Number(v.stairEdgeIndex??-1);
 const unsupportedStairs=estimator?!((count===0&&edge===-1)||(count===1&&Number.isInteger(edge)&&edge>=0&&edge<edges)):(count>0||edge!==-1);
 if(unsupportedStairs||['deckGateEntries','additionalStairs'].some(saved))labels.push('Stairs and gates');
 if(flag('skirtingEnabled')||flag('drinkRail'))labels.push('Skirting or drink rail');
 if(flag('houseContextEnabled')||project.photoPresent||saved('housePhotoModel'))labels.push('House and photo context');
 if(saved('siteConcreteAreas')||saved('propertySitePlan')||saved('existingSiteItems'))labels.push('Site layout, concrete or existing items');
 const fixtures={lightingPostFixture:'post',lightingPostCapFixture:'post-cap',lightingStairFixture:'stair',lightingDeckFixture:'deck'};
 if(Object.entries(fixtures).some(([key,category])=>saved(key)&&v[key]!=='none'&&(!estimator||getLightingProduct(v[key])?.category!==category))||(!openCover&&(Number(v.patioFanCount)>0||Number(v.patioCanLightCount)>0)))labels.push('Fixtures and evening lighting');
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
