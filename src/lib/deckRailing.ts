import {irePanelSku,ireSpecialSection,ireTopRailSku,ireStandardPostSku,ireCapSku,ireDrinkClipPack,TIMBERTECH_ORDER_GUIDE} from './timberTechOrder';
import type { buildDeckModel } from './deckModel';
import type { MaterialItem } from './types';
import { packSkirtCuts, type SkirtCut } from './deckSkirting';
import {IRE_PANEL_LENGTH_FT,railingStockLimit,railPointKey,resolveDrinkRailMaterial} from './railingLayout';
import {constructionStairRailBay,planConstructionRailing} from './constructionRailing';

type Deck = ReturnType<typeof buildDeckModel>;
type Inputs = Record<string, string | number | boolean>;
export type RailPanel = { kind: 'level' | 'stair'; edgeIndex: number | null; startFt: number; endFt: number; lengthFt:number; stockFt: 6 | 8; label: string;angleIssue?:boolean;coverSupports?: (string|null)[] };
export type RailPost = { x: number; y: number; reference: string; edgeIndex: number | null };
export type IREPlan = {
  enabled: boolean; panels: RailPanel[]; posts: RailPost[]; materials: MaterialItem[];
  issues: string[]; notes: string[]; profile: string; color: string; infill: string;
  postTermination: string; postCap: string; heightIn: number;
};
const norm=(v:unknown,defaultValue:string)=>String(v===undefined?defaultValue:v);
const materialRow=(name:string,category:string,quantity:number,unit:string,stockRecommendation:string,color:string,notes:string,layoutLabel?:string):MaterialItem=>({name,category,quantity,unit,stockRecommendation,color,notes,layoutLabel});
export function buildTimberTechIRE(deck:Deck,inputs:Inputs,tierName='Main deck',
  planned?:ReturnType<typeof planConstructionRailing>):IREPlan{
  const enabled=inputs.railingSystem==='timbertech-ire';
  const color=norm(inputs.railingColor,'black');
  const profile=norm(inputs.railingTopProfile,'classic');
  const infill=norm(inputs.railingInfill,'aluminum');
  const heightIn=Number(inputs.railingHeightIn??36);
  const postSize=norm(inputs.railingPostSize,'3x3');
  const requestedCap=norm(inputs.railingPostCap,'standard');
  const postTermination=profile==='drink'?'flush-drink':norm(inputs.railingPostTermination,'at-top');
  const hiddenPosts=postTermination==='flush-top'||postTermination==='flush-drink';
  // Rails/boards cover a truly flush post end. No separate cap is required
  // and it must not accidentally appear on the supplier order.
  const postCap=hiddenPosts?'none':requestedCap;
  const empty:IREPlan={enabled,panels:[],posts:[],materials:[],issues:[],notes:[],profile,color,infill,postTermination,postCap,heightIn};
  if(!enabled)return empty;
  const issues:string[]=[],notes:string[]=[];
  if(norm(inputs.railingType,'aluminum')!=='aluminum')
    issues.push('TimberTech Impression Rail Express requires the Aluminum top-mounted railing type.');
  if(!['classic','modern','drink'].includes(profile))issues.push('Select Classic, Modern or Drink top rail.');
  if(!['white','black','dark-bronze'].includes(color))issues.push('Select a published Impression Rail Express finish (White, Black, Dark Bronze).');
  if(!['aluminum','glass','midrail','horizontal-cable','vertical-cable'].includes(infill))issues.push('Choose an Impression Rail Express infill.');
  if(infill!=='aluminum')issues.push('Special infill '+infill+' needs a confirmed manufacturer-specific panel/channel/cable kit BOM; universal baluster panel cannot be substituted.');
  if(![36,42].includes(heightIn))issues.push('TimberTech Impression Rail Express is configured for 36 or 42 in railing height.');
  if(!['3x3','4x4','2x2'].includes(postSize))issues.push('Choose a supported post size.');
  if(profile==='drink'&&infill==='glass')issues.push('TimberTech Drink Rail cannot use glass infill.');
  if(profile==='drink'&&infill==='midrail')issues.push('TimberTech Drink Rail cannot use open mid-rail infill.');
  if(profile==='drink'&&postSize!=='3x3')issues.push('TimberTech Drink Rail must use 3x3 posts.');
  if(postSize==='2x2'&&(['above-top','above-drink'].includes(postTermination)||postCap!=='standard'))
    issues.push('2x2 over-the-post applications do not support caps or independent post extensions.');
  if(postSize==='2x2'&&profile==='drink')issues.push('Drink Rail uses 3x3 posts, not 2x2.');
  if(postSize==='2x2'&&!['classic','modern'].includes(profile))issues.push('2x2 posts require a supported over-the-post Classic or Modern rail.');
  if(postSize==='2x2')issues.push('Verify straight over-the-post runs with the 18 ft Classic or Modern continuous top rail and the required end and corner posts.');
  if(['above-drink','flush-drink'].includes(postTermination)&&profile!=='drink')
    issues.push('This post termination requires the Drink Rail top profile.');
  if(!['at-top','flush-top','flush-drink','above-top','above-drink'].includes(postTermination))
    issues.push('Select a supported railing post termination detail.');
  if(requestedCap==='none'&&!hiddenPosts)
    issues.push('No post cap is only appropriate for an approved concealed flush termination.');
  if(hiddenPosts && requestedCap!=='none')
    notes.push('Post caps and post-top lights are omitted automatically: flush post ends are concealed by the continuous top/drink rail.');
  if(['above-top','above-drink'].includes(postTermination))
    notes.push('Posts extending above the top rail require approved manufacturer hardware/cut detail; not assumed structurally compatible.');
  if(!['none','standard'].includes(postCap)&&postSize!=='3x3')issues.push('Selected cap light fits the 3×3 in post. Choose a 3×3 post or change the fixture.');
  const map=new Map<string,RailPost>();
  const panels:RailPanel[]=[];
  const height=Number(inputs.deckHeight??0);
  const {levels:levelRuns,levelBays,stairs:stairRuns,drinkPieces,postWidthFt}=planned??
    planConstructionRailing(deck,{...inputs,railingVisualId:'tt-ire-'+profile},height);
  const stockLimit=railingStockLimit(inputs);
  const addPanel=(kind:RailPanel['kind'],edgeIndex:number,start:number,length:number,label:string,coverSupports?:RailPanel['coverSupports'],angleIssue=false)=>{
    const stockFt=([6,8] as const).find(size=>size<=stockLimit&&length<=IRE_PANEL_LENGTH_FT[size]+1e-7);
    if(!stockFt){issues.push(label+': measured rail exceeds available '+stockLimit+' ft nominal panel stock.');return;}
    panels.push({kind,edgeIndex,startFt:start,endFt:start+length,lengthFt:length,stockFt,label,coverSupports,angleIssue});
  };
  const addPost=(point:readonly number[],edgeIndex:number,reference:string)=>{
    const key=railPointKey(point);
    if(!map.has(key))map.set(key,{x:point[0],y:point[2],reference,edgeIndex});
  };
  for(const run of levelRuns){
    run.posts.forEach((point,i)=>{
      if(!run.supports?.[i])addPost(point,run.edgeIndex,'IR-P'+(map.size+1));
    });
  }
  const runStations=new Map<string,number>();
  for(const [index,bay] of levelBays.entries()){
    const station=runStations.get(bay.parentRunId)??0;
    const start=station+Math.hypot(bay.clearFrom[0]-bay.from[0],bay.clearFrom[2]-bay.from[2]);
    addPanel('level',bay.edgeIndex,start,bay.clearLengthFt,`RL${index+1}`,bay.supports.map(support=>support?.id??null));
    runStations.set(bay.parentRunId,station+bay.lengthFt);
  }
  for(const run of stairRuns){
    let start=0;
    run.posts.forEach((point,i)=>{
      addPost(point,run.edgeIndex,'IR-STAIR-'+(run.placementIndex+1)+'-'+run.side+'-P'+(i+1));
      if(i===run.posts.length-1)return;
      const bay=constructionStairRailBay(run,run.panels[i],postWidthFt),length=bay.lengthFt;
      const pitchStart=bay.bend??bay.from;
      const angle=Math.atan2(Math.abs(bay.to[1]-pitchStart[1]),Math.hypot(bay.to[0]-pitchStart[0],bay.to[2]-pitchStart[2]))*180/Math.PI;
      const angleIssue=infill==='aluminum' && (angle<34-1e-6 || angle>40+1e-6);
      if(angleIssue)issues.push(`Stair rail ${run.placementIndex+1} ${run.side}: measured ${angle.toFixed(1)}°. The IRE standard stair panel adjusts from 34° to 40°. Confirm a suitable stair system before ordering.`);
      const flight=(deck.stairPlacements[run.placementIndex]?.sourceIndex??run.placementIndex)+1;
      addPanel('stair',run.edgeIndex,start,length,`ST${flight}-R${run.side==='left'?'L':'R'}-B${i+1}`,undefined,angleIssue);
      start+=run.panels[i].lengthFt;
    });
  }
  const reused=new Set(levelRuns.flatMap(run=>(run.supports??[]).flatMap(p=>p?[p.id]:[])));
  if(reused.size){issues.push(`${reused.size} existing cover-column guard supports: verify actual column capacity, anchorage and approved rail-to-column bracket details before ordering or installation.`);notes.push(`Proposal reuses ${reused.size} actual cover column positions; separate guard post kits and their cap/base accessories omitted.`);}
  const posts=[...map.values()];
  const materials:MaterialItem[]=[];
  const colorText=color==='dark-bronze'?'Dark Bronze':color[0].toUpperCase()+color.slice(1);
  const nameBase='TimberTech Impression Rail Express ';
  const level6=panels.filter((item)=>item.kind==='level'&&item.stockFt===6);
  const level8=panels.filter((item)=>item.kind==='level'&&item.stockFt===8);
  const stair6=panels.filter((item)=>item.kind==='stair'&&item.stockFt===6);
  const stair8=panels.filter((item)=>item.kind==='stair'&&item.stockFt===8);
  const category=tierName+' TimberTech railing';
  for(const group of [{panels:level6,kind:'Level',length:6},{panels:level8,kind:'Level',length:8},{panels:stair6,kind:'Stair',length:6},{panels:stair8,kind:'Stair',length:8}]){
    if(!group.panels.length)continue;
    const held=group.panels.filter(panel=>panel.angleIssue);
    const compatible=group.panels.filter(panel=>!panel.angleIssue);
    const panelSku=irePanelSku(group.kind.toLowerCase(),heightIn,group.length,color,infill);
    const verifiedProfile=postSize!=='2x2' && !(profile==='drink' && (['glass','midrail'].includes(infill) || postSize!=='3x3'));
    const topSku=verifiedProfile?ireTopRailSku(profile,group.length,color):'';
    if(held.length)materials.push(materialRow(nameBase+'stair infill to confirm',category,held.length,'bays','Hold purchase for measured stair pitch',colorText,held.map(p=>p.label).join(', ')));
    if(infill==='aluminum'&&compatible.length)materials.push(materialRow(nameBase+group.kind+' Universal '+group.length+' ft panel - '+infill,category,compatible.length,'kits',
      (panelSku?panelSku+' · ':'')+group.length+' ft nominal; actual '+(group.length===6?'69.43':'91.31')+' in panel',colorText,
      'Universal panel includes balusters/bottom rail/bracket hardware; TOP RAIL ORDERED SEPARATELY. Locations: '+compatible.map((p)=>p.label).join(', ')));
    if(infill!=='aluminum'){
      const section=verifiedProfile?ireSpecialSection(group.kind.toLowerCase(),heightIn,group.length,color,infill):null;
      materials.push(materialRow(nameBase+group.kind+' '+infill+' section to confirm',category,group.panels.length,'bays',
        section?'Supplier review · '+section.sku:'Supplier identification required',colorText,
        [section?.detail,group.kind==='Stair'?'Confirm the measured stair angle and post detail.':'',group.panels.map(p=>p.label).join(', ')].filter(Boolean).join(' ')));
    }
    materials.push(materialRow(nameBase+profile+' top rail ('+group.kind+')',category,group.panels.length,'rails',
      topSku?topSku+' · '+group.length+' ft nominal '+(profile==='drink'?'universal panel cover':'top rail')+' ('+(group.length===6?'69.43':'91.31')+' in)':'Confirm compatible top-rail stock for this post and infill configuration',colorText,
      'Separate top rails for '+group.panels.map((p)=>p.label).join(', ')));
  }
  const postQty=posts.length;
  if(postQty>0){
    const stairPostKeys=new Set(stairRuns.flatMap(run=>run.posts.map(railPointKey)));
    const stairPostQty=[...map.keys()].filter(key=>stairPostKeys.has(key)).length;
    const postOrder=postSize==='3x3' && infill==='aluminum' && postTermination==='at-top'
      ? [[false,postQty-stairPostQty],[true,stairPostQty]].flatMap(([stair,count])=>{
        const sku=ireStandardPostSku(heightIn,stair===true,color);
        return sku && Number(count)>0 ? [String(count)+' × '+sku] : [];
      }).join(', ') : '';
    materials.push(materialRow(nameBase+postSize+' aluminum posts/kits',category,postQty,'kits',(postOrder?postOrder+' · ':'')+'Compatible '+heightIn+' in rail height',colorText,
      posts.map((p)=>p.reference).join(', ')+'; shared landing and corner posts counted once from the rendered layout. Confirm mounting/structural blocking. 3x3 kits can include a cap; omit separate caps for concealed flush posts.'));
    if(!['standard','none'].includes(postCap)){
      materials.push(materialRow(nameBase+postCap+' cap/light accessories',category,postQty,'ea',postSize==='3x3' && infill!=='horizontal-cable' ? ireCapSku(postCap,color)||'Verify exact accessory compatibility' : 'Verify exact accessory compatibility',colorText,
        'One accessory per estimated post. Check rail cap/skirt kit inclusion and low-voltage wiring.'));
    }
  }
  if(profile==='drink'){
    const clipSku=ireDrinkClipPack(color);
    if(clipSku && postSize==='3x3' && infill==='aluminum'){
      const clips=panels.reduce((sum,p)=>sum+(p.stockFt===6?4:6),0);
      if(clips)materials.push(materialRow(nameBase+'drink rail clips and screws',category,Math.ceil(clips/12),'packs',clipSku+' · 12 clips with screws per pack',colorText,clips+' clips across the scheduled panel sections.'));
      if(posts.length)materials.push(materialRow(nameBase+'3 in drink rail post inserts',category,Math.ceil(posts.length/8),'packs','AZTIX3X3PPLG · 8 inserts per pack',colorText,posts.length+' aluminum posts under drink rail. Cover columns require their own reviewed detail.'));
    }
    const board=resolveDrinkRailMaterial(inputs);
    if(/(?:Terrain\+?|Prime\+?|ReliaBoard|Trex Enhance)/i.test(board))
      issues.push('Selected drink-rail board ('+board+') may be scalloped and is not an approved full-profile square-shouldered board.');
    notes.push('TimberTech Drink Rail requires full-profile square-shouldered boards; verify exact board SKU and the compatible insert/fastening kit.');
    const drinkCuts:SkirtCut[]=drinkPieces.map((piece,i)=>({
      id:'IR-DRINK-'+(i+1),edgeIndex:piece.edgeIndex,material:'finish',
      lengthFt:piece.lengthFt,location:piece.id+' mitered/pitched drink-rail board'
    }));
    const packed=packSkirtCuts(drinkCuts,[16,20],0.125,0.25);
    issues.push(...packed.issues);
    for(const length of [...new Set(packed.stock.map((item)=>item.stockLengthFt))]){
      const stock=packed.stock.filter((item)=>item.stockLengthFt===length);
      materials.push(materialRow(nameBase+'drink-rail full-profile square-shouldered board ('+board+')',category,stock.length,'boards',length+' ft stock',board,
        '16/20 ft stock only; cut references '+stock.flatMap((p)=>p.cuts.map((c)=>c.id)).join(', ')));
    }
  }
  notes.push('Supplier item numbers use the published TimberTech Product Guide. Confirm current dealer availability. '+TIMBERTECH_ORDER_GUIDE);
  notes.push('Impression Rail Express published 6/8 ft panel lengths: 69.43/91.31 inches. Panelized kits include bottom rail and brackets; matching top rails are separate.');
  notes.push('TimberTech level and stair panel installation guide: https://www.timbertech.com/wp-content/uploads/2020/03/impression-rail-express-installation-guide.pdf');
  return {enabled,panels,posts,materials,issues,notes,profile,color,infill,postTermination,postCap,heightIn};
}
