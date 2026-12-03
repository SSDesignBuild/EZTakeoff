import type {MaterialItem} from './types';
import type {WoodSolid,WoodValues} from './woodRoofModel';
import {packSkirtCuts,type SkirtCut} from './deckSkirting';
import {withMaterialCutPlan} from './materialCutPlan';
export const WOOD_FRAMING_SECTIONS=['2x6','2x8','2x10','2x12','6x6','8x8'] as const;
export function readWoodStock(v:WoodValues){
 const source=Object.fromEntries(WOOD_FRAMING_SECTIONS.map(k=>[k,String(v['woodStock'+k]??'').trim()]));
 const numeric=(raw:unknown,d:number,max:number)=>{const n=Number(raw??d);return Number.isFinite(n)&&n>=0&&n<=max?n:d;};
 return {source,kerfIn:numeric(v.woodSawKerfIn,.125,.5),trimIn:numeric(v.woodStockTrimIn,.25,12)};
}
/** Stock sizes belong to the selected lumber supplier, not PVC deck rules.
 * Never split a structural beam/rafter/post merely to make it fit stock. */
export function planWoodFramingStock(values:WoodValues,parts:WoodSolid[]){
 const d=readWoodStock(values),items:MaterialItem[]=[],issues:string[]=[],packed=new Set<string>();
 for(const section of WOOD_FRAMING_SECTIONS){const group=parts.filter(p=>p.section===section&&['post','beam','ridge','rafter','ledger','transfer-beam'].includes(p.kind));if(!group.length)continue;
  const input=d.source[section];if(!input){issues.push(`${section}: confirm available continuous framing stock lengths.`);continue;}
  const lengths=input.split(/[,;\s]+/).map(Number);if(lengths.some(n=>!Number.isFinite(n)||n<=0||n>80)){issues.push(`${section}: invalid supplier stock length list.`);continue;}
  const cuts:SkirtCut[]=group.map(p=>({id:p.id,edgeIndex:0,material:'finish',lengthFt:p.lengthFt,location:p.description}));
  const plan=packSkirtCuts(cuts,lengths,d.kerfIn,d.trimIn);if(plan.issues.length){issues.push(...plan.issues.map(i=>`${section}: ${i}; no unreviewed splice introduced.`));continue;}
  for(const len of [...new Set(plan.stock.map(b=>b.stockLengthFt))]){const boards=plan.stock.filter(b=>b.stockLengthFt===len);items.push(withMaterialCutPlan({name:`${section} x ${len} ft framing lumber`,category:'Wood roof / reviewed stock allowance',quantity:boards.length,unit:'ea',stockRecommendation:`${len} ft supplier stock; ${d.kerfIn} in kerf, ${d.trimIn} in trim`,notes:'Measured cut assignment. Confirm species, grade, treatment, actual purchase lengths, engineered splices and all load/connection details.'},boards,`Wood structure ${section}`,d.kerfIn,d.trimIn));for(const b of boards)for(const c of b.cuts)packed.add(c.id);}
 }
 return {items,issues,packed};
}
