import type { DeckModel } from './deckModel';
import { planBeamPlies, planJoistCuts, planRimPlies, type FramingCut } from './constructionFraming';

export interface FramingDrawingGroup {
  code:string;
  kind:'joist'|'beam'|'rim';
  cutIds:string[];
  lengthFt:number;
  representative:FramingCut;
}
export interface FramingDrawingCodes {
  byCutId:Map<string,string>;
  groups:FramingDrawingGroup[];
}

function letters(index:number):string {
  let value=index+1,result='';
  while(value){value--;result=String.fromCharCode(65+value%26)+result;value=Math.floor(value/26);}
  return result;
}

/** A/B/C marks are length/side groups; exact physical cut IDs remain unique.
 * The same pure grouping is used by the drawing and stock cut schedule. */
export function framingDrawingCodes(deck:DeckModel,tier:'M'|'L'):FramingDrawingCodes {
  const rims=planRimPlies(deck.points,deck.edgeSegments);
  const entries:{kind:FramingDrawingGroup['kind'];prefix:string;cuts:FramingCut[];key:(cut:FramingCut)=>string}[]=[
    {kind:'joist',prefix:'J',cuts:planJoistCuts(deck.points,deck.edgeSegments,deck.joistDirection,deck.joistPositions,rims),
      key:cut=>String(Math.round(cut.lengthFt*12000))},
    {kind:'beam',prefix:'B',cuts:planBeamPlies(deck),key:cut=>String(Math.round(cut.lengthFt*12000))},
    {kind:'rim',prefix:'R',cuts:rims,key:cut=>`${cut.edgeIndex??-1}/${Math.round(cut.lengthFt*12000)}`},
  ];
  const byCutId=new Map<string,string>(),groups:FramingDrawingGroup[]=[];
  for(const entry of entries){
    const grouped=new Map<string,FramingCut[]>();
    for(const cut of entry.cuts){const key=entry.key(cut),list=grouped.get(key)??[];list.push(cut);grouped.set(key,list);}
    let index=0;
    for(const cuts of grouped.values()){
      const code=`${tier}-${entry.prefix}-${letters(index++)}`;
      for(const cut of cuts)byCutId.set(cut.id,code);
      groups.push({code,kind:entry.kind,cutIds:cuts.map(c=>c.id),lengthFt:cuts[0].lengthFt,representative:cuts[0]});
    }
  }
  return {byCutId,groups};
}
