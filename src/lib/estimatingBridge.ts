import {studioRoofPanelLayout,studioPanelStock} from './studioOverheadLayout';
import {getCoverVisualProduct} from '../data/visualCatalog';
import {existingDemolitionScope,readExistingSiteItems} from './existingSiteItems';
import {planStudioWoodRoof} from './studioWoodRoof';
import {offsetPrivacyWallRun,planWoodSlatPrivacy} from './renaissancePrivacyWallGeometry';
import { planConstructionRailing } from './constructionRailing';
import { parseDeckGates } from './deckGates';
import { screenDoorPercentForRun,screenDoorPrivacyConflictWalls,screenEntriesForRun,screenRunPieces,screenWallMaterials } from './screenWallScope';
import { hasSunroomWalls,hasScreenWalls,wallScreenFabric,wallOpenView,wallUprights } from './enclosurePerimeter';
import { calculateEstimate } from './estimate';
import { buildDeckModel, buildLowerTierDeckModel } from './deckModel';
import type { ConsultationProject, EstimateResponse, EstimateTier } from './consultationProject';
import type { MaterialItem } from './types';
import { renaissanceReferenceIssues } from './renaissanceGuidance';
import { effectivePcaKickPlateIn } from './pcaScreenDoorGeometry';
import { planStairLandingForValues } from './stairConcreteLanding';
import { planRenaissanceCoverWalls,visibleEnclosureRailModel,privacyGuardTransitions } from './renaissanceCoverWallLayout';
import { eliteSunroomTakeoff,currentEliteSunroomSettings,eliteWallBlockingIssues,
 eliteWallSections } from './eliteSunroomStudio';
import { planSiteConcrete, type SiteConcreteAreaPlan } from './siteConcrete';
import { siteConcreteFinishMaterials } from './siteConcreteFinishMaterials';
import { planLightingAddons,lightingEstimateValues,type LightingAddonPlan } from './lightingAddons';
import { installedFinishPriceScope,type InstalledFinishLine } from './installedFinishPriceScope';
import {renaissanceShingleRoof} from './renaissanceShingleRoof';
import {planGraspableStairHandrails,graspableHandrailCodeReview} from './graspableStairHandrail';
import {lowerTierBoardFamily,lowerTierEffectiveValues,lowerTierRailType,
  lowerTierSelectionIssues,selectedLowerBoard} from './lowerTierSelection';

export interface InstalledDeckTier {
  tier:'main'|'lower'; areaSqFt:number; deckingType:string; board:string|null; surface:string;
  guard:{style:string;infill:string;family:'wood'|'aluminum'|'vinyl'|'cable'|null;levelFt:number;stairFt:number};
  drinkRailFt:number;
}
export interface InstalledPriceScope {
  tiers:InstalledDeckTier[];
  /** Missing or invalid installed scope that must be resolved before a client total is shown. */
  priceHolds:string[];
  /** Construction and supplier notes that remain visible without suppressing a complete price. */
  review:string[];
  stairSteps:{pressureTreated:number;compositePvc:number};
  graspableHandrail:{linearFt:number;color:'black'|'white'|'bronze';side:'left'|'right'|'both'}|null;
  deckFootingCount:number;
  coverFootingCount:number;
  woodRoofAreaSqFt:number;
  concreteStairPadCount:number;
  intermediateLanding:{areaSqFt:number;deckingType:string;board:string|null}|null;
  intermediateLandings:{tier:'main'|'lower';areaSqFt:number;deckingType:string;board:string|null}[];
  screenRoom:{linearFt:number;
    heightSegments:{widthFt:number;heightFromFt:number;heightToFt:number}[];
    fabric:'tuff'|'suntex-80'|'suntex-90';framing:'renaissance'|'standard';
    fabricSegments:{widthFt:number;fabric:'tuff'|'suntex-80'|'suntex-90'}[];
    /** Net modeled panel area divided by the Estimator's 24 in service height. */
    kickPanelEquivalentFt:number}|null;
  sunroomSections:{wall:string;widthFt:number;mainSection:string;kickSection:string;transomType:string;
    transomHeightFt:number;doorType:string}[];
  screenDoors:{wall:string;entryIndex:number;kind:'single'|'french';model:'A-100'|'A-500';
    pet:'none'|'small'|'medium'|'large';kickPlateIn:number;widthFt:number}[];
  renaissanceCover:{family:string;roofWidthFt:number;roofProjectionFt:number;frameWidthFt:number;frameProjectionFt:number;
    leftOverhangFt:number;rightOverhangFt:number;frontOverhangFt:number;rearOverhangFt:number;
    postCountPerRow:number;gable:boolean;attached:boolean;framing:string;fanBeamCount:number;
    roofFinish:'panel'|'shingles'|'metal';shingleSquares:number}|null;
  fanInstallationCount:number;
  concretePumping:boolean;
  finishLines:InstalledFinishLine[];
}

function installedDeckTier(tier:InstalledDeckTier['tier'],areaSqFt:number,values:ConsultationProject['values'],rail:ReturnType<typeof planConstructionRailing>):InstalledDeckTier {
  const effective=tier==='lower'?lowerTierEffectiveValues(values):values;
  const deckingType=tier==='lower'?lowerTierBoardFamily(values):String(values.deckingType??'');
  const board=tier==='lower'?selectedLowerBoard(values):typeof values.deckingMaterial==='string'?values.deckingMaterial:null;
  const railType=tier==='lower'?lowerTierRailType(values):String(values.railingType??'');
  const {style,infill}=rail;
  // Some historical/custom settings resolve to a preview fallback. Only identify an installed family when the saved choices agree.
  const matchingStyle=(!effective.railingVisualId||effective.railingVisualId===style.id)&&
    (!effective.railingInfill||effective.railingInfill===infill);
  let family:InstalledDeckTier['guard']['family']=null;
  if(matchingStyle){
    if(railType==='wood'&&(style.id==='sns-wood-pickets'||style.id==='sns-wood-round'))family='wood';
    if(railType==='aluminum'&&style.family==='metal'){
      if(infill==='aluminum')family='aluminum';
      if(infill==='horizontal-cable'||infill==='vertical-cable')family='cable';
    }
    if(railType==='vinyl-composite'&&style.family==='vinyl')family='vinyl';
  }
  return {tier,areaSqFt,deckingType,board,surface:String(values.deckingSurface||'deck-boards'),
    guard:{style:style.label,infill,family,levelFt:rail.levels.reduce((n,r)=>n+r.lengthFt,0),stairFt:rail.stairs.reduce((n,r)=>n+r.slopedLengthFt,0)},
    drinkRailFt:rail.drinkPieces.reduce((n,r)=>n+r.lengthFt,0)};
}

export interface EstimateHandoffV1 {
  schemaVersion:1;
  messageType:'sns.eztakeoff.estimate-request';
  projectId:string;
  revision:number;
  exportedAt:string;
  customer:{name:string;address:string;phone:string;email:string;ghlContactId?:string};
  project:{kind:string;coverFamily:string;coverColor:string;coverRoofColor:string;coverCeilingFinish:string;coverScreenColor:string;coverRoofStyle:string;coverRoofFinish:string;coverMetalStyle:string;coverMetalColor:string;coverFraming:string;coverMount:string;coverTrussMount:string;coverScreenStyle:string;photoAttachedToThisPayload:false};
  geometry:{footprint:{x:number;y:number}[];areaSqFt:number;deckHeightFt:number;stairCount:number;
    siteConcreteAreas:SiteConcreteAreaPlan[];siteConcreteQuantitiesValid:boolean};
  selections:Record<string,string|number|boolean>;
  addOns:Pick<LightingAddonPlan,'settings'|'fixtures'|'requestedCounts'|'placedCounts'>;
  installedScope?:InstalledPriceScope;
  projectFees:{tearOutSqFt:number;woodTearOutSqFt:number;surveyFee:number;deckEngineeringFee:number;patioCoverEngineeringFee:number;
    requestDeckEngineering:boolean;requestPatioCoverEngineering:boolean;requestWoodRoofEngineering:boolean};
  materials:MaterialItem[];
  blockers:string[];
  assumptions:string[];
}
export function createEstimateHandoff(project:ConsultationProject):EstimateHandoffV1{
  const deck=buildDeckModel(project.values);
  const lowerDeck=buildLowerTierDeckModel(project.values);
  const stairCount=deck.stairCount+(lowerDeck?.stairCount??0);
  const siteConcrete=planSiteConcrete(project.values);
  const takeoffValues=lightingEstimateValues(project.values);
  const {housePhotoFacade:_privateFacade,housePhotoModel:_privatePhotoGeometry,...exportValues}=takeoffValues;
  // Scope records contain only user-entered measured information, not source pixels or mask coordinates.
  const existingItems=readExistingSiteItems(project.values.existingSiteItems);
  const demolition=existingDemolitionScope(existingItems);
  const feeNumber=(key:string)=>Math.max(0,Number(project.values[key]??0)||0);
  const measuredRemoval=(kind:string)=>demolition.filter(item=>item.kind===kind&&item.unit==='sq ft'&&item.quantity!==null)
    .reduce((sum,item)=>sum+(item.quantity??0),0);
  // Survey is owned by the Estimator location rule; do not add a second line.
  const requested=(key:string)=>project.values[key]===true||project.values[key]==='true';
  const woodRoof=project.coverFamily==='none'&&requested('woodRoofEnabled');
  // The catalog, not Studio, owns engineering amounts. Preserve intent from
  // older drafts with entered fee values while converting them to service flags.
  const legacyDeck=feeNumber('deckEngineeringFee')>0;
  const legacyCover=feeNumber('patioCoverEngineeringFee')>0;
  const projectFees={tearOutSqFt:feeNumber('tearOutSqFt')||measuredRemoval('Concrete'),
    woodTearOutSqFt:measuredRemoval('Existing deck'),surveyFee:0,
    deckEngineeringFee:0,patioCoverEngineeringFee:0,
    requestDeckEngineering:requested('requestDeckEngineering')||legacyDeck,
    requestPatioCoverEngineering:requested('requestPatioCoverEngineering')||(!woodRoof&&legacyCover),
    requestWoodRoofEngineering:requested('requestWoodRoofEngineering')||(woodRoof&&legacyCover)};

  const deckY=Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)));
  const visibleRailModel=visibleEnclosureRailModel(deck,project,deckY);
  const lowerRailModel=lowerDeck&&visibleEnclosureRailModel(lowerDeck,project,Number(project.values.lowerDeckHeight??deckY),true);
  const railPlan=planConstructionRailing(deck,project.values,deckY,{project});
  const activeGateIds=new Set(railPlan.gates.map(g=>g.id));
  const activeGates=parseDeckGates(project.values.deckGateEntries).filter(g=>g.edgeIndex===undefined||activeGateIds.has(g.id));
  const orderValues={...takeoffValues,deckGateEntries:JSON.stringify(activeGates),railCoverage:JSON.stringify(visibleRailModel.railCoverage),manualRailingEdges:JSON.stringify(visibleRailModel.manualRailingEdges),
    ...(lowerRailModel?{lowerRailCoverage:JSON.stringify(lowerRailModel.railCoverage)}:{})};
  const estimate=calculateEstimate('decks',orderValues,visibleRailModel.coverGuardColumns,railPlan);
  // World plan coordinates (center [0,0]) match the exported footprint.
  const lighting=planLightingAddons(project);
  // Cover removal keeps the room configuration saved for restoration, but
  // the renderer has no walls, openings or floor closure without a cover.
  // Export only that active scope; never mutate the retained Studio choices.
  const hasCover=project.coverFamily!=='none';
  const screenStyle=hasCover?project.coverScreenStyle??'none':'none';
  const privacyWallGaps=hasCover?project.coverPrivacyWallGaps??{}:{};
  const screenColor=project.coverScreenColor&&project.coverScreenColor!=='match'?project.coverScreenColor:project.coverColor;
  const center:[number,number]=[(deck.minX+deck.maxX)/2,(deck.minY+deck.maxY)/2];
  const cover=hasCover?planRenaissanceCoverWalls(deck,project,center,deckY):null;
  const wood=planStudioWoodRoof(project);
  const shingleRoof=renaissanceShingleRoof(project,cover?.plan??null);
  const {finishLines,finishReview}=installedFinishPriceScope(project,{deck,lowerDeck,cover,mainRailPlan:railPlan});
  const eliteWalls=cover?.eliteRuns??[];
  const screenRuns=cover?.screenRuns??wood?.model?.coordination.screenRuns??[];
  const screenProject=cover?project:wood?.model?.coordination.project??project;
  const rejectedScreenDoors:string[]=[];
  const activeScreenDoors=screenRuns.flatMap(run=>{
    const desired=screenEntriesForRun(screenProject,run,screenRuns);
    if(!desired.length)return [];
    const placed=screenRunPieces(run,run.bottomY,wallOpenView(screenProject,run.id),
      wallUprights(screenProject,run.id),desired);
    if(placed.doorBlocked)rejectedScreenDoors.push(run.id+
      ': one or more selected PCA entries cannot fit the measured clear wall and height; correct their stations before pricing.');
    return placed.entries.flatMap(entry=>{
      const selection=desired[entry.index];
      return selection?[{run,selection,entryIndex:entry.index,widthFt:entry.widthFt}]:[];
    });
  });
  const firstScreenDoor=activeScreenDoors[0];
  const hasActiveScreenDoor=activeScreenDoors.length>0;
  const firstDoorPercent=firstScreenDoor
    ?screenDoorPercentForRun(screenProject,firstScreenDoor.run,screenRuns)
    :null;
  const screenDoors:InstalledPriceScope['screenDoors']=activeScreenDoors.map(({run,selection,entryIndex,widthFt})=>({
    wall:run.id,entryIndex,kind:selection.kind,model:selection.model,pet:selection.pet,
    kickPlateIn:effectivePcaKickPlateIn(selection.pet,selection.kickPlateIn),widthFt,
  }));
  const elite=eliteWalls.length?eliteSunroomTakeoff(project,eliteWalls):null;
  const invalidEliteWalls:string[]=[];
  const sunroomSections=eliteWalls.flatMap(wall=>{
    const sections=eliteWallSections(project,wall);
    const issues=eliteWallBlockingIssues(wall,sections);
    if(issues.length){invalidEliteWalls.push(...issues.map(issue=>
      'Elite sunroom '+wall.id+' wall has an invalid measured section: '+issue));return [];}
    return sections.map(section=>({wall:wall.id,widthFt:section.width,mainSection:section.mainSection,
      kickSection:section.kickSection,transomType:section.transomType,
      transomHeightFt:Math.max(section.leftTransomHeight,section.rightTransomHeight),doorType:section.doorType}));
  });
  const screens=screenWallMaterials(project,cover?.screenRuns??[],cover?.corners??[],deckY);
  const insulated=hasCover&&['solid-studio','solid-truss-ends','full-trusses'].includes(getCoverVisualProduct(project.coverFamily).family);
  const roofModules=insulated&&cover?studioRoofPanelLayout(project,cover.plan.gable?cover.plan.roofProjectionFt:cover.plan.roofWidthFt,0,cover):null;
  const roofRows:MaterialItem[]=[];
  if(shingleRoof&&!shingleRoof.issue)roofRows.push({name:'Renaissance insulated-roof shingle overlay',
    category:'Renaissance roof covering',quantity:Number(shingleRoof.areaSqFt.toFixed(3)),unit:'sq ft',
    color:project.coverShingleColor??'#4c4b49',
    stockRecommendation:'Match approved shingle and roof accessory schedule; net area has no waste allowance.',
    notes:'Net sloped roof area; supplier shingle, underlayment, flashing, ridge, fasteners and waste require approved assembly.'});
  if(cover?.groundPosts.length)roofRows.push({name:'Independent cover post footings',category:'Patio cover foundations',quantity:cover.groundPosts.length,unit:'ea',stockRecommendation:'Ground-bearing support locations; size from project foundation detail'});
  const panelStock=roofModules&&cover?studioPanelStock(project,cover.plan,roofModules,lighting.fixtures):[];
  if(roofModules){
    for(const panel of panelStock){
      const i=panel.pieceIndex,piece=roofModules.pieces[i],slot=panel.fan?roofModules.selectedFanOptions.find(s=>s.pieceIndex===i):undefined;
      const plane=panel.plane==='single'?'':panel.plane==='unassigned'?' · confirm roof plane':' · '+panel.plane+' roof plane';
      roofRows.push({name:piece.kind==='cut'?'Closure insulated roof panel':panel.fan?'Fan-beam insulated roof panel':'Regular insulated roof panel',
        category:'Renaissance roof panel setout',quantity:1,unit:'panel',color:project.coverRoofColor,
        stockRecommendation:piece.panelWidth+' ft stock × '+panel.lengthFt.toFixed(3)+' ft sloped length; confirm factory cut',
        notes:'P'+String(i+1).padStart(2,'0')+plane+' · '+piece.widthIn+' in installed width'+(slot?' · '+slot.placement+' · fan center '+slot.centerIn+' in from '+(cover?.plan.gable?'rear':'left')+' roof edge':'')});
    }
  }
  const fixtureMaterials=roofRows.length?lighting.materials.filter(row=>row.category!=='Roof system - fan-beam allowance'):lighting.materials;
  const eliteSettings=currentEliteSunroomSettings(project);
  const eliteWindowSelections=Object.fromEntries(eliteWalls.map(wall=>[
    'elite'+wall.id.charAt(0).toUpperCase()+wall.id.slice(1)+'SectionsJson',
    JSON.stringify(eliteWallSections(project,wall)),
  ])) as Record<string,string>;

  const padFlights=[...deck.stairPlacements,...(lowerDeck?.stairPlacements??[])]
    .filter(placement=>placement.destination?.kind==='bare-ground-pad'&&placement.start&&placement.end);
  const stairLandings=padFlights.map(placement=>
      planStairLandingForValues(Math.hypot(placement.end!.x-placement.start!.x,
        placement.end!.y-placement.start!.y),project.values));
  const validLandings=stairLandings.filter((p):p is NonNullable<typeof p>=>p!==null);
  const standardStairPadCount=validLandings.filter(p=>p.widthFt===4&&p.depthFt===4&&p.thicknessIn===4).length;
  const landingBags=validLandings.reduce((sum,p)=>sum+p.bags80lb,0);
  const mainDeckingType=String(project.values.deckingType??'');
  const lowerDeckingType=String(project.values.lowerUseCustomSettings==='true'||project.values.lowerUseCustomSettings===true
    ?project.values.lowerDeckingType??mainDeckingType:mainDeckingType);
  const stairSteps={pressureTreated:0,compositePvc:0};
  for(const [model,type] of [[deck,mainDeckingType],[lowerDeck,lowerDeckingType]] as const){
    if(!model||!model.stairCount)continue;
    const billable=model.stairPlacements.reduce((sum,placement)=>
      sum+(placement.destination?.kind==='unresolved'?0:placement.destination?.treads??0),0);
    if(type==='pressure-treated')stairSteps.pressureTreated+=billable;
    else stairSteps.compositePvc+=billable;
  }
  const mainBoard=typeof project.values.deckingMaterial==='string'?project.values.deckingMaterial:null;
  const lowerBoard=selectedLowerBoard(project.values);
  const intermediateLandings:InstalledPriceScope['intermediateLandings']=[];
  const mainLandingSqFt=feeNumber('intermediateLandingSqFt');
  const lowerLandingSqFt=feeNumber('lowerIntermediateLandingSqFt');
  if(deck.stairCount>0&&mainLandingSqFt>0)intermediateLandings.push({tier:'main',areaSqFt:mainLandingSqFt,
    deckingType:mainDeckingType,board:mainBoard});
  if(lowerDeck?.stairCount&&lowerLandingSqFt>0)intermediateLandings.push({tier:'lower',areaSqFt:lowerLandingSqFt,
    deckingType:lowerDeckingType,board:lowerBoard});
  const mainLanding=intermediateLandings.find(item=>item.tier==='main');
  const intermediateLanding=mainLanding?{areaSqFt:mainLanding.areaSqFt,
    deckingType:mainLanding.deckingType,board:mainLanding.board}:null;
  const screenLinearFt=screenRuns.reduce((sum,run)=>sum+run.widthFt,0);
  const screenKickAreaSqFt=(cover?screens.materials:wood?.model?.coordination.materials??[])
    .filter(row=>row.name==='Aluminum kick panel (net modeled area)'&&row.unit==='sq ft')
    .reduce((sum,row)=>sum+row.quantity,0);
  // Estimator applies the current catalog height threshold to these measured segments.
  const screenHeightSegments=screenRuns.map(run=>({widthFt:run.widthFt,
    heightFromFt:run.topFrom-run.bottomY,heightToFt:run.topTo-run.bottomY}));
  const fabricSegments=screenRuns.map(run=>({widthFt:run.widthFt,fabric:wallScreenFabric(screenProject,run.id)}));
  const screenRoom=screenLinearFt>0?{linearFt:screenLinearFt,
    kickPanelEquivalentFt:Number((screenKickAreaSqFt/2).toFixed(3)),
    heightSegments:screenHeightSegments,fabricSegments,
    fabric:wallScreenFabric(screenProject,screenRuns[0].id),
    framing:cover?'renaissance' as const:'standard' as const}:null;
  const renaissanceCover=cover?{family:project.coverFamily,roofWidthFt:cover.plan.roofWidthFt,
    roofProjectionFt:cover.plan.roofProjectionFt,frameWidthFt:cover.plan.frameWidthFt,
    frameProjectionFt:cover.plan.frameProjectionFt,
    leftOverhangFt:cover.plan.leftOverhangFt??cover.plan.sideOverhangFt,
    rightOverhangFt:cover.plan.rightOverhangFt??cover.plan.sideOverhangFt,
    frontOverhangFt:cover.plan.frontOverhangFt,rearOverhangFt:cover.plan.rearOverhangFt,
    postCountPerRow:cover.plan.postCountPerRow,gable:cover.plan.gable,
    attached:cover.plan.attached,framing:project.coverFraming??'standard',
    fanBeamCount:roofModules?.selectedFanOptions.length??0,
    roofFinish:project.coverRoofFinish==='shingles'?'shingles' as const:
      project.coverRoofFinish==='metal'?'metal' as const:'panel' as const,
    shingleSquares:shingleRoof&&!shingleRoof.issue?Number(shingleRoof.squares.toFixed(6)):0}:null;
  const woodFanCount=wood?.model?Math.max(0,Number(project.values.woodFans??0)||0):0;
  const fanInstallationCount=lighting.placedCounts.fan===lighting.requestedCounts.fan
    ?lighting.placedCounts.fan+woodFanCount:woodFanCount;
  const blockers=[...deck.stairDestinationIssues,...(lowerDeck?.stairDestinationIssues??[]),
    ...(wood?.issues??[]),...(estimate.validationIssues??[]),...siteConcrete.validationIssues,...siteConcrete.finishWarnings,...lighting.issues,...(cover?.issues??[]),...screens.issues];
  if(shingleRoof?.issue)blockers.push(shingleRoof.issue);
  if(hasCover&&project.coverRoofFinish==='metal')
    blockers.push('The selected Renaissance metal roofing overlay has no verified installed Estimator service or approved roof assembly. Confirm style, supplier quote, slope, attachment, flashing, trim and price before quoting.');
  if(panelStock.some(panel=>panel.plane==='unassigned'))blockers.push('Choose a roof plane for the unassigned gable fan beams before installation.');
  if(demolition.some(item=>item.quantity===null))blockers.push('Confirm measured demolition scope and disposal before pricing existing-item removal.');
  if(padFlights.length>0){
    blockers.push('Automatic concrete landing quantities are planning values only: field-verify stair clear width, accessible egress, footing/base, frost, drainage, concrete specifications, site grade and local code before ordering.');
    if(validLandings.length!==stairLandings.length)
      blockers.push('One or more selected stair landing dimensions are invalid. Correct the dimensions before using concrete quantities.');
  }
  if(hasCover&&project.kind!=='deck')blockers.push('Complete structural patio cover takeoff not included. Verify the roof module setout and obtain the project framing and connection schedule before ordering.');
  if(hasCover)blockers.push('Renaissance framing and the supplied span charts are for estimating only. Obtain an engineering-approved, project-specific configuration before structural material ordering.');
  blockers.push(...renaissanceReferenceIssues({
    family:project.coverFamily,
    sideOverhangFt:Number(project.coverSideOverhangFt??1),
    frontOverhangFt:Number(project.coverFrontOverhangFt??1),
    postHeightFt:cover?.plan.postHeightFt??Number(project.coverHeightFt??9),
  }));
  if(cover){const transition=privacyGuardTransitions(deck,project,deckY,cover);blockers.push(...transition.issues);if(transition.result.length)blockers.push('Proposed privacy wall guard transitions are included in design quantities. Verify structural guard capacity, end gaps, post anchorage and transitions before purchasing.');}
  const woodPrivacyMaterials:MaterialItem[]=[];
  for(const wall of cover?.wallRuns??[]){if(project.coverPrivacyMaterial?.[wall.id]!=='wood-1x6'||!(project.coverPrivacyWallGaps?.[wall.id]))continue;const mounted=offsetPrivacyWallRun(wall,[0,0],project.coverPrivacyMount?.[wall.id]??'center',deck);const p=planWoodSlatPrivacy(mounted,deckY,project.coverPrivacyWallGaps?.[wall.id]??0,project.coverPrivacyWallExtents?.[wall.id],project.coverPrivacyWoodPostSize?.[wall.id],project.coverPrivacyWoodBayFt?.[wall.id]);if(!p){blockers.push('Wood privacy wall '+wall.id+': invalid or incomplete measured layout.');continue;}for(const s of p.posts)woodPrivacyMaterials.push({name:p.postSize+' wood privacy support',category:'Privacy / measured cuts',quantity:1,unit:'ea',stockRecommendation:(s.heightFt*12).toFixed(3)+' in cut',notes:wall.id+' / '+s.id+'; anchor and framing approval required.'});const grouped=new Map<string,number>();for(const s of p.slats){const k=(s.lengthFt*12).toFixed(3);grouped.set(k,(grouped.get(k)??0)+1);}for(const [length,quantity] of grouped)woodPrivacyMaterials.push({name:'1 x 6 wood privacy slat (3/4 x 5-1/2 in actual)',category:'Privacy / measured cuts',quantity,unit:'ea',stockRecommendation:length+' in cut',notes:wall.id+'; species, finish, stock and fastener schedule required.'});blockers.push('Wood privacy slats require project-specific span, wind, full-height support, anchor and guard review; no connection fasteners assumed.');}
  const privacyWalls=Object.entries(privacyWallGaps)
    .filter(([,gap])=>[2,4,6].includes(Number(gap)));
  if(privacyWalls.length){
    if(privacyWalls.some(([side])=>(project.coverPrivacyMaterial?.[side as keyof NonNullable<ConsultationProject['coverPrivacyMaterial']>]??'aluminum')==='aluminum'))
      blockers.push('Renaissance 2026 shade-tube privacy walls are dimensional design concepts only. Obtain manufacturer-approved stock lengths, receiver/channel fastening, tube span/wind checks and a separate privacy wall BOM before ordering.');
    if(privacyWalls.some(([side])=>project.coverPrivacyMaterial?.[side as keyof NonNullable<ConsultationProject['coverPrivacyMaterial']>]==='tc-1x5'))
      blockers.push('T&C aluminum 1x5 privacy slats use measured installed area and a visual layout only. Confirm supplier extrusion, finish, spacing, spans, supports and anchors before ordering.');
    const privacyDoorConflicts=screenDoorPrivacyConflictWalls(project,cover?.rawRuns??[]);
    if(privacyDoorConflicts.length)
      blockers.push('Saved PCA screen entry on '+privacyDoorConflicts.join(', ')+' is suppressed by the selected privacy wall. Do not cut privacy tubes or quote an access opening without an engineered manufacturer design.');
    blockers.push('Privacy shade-tube wall is not an independently certified code-required deck guardrail; review open deck edges and guard details.');
  }
  if(hasSunroomWalls(project)){
    blockers.push('Elite Add-A-Room wall panels reuse Admin Sunrooms 24-foot extrusion cut takeoff, but factory sash daylight dimensions, final glass spec, corner-to-Renaissance-post attachments, wind load and the Elite Prime Full View jamb/door require supplier and licensed design review.');
    if(!['Moderno','Contempo','Classico'].includes(project.coverFamily))
      blockers.push('Elite Add-A-Room is selected without an approved insulated solid Renaissance roof. Select an appropriate solid cover or obtain engineering approval.');
    if(!eliteWalls.length)
      blockers.push('No usable Renaissance wall bays were found for the selected Elite Add-A-Room enclosure.');
    if(cover?.corners.some(c=>c.kind==='sunroom'&&!c.sku))blockers.push('Unposted Elite corners use a provisional framing envelope; confirm Elite corner profile and attachment before supplier ordering.');
    blockers.push(...(elite?.dimensionWarnings??[]));
    blockers.push('The Elite Add-A-Room glass and panels are not independently certified as a code-required deck guard. Review enclosure/egress guard and entry-stair landing design.');
    if(eliteSettings.roomSystem==='2-nonthermal')
      blockers.push('2-inch non-thermal Add-A-Room paired with clear insulated glazing does not create a thermally broken system; confirm clip/glass compatibility and use classification.');
    if(elite?.sections.some(section=>section.doorType==='slider'))
      blockers.push('Legacy sliding-glass door selected; it is NOT the specified Elite Prime Full View single outswing door. Verify the actual door unit and adapter.');
  }
  if(screenStyle==='lumino-sunroom'){
    blockers.push('Lumino glazing, insulated knee-wall profiles, window glass specifications, framing, flashing, thermal ratings and exact supplier takeoff are NOT verified by the design visual. Obtain a vendor-approved sunroom BOM and project engineering.');
    if(!['Moderno','Contempo','Classico'].includes(project.coverFamily))
      blockers.push('Lumino window-wall concept is not offered with this non-insulated roof family; select an approved solid roof assembly.');
    blockers.push('PCA screen doors are not certified Lumino sunroom entry doors. Specify and approve a separate sunroom door, safe egress and deck guard details.');
  }
  if(hasScreenWalls(project)){
    blockers.push('Dolce screen quantities use modeled sloped wall cuts, net areas and owner corner framing. Confirm receiver/channel details, net deductions, stock, clips and approved guard/door details before ordering.');
    if(hasActiveScreenDoor){
      blockers.push('PCA 3068 entry door, hinges, pet door and site-specific rough opening are visualization choices only; supplier ordering and egress/landing requirements must be verified.');
      if(['inside','outside'].includes(project.coverScreenRailTreatment??'integrated-kick'))
        blockers.push('Independent PCA screen entry does not create a deck guardrail opening. Align the door with an approved stair opening or a separately configured railing gate; verify safe egress, landing and guard details.');
    }
  }
  if(typeof project.values.railingVisualId==='string' && !String(project.values.railingVisualId).startsWith('tt-ire-'))
    blockers.push('Selected railing style needs manufacturer-specific panel/kit takeoff verification; the standard railing BOM is not a verified match.');
  const tiers=[installedDeckTier('main',deck.area,project.values,railPlan)];
  const mainHandrail=planGraspableStairHandrails(deck,project.values,deckY);
  let lowerHandrail:ReturnType<typeof planGraspableStairHandrails>|null=null;
  if(lowerDeck){
    const lowerValues=lowerTierEffectiveValues(project.values);
    const lowerPlan=planConstructionRailing(lowerDeck,lowerValues,Number(project.values.lowerDeckHeight??deckY),{project,lowerTier:true});
    tiers.push(installedDeckTier('lower',lowerDeck.area,project.values,lowerPlan));
    lowerHandrail=planGraspableStairHandrails(lowerDeck,lowerValues,Number(project.values.lowerDeckHeight??deckY));
  }
  const graspableLength=mainHandrail.linearFt+(lowerHandrail?.linearFt??0);
  const graspableHandrail=graspableLength>0?{linearFt:Number(graspableLength.toFixed(6)),
    color:mainHandrail.color,side:mainHandrail.side}:null;
  const enabled=(key:string)=>String(project.values[key])==='true';
  const review:string[]=[];
  const priceHolds:string[]=[...finishReview,...deck.stairDestinationIssues,
    ...(lowerDeck?.stairDestinationIssues??[]),...siteConcrete.validationIssues,
    ...lighting.issues,...rejectedScreenDoors,...invalidEliteWalls,
    ...mainHandrail.issues,...(lowerHandrail?.issues??[]),
    ...graspableHandrailCodeReview(project.client.address,deck,mainHandrail)
      .filter(issue=>issue.startsWith('Clarksville,')),
    ...(lowerDeck&&lowerHandrail?graspableHandrailCodeReview(project.client.address,lowerDeck,lowerHandrail)
      .filter(issue=>issue.startsWith('Clarksville,')):[])];
  if(lowerDeck){
    const lowerIssues=lowerTierSelectionIssues(project.values);
    blockers.push(...lowerIssues);
    priceHolds.push(...lowerIssues);
  }
  if(enabled('woodRoofEnabled')&&!wood?.model)
    priceHolds.push('Wood roof is selected but has no measurable modeled structure. Correct its support, attachment and footprint before pricing.');
  if(hasCover&&enabled('woodRoofEnabled'))
    priceHolds.push('Wood roof and Renaissance patio cover are both enabled in this saved design. Select one roof assembly before pricing.');
  if(screenStyle==='elite-add-a-room'&&!eliteWalls.length)
    priceHolds.push('Elite sunroom is selected but has no measurable active wall bays; correct the cover and room dimensions before pricing.');
  if(hasCover&&project.coverRoofFinish==='metal')
    priceHolds.push('Renaissance metal roofing overlay has no verified installed Estimator service or approved assembly.');
  if(shingleRoof?.issue)priceHolds.push(shingleRoof.issue);
  if(cover?.issues.length)priceHolds.push(...cover.issues.filter(issue=>
    /Room wall falls outside|Saved span limits do not match|Required cover support stations cannot|Projection exceeds the entered|Stair entry intersects a cover column|stair has no enabled screen entry|stair centered door does not clear|provide an entry for each measured stair/i.test(issue)));
  if(demolition.some(item=>item.quantity===null))
    priceHolds.push('Existing-item demolition needs a measured quantity before pricing.');
  for(const item of demolition.filter(item=>item.kind!=='Concrete'&&item.kind!=='Existing deck'))
    priceHolds.push(item.kind+' demolition has no mapped installed tear-out service; reconcile it in Estimator before pricing.');
  if(validLandings.length!==stairLandings.length)
    priceHolds.push('One or more selected stair landing dimensions are invalid; correct the pad before pricing.');
  if(privacyWalls.length){
    const conflicts=screenDoorPrivacyConflictWalls(project,cover?.rawRuns??[]);
    if(conflicts.length)priceHolds.push('Selected PCA screen entry is suppressed by a privacy wall on '+conflicts.join(', ')+'.');
  }
  review.push(...mainHandrail.issues,...(lowerHandrail?.issues??[]),
    ...graspableHandrailCodeReview(project.client.address,deck,mainHandrail),
    ...(lowerDeck&&lowerHandrail?graspableHandrailCodeReview(project.client.address,lowerDeck,lowerHandrail):[]));
  if(feeNumber('tearOutSqFt')>0&&measuredRemoval('Concrete')>0&&
    Math.abs(feeNumber('tearOutSqFt')-measuredRemoval('Concrete'))>.01)
    priceHolds.push('Concrete removal has two different measured totals; reconcile the design-stage and existing-item areas before pricing.');
  if(enabled('multiTierEnabled')&&!lowerDeck)priceHolds.push('Lower deck is enabled without a measurable saved footprint.');
  if(Number(project.values.pictureFrameCount)>0||Number(project.values.breakerBoardCount)>0||(lowerDeck&&enabled('lowerUseCustomSettings')&&Number(project.values.lowerPictureFrameCount)>0))
    review.push('Picture-frame or breaker boards — confirm pattern and finishing allowances.');
  if((mainDeckingType==='pressure-treated'&&
      (Number(project.values.pictureFrameCount)>0||Number(project.values.breakerBoardCount)>0))||
    (lowerDeck&&lowerDeckingType==='pressure-treated'&&
      (Number(project.values.lowerPictureFrameCount)>0||Number(project.values.lowerBreakerBoardCount)>0)))
    priceHolds.push('Pressure-treated picture-frame or breaker boards have no verified separate installed trim service.');
  if(enabled('drinkRail')&&!tiers.some(t=>t.drinkRailFt>0))priceHolds.push('Drink rail selected without a measured installed cap — verify its extent and material before pricing.');
  if(stairCount&&!stairSteps.pressureTreated&&!stairSteps.compositePvc)priceHolds.push(`${stairCount} stair flight(s) have no measured billable steps.`);
  if(validLandings.length>standardStairPadCount)priceHolds.push(`${validLandings.length-standardStairPadCount} enlarged stair landing pad(s) exceed the catalog's standard 4 × 4 × 4 in footer service.`);
  for(const landing of intermediateLandings)review.push(`${landing.tier} deck intermediate stair landing — ${landing.areaSqFt.toFixed(2)} sq ft measured input; confirm the installed deck surface and physical layout.`);
  if(activeGates.length&&!finishLines.some(line=>line.code==='railing-gate'))priceHolds.push(`${activeGates.length} deck guard gate(s) have no measured gate price line.`);
  if((enabled('skirtingEnabled')||(lowerDeck&&enabled('lowerSkirtingEnabled')))&&
    !finishLines.some(line=>line.code==='pt-skirting'||line.code==='composite-pvc-skirting'||line.code==='lattice-skirting'))
    priceHolds.push('Deck skirting or access openings have no measured finish price line.');
  if(screenRuns.length&&!screenRoom)priceHolds.push(`Screen enclosure has ${screenRuns.length} active wall run(s) but no measured linear-foot scope.`);
  if(activeScreenDoors.length)review.push(`Screen entry doors — ${activeScreenDoors.length} wall opening(s); verify door models and hardware.`);
  if((privacyWalls.length||woodPrivacyMaterials.length)&&
    !finishLines.some(line=>line.code==='renaissance-tube-privacy'||line.code==='pt-privacy'||line.code==='tc-aluminum-slat-privacy'))
    priceHolds.push('Privacy wall assemblies have no measured installed finish price line.');
  if(eliteWalls.length)review.push(`Elite sunroom — ${eliteWalls.length} selected wall run(s), windows and panels.`);
  if(wood?.model||enabled('woodRoofEnabled'))review.push('Wood roof, framing and enclosure — review the separate takeoff and installed scope.');
  for(const area of siteConcrete.areas)review.push(`Site concrete — ${area.name}, ${area.areaSqFt.toFixed(2)} sq ft; verify slab specification and site pricing.`);
  for(const item of demolition)review.push(`Demolition — ${item.kind}, ${item.quantity===null?'quantity to verify':item.quantity+' '+item.unit}.`);
  if(lighting.requestedCounts.fan>lighting.placedCounts.fan)
    priceHolds.push('Patio fan installation — confirm placed fan count and support before pricing.');
  return {
    schemaVersion:1,messageType:'sns.eztakeoff.estimate-request',
    projectId:project.id,revision:project.revision,exportedAt:new Date().toISOString(),
    customer:{...project.client,...(project.ghlContactId?{ghlContactId:project.ghlContactId}:{})},
    project:{kind:project.kind,coverFamily:project.coverFamily,coverColor:project.coverColor,
      coverRoofColor:project.coverRoofColor??'White',coverCeilingFinish:project.coverCeilingFinish??'White',
      coverScreenColor:screenColor,
      coverRoofStyle:project.coverRoofStyle??'studio',
      coverRoofFinish:project.coverRoofFinish??'panel',
      coverMetalStyle:project.coverMetalStyle??'standing-seam',
      coverMetalColor:project.coverMetalColor??'#57595b',
      coverFraming:project.coverFraming??'standard',coverMount:project.coverMount??'wall-attached',
      coverTrussMount:project.coverTrussMount??'flush',
      coverScreenStyle:screenStyle,photoAttachedToThisPayload:false},
    installedScope:{tiers,priceHolds:[...new Set(priceHolds)],review,stairSteps,graspableHandrail,deckFootingCount:deck.postLocations.length+(lowerDeck?.postLocations.length??0),
      coverFootingCount:cover?.groundPosts.length??0,
      woodRoofAreaSqFt:wood?.model?Number((wood.model.config.width*wood.model.config.depth).toFixed(3)):0,
      concreteStairPadCount:standardStairPadCount,
      intermediateLanding,intermediateLandings,screenRoom,sunroomSections,screenDoors,renaissanceCover,fanInstallationCount,finishLines,
      concretePumping:project.values.concretePumping===true||project.values.concretePumping==='true'},projectFees,
    geometry:{footprint:deck.points,areaSqFt:deck.area,deckHeightFt:Number(project.values.deckHeight??0),stairCount,
      siteConcreteAreas:siteConcrete.areas,siteConcreteQuantitiesValid:siteConcrete.canQuantify},
    selections:{...exportValues,existingSiteItems:JSON.stringify(existingItems),demolitionScope:JSON.stringify(demolition),coverRoofStyle:project.coverRoofStyle??'studio',
      coverRoofFinish:project.coverRoofFinish??'panel',
      coverMetalStyle:project.coverMetalStyle??'standing-seam',
      coverMetalColor:project.coverMetalColor??'#57595b',
      coverShadePercent:project.coverShadePercent??65,coverLouverAngle:project.coverLouverAngle??12,
      coverFamily:project.coverFamily,coverColor:project.coverColor,
      coverRoofColor:project.coverRoofColor??'White',coverCeilingFinish:project.coverCeilingFinish??'White',
      coverScreenColor:screenColor,
      coverFraming:project.coverFraming??'standard',coverMount:project.coverMount??'wall-attached',
      coverTrussMount:project.coverTrussMount??'flush',
      coverScreenStyle:screenStyle,coverScreenFabric:project.coverScreenFabric??'tuff',
      coverWallSectionsJson:JSON.stringify(project.coverWallSections??{}),
      ...(elite?{
        eliteSunroomSystem:eliteSettings.roomSystem,
        eliteSunroomFramingColor:eliteSettings.framingColor,
        eliteSunroomPanelColor:eliteSettings.panelColor,
        eliteSunroomWindowColor:eliteSettings.windowColor,
        eliteSunroomGlass:eliteSettings.glassType,
        eliteSunroomBuildMode:'existing-structure',
        eliteUsesRenaissanceCoverPosts:true,
        ...eliteWindowSelections,
      }:{}),
      coverPrivacyMaterialJson:JSON.stringify(project.coverPrivacyMaterial??{}),
      coverPrivacyMountJson:JSON.stringify(project.coverPrivacyMount??{}),
      coverPrivacyGuardProposalJson:JSON.stringify(project.coverPrivacyGuardProposal??{}),
      coverPrivacyWoodPostSizeJson:JSON.stringify(project.coverPrivacyWoodPostSize??{}),
      coverPrivacyWoodBayFtJson:JSON.stringify(project.coverPrivacyWoodBayFt??{}),
      coverPrivacyWallExtentsJson:JSON.stringify(project.coverPrivacyWallExtents??{}),
      coverDownspoutPostsJson:JSON.stringify(project.coverDownspoutPosts??null),
      coverPrivacyFrontGapIn:privacyWallGaps.front??0,
      coverPrivacyLeftGapIn:privacyWallGaps.left??0,
      coverPrivacyRightGapIn:privacyWallGaps.right??0,
      coverPrivacyRearGapIn:privacyWallGaps.rear??0,
      coverAccentEnd:project.coverAccentEnd??(['Contempo','Classico'].includes(project.coverFamily)?'curved':'straight'),
      coverScreenUprightsFront:project.coverScreenUprights?.front??2,
      coverScreenUprightsLeft:project.coverScreenUprights?.left??1,
      coverScreenUprightsRight:project.coverScreenUprights?.right??1,
      coverScreenUprightsRear:project.coverScreenUprights?.rear??2,
      coverScreenRailTreatment:project.coverScreenRailTreatment??'integrated-kick',
      coverPanelSetoutJson:JSON.stringify(roofModules?.supported?{modules:roofModules.pieces,fanBeams:roofModules.selectedFanOptions,stock:panelStock}:null),
      coverWallDoorsJson:JSON.stringify(project.coverWallDoors??null),
      coverDoorEnabled:hasCover&&hasActiveScreenDoor,
      coverDoorSide:firstScreenDoor?.run.id??project.coverDoorSide??'front',
      coverDoorPositionPercent:firstDoorPercent??firstScreenDoor?.selection.positionPercent??project.coverDoorPositionPercent??50,
      coverDoorModel:firstScreenDoor?.selection.model??project.coverDoorModel??'A-100',
      coverDoorFinish:firstScreenDoor?.selection.finish??project.coverDoorFinish??'match',
      coverDoorHinge:firstScreenDoor?.selection.hinge??project.coverDoorHinge??'left',
      coverDoorSwing:firstScreenDoor?.selection.swing??project.coverDoorSwing??'out',
      coverDoorPet:firstScreenDoor?.selection.pet??project.coverDoorPet??'none',
      coverDoorKickPlateIn:effectivePcaKickPlateIn(firstScreenDoor?.selection.pet??project.coverDoorPet??'none',
        firstScreenDoor?.selection.kickPlateIn??project.coverDoorKickPlateIn??8),
      coverPostCount:project.coverPostCount??0,
      coverSpanLimitsJson:JSON.stringify(project.coverSpanLimits??null),
      coverWidthFt:project.coverWidthFt??0,coverProjectionFt:project.coverProjectionFt??0,
      coverHeightFt:cover?.plan.postHeightFt??project.coverHeightFt??9,coverSideOverhangFt:project.coverSideOverhangFt??1,
      coverLeftOverhangFt:project.coverLeftOverhangFt??project.coverSideOverhangFt??1,coverRightOverhangFt:project.coverRightOverhangFt??project.coverSideOverhangFt??1,coverExtendLeftFt:project.coverExtendLeftFt??0,coverExtendRightFt:project.coverExtendRightFt??0,coverExtendFrontFt:project.coverExtendFrontFt??0,roomLeftInsetFt:project.roomLeftInsetFt??0,roomRightInsetFt:project.roomRightInsetFt??0,roomFrontInsetFt:project.roomFrontInsetFt??0,
      coverFrontOverhangFt:project.coverFrontOverhangFt??1},
    addOns:{settings:lighting.settings,fixtures:lighting.fixtures,requestedCounts:lighting.requestedCounts,placedCounts:lighting.placedCounts},
    materials:[...estimate.materials,...(elite?.estimate.materials??[]),...screens.materials,...woodPrivacyMaterials,...roofRows,...fixtureMaterials,...(wood?.model?.materials??[]),
      ...(siteConcrete.canQuantify&&siteConcrete.orderVolumeCuYd>0?[{
        name:'Concrete — drawn site areas',category:'Site concrete',
        quantity:siteConcrete.orderVolumeCuYd,unit:'cu yd',
        stockRecommendation:'Concrete volume from drawn polygons; 5% allowance included',
        notes:siteConcrete.areas.map(area=>area.name+': '+area.areaSqFt.toFixed(2)+
          ' sq ft × '+area.thicknessIn+' in = '+area.volumeCuYd.toFixed(3)+
          ' cu yd before allowance; top elevation '+area.elevationFt+' ft').join(' | '),
      }]:[]),
      ...siteConcreteFinishMaterials(siteConcrete),
      ...(landingBags>0?[{
      name:'80-lb bagged concrete — on-site stair landing pads',
      category:'Sales stair landing — supplemental concrete',quantity:landingBags,
      unit:'bags',stockRecommendation:'80-lb concrete mix; '+(validLandings[0]?.bagYieldCuFt??.6).toFixed(2)+' cu ft yield per bag',
      notes:validLandings.map((p,i)=>
        'Pad '+(i+1)+': '+p.widthFt.toFixed(2)+' ft × '+p.depthFt.toFixed(2)+
        ' ft × '+p.thicknessIn+' in; '+p.volumeCuFt.toFixed(3)+' cu ft actual volume; '+p.bags80lb+
        ' bags incl. '+p.orderAllowancePercent+'% S&S ordering allowance').join(' | ')+
        '. Review subbase, reinforcement, disposal, forms and local specifications separately.',
    }]:[])],blockers,
    assumptions:[...(wood?.model?.notes??[]),...estimate.orderNotes,...(elite?.estimate.orderNotes??[]),...lighting.notes,
      ...(siteConcrete.areas.length?['Site concrete quantities use the saved polygon boundaries and selected slab thicknesses. The volume includes a 5% allowance; reinforcement, subbase, excavation and drainage are separate scope.']:[]),
      ...(siteConcrete.areas.some(area=>area.finish.stampId!=='plain'||area.finish.colorId!=='natural'||area.borderFinishAreaSqFt>0)
        ?['Decorative concrete field and border surface quantities partition the existing slab. Pattern references are SikaStamp / Butterfield; selected colors are SikaColor-200 surface hardener. Screen color, stamp relief and layout are approximations; physical samples, release/sealer system and installer tool requirements remain to be specified.']:[])],
  };
}
const isRecord=(p:unknown):p is Record<string,unknown>=>!!p&&typeof p==='object'&&!Array.isArray(p);
export function parseEstimateResponse(raw:string,project:ConsultationProject,
  source:'manual'|'authenticated-rpc'='manual'):EstimateResponse{
  let data:unknown;
  try{data=JSON.parse(raw);}catch{throw new Error('Estimating response is not valid JSON.');}
  if(!isRecord(data)||data.schemaVersion!==1)
    throw new Error('Estimating response must be schemaVersion 1.');
  if(data.projectId!==project.id)throw new Error('This price belongs to a different customer project.');
  if(data.requestRevision!==project.revision)
    throw new Error('This pricing response is for an older design revision. Export the updated design first.');
  if(!Array.isArray(data.tiers)||!data.tiers.length||data.tiers.length>20)
    throw new Error('Return at least one valid pricing tier.');
  const tiers:EstimateTier[]=data.tiers.map((value:unknown,index:number)=>{
    if(!isRecord(value))throw new Error('Pricing tier '+(index+1)+' is invalid.');
    const id=String(value.id??'').trim(),name=String(value.name??'').trim(),scope=String(value.scope??'').trim();
    // Earlier file exports may encode the cash total as a numeric string.
    const price=typeof value.price==='number'?value.price:
      typeof value.price==='string'&&value.price.trim()?Number(value.price):NaN;
    if(!id||!name||!scope||!Number.isFinite(price)||price<0||value.currency!=='USD')
      throw new Error('Tier '+(index+1)+' needs id, name, USD price, and final scope.');
    if(id.length>128||name.length>200||scope.length>50000)throw new Error('Pricing response exceeds safe field limits.');
    const financingPrice=value.financingPrice;
    if(financingPrice!=null&&(typeof financingPrice!=='number'||!Number.isFinite(financingPrice)||financingPrice<0||
       !Number.isSafeInteger(Math.round(financingPrice*100))||Number(financingPrice.toFixed(2))!==financingPrice))
      throw new Error('Tier '+(index+1)+' needs a nonnegative financing total in USD to the cent.');
    const includedOptions=Array.isArray(value.includedOptions)
      ?value.includedOptions.filter((v):v is string=>typeof v==='string').slice(0,100):[];
    return {id,name,scope,price,...(financingPrice!=null?{financingPrice}:{}),currency:'USD',includedOptions};
  });
  if(new Set(tiers.map((tier)=>tier.id)).size!==tiers.length)throw new Error('Pricing tier identifiers must be unique.');
  const externalEstimateId=String(data.externalEstimateId??'').trim();
  if(!externalEstimateId||externalEstimateId.length>128)throw new Error('Missing external estimating-app reference.');
  const services=data.services;
  if(services!==undefined&&(!Array.isArray(services)||services.length>4000||services.some(line=>!isRecord(line)||
    typeof line.name!=='string'||typeof line.unit!=='string'||![line.quantity,line.unitPrice,line.total].every(n=>typeof n==='number'&&Number.isFinite(n)))))
    throw Error('Invalid Estimator service lines.');
  if(data.financingEnabled!==undefined&&typeof data.financingEnabled!=='boolean')
    throw Error('Financing choice must be true or false.');
  return {schemaVersion:1,projectId:project.id,requestRevision:project.revision,
    externalEstimateId,quotedAt:String(data.quotedAt??new Date().toISOString()).slice(0,40),
    tiers,selectedTierId:source==='authenticated-rpc'?tiers[0].id:null,
    financingEnabled:data.financingEnabled===true,...(services?{services}: {})};
}
export function selectedPricedTier(project:ConsultationProject):EstimateTier|null{
  const response=project.estimatingResponse;
  if(!response||response.requestRevision!==project.revision)return null;
  return response.tiers.find((tier)=>tier.id===response.selectedTierId)??null;
}
export function makeAcceptedScope(project:ConsultationProject){
  const tier=selectedPricedTier(project);
  if(!tier)throw new Error('Choose a current pricing tier before generating the scope.');
  return {
    schemaVersion:1 as const,messageType:'sns.eztakeoff.accepted-scope' as const,
    projectId:project.id,revision:project.revision,
    externalEstimateId:project.estimatingResponse!.externalEstimateId,
    tierId:tier.id,tierName:tier.name,priceUSD:tier.price,
    ...(tier.financingPrice!=null?{financingPriceUSD:tier.financingPrice}:{}),
    client:{...project.client},
    scope:tier.scope,includedOptions:tier.includedOptions,
    generatedAt:new Date().toISOString(),
    status:'draft-awaiting-client-approval' as const,
  };
}
export function downloadJson(filename:string,data:unknown){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const href=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=href;a.download=filename;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(href),1000);
}
