import type { DeckPoint } from './types';
import type { FramingCut } from './constructionFraming';
import type { DeckFinishSupportPiece, DeckFinishSupportStock } from './deckFinishSupport';
import type { FinishSupportCarrier, FinishSupportConnection } from './deckFinishSupportCarriers';

const EPS=1e-7;
const THICKNESS=1.5/12;
const MAX_ALLOWANCE_STATION=1; // estimating only; not an approved screw spacing
interface Contact {partId:string; a:DeckPoint; b:DeckPoint; side:-1|0|1; lo:number; hi:number;}
const cross=(a:DeckPoint,b:DeckPoint)=>a.x*b.y-a.y*b.x;
const sub=(a:DeckPoint,b:DeckPoint)=>({x:a.x-b.x,y:a.y-b.y});
const dot=(a:DeckPoint,b:DeckPoint)=>a.x*b.x+a.y*b.y;
const length=(p:DeckPoint)=>Math.hypot(p.x,p.y);
const point=(a:DeckPoint,u:DeckPoint,t:number)=>({x:a.x+u.x*t,y:a.y+u.y*t});

/** A positive-length, collinear edge intersection is an actual common
 * vertical face. Area intersection would instead count overlapping lumber.
 * Keep distinct physical framing IDs; never infer bearing from proximity. */
export function directNailerContacts(piece:DeckFinishSupportPiece,framing:readonly FramingCut[]):Contact[]{
 const dir=sub(piece.to,piece.from),len=length(dir);if(len<EPS)return [];
 const axis={x:dir.x/len,y:dir.y/len};
 const normal={x:-axis.y,y:axis.x};
 const out:Contact[]=[];
 for(let i=0;i<piece.corners.length;i++){
  const a=piece.corners[i],b=piece.corners[(i+1)%piece.corners.length],d=sub(b,a),n=length(d);if(n<EPS)continue;
  const u={x:d.x/n,y:d.y/n};
  for(const f of framing){
   for(let j=0;j<f.footprint.length;j++){
    const c=f.footprint[j],e=f.footprint[(j+1)%f.footprint.length];
    if(Math.abs(cross(sub(c,a),u))>EPS||Math.abs(cross(sub(e,a),u))>EPS)continue;
    const p=dot(sub(c,a),u),q=dot(sub(e,a),u),lo=Math.max(0,Math.min(p,q)),hi=Math.min(n,Math.max(p,q));
    if(hi-lo<EPS)continue;
    const start=point(a,u,lo),end=point(a,u,hi),middle=point(a,u,(lo+hi)/2);
    const v=dot(sub(middle,piece.from),normal),side=Math.abs(dot(u,axis))<.5||Math.abs(v)<EPS?0:v<0?-1:1;
    const x=dot(sub(start,piece.from),axis),y=dot(sub(end,piece.from),axis);
    out.push({partId:f.id,a:start,b:end,side,lo:Math.min(x,y),hi:Math.max(x,y)});
   }
  }
 }
 // De-duplicate coincident contact fragments without multiplying fasteners.
 return out.filter((x,i)=>!out.slice(0,i).some(y=>x.partId===y.partId&&((length(sub(x.a,y.a))<EPS&&length(sub(x.b,y.b))<EPS)||(length(sub(x.a,y.b))<EPS&&length(sub(x.b,y.a))<EPS))));
}
function covers(intervals:Contact[],len:number){let end=0;for(const s of [...intervals].sort((a,b)=>a.lo-b.lo)){if(s.lo>end+EPS)return false;end=Math.max(end,s.hi);}return end>=len-EPS;}

/** Owner's direct-attachment detail: no purchased lowered carriers. Only
 * actual touching framing faces generate attachment stations. Non-continuous
 * side contact is explicitly a review blocker; no unsupported alternate load
 * path is silently introduced. Screws are allowance only, not hole centers. */
export function planDirectFinishSupport(pieces:readonly DeckFinishSupportPiece[],framing:readonly FramingCut[]):{
 carriers:FinishSupportCarrier[];carrierStock:DeckFinishSupportStock[];connections:FinishSupportConnection[];attachmentScrews:number;issues:string[];notes:string[];
}{
 const connections:FinishSupportConnection[]=[],issues:string[]=[],notes:string[]=[];
 for(const piece of pieces){
  const faces=directNailerContacts(piece,framing),len=length(sub(piece.to,piece.from));
  if(!covers(faces.filter(f=>f.side===-1),len)||!covers(faces.filter(f=>f.side===1),len)||new Set(faces.map(f=>f.partId)).size<2){
   issues.push(`${piece.id}: direct flat-nailer does not have continuous opposing framing faces for its full cut; provide a reviewed backing/attachment detail before ordering.`);
  }
  faces.forEach((f,i)=>{const d=sub(f.b,f.a),n=length(d),u={x:d.x/n,y:d.y/n},count=Math.max(1,Math.ceil(n/MAX_ALLOWANCE_STATION-EPS));
   for(let j=0;j<count;j++){const p=point(f.a,u,n*(j+.5)/count);connections.push({id:`${piece.id}-${f.partId}-${i+1}-${j+1}`,kind:'flat-nailer-direct',partIds:[piece.id,f.partId],point:p,elevationOffsetFt:-THICKNESS/2,screws:2});}
  });
 }
 if(pieces.length)notes.push('Owner direct-attachment method: fit flat nailers between actual joist/rim faces; no lowered carriers included. Two screws per measured attachment station at no more than 12 in along shared faces are a preliminary estimating allowance only. Review fastener type, edge distance, embedment, loads and any incomplete opposing-side contact before fabrication.');
 return {carriers:[],carrierStock:[],connections,attachmentScrews:connections.reduce((n,c)=>n+c.screws,0),issues,notes};
}
