import {LUS_INSTALL,LSC_CONNECTOR_MODEL,LSC_INSTALL,LSC_SCREW_MODEL,
  LSC_SCREW_SCHEDULE,LSC_SCREWS_PER_CONNECTOR} from './supplierHardware';
import { deckFastenerSchedule } from './deckFastenerSchedule';
import {guardGateHardwareReference,TRUCLOSE_GATE_HINGE} from './deckGates';
import { oneSidedPostFootprints, bearingGroup, bearingIntersectionArea, VERSALOK_ORDER_NAME, VERSALOK_ORDER_NOTE } from './postBearing';
import {planStairFasciaStockPieces} from './stairFasciaCuts';
import {buildConstructionSkirting} from './constructionSkirting';
import { buildDeckModel,buildLowerTierDeckModel,type DeckModel } from './deckModel';
import type { DeckPoint } from './types';
import type { ConsultationProject } from './consultationProject';
import { planRimPlies,planJoistCuts,planBeamPlies,framingDepthFt,memberFootprint,type FramingCut } from './constructionFraming';
import { actualPostWidthFt } from './visualStructure';
import { resolvePictureFrameMaterials,resolveBreakerBoardMaterials,resolveFasciaMaterial,resolveStairSideFasciaMaterial,hasDecorativeStairFascia,stairFasciaDimensionOverrides } from './deckTrimSelection';
import { resolveBoardDimensions,resolveFasciaDimensions } from './deckProductDimensions';
import { planDeckFasciaCuts,planSubfloorCuts } from './constructionFinish';
import { planPhysicalDeckBoards } from './deckPhysicalFinish';
import { finishFastenerItems } from './deckFinishFasteners';
import { FINISH_SUPPORT_REFERENCE_URL,FINISH_SUPPORT_SCREW_NAME } from './deckFinishSupportCarriers';
import { planConstructionStair } from './constructionStairs';
import { planDeckStairSupport,STAIR_REFERENCE } from './deckStairSupport';
import { planStairFasciaCoverage } from './stairFasciaGeometry';
import { planStairLandingForValues,landingSurface } from './stairConcreteLanding';
import { planConstructionRailing,constructionStairRailBay,structuralScrewAllowancePerRailPost } from './constructionRailing';
import { railPointKey,resolveDrinkRailMaterial,railingEdgePoint } from './railingLayout';
import { stairDrinkPostVertices } from './stairRailVisualGeometry';
import {lowerTierEffectiveValues,lowerTierSelectionIssues} from './lowerTierSelection';

export type ConstructionValues=Record<string,string|number|boolean>;
export interface ConstructionPoint3 { x:number;y:number;z:number; }
export type ConstructionPartKind='post'|'footing'|'beam'|'joist'|'rim'|'flat-nailer'|'support-carrier'|'field-board'|'picture-frame'|'breaker'|'fascia'|'stair-stringer'|'stair-header'|'tread'|'riser'|'stair-fascia'|'landing'|'rail-post'|'rail'|'picket'|'glass'|'cable'|'drink-rail'|'skirt-board'|'skirt-support'|'gate'|'subfloor';
export interface ConstructionSource {module:string;authority:string;notes:string[];url?:string;}
export interface ConstructionPart {
  id:string;tierId:'M'|'L';kind:ConstructionPartKind;assemblyId:string;label:string;
  material:string;nominalSize?:string;dressed:{widthIn:number;depthIn:number};
  footprint:DeckPoint[];axis:{from:ConstructionPoint3;to:ConstructionPoint3};
  zBottom:number;zTop:number;cutLengthFt:number;quantity:1;
  /** Source member/cut reference; purchasing stock is never another installed part. */
  stockReference?:string;source:ConstructionSource;
  geometryStatus:'derived'|'representative';purchaseRole:'cut-part'|'kit-component'|'assembly';
  profile?:{stationFt:number;elevationFt:number}[];
  /** End cuts and pitched rails can have varying heights at their footprint vertices. */
  vertices?:ConstructionPoint3[];
  postNotch?:{seatZ:number;upperFootprint:DeckPoint[]};
  /** A cover column already present in the roof plan; not an additional guard post. */
  existingCoverSupport?:boolean;
}
export interface ConstructionConnection {
  id:string;tierId:'M'|'L';kind:string;partIds:string[];point:ConstructionPoint3;
  hardware:{name:string;quantity:number;unit:string;spec?:string}[];
  /** A placement anchor is NEVER an unevidenced fabrication/drill-hole pattern. */
  holePattern:null;geometryStatus:'placement-only';source:ConstructionSource;
}
export interface ConstructionTier {id:'M'|'L';label:string;deck:DeckModel;heightFt:number;values:ConstructionValues;}
export interface ConstructionAssembly {
  units:'ft';coordinateSystem:'x/y plan, z elevation';tiers:ConstructionTier[];
  parts:ConstructionPart[];connections:ConstructionConnection[];issues:string[];notes:string[];
}
export interface ConstructionAssemblyOptions {project?:ConsultationProject;}

const point3=(p:DeckPoint,z:number):ConstructionPoint3=>({...p,z});
const source=(module:string,authority:string,notes:string[]=[],url?:string):ConstructionSource=>({module,authority,notes,...(url?{url}:{})});
const rect=(center:DeckPoint,w:number,d=w):DeckPoint[]=>[
  {x:center.x-w/2,y:center.y-d/2},{x:center.x+w/2,y:center.y-d/2},
  {x:center.x+w/2,y:center.y+d/2},{x:center.x-w/2,y:center.y+d/2}];
const mid=(a:DeckPoint,b:DeckPoint):DeckPoint=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const length=(a:DeckPoint,b:DeckPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const pad=(n:number)=>String(n).padStart(3,'0');
function partFor(tier:ConstructionTier,id:string,kind:ConstructionPartKind,assemblyId:string,material:string,
 footprint:DeckPoint[],from:DeckPoint,to:DeckPoint,zBottom:number,zTop:number,widthFt:number,cutLengthFt:number,
 provenance:ConstructionSource,extra:Partial<ConstructionPart>={}):ConstructionPart{
  return {id:`${tier.id}-${id}`,tierId:tier.id,kind,assemblyId:`${tier.id}-${assemblyId}`,label:`${tier.id}-${id}`,
    material,dressed:{widthIn:widthFt*12,depthIn:(zTop-zBottom)*12},footprint,
    axis:{from:point3(from,(zBottom+zTop)/2),to:point3(to,(zBottom+zTop)/2)},zBottom,zTop,cutLengthFt,quantity:1,
    source:provenance,geometryStatus:'derived',purchaseRole:'cut-part',...extra};
}
function addConnection(a:ConstructionAssembly,tier:ConstructionTier,id:string,kind:string,parts:ConstructionPart[],point:ConstructionPoint3,
 hardware:ConstructionConnection['hardware'],module:string,notes:string[]=[]){
  a.connections.push({id:`${tier.id}-C-${id}`,tierId:tier.id,kind,partIds:[...new Set(parts.map(p=>p.id))],point,hardware,
    holePattern:null,geometryStatus:'placement-only',source:source(module,'Shared part intersection / selected takeoff hardware',[
      'Anchor indicates the assembly location; manufacturer hole centers, fastener embedment and connection capacity are not inferred.',...notes])});
}
function addFraming(a:ConstructionAssembly,tier:ConstructionTier){
  const {deck,heightFt}=tier,joistDepth=framingDepthFt(deck.joistSize),beamDepth=framingDepthFt(deck.beamMemberSize);
  const top=heightFt-deck.deckBoardThicknessFt,joistBottom=top-joistDepth,beamBottom=joistBottom-beamDepth;
  const rims=planRimPlies(deck.points,deck.edgeSegments),joists=planJoistCuts(deck.points,deck.edgeSegments,deck.joistDirection,deck.joistPositions,rims);
  const addCut=(cut:FramingCut,kind:'rim'|'joist')=>{
    const part=partFor(tier,cut.id,kind,'FR',`Pressure-treated ${deck.joistSize}`,cut.footprint,cut.from,cut.to,
      joistBottom,top,cut.widthFt,cut.lengthFt,source('constructionFraming.ts','Dressed 1.5-in framing; shared polygon cut geometry',
        kind==='rim'?['Square corner butt seams alternate by one dressed ply (1.5 in); each member remains full depth. Angled/custom ends are scribed to the shared footprint. This setout is not a structural connection approval.']:['End faces terminate at actual double-rim faces.']),
      {nominalSize:deck.joistSize,stockReference:kind==='joist'?`${deck.joistStockLength}-ft joist stock`:'Double-band cut schedule'});
    a.parts.push(part);return part;
  };
  const rimParts=rims.map(c=>addCut(c,'rim')),joistParts=joists.map(c=>addCut(c,'joist'));
  const beamParts=planBeamPlies(deck).map(cut=>{
    const part=partFor(tier,cut.id,'beam','FR',deck.beamMemberSize==='PSL'?'Supplier-specified PSL':`Pressure-treated ${deck.beamMemberSize}`,
      cut.footprint,cut.from,cut.to,beamBottom,joistBottom,cut.widthFt,cut.lengthFt,
      source('deckModel.ts / constructionFraming.ts','Selected beam stations and dressed independent plies',
        deck.beamMemberSize==='PSL'?['PSL section is a representative envelope; supply approved width, depth, grade and ply detail before fabrication.']:[]),
      {nominalSize:deck.beamMemberSize,stockReference:'Beam member cut schedule',geometryStatus:deck.beamMemberSize==='PSL'?'representative':'derived'});
    if(cut.lengthFt>20)a.notes.push(`${part.id}: continuous ${cut.lengthFt.toFixed(3)}-ft beam exceeds ordinary 20-ft lumber; provide a supported splice or engineered member detail.`);
    a.parts.push(part);
    return part;
  });
  for(const post of deck.postLocations){
    const p={x:post.x,y:post.y},w=actualPostWidthFt(deck.postSize),baseZ=0;
    const shape=oneSidedPostFootprints(post,w),topZ=Math.max(baseZ+.01,joistBottom),seatZ=Math.max(baseZ,Math.min(topZ,beamBottom));
    const part=partFor(tier,`P-${post.reference}`,'post','FR',`Pressure-treated ${deck.postSize}`,shape.base,p,p,baseZ,topZ,w,topZ-baseZ,
      source('postBearing.ts','Owner-selected full-depth one-sided 3-in bearing notch in dressed post',[
        'Beam station is unchanged; post and footing share the shifted center. Shoulder height equals dressed beam depth.',VERSALOK_ORDER_NOTE]),
      {nominalSize:deck.postSize,dressed:{widthIn:w*12,depthIn:w*12},stockReference:`${deck.postLength}-ft post stock`,axis:{from:point3(p,baseZ),to:point3(p,topZ)},geometryStatus:'representative',
        postNotch:{seatZ,upperFootprint:shape.shoulder},
        vertices:[...shape.base.flatMap(q=>[point3(q,baseZ),point3(q,seatZ)]),...shape.shoulder.flatMap(q=>[point3(q,seatZ),point3(q,topZ)])]});
    a.parts.push(part);
    const radius=deck.footingDiameterIn/24,footprint=Array.from({length:48},(_,i)=>({x:p.x+radius*Math.cos(i*Math.PI/24),y:p.y+radius*Math.sin(i*Math.PI/24)}));
    const footer=partFor(tier,`F-${post.reference}`,'footing','FOUNDATION','Concrete',footprint,p,p,-deck.footingDepthIn/12,0,deck.footingDiameterIn/12,deck.footingDepthIn/12,
      source('deckModel.ts','Editable configured footing dimensions',[
        'Owner dimensions are not a universal frost depth or structural specification.','Circular footprint is tessellated for CAD; exact diameter is in dressed.widthIn.']),
      {purchaseRole:'assembly',dressed:{widthIn:deck.footingDiameterIn,depthIn:deck.footingDepthIn},axis:{from:point3(p,-deck.footingDepthIn/12),to:point3(p,0)}});
    a.parts.push(footer);
    addConnection(a,tier,`BASE-${post.reference}`,'post-base',[part,footer],point3(p,0),[
      {name:`${deck.postSize} post base`,quantity:1,unit:'ea'},{name:'Concrete anchor',quantity:1,unit:'ea'}],'deckModel.ts');
    const bearing={x:post.bearingX,y:post.bearingY};
    const group=bearingGroup(post.reference);
    const owningPrefix=group.startsWith('A')?`${tier.id}-B${group}-P`:`${tier.id}-${group}-S`;
    const supporting=beamParts.filter(b=>b.id.startsWith(owningPrefix)&&bearingIntersectionArea(shape.seat,b.footprint)>1e-7);
    if(supporting.length<2)a.issues.push(`${tier.label}: ${post.reference} does not intersect both beam plies. Review full bearing and beam-end setout.`);
    addConnection(a,tier,`BEARING-${post.reference}`,'post-to-beam',[part,...supporting],point3(bearing,beamBottom),
      [{name:VERSALOK_ORDER_NAME,quantity:2,unit:'ea'}],'postBearing.ts',[VERSALOK_ORDER_NOTE]);
    if(beamBottom<=0)a.issues.push(`${tier.label}: selected deck elevation leaves no positive support-post length beneath the dropped beam.`);
  }
  if(deck.postLocations.length)a.notes.push('Post-to-beam connection detail is unresolved; final post end/notch cuts and drilling require the approved job detail.');
  const framingById=new Map([...joistParts,...rimParts,...beamParts].map(p=>[p.id,p]));
  const fastenerSchedule=deckFastenerSchedule(tier.values);
  for(const end of deck.hardware.joistEnds){
    const parts=[end.joistId,...end.rimIds].flatMap(id=>{const p=framingById.get(`${tier.id}-${id}`);return p?[p]:[];});
    const catalog=fastenerSchedule.catalogFor(deck.joistSize,end);
    const nails = catalog ? [
      {name:'10d common 0.148 × 3 in connector nails',quantity:catalog.headerNails+catalog.joistNails,
        unit:'ea',spec:`${catalog.sku}: ${catalog.headerNails} into header and ${catalog.joistNails} angled double-shear nails through joist into header; ${LUS_INSTALL}`},
    ] : (end.angled?[]:fastenerSchedule.nailsFor(deck.joistSize)).map(n=>({name:n.name,quantity:n.quantity,unit:'ea',spec:fastenerSchedule.model+' / '+n.face+' / '+fastenerSchedule.reference}));
    addConnection(a,tier,end.id,'joist-end',parts,point3(end.point,(joistBottom+top)/2),
      [{name:`${deck.joistSize} ${end.angled?'angled ':''}joist hanger`,quantity:1,unit:'ea',spec:end.angled?'Confirm skew, hand, hanger and fastener schedule.':fastenerSchedule.stockFor(deck.joistSize)},...nails],'deckHardwareGeometry.ts');
  }
  for(const contact of deck.hardware.beamContacts){
    const parts=[contact.joistId,...contact.beamPlyIds].flatMap(id=>{const p=framingById.get(`${tier.id}-${id}`);return p?[p]:[];});
    addConnection(a,tier,contact.id,'joist-to-beam',parts,point3(contact.point,joistBottom),
      [{name:'Rafter/hurricane tie',quantity:1,unit:'ea'}],'deckHardwareGeometry.ts',[
        'One tie allowance per actual joist/beam support. Only the beam ply containing this physical anchor is linked; no extra tie is counted for the second ply.']);
  }
  for(const piece of deck.finishSupport.pieces){
    a.parts.push(partFor(tier,piece.id,'flat-nailer',piece.kind==='breaker'?'BR-SUPPORT':'PF-SUPPORT',`Pressure-treated ${piece.nominalSize}`,
      piece.corners,piece.from,piece.to,top-piece.thicknessFt,top,piece.widthFt,piece.lengthFt,
      source('deckFinishSupport.ts','Shared continuous flat backing and optimized stock cuts',[
        `Stock wide face ${piece.stockWidthFt*12}in; rip to ${piece.widthFt*12}in where shown.`,
        'Direct attachment to actual adjacent joist/rim faces is the owner default; any explicitly selected carrier detail is separately modeled. Connection capacity and screw selection require approved job detail; no hole pattern inferred.'],FINISH_SUPPORT_REFERENCE_URL),
      {nominalSize:piece.nominalSize,stockReference:deck.finishSupport.stock.filter(s=>s.cutIds.includes(piece.id)).map(s=>`${s.nominalSize}×${s.stockLengthFt}ft [${piece.id}]`).join('; ')}));
  }
  for(const carrier of deck.finishSupport.carriers){
    a.parts.push(partFor(tier,carrier.id,'support-carrier',carrier.kind==='breaker'?'BR-SUPPORT':'PF-SUPPORT',`Pressure-treated ${carrier.nominalSize}`,
      carrier.corners,carrier.from,carrier.to,top+carrier.topOffsetFt-carrier.depthFt,top+carrier.topOffsetFt,carrier.widthFt,carrier.lengthFt,
      source('deckFinishSupportCarriers.ts','Shared lowered carrier blocking, fitted to the selected joist cavity',[
        'Top is 1.5 in below joist top, in contact with the flat nailer underside; bottom stays above the dropped-beam plane.',
        `Supports ${carrier.supportedPieceIds.join(', ')}. Ends follow actual clear framing faces; confirm custom end cuts and attachment design.`],FINISH_SUPPORT_REFERENCE_URL),
      {nominalSize:carrier.nominalSize,stockReference:deck.finishSupport.carrierStock.filter(s=>s.cutIds.includes(carrier.id)).map(s=>`${s.nominalSize}×${s.stockLengthFt}ft [${carrier.id}]`).join('; ')}));
  }
  const supportParts=new Map(a.parts.filter(p=>p.tierId===tier.id).map(p=>[p.id,p]));
  const flatSupportFastener=fastenerSchedule.flatSpec?{
    name:FINISH_SUPPORT_SCREW_NAME,spec:fastenerSchedule.flatSpec}:
    String(tier.values.frameFastenerChoice??'framing-screws')==='collated-nails'?{
      name:'21 degree 3 in x .120 exterior collated nails with ring shank',
      spec:'Two nails per modeled flat-support attachment; confirm the approved connection detail.'}:{
      name:'3 in exterior framing screws',
      spec:'Two screws per modeled flat-support attachment; confirm the approved connection detail.'};
  for(const connection of deck.finishSupport.connections){
    const parts=connection.partIds.flatMap(id=>{const p=supportParts.get(`${tier.id}-${id}`);return p?[p]:[];});
    addConnection(a,tier,connection.id,connection.kind,parts,point3(connection.point,top+connection.elevationOffsetFt),
      [{...flatSupportFastener,quantity:connection.screws,unit:'ea'}],
      connection.kind==='flat-nailer-direct'?'deckFinishSupportDirect.ts':'deckFinishSupportCarriers.ts',
      ['Shared actual contact; two selected framing fasteners per modeled attachment. Connection capacity, embedment and hole positions require the approved job detail.']);
  }
}
function addFinish(a:ConstructionAssembly,tier:ConstructionTier){
  const {deck,values,heightFt}=tier;
  const fieldName=String(values.deckingMaterial??'Selected decking'),frameNames=resolvePictureFrameMaterials(values),breakerNames=resolveBreakerBoardMaterials(values);
  const boardSource=(name:string,notes:string[]=[])=>{const d=resolveBoardDimensions(name,{faceIn:name===fieldName?Number(values.deckBoardFaceIn):undefined,thicknessIn:name===fieldName?Number(values.deckBoardThicknessIn):undefined});
    return source('deckSurfaceLayout.ts / deckProductDimensions.ts',`${d.authority} dressed dimensions`,notes,d.sourceUrl);};
  for(const board of planPhysicalDeckBoards(deck)){
    const name=board.kind==='field-board'?fieldName:board.kind==='picture-frame'?frameNames[board.course]:breakerNames[board.course];
    const assemblyId=board.kind==='field-board'?'DECKING':board.kind==='picture-frame'?`PF-C${board.course+1}`:`BR-C${board.course+1}`;
    a.parts.push(partFor(tier,board.id,board.kind,assemblyId,name,board.footprint,board.from,board.to,
      heightFt-board.thicknessFt,heightFt,board.widthFt,board.lengthFt,boardSource(name),
      {nominalSize:'Deck board',stockReference:`${board.kind} course${board.course+1} cut plan`}));
  }
  if(deck.deckingSurface==='subfloor'){
    for(const sheet of planSubfloorCuts(deck))a.parts.push(partFor(tier,sheet.id,'subfloor','SUBFLOOR','Exterior-rated3/4-in subfloor',
      sheet.footprint,sheet.from,sheet.to,heightFt-.75/12,heightFt,sheet.widthFt,sheet.lengthFt,
      source('constructionFinish.ts','Configured4×8×3/4-in staggered sheet layout',[
        'Physical cut outlines exclude waste allowance. Verify panel edge support and selected sheet fastening schedule.']),
      {nominalSize:'4x8x3/4 sheet',stockReference:`4×8 sheet ${sheet.sheetId}`}));
    a.notes.push(`${tier.label}: subfloor uses actual4×8×3/4-in sheet cuts. Panel edge support and supplier fastener spacing require the selected subfloor installation detail.`);
  }
  for(const cut of planDeckFasciaCuts(deck)){
    const depth=deck.fasciaThicknessFt,face=Math.min(deck.fasciaFaceFt,framingDepthFt(deck.joistSize)),from=cut.from,to=cut.to;
    const dimensions=resolveFasciaDimensions(resolveFasciaMaterial(values),{faceIn:Number(values.fasciaFaceIn),thicknessIn:Number(values.fasciaThicknessIn)});
    const part=partFor(tier,cut.id,'fascia','FASCIA',resolveFasciaMaterial(values),cut.footprint,from,to,
      heightFt-deck.deckBoardThicknessFt-face,heightFt-deck.deckBoardThicknessFt,depth,cut.lengthFt,
      source('constructionFinish.ts / deckProductDimensions.ts',`${dimensions.authority} fascia dimensions`,['Fascia ripped to rim height; physical outside corner cuts and12-ft stock seams.'],dimensions.sourceUrl),
      {nominalSize:'12-in nominal fascia',dressed:{widthIn:face*12,depthIn:depth*12},stockReference:'12-ft fascia cut plan'});
    a.parts.push(part);
  }
  const byId=new Map(a.parts.filter(p=>p.tierId===tier.id).map(p=>[p.id,p]));
  for(const contact of deck.hardware.boardContacts){
    const board=byId.get(`${tier.id}-${contact.boardId}`);if(!board)continue;
    const supports=contact.supportIds.flatMap(id=>{const part=byId.get(`${tier.id}-${id}`);return part?[part]:[];});
    const unresolved=Math.abs(contact.verticalOffsetFt)>1e-7;
    if(unresolved)a.notes.push(`${tier.label}: ${board.material} ${board.kind} thickness differs from field decking by ${Math.abs(contact.verticalOffsetFt*12).toFixed(3)}in. An approved leveling/rebate detail is required for flush finish tops. No leveling material or structural notch is invented.`);
    addConnection(a,tier,contact.id,unresolved?'board-fastener-allowance':'deck-board-bearing',unresolved?[board]:[board,...supports],point3(contact.point,board.zBottom),
      finishFastenerItems(values,board.material,contact.boardKind==='field-board'?'field':'trim',contact.fasteners),
      'deckHardwareGeometry.ts',['Two-fastener contact allowance; exact edge distances/clip system follow selected manufacturer detail.',
        ...(unresolved?[`Unresolved vertical difference ${contact.verticalOffsetFt*12}in above/below ${supports.map(p=>p.id).join(', ')}. This is a fastener allowance, not a verified bearing connection.`]:[])]);
  }
  if(resolveBoardDimensions(fieldName,{faceIn:Number(values.deckBoardFaceIn),thicknessIn:Number(values.deckBoardThicknessIn)}).authority==='generic')
    a.notes.push(`${tier.label}: decking uses explicitly defined generic 5.5×1-in dimensions; supply selected product dimensions before fabrication.`);
}
function addStairs(a:ConstructionAssembly,tier:ConstructionTier){
  const {deck,values,heightFt}=tier;
  for(const [flight,placement]of deck.stairPlacements.entries()){
    const stair=planConstructionStair(deck,placement,heightFt,values);if(!stair)continue;
    const id=`ST${(placement.sourceIndex??flight)+1}`,half=stair.widthFt/2;
    a.notes.push(...stair.coverageNotes.map(note=>`${tier.label} ${id}: ${note}`));
    const treadName=String(!values.stairTreadStyle||values.stairTreadStyle==='match'?values.deckingMaterial:values.stairTreadStyle);
    const support=planDeckStairSupport(deck,placement,stair,heightFt);
    a.issues.push(...support.issues.map(note=>`${tier.label} ${id}: ${note}`));a.notes.push(...support.notes.map(note=>`${tier.label} ${id}: ${note}`));
    const headerParts=support.header.map(h=>partFor(tier,`${id}-${h.id}`,'stair-header',id,'Pressure-treated 2x8 stair drop header',h.footprint,h.from,h.to,h.zBottom,h.zTop,h.widthFt,h.lengthFt,source('deckStairSupport.ts','Owner double 2x8 drop-header cut; actual rim footprint and interference checked',support.notes,STAIR_REFERENCE),{nominalSize:'2x8',stockReference:'Stair header cut schedule'}));
    a.parts.push(...headerParts);
    const stringers:ConstructionPart[]=[];
    for(const [index,cross]of stair.stringerStations.entries()){
      // planStairStringerFaceStations gives the left extrusion FACE, not center.
      const center=cross-stair.stringerThicknessFt/2,from=stair.at(center,0),to=stair.at(center,stair.runFt);
      const profile=stair.stringerProfile;
      const part=partFor(tier,`${id}-SG${index+1}`,'stair-stringer',id,'Pressure-treated2x12',memberFootprint(from,to,stair.stringerThicknessFt),from,to,
        Math.min(...profile.map(p=>p.elevationFt)),Math.max(...profile.map(p=>p.elevationFt)),stair.stringerThicknessFt,
        stair.stringerCutLengthFt,source('constructionStairs.ts','Shared cut stringer profile from actual riser/tread/stock dimensions',[
          '2x12 lower edge follows the dressed stock; bearing and stringer connection detail require project approval.']),
        {nominalSize:'2x12',dressed:{widthIn:1.5,depthIn:11.25},profile,stockReference:`${deck.stairStringerLength}-ft2x12 stringer stock`,
          axis:{from:point3(from,(profile[0].elevationFt+profile[profile.length-1].elevationFt)/2),
            to:point3(to,(heightFt-stair.treads*stair.riseFt-stair.treadThicknessFt)/2)},
          vertices:profile.flatMap(p=>[-.5,.5].map(side=>point3(stair.at(center+side*stair.stringerThicknessFt,p.stationFt),p.elevationFt)))});
      a.parts.push(part);stringers.push(part);
      const outerHeader=headerParts[0],plumb=profile.filter(p=>Math.abs(p.stationFt)<1e-7).map(p=>p.elevationFt),lo=outerHeader?Math.max(outerHeader.zBottom,Math.min(...plumb)):0,hi=outerHeader?Math.min(outerHeader.zTop,Math.max(...plumb)):0;
      const touchesHeader=outerHeader&&hi>lo+1e-7;
      addConnection(a,tier,`${id}-SG${index+1}-TOP`,'stringer-to-rim',touchesHeader?[part,outerHeader]:[part],point3(stair.at(center,0),touchesHeader?(lo+hi)/2:profile[0].elevationFt),
        touchesHeader?[{name:`Simpson Strong-Tie ${LSC_CONNECTOR_MODEL} adjustable stair-stringer connector`,quantity:1,unit:'ea',spec:LSC_INSTALL},
          {name:`Simpson Strong-Tie ${LSC_SCREW_MODEL} #9 × 1½ in SD connector screws`,quantity:LSC_SCREWS_PER_CONNECTOR,unit:'ea',spec:LSC_SCREW_SCHEDULE}]:[],
        'constructionStairs.ts',touchesHeader?[
          'Published LSCZ screw schedule: eight into carrying header, eight into stringer wide face and one into narrow face. Confirm the approved load path, corrosion exposure and actual bend/fastener positions. No drilling pattern is inferred.']:[
          'No approved modeled header contact; stair-top connector and fastener order withheld until a carrying detail is selected.']);
    }
    for(const board of stair.treadBoards){
      const from=stair.at(-half,(board.startFt+board.endFt)/2),to=stair.at(half,(board.startFt+board.endFt)/2);
      const footprint=[stair.at(-half,board.startFt),stair.at(half,board.startFt),stair.at(half,board.endFt),stair.at(-half,board.endFt)];
      const part=partFor(tier,`${id}-T${board.step+1}-${board.board+1}`,'tread',id,treadName,footprint,from,to,board.bottomFt,board.topFt,board.endFt-board.startFt,stair.widthFt,
        source('constructionStairs.ts / deckProductDimensions.ts','Shared individual tread board dimensions'),{stockReference:'Stair tread cut plan'});
      a.parts.push(part);
      for(const [i,stringer]of stringers.entries())addConnection(a,tier,`${part.id}-SG${i+1}`,'tread-to-stringer',[part,stringer],
        point3(stair.at(stair.stringerStations[i]-stair.stringerThicknessFt/2,(board.startFt+board.endFt)/2),board.bottomFt),
        finishFastenerItems(values,part.material,'trim',2),'constructionStairs.ts');
    }
    for(const riser of stair.risers){
      const station=riser.stationFt+riser.thicknessFt/2,from=stair.at(-half,station),to=stair.at(half,station);
      const part=partFor(tier,`${id}-RS${riser.step+1}-${riser.board+1}`,'riser',id,stair.riserMaterial,
        memberFootprint(from,to,riser.thicknessFt),from,to,riser.bottomFt,riser.topFt,riser.thicknessFt,stair.widthFt,
        source('constructionStairs.ts','All individual riser faces between measured finished step levels'),{stockReference:'Stair riser cut plan'});
      a.parts.push(part);
      for(const [index,stringer]of stringers.entries()){
        const at=stair.at(stair.stringerStations[index]-stair.stringerThicknessFt/2,riser.stationFt);
        const supports=riser.step>0?[stringer]:a.parts.filter(p=>p.tierId===tier.id&&p.kind==='rim'&&p.id.includes(`R-E${(placement.edgeIndex??-1)+1}-`));
        addConnection(a,tier,`${part.id}-SUP${index+1}`,'riser-to-support',[part,...supports],point3(at,(riser.bottomFt+riser.topFt)/2),
          finishFastenerItems(values,part.material,'trim',2),'constructionStairs.ts',
          ['Pairs are connection allowances at actual support stations, not manufacturer drilling locations.']);
      }
    }
    if(hasDecorativeStairFascia(values)){
      const fasciaDimensions=resolveFasciaDimensions(resolveStairSideFasciaMaterial(values),stairFasciaDimensionOverrides(values));
      const thickness=fasciaDimensions.thicknessIn/12;
      const coverage=planStairFasciaCoverage({treadDepthFt:stair.treadDepthFt,treads:stair.treads,riseFt:stair.riseFt,heightFt,
        destinationFt:stair.destinationFt,
        style:values.stairFasciaStyle==='straight'?'straight':'profiled',nosingFt:stair.nosingFt,treadThicknessFt:stair.treadThicknessFt,
        boardFaceFt:fasciaDimensions.faceIn/12,boardThicknessIn:fasciaDimensions.thicknessIn});
      const fasciaCuts=planStairFasciaStockPieces(coverage,stair.riseFt,stair.treadDepthFt);
      for(const side of [-1,1])for(const cut of fasciaCuts){
        const i=cut.index,profile=cut.outline;
        if(profile.length<3)continue;const cross=side*(half+thickness/2),start=Math.min(...profile.map(p=>p.runFt)),end=Math.max(...profile.map(p=>p.runFt));
        const from=stair.at(cross,start),to=stair.at(cross,end);
        a.parts.push(partFor(tier,`${id}-SF${side<0?'L':'R'}-${i+1}`,'stair-fascia',id,resolveStairSideFasciaMaterial(values),memberFootprint(from,to,thickness),from,to,
          Math.min(...profile.map(p=>p.riseFt)),Math.max(...profile.map(p=>p.riseFt)),thickness,cut.cutLengthFt,
          source('stairFasciaGeometry.ts','Shared selected fascia silhouette',[],fasciaDimensions.sourceUrl),{nominalSize:'12-in nominal fascia',dressed:{widthIn:fasciaDimensions.faceIn,depthIn:fasciaDimensions.thicknessIn},
            profile:profile.map(p=>({stationFt:p.runFt,elevationFt:p.riseFt})),stockReference:'12-ft fascia stock'}));
      }
    }
    const landing=placement.destination?.kind==='bare-ground-pad'&&landingSurface(values.stairLandingSurface)==='bare-ground'
      ?planStairLandingForValues(stair.widthFt,values):null;
    if(landing){
      const from=stair.at(0,stair.runFt),to=stair.at(0,stair.runFt+landing.depthFt);
      a.parts.push(partFor(tier,`${id}-PAD`,'landing',id,'Concrete',memberFootprint(from,to,landing.widthFt),from,to,
        stair.destinationFt-landing.thicknessIn/12,stair.destinationFt,landing.widthFt,landing.depthFt,
        source('stairConcreteLanding.ts','Shared configured actual pad dimensions',[
          `${landing.volumeCuFt}cu ft actual volume;${landing.orderAllowancePercent}% ordering allowance;${landing.bags80lb}80-lb bags.`]),{purchaseRole:'assembly'}));
    }
  }
}
function addRailing(a:ConstructionAssembly,tier:ConstructionTier,options:ConstructionAssemblyOptions){
  const plan=planConstructionRailing(tier.deck,tier.values,tier.heightFt,{project:options.project,lowerTier:tier.id==='L'});
  const {style,postWidthFt,guardHeightFt:height,topWidthFt,topThicknessFt,wooden,metallic,drink,infill}=plan;
  if(plan.levels.some(run=>run.supports?.some(Boolean)))a.issues.push("Verify proposed rail-to-cover-column connections and actual support anchorage before installation or purchasing.");
  const sourceRail=source('constructionRailing.ts / railingLayout.ts / stairRailVisualGeometry.ts',
    'Shared selected-system post stations, bay cuts and visual section envelopes',[
      'Rail profiles/infill sections are representative until confirmed against selected manufacturer fabrication drawings.',
      'Rail lengths are measured between actual post faces. Posts and kit subcomponents are not extra purchasable panel kits.'],style.sourcePage);
  const postMap=new Map<string,ConstructionPart>();
  const p3=(p:readonly number[]):ConstructionPoint3=>({x:p[0],y:p[2],z:p[1]});
  const addPost=(id:string,assemblyId:string,point:readonly number[],bottom:number,top:number,vertices?:ConstructionPoint3[],support?:NonNullable<DeckModel['coverGuardColumns']>[number]|null)=>{
    const key=railPointKey(point);let existing=postMap.get(key);if(existing)return existing;
    const p={x:point[0],y:point[2]};
    if(support){existing=partFor(tier,support.id,'rail-post',assemblyId,'Existing roof column (guard attachment proposal)',rect(p,support.widthFt),p,p,bottom,top,support.widthFt,top-bottom,source('renaissanceCoverWallLayout.ts','Actual roof-column position; guard connection not approved',['Existing cover component, not a new guard post or order quantity. Confirm anchor and bracket.']),{existingCoverSupport:true,purchaseRole:'assembly',geometryStatus:'representative',dressed:{widthIn:support.widthFt*12,depthIn:support.widthFt*12},axis:{from:point3(p,bottom),to:point3(p,top)},stockReference:'Existing roof column reference only'});a.parts.push(existing);postMap.set(key,existing);return existing;}
    existing=partFor(tier,id,'rail-post',assemblyId,style.label,rect(p,postWidthFt),p,p,bottom,top,postWidthFt,top-bottom,sourceRail,
      {nominalSize:`${style.postWidthIn}×${style.postWidthIn}-in selected post`,purchaseRole:'kit-component',
        dressed:{widthIn:postWidthFt*12,depthIn:postWidthFt*12},
        axis:{from:point3(p,bottom),to:point3(p,top)},...(vertices?{vertices}:{}),stockReference:'Selected railing post kit'});
    a.parts.push(existing);postMap.set(key,existing);
    const screws=structuralScrewAllowancePerRailPost(tier.values);
    addConnection(a,tier,`${id}-BASE`,'rail-post-mount',[existing],point3(p,bottom),
      screws?[{name:VERSALOK_ORDER_NAME,quantity:screws,unit:'ea'}]:[{name:'Selected railing post mounting hardware',quantity:1,unit:'set'}],
      'constructionRailing.ts',['Mounting holes are not provided by the local catalog.',
        ...(screws?[VERSALOK_ORDER_NOTE]:[])]);
    return existing;
  };
  const addRail=(id:string,assemblyId:string,kind:ConstructionPartKind,from:ConstructionPoint3,to:ConstructionPoint3,width:number,depth:number,
    posts:ConstructionPart[]=[])=>{
    const l=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
    const part=partFor(tier,id,kind,assemblyId,style.label,memberFootprint(from,to,width),from,to,Math.min(from.z,to.z)-depth/2,Math.max(from.z,to.z)+depth/2,width,l,sourceRail,
      {axis:{from,to},dressed:{widthIn:width*12,depthIn:depth*12},purchaseRole:'kit-component',geometryStatus:'representative',stockReference:'Selected railing panel kit'});
    a.parts.push(part);
    if(kind==='rail'&&posts.length)for(const [i,post]of posts.entries())addConnection(a,tier,`${id}-END${i+1}`,'rail-to-post',[part,post],i===0?from:to,
      [{name:post.existingCoverSupport?'Proposed rail-to-cover-column connection (hardware unresolved)':'Selected rail bracket',quantity:1,unit:'ea'}],'constructionRailing.ts');
    return part;
  };
  const addInfill=(id:string,assemblyId:string,from:ConstructionPoint3,to:ConstructionPoint3,isStair:boolean,
    interpolate?:(t:number)=>ConstructionPoint3)=>{
    const span=Math.hypot(to.x-from.x,to.y-from.y),at=interpolate??((t:number)=>({x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}));
    const offset=(p:ConstructionPoint3,z:number)=>({...p,z:p.z+z});
    if(infill==='glass'){
      const bottom=isStair?.43:.04+height/2-(height-.52)/2,top=isStair?height-.31:.04+height/2+(height-.52)/2;
      const f=at(0),t=at(1),part=addRail(`${id}-GLASS`,assemblyId,'glass',offset(f,(bottom+top)/2),offset(t,(bottom+top)/2),.028,top-bottom);
      part.vertices=[offset(f,bottom),offset(t,bottom),offset(t,top),offset(f,top)];return;
    }
    if(infill==='horizontal-cable'){
      for(let i=0;i<9;i++){const z=isStair?.48+i*(height-.84)/8:.46+i*(height-.85)/8;
        addRail(`${id}-CB${i+1}`,assemblyId,'cable',offset(at(0),z),offset(at(1),z),.016,.016);}
      return;
    }
    if(['chippendale','square-web'].includes(infill)){
      addRail(`${id}-X1`,assemblyId,'picket',offset(at(0),.43),offset(at(1),height-.33),.068,.068);
      addRail(`${id}-X2`,assemblyId,'picket',offset(at(0),height-.33),offset(at(1),.43),.068,.068);
      if(infill==='square-web')addRail(`${id}-MID`,assemblyId,'picket',offset(at(0),height/2),offset(at(1),height/2),.05,.05);
      return;
    }
    const count=Math.max(2,Math.ceil(span/(wooden?(isStair?.42:.4):metallic?.39:.43)));
    for(let i=0;i<count;i++){
      const p=at((i+.5)/count),round=infill==='round-black'||infill==='vertical-cable';
      const width=round?(infill==='vertical-cable'?.018:.052):wooden?.125:metallic?.048:.12;
      const bottom=isStair?round?.51:.54:round?.41:.44,top=isStair?round?height-.32:height-.25:round?height-.28:height-.16;
      const part=partFor(tier,`${id}-PK${pad(i+1)}`,'picket',assemblyId,style.label,rect(p,width),p,p,p.z+bottom,p.z+top,width,top-bottom,sourceRail,
        {dressed:{widthIn:width*12,depthIn:width*12},axis:{from:{...p,z:p.z+bottom},to:{...p,z:p.z+top}},purchaseRole:'kit-component',
          geometryStatus:'representative',stockReference:'Included in selected panel kit'});
      a.parts.push(part);
    }
  };
  for(const [index,bay]of plan.levelBays.entries()){
    const id=`RL${index+1}`,from=p3(bay.clearFrom),to=p3(bay.clearTo);
    const posts=bay.posts.map((p,i)=>addPost(`${id}-P${i+1}`,id,p,tier.heightFt,tier.heightFt+height+.0285,undefined,bay.supports[i]));
    const upper=drink?height+.0285-topThicknessFt/2:height-.13;
    addRail(`${id}-TOP`,id,'rail',{...from,z:from.z+upper},{...to,z:to.z+upper},topWidthFt,topThicknessFt,posts);
    addRail(`${id}-BOT`,id,'rail',{...from,z:from.z+.28},{...to,z:to.z+.28},wooden?3.5/12:.13,wooden?1.5/12:.11,posts);
    if(wooden)addRail(`${id}-CAPSUP`,id,'rail',{...from,z:from.z+height-.33},{...to,z:to.z+height-.33},3.5/12,1.5/12);
    if(infill==='midrail')addRail(`${id}-MID`,id,'rail',{...from,z:from.z+height/2+.02},{...to,z:to.z+height/2+.02},.13,.11);
    addInfill(id,id,from,to,false);
  }
  for(const run of plan.stairs){
    const id=`ST${(tier.deck.stairPlacements[run.placementIndex]?.sourceIndex??run.placementIndex)+1}-R${run.side==='left'?'L':'R'}`;
    const posts=run.posts.map((p,i)=>{
      const pitched=drink?stairDrinkPostVertices(run,i,postWidthFt,height):undefined;
      const vertices=pitched?[...pitched.top,...pitched.bottom].map(p3):undefined;
      const bottom=run.postBaseYs[i],top=p[1]+height+.0285;
      return addPost(`${id}-P${i+1}`,id,p,bottom,top,vertices);
    });
    run.panels.forEach((panel,i)=>{
      const bayId=`${id}-B${i+1}`,bay=constructionStairRailBay(run,panel,postWidthFt),clearFrom=p3(bay.from),clearTo=p3(bay.to);
      const upper=drink?height+.0285-topThicknessFt/2:height-.13;
      const addPitchedRail=(suffix:string,offset:number,width:number,depth:number)=>{
        const part=addRail(`${bayId}-${suffix}`,bayId,'rail',{...clearFrom,z:clearFrom.z+offset},{...clearTo,z:clearTo.z+offset},width,depth,[posts[i],posts[i+1]]);
        if(bay.bend){
          const bend=p3(bay.bend),station=length(clearFrom,bend);
          part.profile=[{stationFt:0,elevationFt:clearFrom.z+offset},{stationFt:station,elevationFt:bend.z+offset},{stationFt:bay.clearSpanFt,elevationFt:clearTo.z+offset}];
          part.cutLengthFt=bay.lengthFt;
          part.source={...sourceRail,notes:[...sourceRail.notes,'Level-to-pitch transition is a representative path; verify approved rail splice/transition kit and individual cuts.']};
        }
      };
      addPitchedRail('TOP',upper,topWidthFt,topThicknessFt);
      addPitchedRail('BOT',.38,wooden?3.5/12:.13,wooden?1.5/12:.10);
      addInfill(bayId,bayId,clearFrom,clearTo,true,t=>p3(bay.at(t)));
    });
  }
  for(const [i,piece]of plan.drinkPieces.entries()){
    const points=piece.corners.map(p3),from=mid(points[0],points[3]),to=mid(points[1],points[2]),thickness=plan.drinkThicknessFt;
    const bottom=Math.min(...points.map(p=>p.z))-thickness,top=Math.max(...points.map(p=>p.z));
    a.parts.push(partFor(tier,`DR${i+1}`,'drink-rail',piece.kind==='level'?'DR-LEVEL':'DR-STAIR',resolveDrinkRailMaterial(tier.values),
      points.map(p=>({x:p.x,y:p.y})),from,to,bottom,top,plan.drinkWidthFt,piece.lengthFt,
      source('railingLayout.ts / deckProductDimensions.ts','Shared physical drink-rail miter/stock pieces'),
      {vertices:[...points,...points.map(p=>({...p,z:p.z-thickness}))],dressed:{widthIn:plan.drinkWidthFt*12,depthIn:thickness*12},stockReference:'Drink rail cut plan'}));
  }
  for(const gate of plan.gates){
    const inset=postWidthFt/2,from=railingEdgePoint(tier.deck,gate.edgeIndex,gate.start,[0,0],inset),to=railingEdgePoint(tier.deck,gate.edgeIndex,gate.end,[0,0],inset);
    if(!from||!to)continue;
    const p={x:from[0],y:from[1]},q={x:to[0],y:to[1]};
    const gatePart=partFor(tier,`GATE-${gate.id}`,'gate',`GATE-${gate.id}`,gate.label||'Selected railing gate',memberFootprint(p,q,2/12),p,q,tier.heightFt+.22,tier.heightFt+gate.heightFt,2/12,length(p,q),
      source('deckGates.ts','Selected gate envelope; hardware internals require product drawing'),{purchaseRole:'assembly',geometryStatus:'representative'});
    a.parts.push(gatePart);
    const ref=guardGateHardwareReference({...gate,widthFt:gate.end-gate.start},tier.values);
    addConnection(a,tier,`GATE-HINGE-${gate.id}`,'railing-gate-hinge-pair',[gatePart],point3(p,(gatePart.zTop+gatePart.zBottom)/2),
      [{name:ref.name,quantity:2,unit:'ea',spec:ref.selected?`${TRUCLOSE_GATE_HINGE.url}; 66 lb per pair; ${ref.reason}`:ref.reason}],
      'deckGates.ts',['Two hinges per gate; no fabrication hole pattern or code approval.']);
  }
  if(a.parts.some(p=>p.tierId===tier.id&&p.purchaseRole==='kit-component'))a.notes.push(`${tier.label}: railing kit subcomponents are individually located; they do not add duplicate purchased panel kits. Exact rail profile/cap/base holes require selected manufacturer detail.`);
}

/** Implementations below share installed geometry with the model and renderers. */
export function buildConstructionAssembly(values:ConstructionValues,options:ConstructionAssemblyOptions={}):ConstructionAssembly{
  const main=buildDeckModel(values),lower=buildLowerTierDeckModel(values);
  const tiers:ConstructionTier[]=[{id:'M',label:'Main deck',deck:main,heightFt:Number(values.deckHeight??0),values}];
  if(lower){const lowerValues={...lowerTierEffectiveValues(values),deckHeight:values.lowerDeckHeight??values.deckHeight};
    tiers.push({id:'L',label:'Lower deck',deck:lower,heightFt:Number(lowerValues.deckHeight??0),values:lowerValues});}
  const assembly:ConstructionAssembly={units:'ft',coordinateSystem:'x/y plan, z elevation',tiers,parts:[],connections:[],issues:[],notes:[]};
  if(lower)assembly.issues.push(...lowerTierSelectionIssues(values));
  for(const tier of tiers){
    assembly.issues.push(...tier.deck.finishSupport.issues.map(i=>`${tier.label}: ${i}`));
    assembly.issues.push(...tier.deck.stairDestinationIssues);
    assembly.notes.push(...tier.deck.stairDestinationWarnings);
    addFraming(assembly,tier);addFinish(assembly,tier);addStairs(assembly,tier);addRailing(assembly,tier,options);
    const skirting=buildConstructionSkirting(tier);
    assembly.parts.push(...skirting.parts);assembly.connections.push(...skirting.connections);
    assembly.issues.push(...skirting.issues);assembly.notes.push(...skirting.notes);
  }
  assembly.notes.push('Dimensions and part axes are in feet at full model precision. Drawings may display feet/inches without rounding the shared coordinates.',
    'Connection markers indicate actual member/assembly anchors. Manufacturer-specific holes, screw edge distances and structural capacities are not inferred.',
    'Order-only hardware without individual coordinates: ledger lateral-load brackets, ledger lag screws/shields, rim-corner LedgerLOK screws, and deck frame assembly screws/nails. Unscheduled connector nails/screws are withheld from purchase until each model and fastener table is reviewed.',
    'Perimeter and stair-side fascia fasteners retain the existing 2-per-linear-foot ordering allowance. Board/support contact markers for field, picture-frame, breaker, tread and riser boards are connection allowances, not individual screw or clip holes.',
    'Railing kit internals, spindle adapters, deck-gate hardware and drink-rail attachments require selected product details. Skirting fasteners and access-gate hardware are member/assembly allowance groups, not individual factory hole patterns.');
  assembly.issues=[...new Set(assembly.issues)];assembly.notes=[...new Set(assembly.notes)];
  return assembly;
}
