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
