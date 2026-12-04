import type {ConsultationProject} from './consultationProject';
import {buildDeckModel,buildLowerTierDeckModel,type DeckModel} from './deckModel';
import {getDeckVisualProduct,getRailVisualProduct} from '../data/visualCatalog';
import {readPhotoHouse,housePlacement} from './photoHouseModel';
import {photoConstructionCoverageIssue} from './photoRenderCoverage';
import {matchedPhotoCamera} from './housePhotoCamera';
import {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';
import {planStudioWoodRoof,studioWoodEnabled} from './studioWoodRoof';
import {planSiteConcrete,siteConcreteSceneBounds} from './siteConcrete';
import {planLightingAddons} from './lightingAddons';
import {sceneLightingAt} from './solarLighting';
import {buildDeckSkirting} from './deckSkirting';
import {buildDeckStairSkirting} from './deckStairSkirting';
import {framingDepthFt} from './constructionFraming';
import {parseSunroomSections} from './sectioning';
import {readExistingSiteItems} from './existingSiteItems';
import {visibleEnclosureRailModel} from './renaissanceCoverWallLayout';
import {lowerTierBoardFamily,lowerTierRailType,lowerTierNeedsBoard,lowerTierNeedsRail,
  selectedLowerBoard,selectedLowerRail,lowerTierEffectiveValues} from './lowerTierSelection';
import {resolvePictureFrameMaterials,resolveBreakerBoardMaterials} from './deckTrimSelection';

export interface ClientRenderFrame {
  /** Actual WebGL canvas before the photo-aspect export crop. */
  canvasWidthPx:number;canvasHeightPx:number;
  outputWidthPx:number;outputHeightPx:number;
  photoMatched:boolean;
  referenceImageFile:string;
  footnoteBandPx:number;
  capturedPasses?:{maskFile:string;depthFile:string;depthEncoding:'three-rgba-packed-camera-depth'};
}

/** A local companion for a concept PNG, not a free-form prompt. Optional
 * construction passes are local blobs captured from the same camera. No client identity or image bytes leave
 * this function. All world X/Z positions are feet in the saved Studio plan. */
export function buildClientRenderManifest(project:ConsultationProject,hour:number,frame:ClientRenderFrame){
  const values=project.values,main=buildDeckModel(values),lower=buildLowerTierDeckModel(values);
  const bounds=siteConcreteSceneBounds(values),center=bounds.center;
  const photo=readPhotoHouse(values.housePhotoModel),placement=photo?housePlacement(photo,main):null;
  const photoCoverageIssue=photo?photoConstructionCoverageIssue(photo,main):null;
  const matched=frame.photoMatched&&!!photo&&!!placement&&!photoCoverageIssue;
  const camera=matched&&frame.canvasWidthPx>0&&frame.canvasHeightPx>0?
    matchedPhotoCamera(photo,main,center,frame.canvasWidthPx/frame.canvasHeightPx):null;
  const daylight=sceneLightingAt(hour,Math.max(bounds.width,bounds.depth,12));
  const deckProduct=getDeckVisualProduct(values.deckingMaterial);
  const railProduct=getRailVisualProduct(values.railingVisualId);
  const lowerValues=lowerTierEffectiveValues(values),lowerBoardFamily=lowerTierBoardFamily(values);
  const lowerRailType=lowerTierRailType(values),lowerBoard=selectedLowerBoard(values);
  const lowerRail=selectedLowerRail(values);
  const lowerBoardUnresolved=!!lower&&lowerTierNeedsBoard(values)&&!lowerBoard;
  const lowerRailUnresolved=!!lower&&lowerTierNeedsRail(values)&&!lowerRail;
  const tier=(model:DeckModel,id:'M'|'L',elevationFt:number)=>{
    const tierValues=id==='L'?lowerValues:values;
    const chosenBoard=id==='L'?lowerBoard:String(values.deckingMaterial??'');
    const chosenRail=id==='L'?lowerRail:null;
    const visibleRails=id==='M'||project.coverFamily==='none'?
      visibleEnclosureRailModel(model,project,elevationFt,id==='L'):model;
    const skirt=buildDeckSkirting(model.edgeSegments,model.exposedSegments,elevationFt,
      framingDepthFt(model.joistSize)*12,values,id==='L'?'lower':'');
    const stairSkirt=buildDeckStairSkirting(model,values,id==='L');
    const skirtSide=(side:typeof skirt.sides[number])=>({kind:side.kind??'deck',edgeIndex:side.edgeIndex,
      lengthFt:side.lengthFt,startHeightFt:side.startHeightFt,endHeightFt:side.endHeightFt,
      openings:side.openings,courses:side.courses.map(c=>({row:c.row,start:c.start,end:c.end,depthFt:c.depthFt}))});
    return ({
    id,elevationFt,outlineFt:model.points.map(p=>[p.x,p.y]),areaSqFt:model.area,
    boardRun:model.boardRun,joistSize:model.joistSize,beamMemberSize:model.beamMemberSize,
    surface:model.deckingSurface,finish:{
      selected:chosenBoard,
      renderedMaterial:id==='L'&&lowerBoardUnresolved?null:chosenBoard,
      catalogProduct:chosenBoard?getDeckVisualProduct(chosenBoard)?.label??chosenBoard:null,
      family:id==='L'?lowerBoardFamily:String(values.deckingType??''),
      resolution:id==='L'&&lowerBoardUnresolved?'distinct lower product not selected':'selected product',
      pictureFrameCourses:model.pictureFrameCount,breakerCourses:model.breakerBoardCount,
      pictureFrameMaterials:resolvePictureFrameMaterials(tierValues).slice(0,model.pictureFrameCount),
      breakerMaterials:resolveBreakerBoardMaterials(tierValues).slice(0,model.breakerBoardCount),
      fasciaMaterial:String(values.fasciaMaterial??'match'),
    },
    stairs:model.stairPlacements.map((s,index)=>({
      id:`${id}-ST${(s.sourceIndex??index)+1}`,edgeIndex:s.edgeIndex,startFt:s.start,endFt:s.end,
      widthFt:s.width,destination:s.destination?{
        kind:s.destination.kind,id:s.destination.id??null,elevationFt:s.destination.elevationFt,
        riseFt:s.destination.riseFt,risers:s.destination.risers,treads:s.destination.treads,
        runFt:s.destination.runFt,
      }:null,
    })),
    railing:{system:String(tierValues.railingSystem??''),visualId:id==='L'&&lowerRailUnresolved?null:
      id==='L'?chosenRail?.style.id??null:String(values.railingVisualId??''),
      type:id==='L'?lowerRailType:String(values.railingType??''),
      renderedType:id==='L'&&lowerRailUnresolved?null:id==='L'?lowerRailType:String(values.railingType??''),
      resolution:id==='L'&&lowerRailUnresolved?'distinct lower rail style not selected':'selected rail style',
      color:id==='L'&&lowerRailUnresolved?null:id==='L'?chosenRail?.color??null:String(values.railingColor??''),
      infill:id==='L'&&lowerRailUnresolved?null:id==='L'?chosenRail?.infill??null:String(values.railingInfill??''),
      topProfile:String(tierValues.railingTopProfile??''),spindleType:String(tierValues.spindleType??''),
      heightIn:Number(values.railingHeightIn??36),coverage:visibleRails.railCoverage.map(r=>({
        edgeIndex:r.edgeIndex,start:r.start,end:r.end,kind:r.kind}))},
    skirting:{enabled:skirt.enabled,options:skirt.options,
      sides:skirt.sides.map(skirtSide),stairSides:stairSkirt.sides.map(skirtSide)},
  });};
  const cover=project.coverFamily==='none'?null:(()=>{
    const placed=planRenaissanceCoverWalls(main,project,center,Number(values.deckHeight??5));
    const {plan,xMid,theoreticalBack,theoreticalFront,frontPosts,rearPosts,measuredRuns}=placed;
    return {family:project.coverFamily,frameColor:project.coverColor,
      roof:{style:project.coverRoofStyle??'studio',finish:project.coverRoofFinish??'panel',
        color:project.coverRoofFinish==='shingles'?project.coverShingleColor:
          project.coverRoofFinish==='metal'?project.coverMetalColor:project.coverRoofColor,
        widthFt:plan.roofWidthFt,projectionFt:plan.roofProjectionFt,
        worldFootprintFt:{left:xMid-plan.roofWidthFt/2+center[0],right:xMid+plan.roofWidthFt/2+center[0],
          back:theoreticalBack-plan.rearOverhangFt+center[1],front:theoreticalFront+plan.frontOverhangFt+center[1]}},
      mount:project.coverMount??'wall-attached',screenStyle:project.coverScreenStyle??'none',
      screenFabric:project.coverScreenFabric??'tuff',
      screenRailTreatment:project.coverScreenRailTreatment??'screens-only',
      ceilingFinish:project.coverCeilingFinish,
      eliteSunroom:project.coverScreenStyle==='elite-add-a-room'&&project.eliteSunroom?{
        roomSystem:project.eliteSunroom.roomSystem,framingColor:project.eliteSunroom.framingColor,
        panelColor:project.eliteSunroom.panelColor,windowColor:project.eliteSunroom.windowColor,
        walls:Object.entries(project.eliteSunroom.walls).map(([id,raw])=>({id,
          sections:parseSunroomSections(raw,0).map(s=>({widthFt:s.width,heightFt:s.height,
            widthSource:s.widthSource??'unspecified',uprights:s.uprights,
            mainSection:s.mainSection,kickSection:s.kickSection,kickHeightFt:s.kickHeight,
            transomType:s.transomType,leftTransomHeightFt:s.leftTransomHeight,
            rightTransomHeightFt:s.rightTransomHeight,doorType:s.doorType,
            doorWidthIn:s.doorWidthIn??null,doorPlacement:s.doorPlacement,
            doorOffsetInches:s.doorOffsetInches}))})),
      }:null,
      frontPostsFt:frontPosts.map(p=>[p[0]+center[0],p[1]+center[1]]),
      rearPostsFt:rearPosts.map(p=>[p[0]+center[0],p[1]+center[1]]),
      walls:measuredRuns.map(w=>({id:w.id,fromFt:[w.from[0]+center[0],w.from[1]+center[1]],
        toFt:[w.to[0]+center[0],w.to[1]+center[1]],widthFt:w.widthFt,
        bottomFt:w.bottomY,topFromFt:w.topFrom,topToFt:w.topTo,
        section:project.coverWallSections?.[w.id]??null,
        door:project.coverWallDoors?.[w.id]??null,
        privacyGapIn:project.coverPrivacyWallGaps?.[w.id]??0,
        privacyMaterial:project.coverPrivacyMaterial?.[w.id]??null,
        privacyExtent:project.coverPrivacyWallExtents?.[w.id]??null,
        privacyMount:project.coverPrivacyMount?.[w.id]??null})),
      validationIssueCount:placed.issues.length};
  })();
  const wood=studioWoodEnabled(values)?planStudioWoodRoof(project):null;
  const concrete=planSiteConcrete(values);
  const lighting=planLightingAddons(project,center);
  const existing=readExistingSiteItems(values.existingSiteItems);
  const uncertainty=[
    ...(photoCoverageIssue?[{code:'photo-coverage',detail:photoCoverageIssue}]:[]),
    ...(camera?[
      {code:'hidden-house-geometry',detail:'Only photographed faces are observed; hidden faces and depth require measurement.'},
      {code:'off-plane-registration',detail:'The traced wall plane is aligned, but the deck, roof and other objects away from that plane have not been checked against a second measured view.'},
      ...(camera.focalSource==='fallback'?[{code:'camera-focal-fallback',detail:'The wall quad did not determine a stable camera focal length; a default focal value was used.'}]:[]),
      {code:'original-photo-lighting',detail:'Original photo shadows and exposure are preserved; the scene lighting is illustrative.'},
      {code:'solar-orientation',detail:'Surveyed north and photograph capture time are unavailable to this render.'},
    ]: [{code:'unmatched-camera',detail:'The orbit camera pose is not recorded for image refinement.'}]),
    ...(photo?.scaleSource==='assumed'?[{code:'assumed-house-scale',detail:'House scale was assumed rather than measured.'}]:[]),
    ...(main.stairDestinationIssues.length||lower?.stairDestinationIssues.length?
      [{code:'stair-destination',detail:'At least one stair receiving surface needs review.'}]:[]),
    ...(cover&&cover.validationIssueCount?[{code:'cover-validation',detail:'Cover placement has unresolved geometry issues.'}]:[]),
    ...(wood?.issues.length?[{code:'wood-roof-validation',detail:'Wood roof has unresolved geometry or attachment issues.'}]:[]),
    ...(!concrete.canQuantify?[{code:'concrete-validation',detail:'Site concrete has unresolved geometry issues.'}]:[]),
    ...(lighting.issues.length?[{code:'fixture-placement',detail:'Some selected fixtures could not be placed.'}]:[]),
    ...(existing.length||Number(values.tearOutSqFt??0)>0?
      [{code:'demolition-placement',detail:'Existing-item removal and concrete tear-out quantities have no surveyed plan footprint.'}]:[]),
    ...(lowerBoardUnresolved?[{code:'lower-board-product',detail:'Lower-tier decking family differs, but no independent board product/color is selected or rendered.'}]:[]),
    ...(lowerRailUnresolved?[{code:'lower-rail-product',detail:'Lower-tier rail type differs, but no independent rail product/color is selected or rendered.'}]:[]),
  ];
  const tierInstruction=(model:DeckModel,id:'M'|'L',elevation:number)=>{
    const board=id==='L'&&lowerBoardUnresolved?'UNRESOLVED distinct lower board':
      JSON.stringify(String(id==='L'?lowerBoard:values.deckingMaterial??''));
    const rail=id==='L'&&lowerRailUnresolved?'UNRESOLVED distinct lower rail style':
      JSON.stringify(String(id==='L'?lowerRail?.style.id:values.railingVisualId??values.railingType??''));
    return `${id} deck: outline ${JSON.stringify(model.points.map(p=>[p.x,p.y]))} ft at ${elevation} ft; `+
      `board ${board}, family ${id==='L'?lowerBoardFamily:String(values.deckingType??'')}; `+
      `rail ${rail}, rendered color ${JSON.stringify(String(id==='L'?lowerRail?.color??'unresolved':values.railingColor??''))}; `+
      `stairs ${model.stairPlacements.map(s=>`${s.destination?.kind??'unresolved'} `+
        `${s.destination?.elevationFt??'unknown'} ft`).join(', ')||'none'}.`;
  };
  const refinementInstruction=[
    'Use the actual Studio color render referenced by renderPasses.color and the structured geometry in this manifest. Refine appearance only; do not move, add or remove measured construction.',
    `Camera: ${camera?`the wall plane is aligned; use camera.viewMatrixColumnMajor and camera.projectionMatrixColumnMajor exactly, including image crop. Focal source is ${camera.focalSource}; off-plane registration is unverified`:'unavailable; preserve the supplied image view without inventing a new camera'}.`,
    tierInstruction(main,'M',Number(values.deckHeight??5)),
    ...(lower?[tierInstruction(lower,'L',Number(values.lowerDeckHeight??0))]:[]),
    cover?`Patio cover ${cover.family}: roof ${cover.roof.finish} in ${JSON.stringify(cover.roof.color??'unselected')}, `+
      `world footprint ${JSON.stringify(cover.roof.worldFootprintFt)} ft; frame ${cover.frameColor}; `+
      `enclosure ${cover.screenStyle}, screen ${cover.screenFabric}, `+
      `wall kick heights, privacy runs and Elite sections are specified in design.cover.walls/eliteSunroom.`:'No Renaissance patio cover.',
    wood?.model?`Wood roof: ${wood.model.config.shape}, cover ${wood.model.config.cover}; follow design.woodRoof faces and part IDs.`:'No wood roof.',
    `House: ${photoCoverageIssue?`PHOTO COVERAGE BLOCKER: ${photoCoverageIssue}`:photo&&placement?`use visible openings, measured facade sections, roof and ${photo.foregroundObjects?.length??0} retained foreground masks from design.house`:'house camera/shape unavailable'}; do not invent unseen wall measurements.`,
    `Fixtures: ${lighting.fixtures.map(f=>`${f.productId}@${f.position.join(',')}`).join('; ')||'none'}; use exact saved positions, colors and selections in design.fixtures.`,
    `Lighting: ${daylight.hour.toFixed(1)} local clock hour, illustrative sun ${daylight.sunPosition.join(',')}; original photo shadows are not measured for this time.`,
    `Unresolved: ${uncertainty.map(item=>item.code).join(', ')||'none'}. Do not claim accuracy for unresolved products, hidden geometry or undrawn demolition.`,
    frame.capturedPasses?'Aligned construction mask and packed camera-depth passes accompany this local frame; the mask includes construction behind retained foreground objects, so reapply design.house.foregroundMasksNormalized. The original photo depth is not measured. Reject changes to exact plan geometry, openings, products and fixture positions.':
      'Depth and segmentation render passes are not captured; a future image editor must obtain aligned passes and reject changes to exact plan geometry, openings, products and fixture positions.',
  ].join('\n');
  return {
    schemaVersion:1 as const,kind:'local-concept-render-manifest' as const,
    source:{projectId:project.id,revision:project.revision,updatedAt:project.updatedAt,
      coordinateSystem:'X/Z = saved plan feet; Y = elevation feet; rendered X/Z are offset by sceneCenterFt'},
    image:{canvasPx:[frame.canvasWidthPx,frame.canvasHeightPx],outputPx:[frame.outputWidthPx,frame.outputHeightPx],
      view:camera?'photo-matched':'orbit-concept',sceneCenterFt:center,
      referenceImageFile:frame.referenceImageFile,footnoteBandPx:frame.footnoteBandPx},
    renderPasses:{color:{file:frame.referenceImageFile,role:'actual Studio WebGL frame plus local caption band'},
      geometry:{role:'saved model coordinates and product selections below'},
      depth:frame.capturedPasses?{status:'captured',file:frame.capturedPasses.depthFile,
        encoding:frame.capturedPasses.depthEncoding,scope:'proposed construction only'}:{status:'not-captured'},
      segmentation:frame.capturedPasses?{status:'captured',file:frame.capturedPasses.maskFile,
        encoding:'white construction / black context',scope:'proposed construction only',
        occlusion:'unoccluded construction; reapply retained foreground masks from design.house'}:{status:'not-captured'}},
    camera:camera?{status:'photo-plane-aligned' as const,viewMatrixColumnMajor:camera.view.elements,
      projectionMatrixColumnMajor:camera.projection.elements,fitX:camera.fitX,fitY:camera.fitY,
      focalSource:camera.focalSource,focalLengthNormalized:camera.focalLengthNormalized,
      offPlaneRegistration:camera.offPlaneRegistration,
      sourceQuadNormalized:photo!.quad,photoAspect:photo!.photoAspect}:
      {status:'unavailable' as const,reason:matched?'Photo calibration did not produce a valid projection.':'No matched photo camera was used.'},
    house:photo&&placement?{
      attachmentEdgeIndex:photo.edge,attachmentStation:photo.attachmentStation??.5,
      widthFt:photo.width,heightFt:photo.height,depthFt:photo.depth,roof:photo.roof,
      riseFt:photo.rise,sidingColor:photo.siding,sidingStyle:photo.sidingStyle??null,
      roofColor:photo.roofColor??null,roofMaterial:photo.roofMaterial??null,
      sections:photo.sections,openings:photo.openings,worldFootprintsFt:placement.footprints,
      foregroundMasksNormalized:photo.foregroundObjects??[],
      excludedAreasNormalized:photo.exclusions,
      scaleSource:photo.scaleSource??'unspecified',
    }:null,
    design:{decks:[tier(main,'M',Number(values.deckHeight??5)),
      ...(lower?[tier(lower,'L',Number(values.lowerDeckHeight??0))]:[])],
      deckProduct:deckProduct?{label:deckProduct.label,manufacturer:deckProduct.manufacturer,
        collection:deckProduct.collection,color:deckProduct.color}:null,
      railProduct:{id:railProduct.id,label:railProduct.label},
      cover,woodRoof:wood?.model?{config:wood.model.config,
        faces:wood.model.faces.map(f=>({corners:f.corners})),
        partIds:wood.model.parts.map(p=>p.id),validationIssueCount:wood.issues.length}:null,
      concrete:concrete.areas.map(a=>({id:a.id,pointsFt:a.points,thicknessIn:a.thicknessIn,
        elevationFt:a.elevationFt,finish:a.finish})),
      concreteTearOut:{areaSqFt:Number(values.tearOutSqFt??0),
        placement:'not drawn; quantity only'},
      existingItems:existing.map(item=>({id:item.id,kind:item.kind,action:item.action,
        quantity:item.quantity,unit:item.unit,placement:'not drawn; field survey required'})),
      fixtures:lighting.fixtures.map(f=>({id:f.id,category:f.category,productId:f.productId,
        orderSku:f.orderSku??null,finish:f.finish,mounting:f.mounting,
        positionSceneFt:f.position,rotationRad:f.rotation,sizeFt:f.sizeFt,
        geometryFidelity:f.geometryFidelity,hasLight:f.hasLight??null})),
      selectedFixtureCount:lighting.fixtures.length},
    lighting:{...daylight,interpretation:'Illustrative local-time arc; not surveyed sun or photometric analysis.'},
    uncertainty,
    refinement:{ready:false,reason:photoCoverageIssue??(camera?.focalSource==='fallback'
      ?'The wall plane aligns, but the camera used a fallback focal length; off-plane construction placement remains unverified.'
      :camera?'The wall plane aligns, but off-plane construction placement remains unverified and no approved image inference backend is connected.'
      :'No measured photo camera or approved image inference backend is connected.'),
      instruction:refinementInstruction},
  };
}
export type ClientRenderManifest=ReturnType<typeof buildClientRenderManifest>;
