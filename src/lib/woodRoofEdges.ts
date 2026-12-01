import type {MaterialItem} from './types';
import type {WoodPoint,WoodRoofFace,WoodValues,WoodRoofPlan} from './woodRoofModel';

/** Roof boundary inventory in model feet. Common ridge edges are deduplicated;
 * neither roof area nor roofing-piece counts are used as a trim proxy. */
export type WoodRoofEdgeRole='eave'|'rake'|'ridge'|'high-side'|'end-wall';
export interface WoodRoofEdge {
 id:string;role:WoodRoofEdgeRole;from:WoodPoint;to:WoodPoint;faceIds:string[];
 lengthFt:number;horizontalFt:number;tributaryPlanSqFt:number;
 sku?:string;stockFt?:number;lapFt?:number;cutsFt?:number[];stockPieces?:number;
 closureSides?:number;closurePieces?:number;closureKind?:'inside'|'outside';
 detail:string;
}
export interface WoodRoofEdgePlan {edges:WoodRoofEdge[];materials:MaterialItem[];issues:string[];notes:string[]}
const EPS=1e-7;
const dist=(a:WoodPoint,b:WoodPoint)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const same=(a:WoodPoint,b:WoodPoint)=>dist(a,b)<EPS;
/** Stock per uninterrupted edge, with laps at each joint. No assumed reuse
 * of offcuts or arbitrary end-lap between different edges. */
export function trimStockCuts(run:number,stock:number,lap:number):number[]|undefined {
 if(![run,stock,lap].every(Number.isFinite)||run<=EPS||stock<=EPS||lap<0||lap>=stock-EPS)return;
 const n=Math.max(1,Math.ceil((run-lap)/(stock-lap)-EPS));
 if(n>2000)return;
 const cuts=Array.from({length:n},(_,i)=>i===n-1?run-(n-1)*(stock-lap):stock);
 if(cuts.some(c=>c<=EPS||c>stock+EPS))return;
 return cuts;
}
export function planWoodRoofEdges(v:WoodValues,c:Pick<WoodRoofPlan['config'],'shape'|'mount'|'cover'|'metalProfile'|'pitch'|'gutter'>,faces:WoodRoofFace[]):WoodRoofEdgePlan {
 const edges:WoodRoofEdge[]=[],materials:MaterialItem[]=[],issues:string[]=[],notes:string[]=[];
 const master=c.cover==='metal'&&c.metalProfile.startsWith('MasterRib');
 for(const f of faces){
  const low=Math.min(...f.corners.map(p=>p[1])),high=Math.max(...f.corners.map(p=>p[1]));
  const area=f.areaSqFt/Math.hypot(1,c.pitch/12);
  for(let i=0;i<4;i++){
   const from=f.corners[i],to=f.corners[(i+1)%4],len=dist(from,to);
   if(len<=EPS)continue;
   const existing=edges.find(e=>(same(e.from,from)&&same(e.to,to))||(same(e.from,to)&&same(e.to,from)));
   if(existing){existing.faceIds.push(f.id);existing.role='ridge';existing.tributaryPlanSqFt=0;continue;}
   const level=Math.abs(from[1]-to[1])<EPS;
   const role:WoodRoofEdgeRole=!level?'rake':Math.abs(from[1]-low)<EPS?'eave':Math.abs(from[1]-high)<EPS&&c.mount!=='freestanding'?'end-wall':'high-side';
   edges.push({id:'WEG-'+String(edges.length+1).padStart(2,'0'),role,from:[...from],to:[...to],faceIds:[f.id],lengthFt:len,horizontalFt:Math.hypot(to[0]-from[0],to[2]-from[2]),tributaryPlanSqFt:role==='eave'?area:0,detail:''});
  }
 }
 const add=(name:string,qty:number,unit:string,basis:string,detail:string)=>{if(qty>0)materials.push({name,category:'Wood roof / edge trim',quantity:qty,unit,stockRecommendation:basis,notes:detail});};
 const sum=(e:WoodRoofEdge)=>`${e.id}; net run ${(e.lengthFt*12).toFixed(3)} in`;
 for(const e of edges){
  e.detail=e.role==='eave'?'Low roof edge; gutter catchment from horizontal roof area.':e.role==='rake'?'Sloping roof edge; length follows actual roof pitch.':e.role==='ridge'?'Shared ridge between both roof faces.':e.role==='end-wall'?'High roof edge at structural wall; counterflashing depends on substrate.':'Freestanding high-side roof termination.';
  if(!master)continue;
  // UCC Residential trim guide (Jul 2025), p3; MasterRib Installation
  // manual (Oct 2011), pp14,15,20,22,24. Published stock and lap dimensions
  // are specific to these details, not universal across other roof profiles.
  if(e.role==='eave'){e.sku='FT04 3 x 3 eave edge';e.stockFt=10;e.lapFt=0;e.closureKind='inside';e.closureSides=1;e.detail+=' Butt ends; one pancake-screw row at 12 in; continuous tape; inside closure.';}
  else if(e.role==='rake'){e.sku='PF02 residential rake';e.stockFt=10;e.lapFt=4/12;e.detail+=' 4 in end lap; two trim-screw rows at 12 in; continuous butyl tape.';}
  else if(e.role==='ridge'){e.sku='PF01 14 in ridge cap';e.stockFt=10.5;const lap=Number(v.woodMasterRibRidgeLapIn??0);if(Number.isFinite(lap)&&lap>0&&lap<24)e.lapFt=lap/12;e.closureKind='outside';e.closureSides=2;e.detail+=' Specify pitch; two outside closure runs; screws through ribs at 18 in per detail. End lap supplied separately.';}
  else if(e.role==='end-wall'){e.sku='PF08 end wall';e.stockFt=10;e.lapFt=4/12;e.closureKind='outside';e.closureSides=1;e.detail+=' Specify pitch; 4 in end lap; outside closure; wall fastener and counterflashing depend on substrate.';}
  else {e.detail+=' Select compatible high-side peak trim and lap/stock from supplier.';issues.push(`${e.id}: MasterRib high-side termination SKU, length and laps are unspecified.`);}
  if(e.stockFt!==undefined&&(e.lapFt!==undefined||e.lengthFt<=e.stockFt+EPS)){e.cutsFt=trimStockCuts(e.lengthFt,e.stockFt,e.lapFt??0);if(e.cutsFt){e.stockPieces=e.cutsFt.length;add(`Union MasterRib ${e.sku}`,e.stockPieces,'pieces',`${e.stockFt} ft stock; ${e.lapFt===undefined?'No joint on single piece':(e.lapFt*12).toFixed(2)+' in lap'}`,`${sum(e)}; cut lengths ${e.cutsFt.map(x=>(x*12).toFixed(3)+' in').join(', ')}; specify pitch ${c.pitch}:12.`);}else issues.push(`${e.id}: trim stock/lap geometry cannot cover run.`);}
  else if(e.stockFt!==undefined){issues.push(`${e.id}: ${e.sku} lap is unspecified. Net run measured; stock quantity withheld.`);}
  if(e.closureKind&&e.closureSides){e.closurePieces=Math.ceil(e.lengthFt/3-EPS)*e.closureSides;add(`MasterRib ${e.closureKind} foam closure (36 in)`,e.closurePieces,'pieces','36 in effective run',`${sum(e)}; ${e.closureSides} closure run(s). Verify panel end profile and closure selection.`);}
  if(e.sku)add('Butyl tape for MasterRib trim setout',e.lengthFt*(e.closureSides??1),'lin ft','Net sealant run; roll length and joint allowance separate',sum(e));
 }
 if(edges.length){
  if(master)notes.push('MasterRib edge schedule uses Union residential trim guide July 2025 p3 and installation manual October 2011 pp14,15,20,22,24. Verify the current detail, panel overhang, fold/profile, closure, lap and compatible fasteners for the selected substrate. Net runs follow the modeled roof boundary; panel projection beyond the substrate is not added. Trim fastening rows are specified; exact roof fastener quantities are not inferred without field/edge distances and attachment backing.');
  else issues.push('Roof edge runs are measured; select system-specific flashing, ridge/edge components, joints and fasteners for this roof covering. MasterRib rules are not applied to other products.');
  if(c.gutter)issues.push('Drainage areas are measured in horizontal projection per low eave. Gutter slope, outlet/downspout sizing and receiving discharge route remain project selections.');
 }
 return {edges,materials,issues,notes};
}
