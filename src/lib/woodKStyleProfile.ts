/** Nominal 6 in seamless K-style reference section, dimensioned envelope and
 * approximate intermediate curve stations traced from Garrety Manufacturing's
 * 6K detail: https://garretymfg.com/wp-content/uploads/drawings/6Kgutter.pdf
 * Not a supplier-specific fabrication die or hydraulic capacity rating. */
export type GutterPoint=[number,number];
export const K_STYLE_REFERENCE='https://garretymfg.com/wp-content/uploads/drawings/6Kgutter.pdf';
const TRACE:GutterPoint[]=[[0,5],[0,.22],[.03,.09],[.12,.02],[.25,0],[3.62,0],[3.78,.04],[3.85,.16],[3.85,.55],[4.02,.73],[4.26,.88],[4.49,1.16],[4.68,1.56],[4.87,2.13],[5.03,2.67],[5.27,3.19],[5.55,3.55],[5.77,3.74],[6,3.84],[6,4.30],[5.96,4.45],[5.84,4.5],[5.38,4.5],[5.25,4.43],[5.27,4.34],[5.43,4.27]];
export function woodKStyleProfile(widthIn:number,thicknessIn:number){
 const scale=widthIn/6,outer=TRACE.map(([x,y])=>[x*scale,y*scale] as GutterPoint),normal=(a:GutterPoint,b:GutterPoint)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])/d,(b[0]-a[0])/d] as GutterPoint;};
 const inner=outer.map((p,i)=>{const n0=normal(outer[Math.max(0,i-1)],outer[Math.max(1,i)]),n1=normal(outer[Math.min(i,outer.length-2)],outer[Math.min(i+1,outer.length-1)]),dot=n0[0]*n1[0]+n0[1]*n1[1],factor=thicknessIn/Math.max(.4,1+dot);return [p[0]+(n0[0]+n1[0])*factor,p[1]+(n0[1]+n1[1])*factor] as GutterPoint;});
 const outside=Math.max(...outer.map(([x])=>x));
 const endPlateStations=outer.reduce((last,[x],i)=>x===outside?i+1:last,0);
 return {endPlateStations,section:[...outer,...inner.reverse()].map(([x,y])=>[x/12,y/12] as GutterPoint),widthFt:widthIn/12,backHeightFt:5*scale/12,bottomWidthFt:3.85*scale/12};
}
