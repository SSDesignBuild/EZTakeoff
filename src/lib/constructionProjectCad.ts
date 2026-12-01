import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {oneSidedPostFootprints} from './postBearing';
import {actualPostWidthFt} from './visualStructure';
import {framingDepthFt} from './constructionFraming';
import {CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,poly,line,text,dimension,wrapped,type ConstructionSheet} from './constructionCadScene';
import type { MaterialItem } from './types';
import { buildConstructionDrawingSet } from './constructionCad';
import { buildEnclosureConstructionSheets } from './constructionEnclosureCad';

/** One entry point for UI review and both download buttons. Studio's full
 * enclosure context accompanies the editable Admin copy all the way here. */
export function buildProjectConstructionDrawingSet(
  values: Parameters<typeof buildConstructionDrawingSet>[0], items: MaterialItem[],
  options: Parameters<typeof buildConstructionDrawingSet>[2] = {},
) {
  // Crew mode includes lightweight cover/wall context on its overview. The
  // enclosure booklet and engineering registers are an explicit detail option.
  if ((options.mode ?? 'crew') === 'crew') return buildConstructionDrawingSet(values, items, options);
  const enclosure = buildEnclosureConstructionSheets(values, options.project);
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
    wrapped(s,650,266,'Field verify lumber dimensions, notch depth, bearing, connector requirements and engineered approval. This is a coordination section, not an authorization to notch or drill.',465,10,15);
    notchSheets.push(s);
  }
  const drawing = buildConstructionDrawingSet(values, items, { ...options,
    issues: [...(options.issues ?? []), ...enclosure.issues],
    extraSheets: [...(options.extraSheets ?? []), ...notchSheets, ...enclosure.sheets],
  });
  drawing.warnings.push(...enclosure.warnings);
  drawing.assemblyPartIds = [...new Set([...(drawing.assemblyPartIds ?? []), ...enclosure.partIds])];
  return drawing;
}
