import type { DeckModel,StairPlacement } from './deckModel';
import type { DeckPoint } from './types';
import type { StairPhysicalGeometry } from './constructionStairs';
import { planRimPlies,framingDepthFt,memberFootprint,FRAMING_PLY_FT } from './constructionFraming';
import { clipDeckFace,triangulateDeckFace,deckFaceArea,type DeckFacePoint } from './deckSurfaceClipping';
import { oneSidedPostFootprints } from './postBearing';
import { actualPostWidthFt } from './visualStructure';

export const STAIR_REFERENCE='https://web-media.awc.org/wp-content/uploads/2022/02/17210514/AWC-DCA62015-DeckGuide-1804.pdf';
const EPS=1e-7;
export interface StairHeaderMember {id:string;from:DeckPoint;to:DeckPoint;footprint:DeckPoint[];stationFt:number;widthFt:number;lengthFt:number;zBottom:number;zTop:number;rimIds:string[];}
const polygon=(p:DeckPoint[]):DeckFacePoint[]=>p.map(q=>[q.x,q.y]);
function overlap(a:DeckPoint[],b:DeckPoint[]){return triangulateDeckFace(polygon(a)).reduce((sum,t)=>sum+triangulateDeckFace(polygon(b)).reduce((n,c)=>{let f=t;for(let i=0;i<c.length&&f.length;i++)f=clipDeckFace(f,c[i],c[(i+1)%c.length],true);return n+(f.length>=3?deckFaceArea(f):0);},0),0);}
/** Model the owner's drop header only where it actually sits beneath the
 * double rim without striking a beam or post. This is a measured cut detail,
 * not an approved load transfer from rim to header. Intermediate supports are
 * required review stations, NOT fictitious beams with unsupported bases. */
export function planDeckStairSupport(deck:DeckModel,placement:StairPlacement,stair:StairPhysicalGeometry,heightFt:number){
 const issues:string[]=[],notes:string[]=[],header:StairHeaderMember[]=[];
 const depth=7.25/12,top=heightFt-deck.deckBoardThicknessFt-framingDepthFt(deck.joistSize),bottom=top-depth;
 const plumb=stair.stringerProfile.filter(p=>Math.abs(p.stationFt)<EPS).map(p=>p.elevationFt),plumbLo=Math.min(...plumb),plumbHi=Math.max(...plumb);
 const rims=planRimPlies(deck.points,deck.edgeSegments).filter(r=>r.edgeIndex===placement.edgeIndex);
 const beams=deck.beamLines.flatMap(line=>line.segments.map(s=>deck.joistDirection==='vertical'?memberFootprint({x:s.startX,y:line.y},{x:s.endX,y:line.y},3/12):memberFootprint({x:line.y,y:s.startX},{x:line.y,y:s.endX},3/12))).concat(deck.angledBeamLines.map(s=>memberFootprint(s.start,s.end,3/12)));
 const postFaces=deck.postLocations.map(p=>oneSidedPostFootprints(p,actualPostWidthFt(deck.postSize)).base);
 const candidates=[0,1].map(ply=>{const stationFt=-(ply+.5)*FRAMING_PLY_FT,from=stair.at(-stair.widthFt/2,stationFt),to=stair.at(stair.widthFt/2,stationFt),footprint=memberFootprint(from,to,FRAMING_PLY_FT);const supports=rims.filter(r=>r.ply===ply&&overlap(footprint,r.footprint)>EPS);return {id:`HDR-P${ply+1}`,from,to,footprint,stationFt,widthFt:FRAMING_PLY_FT,lengthFt:stair.widthFt,zBottom:bottom,zTop:top,rimIds:supports.map(r=>r.id),supported:supports.reduce((n,r)=>n+overlap(footprint,r.footprint),0)>=stair.widthFt*FRAMING_PLY_FT-EPS};});
 if(bottom<=EPS){issues.push('Drop-header depth would extend below the modeled grade; provide a reviewed low-stair attachment detail.');}
 else if(!candidates.every(c=>c.supported)){issues.push('Double 2x8 drop header does not fit the full existing double-rim footprint; review stair/corner backing.');}
 else if(candidates.some(c=>[...beams,...postFaces].some(f=>overlap(c.footprint,f)>EPS))){issues.push('Double 2x8 drop header intersects an existing beam or post; review an alternate header/load path rather than overlap framing.');}
 else if(Math.min(plumbHi,top)-Math.max(plumbLo,bottom)<=EPS){issues.push('Double 2x8 drop header would not touch the stringer top plumb cut at its modeled elevation; review attachment geometry.');}
 else {header.push(...candidates.map(({supported,...c})=>c));notes.push('Two dressed 1.5 x 7.25 in header plies are fitted below the actual double rim at the stair opening. Verify the header-to-deck load path, fastening, stringer connector and supporting member capacity.');}
 // AWC DCA6 (2015 IRC-based), Fig. 28: 6-ft horizontal span for cut
 // stringers within its scope. Not a blanket current-code approval.
 const reviewMaxFt=6,spans=Math.max(1,Math.ceil(stair.runFt/reviewMaxFt-EPS)),stations=Array.from({length:spans-1},(_,i)=>stair.runFt*(i+1)/spans);
 if(stations.length)issues.push(`Cut stringer horizontal run ${stair.runFt.toFixed(3)} ft exceeds the 6-ft DCA6 review reference. Required intermediate support/landing review at plan stations ${stations.map(x=>x.toFixed(3)+' ft').join(', ')} from the top. Use the engineering review export for proposed beam, post, footing and bearing setout. Purchasing quantities withheld until the applicable design and connection schedule are reviewed.`);
 if(stair.totalRiseFt>12+EPS)issues.push('Stair rise exceeds the 12-ft DCA6 intermediate-landing reference; review adopted code and redesign the flight rather than merely inserting a beam.');
 notes.push('Confirm actual stair lower bearing/foundation, frost depth, soil and guard attachment. A landing slab alone does not establish an approved stringer footing. AWC DCA6 Figures 28, 31, 34 are review references, subject to adopted code and project conditions.');
 return {header,stations,issues,notes};
}
