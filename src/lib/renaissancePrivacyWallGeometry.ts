/**
 * Renaissance 2026 privacy wall sheet, pp 1-3. Tubes are 2 x 2in with
 * 0.040in wall, receiver U is 2.100 x 1.500in with 0.045in material,
 * spacers are 2 x 4 x 5/16in, with 2/4/6in CLEAR tube gaps.
 *
 * Pure planning only; supplier piece-stock lengths, engineering connections,
 * wind load, wall anchor and full attachment BOM need manufacturer approval.
 */
export type PrivacyWallClearGapIn=0|2|4|6;
export interface PrivacyTubeCourse{
  centerAboveBaseFt:number;
  lowerAboveBaseFt:number;
  upperAboveBaseFt:number;
}
export const PRIVACY_TUBE_OUTSIDE_IN=2;
export const PRIVACY_TUBE_WALL_IN=.040;
export const PRIVACY_RECEIVER_OUTSIDE_IN=2.1;
export const PRIVACY_RECEIVER_DEPTH_IN=1.5;
export const PRIVACY_RECEIVER_WALL_IN=.045;
export const PRIVACY_SPACER_HEIGHT_IN=4;
export const PRIVACY_SPACER_DEPTH_IN=5/16;
export const PRIVACY_SPACER_FASTENER='#10 x 3/4-inch hex';
export type PrivacyWallMount='center'|'inside'|'outside';
/** Shift a measured privacy assembly by 3 3/8 in from the cover-wall line.
 * The polygon edge winding supplies the true interior normal for irregular decks. */
export function offsetPrivacyWallRun<T extends {from:[number,number];to:[number,number];edgeIndex?:number}>(
 run:T,center:[number,number],mount:PrivacyWallMount,polygon?:{points:{x:number;y:number}[];edgeSegments:{index:number;start:{x:number;y:number};end:{x:number;y:number}}[]},
):T{
 if(mount==='center')return run;
 const dx=run.to[0]-run.from[0],dz=run.to[1]-run.from[1],length=Math.hypot(dx,dz);
 if(length<1e-8)return run;
 let nx=-dz/length,nz=dx/length,sign:number|undefined;
 if(polygon&&run.edgeIndex!==undefined){
  const edge=polygon.edgeSegments.find(item=>item.index===run.edgeIndex);
  const area=polygon.points.reduce((sum,p,index)=>{const q=polygon.points[(index+1)%polygon.points.length];return sum+p.x*q.y-q.x*p.y;},0);
  if(edge&&Math.abs(area)>1e-8){
   const ex=edge.end.x-edge.start.x,ez=edge.end.y-edge.start.y,edgeLength=Math.hypot(ex,ez)||1;
   const interiorX=(area>0?-ez:ez)/edgeLength,interiorZ=(area>0?ex:-ex)/edgeLength;
   sign=(nx*interiorX+nz*interiorZ)>=0?1:-1;
  }
 }
 if(sign===undefined){
  const midX=(run.from[0]+run.to[0])/2,midZ=(run.from[1]+run.to[1])/2;
  sign=(center[0]-midX)*nx+(center[1]-midZ)*nz>=0?1:-1;
 }
 const distance=(mount==='inside'?1:-1)*sign*(3.375/12);
 const ox=nx*distance,oz=nz*distance;
 return {...run,from:[run.from[0]+ox,run.from[1]+oz] as [number,number],to:[run.to[0]+ox,run.to[1]+oz] as [number,number]};
}
export function planPrivacyTubeCourses(heightFt:number,gapIn:PrivacyWallClearGapIn):PrivacyTubeCourse[]{
  if(!Number.isFinite(heightFt)||heightFt<=0||![2,4,6].includes(gapIn))return [];
  const tubeFt=PRIVACY_TUBE_OUTSIDE_IN/12,gapFt=gapIn/12;
  const bottomClearanceFt=1/12,topClearanceFt=1/12;
  const available=heightFt-bottomClearanceFt-topClearanceFt;
  if(available<tubeFt)return [];
  const count=Math.min(100,Math.floor((available+gapFt+1e-9)/(tubeFt+gapFt)));
  return Array.from({length:count},(_,i)=>{
    const lower=bottomClearanceFt+i*(tubeFt+gapFt);
    return {
      lowerAboveBaseFt:lower,
      centerAboveBaseFt:lower+tubeFt/2,
      upperAboveBaseFt:lower+tubeFt,
    };
  });
}
/** Use the lower soffit across the whole bay. The 3D receiver and CAD
 * elevation share the same course stack and tube end setback. */
export function planRenaissancePrivacyInfill(
  extent: NonNullable<ReturnType<typeof privacyWallExtent>>, gapIn: PrivacyWallClearGapIn,
) {
  const length = Math.hypot(extent.to[0] - extent.from[0], extent.to[1] - extent.from[1]);
  const height = Math.max(0, Math.min(extent.topFrom, extent.topTo) - .15 - extent.bottom);
  const courses = planPrivacyTubeCourses(height, gapIn);
  if (length < 1 || !courses.length) return null;
  return { length, height, courses, setback: Math.max(.105, PRIVACY_RECEIVER_DEPTH_IN / 12 + .02) };
}
/** T&C aluminum 1x5 slat concept within the measured opening. The selected
 * clear spacing is a design input; stock, anchors, wind spans and approved
 * actual extrusion dimensions remain supplier details. */
export function planTcAluminumSlatPrivacy(
 extent:NonNullable<ReturnType<typeof privacyWallExtent>>,gapIn:2|4|6,
){
 const length=Math.hypot(extent.to[0]-extent.from[0],extent.to[1]-extent.from[1]);
 const height=Math.min(extent.topFrom,extent.topTo)-extent.bottom;
 const faceFt=5/12,depthFt=1/12,clearanceFt=1/12;
 if(length<1||height<faceFt+2*clearanceFt||![2,4,6].includes(gapIn))return null;
 const courses:number[]=[];
 for(let center=extent.bottom+clearanceFt+faceFt/2;
     center+faceFt/2<=extent.bottom+height-clearanceFt+.00001 && courses.length<100;
     center+=faceFt+gapIn/12)courses.push(center);
 return {length,height,faceFt,depthFt,courses};
}
export function privacyWallHasDesign(sideGaps:Partial<Record<'front'|'left'|'right'|'rear',PrivacyWallClearGapIn>>|undefined){
  return !!sideGaps&&Object.values(sideGaps).some(g=>[2,4,6].includes(Number(g)));
}

/** Trim a concept wall inside the measured opening. Heights are relative to the finished deck.
 * The top cannot exceed the roof at either end. Partial receivers need approved support. */
export function privacyWallExtent(run:{from:[number,number];to:[number,number];topFrom:number;topTo:number},bottom:number,extent?:{startPct?:number;endPct?:number;bottomFt?:number;topFt?:number}){
 const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
 const safe=(n:number|undefined,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
 const a=clamp(safe(extent?.startPct,0),0,100)/100,b=clamp(safe(extent?.endPct,100),0,100)/100;
 const at=(t:number):[number,number]=>[run.from[0]+(run.to[0]-run.from[0])*t,run.from[1]+(run.to[1]-run.from[1])*t];
 const head=(t:number)=>run.topFrom+(run.topTo-run.topFrom)*t;
 const y=bottom+Math.max(0,safe(extent?.bottomFt,0)),ceiling=bottom+Math.max(0,safe(extent?.topFt,100));
 const topFrom=Math.min(head(a),ceiling),topTo=Math.min(head(b),ceiling);
 if(b<=a||Math.hypot(...at(b).map((v,i)=>v-at(a)[i]))<1||Math.min(topFrom,topTo)<=y+.25)return null;
 return {from:at(a),to:at(b),bottom:y,topFrom,topTo};
}

/** Measured nominal 1x6 wood slats, independent full-height end supports.
 * The user-specified post size/maximum bay is dimensional only, not an
 * approved guard, span or anchorage. Preserve independent guard by default. */
export function planWoodSlatPrivacy(run:{from:[number,number];to:[number,number];topFrom:number;topTo:number},deckY:number,gapIn:PrivacyWallClearGapIn,extent?:Parameters<typeof privacyWallExtent>[2],postSize:'4x4'|'6x6'='4x4',bayFt=6){
 const e=privacyWallExtent(run,deckY,extent);if(!e||![2,4,6].includes(gapIn))return null;
 const length=Math.hypot(e.to[0]-e.from[0],e.to[1]-e.from[1]),full=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
 const width=(postSize==='6x6'?5.5:3.5)/12,thickness=.75/12,face=5.5/12;
 if(length<=2*width+.1||!Number.isFinite(bayFt)||bayFt<=0)return null;
 const start=Math.hypot(e.from[0]-run.from[0],e.from[1]-run.from[1]);
 const at=(t:number):[number,number]=>[e.from[0]+(e.to[0]-e.from[0])*t/length,e.from[1]+(e.to[1]-e.from[1])*t/length];
 const head=(s:number)=>run.topFrom+(run.topTo-run.topFrom)*(start+s)/full;
 const n=Math.max(1,Math.ceil((length-width)/Math.min(12,Math.max(2,bayFt))));
 const posts=Array.from({length:n+1},(_,i)=>{const d=width/2+i*(length-width)/n;return {id:'WP-'+(i+1),point:at(d),stationFt:d,heightFt:Math.min(head(d-width/2),head(d+width/2))-deckY};});
 const slats:{id:string;from:[number,number];to:[number,number];centerY:number;lengthFt:number}[]=[];
 for(let i=0;i<n;i++){const a=posts[i].stationFt+width/2,b=posts[i+1].stationFt-width/2,top=Math.min(e.topFrom,e.topTo,head(a),head(b))-1/12;for(let y=e.bottom+1/12+face/2;y+face/2<=top+1e-8;y+=face+gapIn/12)if(b>a+.01)slats.push({id:'WS-'+(slats.length+1),from:at(a),to:at(b),centerY:y,lengthFt:b-a});}
 return {posts,slats,postSize,widthFt:width,faceFt:face,thicknessFt:thickness,extent:e};
}

/** A dimension-bound proposal cannot silently persist after panel edits. */
export function privacyGuardGeometryKey(run:Parameters<typeof planWoodSlatPrivacy>[0],deckY:number,gap:PrivacyWallClearGapIn,extent:Parameters<typeof privacyWallExtent>[2],postSize:'4x4'|'6x6'='4x4',bayFt=6,guardHeightIn=36){return JSON.stringify([run.from,run.to,run.topFrom,run.topTo,deckY,gap,extent??{},postSize,bayFt,guardHeightIn]);}
