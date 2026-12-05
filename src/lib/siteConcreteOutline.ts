import type { DeckPoint } from './types';

const EPS=1e-7;
const distance=(a:DeckPoint,b:DeckPoint)=>Math.hypot(a.x-b.x,a.y-b.y);

export interface SlabCorner extends DeckPoint {
  /** Signed distance in feet from the straight edge to its curved midpoint. */
  bowFt?:number;
  /** Explicit quadratic control preserves an edge exactly when it is split. */
  curveControl?:DeckPoint;
  /** Distance trimmed along both neighboring edges for this rounded corner. */
  roundFt?:number;
}
const lerp=(a:DeckPoint,b:DeckPoint,t:number):DeckPoint=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
export function slabEdgeControl(a:SlabCorner,b:DeckPoint):DeckPoint|null {
  if(a.curveControl)return a.curveControl;
  if(!a.bowFt)return null;
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  return length?{x:(a.x+b.x)/2-2*a.bowFt*dy/length,
    y:(a.y+b.y)/2+2*a.bowFt*dx/length}:null;
}
export function slabEdgePoint(a:SlabCorner,b:DeckPoint,t:number):DeckPoint {
  const control=slabEdgeControl(a,b);
  if(!control)return lerp(a,b,t);
  const first=lerp(a,control,t),second=lerp(control,b,t);
  return lerp(first,second,t);
}
export function slabEdgeBowFt(a:SlabCorner,b:DeckPoint):number {
  const mid=slabEdgePoint(a,b,.5),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  return length?((mid.y-a.y)*dx-(mid.x-a.x)*dy)/length:0;
}
export function slabEdgeLength(a:SlabCorner,b:DeckPoint):number {
  if(!slabEdgeControl(a,b))return distance(a,b);
  let length=0,prior:DeckPoint=a;
  for(let i=1;i<=64;i++){const next=slabEdgePoint(a,b,i/64);length+=distance(prior,next);prior=next;}
  return length;
}
function edgeParameterAtDistance(a:SlabCorner,b:DeckPoint,fromEnd:boolean,offsetFt:number):number {
  const samples=slabEdgeControl(a,b)?64:1,points=Array.from({length:samples+1},(_,i)=>slabEdgePoint(a,b,i/samples));
  const lengths=points.slice(1).map((point,i)=>distance(point,points[i]));
  const total=lengths.reduce((sum,value)=>sum+value,0);
  let remaining=Math.max(0,Math.min(offsetFt,total));
  if(fromEnd){
    for(let i=lengths.length-1;i>=0;i--){
      if(remaining<=lengths[i])return (i+1-remaining/Math.max(lengths[i],EPS))/samples;
      remaining-=lengths[i];
    }
    return 0;
  }
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i])return (i+remaining/Math.max(lengths[i],EPS))/samples;
    remaining-=lengths[i];
  }
  return 1;
}
export function maxSlabCornerRoundFt(corners:readonly SlabCorner[],index:number):number {
  if(corners.length<3)return 0;
  const prev=corners[(index-1+corners.length)%corners.length],point=corners[index],next=corners[(index+1)%corners.length];
  return .9*Math.min(slabEdgeLength(prev,point),slabEdgeLength(point,next));
}
export function slabCornerSetout(corners:readonly SlabCorner[],index:number){
  const count=corners.length,prev=corners[(index-1+count)%count],point=corners[index],next=corners[(index+1)%count];
  const trimFt=Math.max(0,Math.min(point.roundFt??0,maxSlabCornerRoundFt(corners,index)));
  const incomingT=trimFt?edgeParameterAtDistance(prev,point,true,trimFt):1;
  const outgoingT=trimFt?edgeParameterAtDistance(point,next,false,trimFt):0;
  return {point:{x:point.x,y:point.y},incoming:slabEdgePoint(prev,point,incomingT),
    outgoing:slabEdgePoint(point,next,outgoingT),incomingT,outgoingT,trimFt};
}
/** De Casteljau subdivision keeps the exact curve and its existing end settings. */
export function slabEdgeSplitParameter(corners:readonly SlabCorner[],index:number,preferred=.25):number {
  const a=corners[index],b=corners[(index+1)%corners.length];
  const first=(a.roundFt??0)/.9,last=(b.roundFt??0)/.9;
  const minT=first?edgeParameterAtDistance(a,b,false,first):0;
  const maxT=last?edgeParameterAtDistance(a,b,true,last):1;
  return Math.min(maxT,Math.max(minT,preferred));
}
export function splitSlabEdge(corners:readonly SlabCorner[],index:number,t=.25):SlabCorner[] {
  if(corners.length<3||corners.length>=128||index<0||index>=corners.length||t<=0||t>=1)return [...corners];
  const a=corners[index],b=corners[(index+1)%corners.length],control=slabEdgeControl(a,b);
  t=slabEdgeSplitParameter(corners,index,t);
  if(t<=EPS||t>=1-EPS)return [...corners];
  const next=[...corners];
  if(control){
    const first=lerp(a,control,t),second=lerp(control,b,t),middle=lerp(first,second,t);
    next[index]={...a,curveControl:first};
    delete next[index].bowFt;
    next.splice(index+1,0,{...middle,curveControl:second});
  }else next.splice(index+1,0,lerp(a,b,t));
  return next;
}
export function slabOutline(corners:SlabCorner[]):DeckPoint[] {
  if(corners.length<3)return corners.map(point=>({x:point.x,y:point.y}));
  const setouts=corners.map((_,i)=>slabCornerSetout(corners,i));
  const outline:DeckPoint[]=[];
  corners.forEach((a,i)=>{
    const b=corners[(i+1)%corners.length],corner=setouts[i],next=setouts[(i+1)%corners.length];
    if(corner.trimFt){
      outline.push(corner.incoming);
      const segments=Math.max(8,Math.min(32,Math.ceil(corner.trimFt*12)));
      for(let j=1;j<=segments;j++){
        const t=j/segments,first=lerp(corner.incoming,corner.point,t),second=lerp(corner.point,corner.outgoing,t);
        outline.push(lerp(first,second,t));
      }
    }else outline.push(corner.point);
    const control=slabEdgeControl(a,b);
    if(control){
      const bow=Math.abs(slabEdgeBowFt(a,b)),segments=Math.min(128,Math.max(8,Math.ceil(Math.sqrt(bow*1024))));
      for(let j=1;j<segments;j++){
        const t=corner.outgoingT+(next.incomingT-corner.outgoingT)*j/segments;
        outline.push(slabEdgePoint(a,b,t));
      }
    }
  });
  return outline;
}
export function translateSlabCorners(corners:readonly SlabCorner[],axis:'x'|'y',originFt:number):SlabCorner[] {
  const delta=originFt-Math.min(...corners.map(point=>point[axis]));
  return corners.map(point=>({...point,[axis]:point[axis]+delta,
    ...(point.curveControl?{curveControl:{...point.curveControl,[axis]:point.curveControl[axis]+delta}}:{})}));
}
