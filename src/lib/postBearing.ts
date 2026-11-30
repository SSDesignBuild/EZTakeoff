import type { DeckPoint } from './types';
import { clipDeckFace, deckFaceArea, type DeckFacePoint } from './deckSurfaceClipping';

export const POST_BEAM_PACK_FT=3/12;
export const VERSALOK_ORDER_NAME='6 in FastenMaster VersaLOK screws';
export const VERSALOK_ORDER_NOTE='S&S selected shortest listed VersaLOK (6 in); quantity allowance only. Dressed 6x6 is 5.5 in. Confirm approved connection, penetration, edge distances and exposed tip clearance; do not drill from symbols.';
export interface NotchedPostSetout {
 bearingX:number;bearingY:number; x:number;y:number; ux:number;uy:number;nx:number;ny:number;
}
/** Post centered under the full bearing seat plus a retained shoulder on one side.
 * The beam station stays fixed. Rotate the post with the beam, including angled runs. */
export function oneSidedPostSetout(bearing:DeckPoint, direction:DeckPoint,widthFt:number,deckPoints:readonly DeckPoint[]):NotchedPostSetout {
 const length=Math.hypot(direction.x,direction.y)||1,ux=direction.x/length,uy=direction.y/length;
 const n={x:-uy,y:ux};
 const center=deckPoints.reduce((p,q)=>({x:p.x+q.x/deckPoints.length,y:p.y+q.y/deckPoints.length}),{x:0,y:0});
 const sign=(center.x-bearing.x)*n.x+(center.y-bearing.y)*n.y>=0?1:-1;
 const nx=n.x*sign,ny=n.y*sign,shift=(widthFt-POST_BEAM_PACK_FT)/2;
 return {bearingX:bearing.x,bearingY:bearing.y,x:bearing.x+nx*shift,y:bearing.y+ny*shift,ux,uy,nx,ny};
}
/** Installed post footprint and remaining upper shoulder. Both use the same beam datum. */
export function oneSidedPostFootprints(p:NotchedPostSetout,widthFt:number){
 const at=(s:number,n:number):DeckPoint=>({x:p.bearingX+p.ux*s+p.nx*n,y:p.bearingY+p.uy*s+p.ny*n});
 const rectangle=(a:number,b:number)=>[at(-widthFt/2,a),at(widthFt/2,a),at(widthFt/2,b),at(-widthFt/2,b)];
 const far=-POST_BEAM_PACK_FT/2,near=POST_BEAM_PACK_FT/2;
 return {base:rectangle(far,far+widthFt),seat:rectangle(far,near),shoulder:rectangle(near,far+widthFt)};
}
/** Physical prism projection; avoids convex-hull filling of a one-sided notch. */
export function postPrismProjection(footprint:readonly DeckPoint[],z0:number,z1:number,station:(p:DeckPoint)=>number){
 const low=Math.min(...footprint.map(station)),high=Math.max(...footprint.map(station));
 return [[low,z0],[high,z0],[high,z1],[low,z1]] as [number,number][];
}

export interface BearingRun { id:string;group:string;from:DeckPoint;to:DeckPoint; }
type BearingPost=NotchedPostSetout & {reference:string};
const BEARING_EPS=1e-7;
const pair=(p:DeckPoint):DeckFacePoint=>[p.x,p.y];
/** Convex plan intersections only. Areas are square feet, independent of
 * display rotation and quantization. Touching faces are not collisions. */
export function bearingIntersectionArea(a:readonly DeckPoint[],b:readonly DeckPoint[]):number {
 if(a.length<3||b.length<3)return 0;
 const signed=b.reduce((sum,p,i)=>{const q=b[(i+1)%b.length];return sum+p.x*q.y-q.x*p.y},0);
 const clip=signed<0?[...b].reverse():b;let face=a.map(pair);
 for(let i=0;i<clip.length&&face.length>=3;i++)face=clipDeckFace(face,pair(clip[i]),pair(clip[(i+1)%clip.length]),true);
 return deckFaceArea(face);
}
function packFace(run:BearingRun):DeckPoint[]{
 const dx=run.to.x-run.from.x,dy=run.to.y-run.from.y,l=Math.hypot(dx,dy);
 if(l<BEARING_EPS)return [];
 const nx=-dy/l*POST_BEAM_PACK_FT/2,ny=dx/l*POST_BEAM_PACK_FT/2;
 return [{x:run.from.x+nx,y:run.from.y+ny},{x:run.to.x+nx,y:run.to.y+ny},{x:run.to.x-nx,y:run.to.y-ny},{x:run.from.x-nx,y:run.from.y-ny}];
}
export const bearingGroup=(reference:string)=>reference.replace(/-P\d+$/,'');
/** Do not silently redesign a user's structural supports. Report actual
 * incompatible solid envelopes, unsupported seats and overlapping isolated
 * foundations to the existing order/export validation gate. */
export function reviewPostBearing(runs:readonly BearingRun[],posts:readonly BearingPost[],widthFt:number,footingDiameterFt:number):string[]{
 const issues:string[]=[],packs=runs.map(run=>({...run,face:packFace(run)})).filter(r=>r.face.length===4);
 for(let i=0;i<packs.length;i++)for(let j=i+1;j<packs.length;j++){
  const a=packs[i],b=packs[j];
  if(bearingIntersectionArea(a.face,b.face)>BEARING_EPS)issues.push(`Beam packs ${a.id} and ${b.id} overlap at the same elevation. Revise the layout or obtain an engineered junction detail before ordering.`);
 }
 for(const post of posts){
  const {seat,shoulder}=oneSidedPostFootprints(post,widthFt),owned=packs.filter(r=>r.group===bearingGroup(post.reference));
  if(!owned.some(r=>bearingIntersectionArea(seat,r.face)>=widthFt*POST_BEAM_PACK_FT-BEARING_EPS))issues.push(`${post.reference}: full 3-in beam seat is not contained in its own beam run. Review post station and beam-end bearing.`);
  const conflicts=packs.filter(r=>bearingIntersectionArea(shoulder,r.face)>BEARING_EPS);
  if(conflicts.length)issues.push(`${post.reference}: retained post shoulder intersects ${conflicts.map(r=>r.id).join(', ')}. Resolve the actual bearing geometry before ordering.`);
 }
 for(let i=0;i<posts.length;i++)for(let j=i+1;j<posts.length;j++){
  const a=posts[i],b=posts[j];
  if(Math.hypot(a.x-b.x,a.y-b.y)<footingDiameterFt-BEARING_EPS)issues.push(`${a.reference} and ${b.reference}: isolated footing footprints overlap. Review support spacing or an engineered shared foundation.`);
 }
 return issues;
}
