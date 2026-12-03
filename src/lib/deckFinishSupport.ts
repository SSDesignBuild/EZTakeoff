import type { DeckModel } from './deckModel';
import type { DeckPoint } from './types';
import { planMiteredPictureFrames,openPictureFrameMiterGaps,planVisiblePictureFrameMiterSeams } from './deckMiterGeometry';
import { clipDeckFace, subtractDeckFace, mergeDeckFaces, deckFaceArea, triangulateDeckFace, type DeckFacePoint } from './deckSurfaceClipping';
import { stockBoardSegments } from './finishStockGeometry';
import { packSkirtCuts } from './deckSkirting';
import { planJoistCuts,planRimPlies,framingDepthFt,FRAMING_PLY_FT } from './constructionFraming';
import { planDirectFinishSupport } from './deckFinishSupportDirect';
import { planFinishSupportCarriers,type FinishSupportCarrier,type FinishSupportConnection } from './deckFinishSupportCarriers';

export type FinishSupportLumber='2x6'|'2x8'|'2x10'|'2x12';
export interface DeckFinishSupportPiece {
  id:string;kind:'picture-frame'|'breaker';sourceIds:string[];bayId:string;
  from:DeckPoint;to:DeckPoint;corners:DeckPoint[];
  lengthFt:number;widthFt:number;thicknessFt:number;
  nominalSize:FinishSupportLumber;stockWidthFt:number;
}
export interface DeckFinishSupportStock {
  nominalSize:FinishSupportLumber|'2x4';stockLengthFt:number;quantity:number;
  cutIds:string[];cutLengthsFt:number[];
}
export interface DeckFinishSupportPlan {
  pieces:DeckFinishSupportPiece[];stock:DeckFinishSupportStock[];
  carriers:FinishSupportCarrier[];carrierStock:DeckFinishSupportStock[];
  connections:FinishSupportConnection[];attachmentScrews:number;
  totalLinearFt:number;coveredAreaSqFt:number;issues:string[];notes:string[];
}
type SupportModel=Pick<DeckModel,'points'|'edgeSegments'|'joistDirection'|'joistPositions'|
  'pictureFrameSegments'|'pictureFrameCount'|'breakerBoardCount'|'breakerBoardPositions'> &
  Partial<Pick<DeckModel,'pictureFrameFaceFts'|'breakerFaceFts'|'fasciaThicknessFt'|'houseEdgeIndices'|'pictureFrameHouseSide'>> & {joistSize?:string;finishSupportMethod?:'direct'|'lowered-carriers'};
type Zone={kind:DeckFinishSupportPiece['kind'];id:string;face:DeckFacePoint[];direction:DeckFacePoint};
export const FINISH_SUPPORT_THICKNESS_FT=1.5/12;
/** Backing for adjacent field-board ends, separate from a structural bearing specification. */
export const FINISH_SUPPORT_FIELD_END_BACKING_FT=1.5/12;
const LUMBER:readonly {size:FinishSupportLumber;widthFt:number}[]=[
  {size:'2x6',widthFt:5.5/12},{size:'2x8',widthFt:7.25/12},
  {size:'2x10',widthFt:9.25/12},{size:'2x12',widthFt:11.25/12},
];
const eps=1e-7;
const supportLumber=(size:string|undefined)=>LUMBER.find(lumber=>lumber.size===size)??LUMBER[1];
const finishWidth=(count:number,widths:number|readonly number[]=5.5/12)=>
  Array.from({length:Math.min(3,count)},(_,i)=>typeof widths==='number'?widths:widths[i]??5.5/12)
    .reduce((sum,width)=>sum+width,0)+Math.max(0,Math.min(3,count)-1)*.125/12;

/** Set out straight rectangular backing bays with joist-stock widths and
 * fit the field joists between their fixed faces at the normal maximum OC. */
export function layoutFinishSupportJoists(model:Omit<SupportModel,'joistPositions'>,positions:number[],spacingFt:number):number[]{
  if(model.points.length!==4||model.edgeSegments.some(edge=>edge.orientation==='angled')||
    !(model.pictureFrameCount||model.breakerBoardCount))return positions;
  const axis=model.joistDirection==='vertical'?'x':'y';
  const min=Math.min(...model.points.map(p=>p[axis])),max=Math.max(...model.points.map(p=>p[axis]));
  const ply=FRAMING_PLY_FT,band=2*ply,bay=Math.min(supportLumber(model.joistSize).widthFt,spacingFt-ply);
  const anchors:number[]=[];
  const reserved:[number,number][]=[];
  for(const edge of model.pictureFrameSegments){
    if(Math.abs(edge.start[axis]-edge.end[axis])>eps||!model.pictureFrameCount)continue;
    const sign=Math.abs(edge.start[axis]-min)<eps?1:-1;
    const depth=finishWidth(model.pictureFrameCount,model.pictureFrameFaceFts)-
      (model.fasciaThicknessFt??.75/12)-.75/12+FINISH_SUPPORT_FIELD_END_BACKING_FT;
    const bays=Math.max(1,Math.ceil((depth-band-eps)/(bay+ply)));
    const far=edge.start[axis]+sign*(band-ply/2+(bay+ply)*bays);
    reserved.push([Math.min(edge.start[axis],far),Math.max(edge.start[axis],far)]);
    for(let i=1;i<=bays;i++)anchors.push(edge.start[axis]+sign*(band-ply/2+(bay+ply)*i));
  }
  for(const breaker of model.breakerBoardPositions){
    const width=finishWidth(model.breakerBoardCount,model.breakerFaceFts)+2*FINISH_SUPPORT_FIELD_END_BACKING_FT;
    const bays=Math.max(1,Math.ceil((width-ply-eps)/(bay+ply)));
    reserved.push([breaker-bays*(bay+ply)/2,breaker+bays*(bay+ply)/2]);
    for(let i=0;i<=bays;i++)anchors.push(breaker+(i-bays/2)*(bay+ply));
  }
  if(!anchors.length)return positions;
  anchors.sort((a,b)=>a-b);
  const required=anchors.filter((a,i)=>i===0||a-anchors[i-1]>eps);
  if(required[0]<min+band+ply/2-eps||required[required.length-1]>max-band-ply/2+eps||
    required.some((a,i)=>i>0&&a-required[i-1]<ply-eps))return positions;
  const existing=positions.filter(p=>p>=min+band+ply/2&&p<=max-band-ply/2&&
    !reserved.some(([lo,hi])=>p>lo-ply-eps&&p<hi+ply+eps));
  const limits=[min+band-ply/2,...required,...existing,max-band+ply/2].sort((a,b)=>a-b);
  return limits.slice(1).flatMap((high,i)=>{
    const low=limits[i],count=Math.max(1,Math.ceil((high-low-eps)/spacingFt));
    const middle=Array.from({length:count-1},(_,j)=>low+(high-low)*(j+1)/count);
    return i<limits.length-2?[...middle,high]:middle;
  });
}
const signedArea=(points:DeckPoint[])=>points.reduce((sum,p,i)=>{
  const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;
},0)/2;
function convexHull(points:DeckFacePoint[]):DeckFacePoint[]{
  const sorted=[...new Map(points.map(p=>[p[0]+','+p[1],p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a:DeckFacePoint,b:DeckFacePoint,c:DeckFacePoint)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const lower:DeckFacePoint[]=[],upper:DeckFacePoint[]=[];
  for(const p of sorted){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],p)<=eps)lower.pop();lower.push(p);}
  for(const p of [...sorted].reverse()){while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],p)<=eps)upper.pop();upper.push(p);}
  return lower.slice(0,-1).concat(upper.slice(0,-1));
}

/** Continuous flat nailers share the real finish footprints with 3D, CAD and
 * stock ordering. Upright rim/joist footprints are removed, so the nailer is
 * beside those members, never coincident with their top 1.5 inches. */
export function planDeckFinishSupport(model:SupportModel):DeckFinishSupportPlan {
  const pieces:DeckFinishSupportPiece[]=[],issues:string[]=[];
  if(model.points.length<3)return {pieces,stock:[],carriers:[],carrierStock:[],connections:[],attachmentScrews:0,totalLinearFt:0,coveredAreaSqFt:0,issues,notes:[]};
  const vertical=model.joistDirection==='vertical';
  const lumber=supportLumber(model.joistSize);
  const uv=(p:DeckFacePoint):DeckFacePoint=>vertical?p:[p[1],p[0]];
  const xy=(u:number,v:number):DeckFacePoint=>vertical?[u,v]:[v,u];
  const points=model.points.map(p=>uv([p.x,p.y]));
  const sign=signedArea(model.points)<0?-1:1;
  const scan=(u:number):Array<[number,number]>=>{
    const hits:number[]=[];
    points.forEach((p,i)=>{
      const q=points[(i+1)%points.length];
      if((p[0]<=u&&q[0]>u)||(q[0]<=u&&p[0]>u))
        hits.push(p[1]+(q[1]-p[1])*(u-p[0])/(q[0]-p[0]));
    });
    hits.sort((a,b)=>a-b);
    return hits.flatMap((v,i)=>i%2===0&&hits[i+1]>v?[[v,hits[i+1]] as [number,number]]:[]);
  };
  const zones:Zone[]=[];
  const frameFaces=model.pictureFrameFaceFts??5.5/12,fascia=model.fasciaThicknessFt??.75/12;
  const seams=planVisiblePictureFrameMiterSeams(model.points,model.pictureFrameSegments,model.pictureFrameCount,model.houseEdgeIndices??[],model.pictureFrameHouseSide??true,frameFaces,fascia);
  const frames=openPictureFrameMiterGaps(planMiteredPictureFrames(model.points,model.pictureFrameSegments,model.pictureFrameCount,frameFaces,.125/12,fascia),seams);
  for(const edge of model.pictureFrameSegments){
    const courses=frames.filter(frame=>frame.edgeIndex===edge.index);
    if(!courses.length)continue;
    // End borders already cross the normal joists. Side borders run with them.
    const parallel=vertical?edge.orientation==='vertical':edge.orientation==='horizontal';
    if(!parallel&&edge.orientation!=='angled')continue;
    const last=courses.reduce((a,b)=>a.course>b.course?a:b);
    const dx=edge.end.x-edge.start.x,dy=edge.end.y-edge.start.y,len=Math.hypot(dx,dy);
    const nx=-dy/len*sign,ny=dx/len*sign;
    const inner=(p:DeckFacePoint):DeckFacePoint=>[p[0]+nx*FINISH_SUPPORT_FIELD_END_BACKING_FT,
      p[1]+ny*FINISH_SUPPORT_FIELD_END_BACKING_FT];
    const backingPoints:DeckFacePoint[]=[
      [edge.start.x,edge.start.y],[edge.end.x,edge.end.y],...courses.flatMap(course=>course.corners),
      inner(last.corners[2]),inner(last.corners[3]),
    ];
    // Include the actual neighboring board's miter-end bearing strip. Using
    // its open-gap cut geometry closes both convex and inside-corner tips;
    // an idealized diagonal or a separate cosmetic corner patch does not.
    for(const adjacent of model.pictureFrameSegments){
      if(adjacent.index===edge.index)continue;
      const ax=adjacent.end.x-adjacent.start.x,ay=adjacent.end.y-adjacent.start.y,al=Math.hypot(ax,ay);
      if(al<eps)continue;
      for(const end of [0,1]){
        const vertex=end?adjacent.end:adjacent.start;
        if(![edge.start,edge.end].some(p=>Math.hypot(p.x-vertex.x,p.y-vertex.y)<eps))continue;
        for(const frame of frames.filter(f=>f.edgeIndex===adjacent.index)){
          const pair=end?[frame.corners[1],frame.corners[2]]:[frame.corners[0],frame.corners[3]],s=end?-1:1;
          backingPoints.push(...pair,...pair.map(p=>[p[0]+s*ax/al*FINISH_SUPPORT_FIELD_END_BACKING_FT,p[1]+s*ay/al*FINISH_SUPPORT_FIELD_END_BACKING_FT] as DeckFacePoint));
        }
      }
    }
    zones.push({kind:'picture-frame',id:'PF-E'+(edge.index+1),direction:[dx/len,dy/len],face:convexHull(backingPoints)});
  }
  const breakerCount=Math.max(0,Math.min(3,Math.floor(model.breakerBoardCount)));
  const breakerWidth=Array.from({length:breakerCount},(_,i)=>model.breakerFaceFts?.[i]??5.5/12).reduce((a,b)=>a+b,0)+Math.max(0,breakerCount-1)*.125/12;
  if(breakerCount)model.breakerBoardPositions.forEach((station,index)=>{
    const low=station-breakerWidth/2-FINISH_SUPPORT_FIELD_END_BACKING_FT;
    const high=station+breakerWidth/2+FINISH_SUPPORT_FIELD_END_BACKING_FT;
    const stops=[...new Set([low,high,...points.map(p=>p[0]).filter(u=>u>low+eps&&u<high-eps)])].sort((a,b)=>a-b);
    for(let i=0;i+1<stops.length;i++){
      const a=stops[i],b=stops[i+1],nudge=Math.min(1e-8,(b-a)/1000);
      const left=scan(a+nudge),right=scan(b-nudge);
      for(const [v0,v1] of scan((a+b)/2)){
        const mid=(v0+v1)/2;
        const first=left.find(([x,y])=>mid>=x-eps&&mid<=y+eps);
        const last=right.find(([x,y])=>mid>=x-eps&&mid<=y+eps);
        if(!first||!last)continue;
        zones.push({kind:'breaker',id:'BR-'+(index+1),direction:vertical?[0,1]:[1,0],
          face:[xy(a,first[0]),xy(b,last[0]),xy(b,last[1]),xy(a,first[1])]});
      }
    }
  });
  // Use the same installed plies as CAD/3D. Reconstructing generic rim strips
  // here would lose the staggered corner cuts and custom scribed ends.
  const rims=planRimPlies(model.points,model.edgeSegments);
  const joists=planJoistCuts(model.points,model.edgeSegments,model.joistDirection,model.joistPositions,rims);
  const framing=[...rims,...joists];
  const blockers=framing.flatMap(cut=>triangulateDeckFace(cut.footprint.map(p=>[p.x,p.y])));
  let freeFaces=triangulateDeckFace(model.points.map(p=>[p.x,p.y]));
  for(const blocker of blockers)freeFaces=freeFaces.flatMap(face=>subtractDeckFace(face,blocker));
  const bays=mergeDeckFaces(freeFaces).filter(face=>deckFaceArea(face)>.000001)
    .sort((a,b)=>Math.min(...a.map(p=>uv(p)[0]))-Math.min(...b.map(p=>uv(p)[0]))||Math.min(...a.map(p=>uv(p)[1]))-Math.min(...b.map(p=>uv(p)[1])))
    .map((face,index)=>({id:'FB-'+String(index+1).padStart(3,'0'),face}));
  const accepted:DeckFacePoint[][]=[];
  const acceptedBlockers:DeckFacePoint[][]=[];
  for(const zone of zones){
    // An angled perimeter nailer follows the perimeter, then stops at each
    // upright joist bay. Stock cut length is measured ALONG that nailer,
    // not along a world-axis bounding box.
    const [dx,dy]=zone.direction;
    const project=(p:DeckFacePoint):DeckFacePoint=>[p[0]*dy-p[1]*dx,p[0]*dx+p[1]*dy];
    const unproject=(u:number,v:number):DeckFacePoint=>[u*dy+v*dx,-u*dx+v*dy];
    const clipBand=(face:DeckFacePoint[],u0:number,u1:number,v0:number,v1:number)=>{
      let result=face.map(project);
      for(const [a,b] of [
        [[u0,v0],[u1,v0]],[[u1,v0],[u1,v1]],[[u1,v1],[u0,v1]],[[u0,v1],[u0,v0]],
      ] as [DeckFacePoint,DeckFacePoint][])result=clipDeckFace(result,a,b,true);
      return result.map(p=>unproject(p[0],p[1]));
    };
    for(const bay of bays){
      const triangles=triangulateDeckFace(bay.face);
      const touched=triangles.flatMap(triangle=>{
        let face=zone.face;
        for(let i=0;i<triangle.length;i++)face=clipDeckFace(face,triangle[i],triangle[(i+1)%triangle.length],true);
        return face.length>=3&&deckFaceArea(face)>.000001?[face]:[];
      });
      if(!touched.length)continue;
      // Fill the actual clear bay, rather than leave a narrow free-standing rip
      // beside the rim. Limit the length to the required finish/miter envelope.
      const touchedV=touched.flatMap(face=>face.map(p=>project(p)[1]));
      const bayU=bay.face.map(p=>project(p)[0]);
      // Parallel runs fill the clear bay. At angled edges, retain the actual
      // local finish envelope: extending a shallow diagonal across the entire
      // long bay would add unrelated framing beneath the middle of the deck.
      const parallelToJoists=Math.abs(vertical?zone.direction[0]:zone.direction[1])<eps;
      let faces=(parallelToJoists?triangles.map(face=>clipBand(face,Math.min(...bayU),Math.max(...bayU),Math.min(...touchedV),Math.max(...touchedV))):touched)
        .filter(face=>face.length>=3&&deckFaceArea(face)>.000001);
      for(const blocker of acceptedBlockers){
        faces=faces.flatMap(face=>subtractDeckFace(face,blocker));
        if(!faces.length)break;
      }
    for(const face of mergeDeckFaces(faces)){
      if(deckFaceArea(face)<.001)continue;
      const coords=face.map(project),lowU=Math.min(...coords.map(p=>p[0])),highU=Math.max(...coords.map(p=>p[0]));
      const lowV=Math.min(...coords.map(p=>p[1])),highV=Math.max(...coords.map(p=>p[1]));
      // Very wide residual bays become adjacent physical lumber strips.
      for(let u=lowU;u<highU-eps;u+=lumber.widthFt){
        const endU=Math.min(highU,u+lumber.widthFt);
        let v=lowV;
        for(const length of stockBoardSegments(highV-lowV)){
          const cut=clipBand(face,u,endU,v,v+length);v+=length;
          if(cut.length<3||deckFaceArea(cut)<.001)continue;
          const c=cut.map(project),u0=Math.min(...c.map(p=>p[0])),u1=Math.max(...c.map(p=>p[0]));
          const v0=Math.min(...c.map(p=>p[1])),v1=Math.max(...c.map(p=>p[1]));
          const width=u1-u0;
          if(width<.125/12||v1-v0<.1)continue;
          const from=unproject((u0+u1)/2,v0),to=unproject((u0+u1)/2,v1);
          const id='FS-'+String(pieces.length+1).padStart(3,'0');
          pieces.push({id,kind:zone.kind,sourceIds:[zone.id],bayId:bay.id,from:{x:from[0],y:from[1]},to:{x:to[0],y:to[1]},
            corners:cut.map(p=>({x:p[0],y:p[1]})),lengthFt:v1-v0,widthFt:width,
            thicknessFt:FINISH_SUPPORT_THICKNESS_FT,nominalSize:lumber.size,stockWidthFt:lumber.widthFt});
          accepted.push(cut);
          acceptedBlockers.push(...triangulateDeckFace(cut));
        }
      }
    }
    }
  }
  const stock:DeckFinishSupportStock[]=[];
  for(const lumber of LUMBER){
    const cuts=pieces.filter(piece=>piece.nominalSize===lumber.size).map(piece=>({
      id:piece.id,edgeIndex:-1,material:lumber.size,lengthFt:piece.lengthFt,
      location:piece.sourceIds.join(', '),
    }));
    const packed=packSkirtCuts(cuts,[8,12,16,20]);
    issues.push(...packed.issues);
    for(const length of [...new Set(packed.stock.map(board=>board.stockLengthFt))]){
      const boards=packed.stock.filter(board=>board.stockLengthFt===length);
      stock.push({nominalSize:lumber.size,stockLengthFt:length,quantity:boards.length,
        cutIds:boards.flatMap(board=>board.cuts.map(cut=>cut.id)),
        cutLengthsFt:boards.flatMap(board=>board.cuts.map(cut=>cut.lengthFt))});
    }
  }
  const useCarriers=model.finishSupportMethod==='lowered-carriers';
  const carrierPlan=useCarriers?planFinishSupportCarriers(pieces,bays,framing,model.joistDirection,framingDepthFt(model.joistSize??'2x8')):planDirectFinishSupport(pieces,framing);
  issues.push(...carrierPlan.issues);
  return {pieces,stock,...carrierPlan,totalLinearFt:pieces.reduce((sum,p)=>sum+p.lengthFt,0),
    coveredAreaSqFt:accepted.reduce((sum,face)=>sum+deckFaceArea(face),0),issues,
    notes:pieces.length?[
      'Pressure-treated flat nailers match the selected joist stock. Wide faces are horizontal and flush with the joist tops. Rectangular backing bays use full dressed widths where the joist spacing permits; fit irregular edges to the scheduled footprints.',
      ...(useCarriers?['Lowered transverse carrier blocks are explicitly selected; their depth fits within the joist cavity.']:[]),
      'Two exterior-grade screws per modeled attachment are an ordering allowance. Screw selection, embedment, narrow/custom cuts and connection capacity require the approved job detail; placement anchors are not drill-hole patterns.',
      ...(model.pictureFrameSegments.some(edge=>edge.orientation==='angled')?
        ['Angled picture-frame nailers are cut to the shared polygon inside each joist bay. Confirm compound end cuts and connection details; their actual cut stock is included.']:[]),
      '8/12/16/20-ft lumber stock is optimized with 1/8-in kerf and 1/4-in end trim. Each scheduled rip remains a physical piece; narrow rip leftovers are not assumed reusable.',
      ...carrierPlan.notes,
    ]:[]};
}
