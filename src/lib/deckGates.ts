import type { MaterialItem } from './types';
import type { DeckModel } from './deckModel';
import {railVisualProducts} from '../data/visualCatalog';
/** S&S reference: exact retail model, conservative 66-lb regular-range envelope.
 * Manufacturer installation sheet requires exactly two TruClose hinges per gate.
 * Retail outer dimensions are nominal, not a drilling template. */
export const TRUCLOSE_GATE_HINGE={model:'50590',name:'D&D TruClose black self-closing gate hinge',widthIn:5.125,heightIn:3.75,depthIn:.5,pack:2,maxWeightLb:66,maxWidthFt:3,maxHeightFt:5,gapMinIn:11/32,gapMaxIn:7/8,
 url:'https://www.homedepot.com/p/204766323',guide:'https://images.thdstatic.com/catalog/pdfImages/28/28ca027e-a3a6-439c-a2c5-6a2ac9c2c1a0.pdf'} as const;
type Values=Record<string,string|number|boolean>;
export function guardGateHardwareReference(gate:DeckGate,values:Values={}){
 const family=railVisualProducts.find(p=>p.id===values.railingVisualId)?.family??(values.railingType==='wood'?'wood':values.railingType==='vinyl'?'vinyl':'unverified');
 const compatible=['wood','vinyl','pvc'].includes(family);
 const dimensionsFit=gate.widthFt<=TRUCLOSE_GATE_HINGE.maxWidthFt&&gate.heightFt<=TRUCLOSE_GATE_HINGE.maxHeightFt;
 const weightFit=gate.weightLb===undefined||(Number.isFinite(gate.weightLb)&&gate.weightLb>0&&gate.weightLb<=TRUCLOSE_GATE_HINGE.maxWeightLb);
 const selected=compatible&&dimensionsFit&&weightFit;
 return {selected,compatible,dimensionsFit,weightFit,hinges:2,
  name:selected?TRUCLOSE_GATE_HINGE.name+' (50590)':'Exterior self-closing gate hinge (approved model required)',
  reason:!compatible?'50590 is listed for wood/vinyl square posts; select a gate-system-approved hinge for this railing.':!dimensionsFit?'Gate exceeds the regular-range 5-ft high / 3-ft wide reference; select a correctly rated hinge pair.':!weightFit?'Gate weight is invalid or exceeds the 66-lb self-closing rating; select a correctly rated hinge pair.':gate.weightLb===undefined?'Confirm actual gate weight is no more than 66 lb and verify attachment/gap before ordering.':'Confirm mounting, gate gap, latch/stop and guard suitability before ordering.'};
}
export function effectiveGateWidth(gate:DeckGate,model?:Pick<DeckModel,'stairPlacements'|'edgeSegments'>){
 const stair=gate.placement==='stairs'?model?.stairPlacements.find(p=>p.edgeIndex===gate.edgeIndex):undefined;
 return stair?.width??gate.widthFt;
}

export interface DeckGate {
  id: string;
  label: string;
  heightFt: number;
  widthFt: number;
  /** Verified completed gate weight, if available. Unknown is not a load approval. */
  weightLb?:number;
  /** Placement on a real deck perimeter edge. Missing values are legacy drafts. */
  edgeIndex?:number;
  offsetFt?:number;
  placement?:'stairs'|'edge';
}
export interface GateHardwarePlan {
  gates: DeckGate[];
  hinges: number;
  slideBolts: number;
  caneBolts: number;
  materials: MaterialItem[];
  issues: string[];
  notes: string[];
}
export function parseDeckGates(raw: unknown): DeckGate[] {
  if(typeof raw!=='string' || !raw.trim())return [];
  try {
    const parsed: unknown=JSON.parse(raw);
    if(!Array.isArray(parsed))return [];
    return parsed.filter((value): value is Record<string,unknown>=>!!value && typeof value==='object')
      .map((g,i)=>({
        id:String(g.id??('gate-'+(i+1))),
        label:String(g.label??('Gate '+(i+1))),
        heightFt:Number(g.heightFt??4),
        widthFt:Number(g.widthFt??3),
        weightLb:g.weightLb===undefined||g.weightLb===null||g.weightLb===''?undefined:Number(g.weightLb),
        edgeIndex:g.edgeIndex===undefined?undefined:Number(g.edgeIndex),
        offsetFt:g.offsetFt===undefined?undefined:Number(g.offsetFt),
        placement:g.placement==='stairs'?'stairs':'edge' as const,
      }));
  }catch{return [];}
}
export function planDeckGateHardware(raw: unknown,values:Values={},model?:Pick<DeckModel,'stairPlacements'|'edgeSegments'>): GateHardwarePlan {
  const gates=parseDeckGates(raw).map(g=>({...g,widthFt:effectiveGateWidth(g,model)}));
  const issues:string[]=[],notes:string[]=[];
  const ids=new Set<string>();
  gates.forEach((gate,index)=>{
    if(ids.has(gate.id))issues.push('Gate '+(index+1)+': duplicate identifier.');
    ids.add(gate.id);
    if(!Number.isFinite(gate.heightFt)||gate.heightFt<=0||gate.heightFt>12)
      issues.push('Gate '+(index+1)+': specify a valid height in feet.');
    if(!Number.isFinite(gate.widthFt)||gate.widthFt<=0||gate.widthFt>12)
      issues.push('Gate '+(index+1)+': specify a valid width in feet.');
    if(gate.edgeIndex!==undefined&&(!Number.isInteger(gate.edgeIndex)||gate.edgeIndex<0))
      issues.push('Gate '+(index+1)+': choose a valid deck edge.');
    if(gate.offsetFt!==undefined&&(!Number.isFinite(gate.offsetFt)||gate.offsetFt<0))
      issues.push('Gate '+(index+1)+': specify a valid edge offset.');
  });
  const safe=gates.filter((g)=>Number.isFinite(g.heightFt)&&g.heightFt>0&&g.heightFt<=12&&Number.isFinite(g.widthFt)&&g.widthFt>0&&g.widthFt<=12);
  const tall=safe.filter((gate)=>gate.heightFt>4);
  const hinges=safe.length*2;
  const slideBolts=safe.length;
  const caneBolts=tall.length;
  const category='Deck gate hardware';
  const materials:MaterialItem[]=[];
  const refs=new Map<string,DeckGate[]>();
  safe.forEach(g=>{const ref=guardGateHardwareReference(g,values),group=refs.get(ref.name)??[];group.push(g);refs.set(ref.name,group);
    if(!ref.selected||g.weightLb===undefined)issues.push(g.label+': '+ref.reason);
  });
  for(const [name,group] of refs){const ref=guardGateHardwareReference(group[0],values);
    materials.push({name,category,quantity:group.length*2,unit:'ea',color:'Black',
      stockRecommendation:ref.selected?`${group.length} pair(s) of model 50590; verify gate system before purchase`:'Budget allowance only; confirm approved self-closing pair for actual gate material, size and weight',
      notes:'Two hinges per gate; never add a third TruClose hinge. '+(ref.selected?`66-lb self-closing rating per pair; gap 11/32 to 7/8 in. ${TRUCLOSE_GATE_HINGE.url}. `:'')+group.map(g=>g.label+': '+guardGateHardwareReference(g,values).reason).join(' · ')});
  }
  if(slideBolts) materials.push({
    name:'Exterior slide bolt for gate',category,quantity:slideBolts,unit:'ea',
    stockRecommendation:'Exterior-duty slide bolt matching gate/latch design',
    notes:'1 slide bolt per gate as an allowance; not proof of automatic latching or guard/pool compliance. '+safe.map((g)=>g.label).join(', '),
  });
  if(caneBolts) materials.push({
    name:'Exterior cane bolt for gate over 4 ft',category,quantity:caneBolts,unit:'ea',
    stockRecommendation:'Exterior-duty cane bolt with compatible ground/receiver socket',
    notes:'1 cane bolt for each gate taller than 4 ft. '+tall.map((g)=>g.label).join(', '),
  });
  if(safe.length)notes.push('Gate hardware covers hinges, slide bolts and cane bolts. Confirm gate frame, size, hinge load capacity, attachment, clearance, safety requirements and any interruption to adjacent railing panels before ordering.');
  return {gates,hinges,slideBolts,caneBolts,materials,issues,notes};
}
