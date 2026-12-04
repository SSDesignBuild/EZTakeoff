import {getDeckVisualProduct,getRailVisualProduct,selectableRailProducts} from '../data/visualCatalog';

type Values=Record<string,string|number|boolean>;
const text=(value:unknown)=>String(value??'');
export const lowerTierCustom=(values:Values)=>(values.multiTierEnabled===true||values.multiTierEnabled==='true')&&
  (values.lowerUseCustomSettings===true||values.lowerUseCustomSettings==='true');
export const lowerTierBoardFamily=(values:Values)=>text(lowerTierCustom(values)?values.lowerDeckingType??values.deckingType:values.deckingType);
export const lowerTierRailType=(values:Values)=>text(lowerTierCustom(values)?values.lowerRailingType??values.railingType:values.railingType);
export const lowerTierNeedsBoard=(values:Values)=>lowerTierCustom(values)&&lowerTierBoardFamily(values)!==text(values.deckingType);
export const lowerTierNeedsRail=(values:Values)=>lowerTierCustom(values)&&lowerTierRailType(values)!==text(values.railingType);

/** The historical lower tier inherits the main product unless its selected
 * family differs. A different family requires an explicit compatible SKU. */
export function selectedLowerBoard(values:Values):string|null{
  if(!lowerTierNeedsBoard(values))return text(values.deckingMaterial)||null;
  const selected=text(values.lowerDeckingMaterial);
  if(lowerTierBoardFamily(values)==='pressure-treated')
    return selected==='Pressure treated 5/4x6'?selected:null;
  if(lowerTierBoardFamily(values)==='composite'&&getDeckVisualProduct(selected))return selected;
  return null;
}
export function railProductForType(type:string){
  return selectableRailProducts.filter(style=>type==='wood'?style.family==='wood':
    type==='aluminum'?style.family==='metal':
    type==='vinyl-composite'?['vinyl','pvc','composite'].includes(style.family):false);
}
export function selectedLowerRail(values:Values){
  if(!lowerTierNeedsRail(values)){
    const style=getRailVisualProduct(values.railingVisualId);
    return {style,color:text(values.railingColor)||style.colors[0],infill:text(values.railingInfill)||style.infills[0]};
  }
  const style=railProductForType(lowerTierRailType(values)).find(p=>p.id===values.lowerRailingVisualId);
  if(!style)return null;
  const color=text(values.lowerRailingColor),infill=text(values.lowerRailingInfill);
  return style.colors.includes(color)&&style.infills.includes(infill as typeof style.infills[number])?
    {style,color,infill}:null;
}
export function lowerTierSelectionIssues(values:Values):string[]{
  const issues:string[]=[];
  if(lowerTierNeedsBoard(values)&&!selectedLowerBoard(values))
    issues.push('Lower deck uses a different decking family. Select its actual board product before pricing or client image export.');
  if(lowerTierNeedsRail(values)&&!selectedLowerRail(values))
    issues.push('Lower deck uses a different railing type. Select its actual rail style, infill and color before pricing or client image export.');
  return issues;
}
/** Effective inputs for the lower geometry, renderer, takeoff and quote. */
export function lowerTierEffectiveValues(values:Values):Values{
  const board=selectedLowerBoard(values),rail=selectedLowerRail(values);
  const style=rail?.style;
  return {...values,
    deckingType:lowerTierBoardFamily(values),
    ...(lowerTierNeedsBoard(values)?{deckingMaterial:board??'Unselected lower board'}:{}),
    railingType:lowerTierRailType(values),
    ...(lowerTierNeedsRail(values)&&style?{railingVisualId:style.id,railingColor:rail.color,railingInfill:rail.infill,
      railingSystem:style.takeoffSystem==='timbertech-ire'?'timbertech-ire':'standard',
      railingTopProfile:style.geometry==='ire-modern'?'modern':style.geometry==='ire-drink'?'drink':'classic'}:{}),
  };
}
