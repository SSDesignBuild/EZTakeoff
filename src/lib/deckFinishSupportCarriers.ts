import type { DeckPoint } from './types';
import type { FramingCut } from './constructionFraming';
import type { DeckFinishSupportPiece,DeckFinishSupportStock } from './deckFinishSupport';
import { clipDeckFace,mergeDeckFaces,triangulateDeckFace,deckFaceArea,type DeckFacePoint } from './deckSurfaceClipping';
import { packSkirtCuts } from './deckSkirting';

export const FINISH_SUPPORT_REFERENCE_URL='https://assets.timbertech.com/content/dam/wp-content/TimberTech-DIY-Resources-Chapter-5-Picture-Framing-Installation-for-decking.pdf';
export const FINISH_SUPPORT_SCREW_NAME='Exterior-grade flat-support attachment screws';
export interface FinishSupportCarrier {
  id:string;bayId:string;kind:'picture-frame'|'breaker';sourceIds:string[];
  from:DeckPoint;to:DeckPoint;corners:DeckPoint[];lengthFt:number;widthFt:number;
  depthFt:number;topOffsetFt:number;nominalSize:'2x4'|'2x6';supportedPieceIds:string[];
}
export interface FinishSupportConnection {
  id:string;kind:'flat-support-bearing'|'support-carrier-end'|'flat-nailer-direct';partIds:string[];
  point:DeckPoint;elevationOffsetFt:number;screws:2;
}
type P=DeckFacePoint;
const EPS=1e-7,THICKNESS=1.5/12,MAX_STATION=1;
const signedArea=(face:readonly P[])=>face.reduce((n,p,i)=>{const q=face[(i+1)%face.length];return n+p[0]*q[1]-q[0]*p[1];},0)/2;
function intersection(a:readonly P[],b:readonly P[]):P[]{
  const clip=signedArea(b)<0?[...b].reverse():b;let face=[...a];
  for(let i=0;i<clip.length&&face.length;i++)face=clipDeckFace(face,clip[i],clip[(i+1)%clip.length],true);
  return face;
}
function regions(a:readonly P[],b:readonly P[]):P[][]{
  return mergeDeckFaces(triangulateDeckFace(a).flatMap(x=>triangulateDeckFace(b).map(y=>intersection(x,y)))
    .filter(face=>face.length>=3&&deckFaceArea(face)>EPS));
}
function centroid(face:readonly P[]):DeckPoint{
  const a=signedArea(face);let x=0,y=0;
  for(let i=0;i<face.length;i++){const p=face[i],q=face[(i+1)%face.length],c=p[0]*q[1]-q[0]*p[1];x+=(p[0]+q[0])*c;y+=(p[1]+q[1])*c;}
  return Math.abs(a)>EPS?{x:x/(6*a),y:y/(6*a)}:{x:face[0][0],y:face[0][1]};
}
function insideCentroid(face:readonly P[]):DeckPoint{
  // A centroid of the largest constituent triangle is inside even a concave
  // clipped contact. A bounding-box midpoint is not a physical anchor.
  const triangles=triangulateDeckFace(face).sort((a,b)=>deckFaceArea(b)-deckFaceArea(a));
  return centroid(triangles[0]??face);
}
function sharedEnd(a:DeckPoint[],b:DeckPoint[],horizontal:boolean):{point:DeckPoint;length:number}|undefined{
  let best:{point:DeckPoint;length:number}|undefined;
  for(let i=0;i<a.length;i++){
    const p=a[i],q=a[(i+1)%a.length],dx=q.x-p.x,dy=q.y-p.y,l=Math.hypot(dx,dy);
    if(l<EPS)continue;
    // The carrier axis crosses the joist bay. Its cut ends meet upright
    // framing; a parallel long edge against an end rim is not another end.
    if(Math.abs(horizontal?dy:dx)/l<.1)continue;
    const ux=dx/l,uy=dy/l;
    for(let j=0;j<b.length;j++){
      const r=b[j],s=b[(j+1)%b.length];
      if(Math.abs((r.x-p.x)*uy-(r.y-p.y)*ux)>EPS||Math.abs((s.x-p.x)*uy-(s.y-p.y)*ux)>EPS)continue;
      const c=(r.x-p.x)*ux+(r.y-p.y)*uy,d=(s.x-p.x)*ux+(s.y-p.y)*uy;
      const lo=Math.max(0,Math.min(c,d)),hi=Math.min(l,Math.max(c,d));
      if(hi-lo>EPS&&(!best||hi-lo>best.length))best={point:{x:p.x+ux*(lo+hi)/2,y:p.y+uy*(lo+hi)/2},length:hi-lo};
    }
  }
  return best;
}

/** Lowered, transverse blocks are physical members, not a connection-capacity
 * assumption. Their upper face seats the continuous flat nailer. End and
 * splice blocks are requested before intermediate blocks to retain bearing. */
export function planFinishSupportCarriers(pieces:readonly DeckFinishSupportPiece[],
  bays:readonly {id:string;face:P[]}[],framing:readonly FramingCut[],joistDirection:'vertical'|'horizontal',joistDepthFt:number):{
    carriers:FinishSupportCarrier[];carrierStock:DeckFinishSupportStock[];connections:FinishSupportConnection[];
    attachmentScrews:number;issues:string[];notes:string[];
  }{
  const carriers:FinishSupportCarrier[]=[],carrierStock:DeckFinishSupportStock[]=[],connections:FinishSupportConnection[]=[],issues:string[]=[],notes:string[]=[];
  const section=([{size:'2x6',depth:5.5/12},{size:'2x4',depth:3.5/12}] as const).find(s=>s.depth+THICKNESS<=joistDepthFt+EPS);
  if(!pieces.length)return {carriers,carrierStock,connections,attachmentScrews:0,issues,notes};
  if(!section){issues.push('Selected joist depth leaves insufficient room for a dressed 2x4 carrier below the 1.5-in flat support. Supply an approved shallow support detail.');return {carriers,carrierStock,connections,attachmentScrews:0,issues,notes};}
  const vertical=joistDirection==='vertical',uv=(p:P):P=>vertical?p:[p[1],p[0]],xy=(u:number,v:number):P=>vertical?[u,v]:[v,u];
  for(const bay of bays){
    const supported=pieces.filter(p=>p.bayId===bay.id);if(!supported.length)continue;
    const coords=bay.face.map(uv),minU=Math.min(...coords.map(p=>p[0])),maxU=Math.max(...coords.map(p=>p[0]));
    const minV=Math.min(...coords.map(p=>p[1])),maxV=Math.max(...coords.map(p=>p[1]));
    const requests:number[]=[],endBands:Array<[number,number]>=[];
    for(const piece of supported){
      const face=piece.corners.map(p=>[p.x,p.y] as P),dx=piece.to.x-piece.from.x,dy=piece.to.y-piece.from.y,l=Math.hypot(dx,dy),ux=dx/l,uy=dy/l;
      const local=face.map(p=>p[0]*ux+p[1]*uy),lo=Math.min(...local),hi=Math.max(...local);
      const clipEnd=(low:number,high:number)=>{
        const across=face.map(p=>-p[0]*uy+p[1]*ux),a=Math.min(...across)-1,b=Math.max(...across)+1;
        const at=(u:number,v:number):P=>[ux*u-uy*v,uy*u+ux*v];
        return intersection(face,[at(low,a),at(high,a),at(high,b),at(low,b)]);
      };
      for(const end of [clipEnd(lo,Math.min(hi,lo+THICKNESS)),clipEnd(Math.max(lo,hi-THICKNESS),hi)]){
        if(end.length<3)continue;
        const endV=end.map(uv).map(p=>p[1]),low=Math.min(...endV),high=Math.max(...endV);
        // An angled end can span several transverse blocks. Cover its whole
        // end band rather than assume a single point supports the diagonal.
        endBands.push([low,high]);
      }
      const n=Math.max(1,Math.ceil((hi-lo)/MAX_STATION));
      for(let i=1;i<n;i++){
        const t=i/n,p={x:piece.from.x+dx*t,y:piece.from.y+dy*t};
        requests.push(vertical?p.y:p.x);
      }
    }
    // Shared 1.5-in stations keep every carrier a full dressed member. Do not
    // manufacture wafer-thin residual strips by subtracting near-coincident
    // requests from multiple picture-frame courses or diagonal cut ends.
    const count=Math.max(1,Math.floor((maxV-minV)/THICKNESS+EPS));
    const spare=Math.max(0,maxV-minV-count*THICKNESS);
    // A nonstandard bay length is not an integer number of dressed widths.
    // Put the residual gap away from end/splice bands, rather than shave a
    // carrier into a thin sliver or drop the block beneath a diagonal tip.
    const gapIndex=Array.from({length:count+1},(_,i)=>i).sort((a,b)=>{
      const overlap=(i:number)=>endBands.reduce((sum,[lo,hi])=>sum+Math.max(0,Math.min(minV+i*THICKNESS+spare,hi)-Math.max(minV+i*THICKNESS,lo)),0);
      return overlap(a)-overlap(b)||Math.abs(a-count/2)-Math.abs(b-count/2);
    })[0];
    const bins=Array.from({length:count},(_,i)=>minV+i*THICKNESS+(i>=gapIndex?spare:0));
    const selected=new Set<number>();
    for(const [i,low]of bins.entries())if(endBands.some(([a,b])=>b>low+EPS&&a<low+THICKNESS-EPS))selected.add(i);
    for(const v of requests){
      let best=0,distance=Infinity;
      for(const [i,low]of bins.entries()){
        const d=Math.max(low-v,v-(low+THICKNESS),0);
        if(d<distance){best=i;distance=d;}
      }
      selected.add(best);
    }
    let changed=true;
    while(changed){
      changed=false;const ordered=[...selected].sort((a,b)=>a-b);
      for(let i=1;i<ordered.length;i++)if(bins[ordered[i]]-bins[ordered[i-1]]>MAX_STATION+EPS){
        selected.add(Math.floor((ordered[i]+ordered[i-1])/2));changed=true;
      }
    }
    const windows=[...selected].sort((a,b)=>a-b).map(i=>bins[i]);
    for(const low of windows){
      const high=Math.min(maxV,low+THICKNESS);
      const band=[xy(minU-1,low),xy(maxU+1,low),xy(maxU+1,high),xy(minU-1,high)];
      const faces=regions(bay.face,band);
      for(const face of mergeDeckFaces(faces)){
        if(deckFaceArea(face)<1e-6)continue;
        const c=face.map(uv),u0=Math.min(...c.map(p=>p[0])),u1=Math.max(...c.map(p=>p[0])),v0=Math.min(...c.map(p=>p[1])),v1=Math.max(...c.map(p=>p[1]));
        if(u1-u0<.25/12||v1-v0<.01/12)continue;
        const touched=supported.filter(p=>regions(face,p.corners.map(q=>[q.x,q.y])).some(f=>deckFaceArea(f)>EPS));
        if(!touched.length)continue;
        const from=xy(u0,(v0+v1)/2),to=xy(u1,(v0+v1)/2),id='FC-'+String(carriers.length+1).padStart(3,'0');
        carriers.push({id,bayId:bay.id,kind:touched.some(p=>p.kind==='picture-frame')?'picture-frame':'breaker',
          sourceIds:[...new Set(touched.flatMap(p=>p.sourceIds))],from:{x:from[0],y:from[1]},to:{x:to[0],y:to[1]},
          corners:face.map(p=>({x:p[0],y:p[1]})),lengthFt:u1-u0,widthFt:v1-v0,depthFt:section.depth,topOffsetFt:-THICKNESS,
          nominalSize:section.size,supportedPieceIds:touched.map(p=>p.id)});
      }
    }
  }
  for(const carrier of carriers){
    const face=carrier.corners.map(p=>[p.x,p.y] as P);
    for(const pieceId of carrier.supportedPieceIds){
      const piece=pieces.find(p=>p.id===pieceId)!;
      const contacts=regions(face,piece.corners.map(p=>[p.x,p.y]));
      contacts.forEach((contact,i)=>connections.push({id:`${pieceId}-${carrier.id}-${i+1}`,kind:'flat-support-bearing',
        partIds:[pieceId,carrier.id],point:insideCentroid(contact),elevationOffsetFt:carrier.topOffsetFt,screws:2}));
    }
    const endSupports=[...framing.map(f=>({id:f.id,corners:f.footprint})),...carriers.filter(c=>c.id!==carrier.id)];
    const ends=endSupports.flatMap(s=>{const hit=sharedEnd(carrier.corners,s.corners,vertical);return hit?[{id:s.id,...hit}]:[];});
    for(const end of ends){
      // Each carrier/carrier joint is a single physical attachment.
      if(end.id.startsWith('FC-')&&end.id<carrier.id)continue;
      connections.push({id:`${carrier.id}-${end.id}`,kind:'support-carrier-end',partIds:[carrier.id,end.id],point:end.point,
        elevationOffsetFt:carrier.topOffsetFt-carrier.depthFt/2,screws:2});
    }
    if(ends.length<2)notes.push(`${carrier.id}: custom clipped carrier has fewer than two ordinary end faces; confirm its attachment to the adjacent framing in the approved job detail.`);
  }
  const packed=packSkirtCuts(carriers.map(c=>({id:c.id,edgeIndex:-1,material:c.nominalSize,lengthFt:c.lengthFt,
    location:`${c.bayId}; lowered carrier for ${c.supportedPieceIds.join(', ')}; ${c.widthFt*12} in plan thickness`})),[8,12,16,20]);
  issues.push(...packed.issues);
  for(const length of [...new Set(packed.stock.map(b=>b.stockLengthFt))]){
    const boards=packed.stock.filter(b=>b.stockLengthFt===length);
    carrierStock.push({nominalSize:section.size,stockLengthFt:length,quantity:boards.length,
      cutIds:boards.flatMap(b=>b.cuts.map(c=>c.id)),cutLengthsFt:boards.flatMap(b=>b.cuts.map(c=>c.lengthFt))});
  }
  return {carriers,carrierStock,connections,attachmentScrews:connections.reduce((n,c)=>n+c.screws,0),issues,notes};
}
