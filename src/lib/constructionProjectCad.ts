import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {oneSidedPostFootprints} from './postBearing';
import {actualPostWidthFt} from './visualStructure';
import {framingDepthFt} from './constructionFraming';
import {CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,poly,line,text,dimension,wrapped,type ConstructionSheet} from './constructionCadScene';
import type { MaterialItem } from './types';
import { buildConstructionDrawingSet } from './constructionCad';
import {planStudioWoodRoof} from './studioWoodRoof';
import {buildWoodRoofReviewDrawings} from './woodRoofCad';
import { buildEnclosureConstructionSheets } from './constructionEnclosureCad';
import {buildPropertySitePlanSheets} from './propertySitePlanCad';
import {buildStairProposalSheets} from './stairProposalCad';

/** One entry point for UI review and both download buttons. Studio's full
 * enclosure context accompanies the editable Admin copy all the way here. */
export function buildProjectConstructionDrawingSet(
  values: Parameters<typeof buildConstructionDrawingSet>[0], items: MaterialItem[],
  options: Parameters<typeof buildConstructionDrawingSet>[2] & {engineeringProposal?:boolean} = {},
) {
  // Crew mode includes lightweight cover/wall context on its overview. The
  // enclosure booklet and engineering registers are an explicit detail option.
  const wood=options.project?planStudioWoodRoof({...options.project,values}):null;
  const appendWood=(drawing:ReturnType<typeof buildConstructionDrawingSet>)=>{
    if(wood){drawing.issues=[...new Set([...drawing.issues,...wood.issues])];if(wood.model){const review=buildWoodRoofReviewDrawings(wood.values,wood.model,wood.issues);drawing.sheets.push(...review.sheets);drawing.warnings.push(...review.warnings);drawing.assemblyPartIds=[...new Set([...(drawing.assemblyPartIds??[]),...(review.assemblyPartIds??[])])];drawing.assemblyConnectionIds=[...new Set([...(drawing.assemblyConnectionIds??[]),...(review.assemblyConnectionIds??[])])];}}if(options.project) drawing.sheets.push(...buildPropertySitePlanSheets({...options.project,values}));return drawing;
  };
  const enclosure = buildEnclosureConstructionSheets(values, options.project);
  if ((options.mode ?? 'crew') === 'crew') {
    const coverSheets = enclosure.sheets.filter(s => ['E101', 'E102', 'E103'].includes(s.id));
    const drawing = buildConstructionDrawingSet(values, items, { ...options,
      issues: [...(options.issues ?? []), ...enclosure.issues],
      extraSheets: [...(options.extraSheets ?? []), ...coverSheets],
    });
    drawing.warnings = [...new Set([...drawing.warnings, ...enclosure.warnings])];
    return appendWood(drawing);
  }
  const proposal=options.engineeringProposal?buildStairProposalSheets(values,options.project):{sheets:[],issues:[],warnings:[],partIds:[]};
  const notchSheets:ConstructionSheet[]=[];
  for(const [i,m] of [buildDeckModel(values),buildLowerTierDeckModel(values)].entries()){
    const p=m?.postLocations[0];if(!m||!p)continue;
    const width=actualPostWidthFt(m.postSize),fp=oneSidedPostFootprints(p,width),project=(q:{x:number;y:number})=>(q.x-p.bearingX)*p.nx+(q.y-p.bearingY)*p.ny;
    const interval=(points:typeof fp.base)=>[Math.min(...points.map(project)),Math.max(...points.map(project))];
    const base=interval(fp.base),seat=interval(fp.seat),shoulder=interval(fp.shoulder),beamD=framingDepthFt(m.beamMemberSize),joistD=framingDepthFt(m.joistSize);
    const s:ConstructionSheet={id:'N10'+(i+1),title:(i?'LOWER':'MAIN')+' / TRANSVERSE ONE-SIDED POST NOTCH',scale:4,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};
    const f=864/s.scale,at=(x:number,z:number)=>({x:370+x*f,y:490-z*f});const box=(span:number[],lo:number,hi:number,layer:'POSTS'|'BEAMS'|'JOISTS')=>poly(s,[at(span[0],lo),at(span[1],lo),at(span[1],hi),at(span[0],hi)],layer,true);
    box(base,-.5,0,'POSTS');box(shoulder,0,beamD,'POSTS');box(seat,0,beamD,'BEAMS');line(s,at((seat[0]+seat[1])/2,0),at((seat[0]+seat[1])/2,beamD),'BEAMS');box(base,beamD,beamD+joistD,'JOISTS');
    dimension(s,at(base[0],-.5),at(base[1],-.5),42);dimension(s,at(seat[0],beamD),at(seat[1],beamD),-20,'3 in BEAM PACK');dimension(s,at(shoulder[0],0),at(shoulder[1],0),23,(width*12-3).toFixed(2)+' in SHOULDER');
    line(s,at(0,-.5),at(0,-.66),'CENTER');text(s,90,115,'ACTUAL DRESSED POST / BEAM SECTION',12,'NOTES',true);
    wrapped(s,650,160,'View across the beam at '+p.reference+'. The bearing datum is the beam pack center; the post center is offset. The full 3-inch double-ply beam sits against one outside face. Retained shoulder is on the opposite side.',465,11,16);
    wrapped(s,650,266,'Verify field lumber dimensions, notch depth and bearing. Refer to the connection schedule for connector specifications.',465,10,15);
    notchSheets.push(s);
  }
  const drawing = buildConstructionDrawingSet(values, items, { ...options,
    issues: [...(options.issues ?? []), ...enclosure.issues, ...proposal.issues],
    extraSheets: [...(options.extraSheets ?? []), ...notchSheets, ...enclosure.sheets, ...proposal.sheets],
  });
  drawing.warnings.push(...enclosure.warnings,...proposal.warnings);
  drawing.assemblyPartIds = [...new Set([...(drawing.assemblyPartIds ?? []), ...enclosure.partIds,...proposal.partIds])];
  return appendWood(drawing);
}
