import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';
import type {ConsultationProject} from './consultationProject';
import type {MaterialItem} from './types';

/**
 * Owner-provided subcontractor pay schedule transcribed from
 * “Sub Paysheet - Sub Pay Price Sheet.pdf”. Keep the schedule versioned: a
 * saved snapshot must never silently change when rates are edited later.
 */
export interface SubPayRate {
  key:string;
  category:string;
  item:string;
  unit:string;
  unitPay:number;
  active?:boolean;
  scheduleRevision?:number;
}
export interface SubPaySchedule {
  revision:number;
  rates:SubPayRate[];
}

export const SUB_PAY_SCHEDULE_REVISION = 3;
export const SUB_PAY_RATES:readonly SubPayRate[] = [
  {key:'screen-framing',category:'Screen Framing',item:'Renaissance Screen Framing',unit:'PLF',unitPay:20},
  {key:'screen-8ft-framing',category:'Screen Framing',item:'Screen at 8\' high w/ 2x2" framing',unit:'PLF',unitPay:25},
  {key:'screen-chair-rail',category:'Screen Framing',item:'Chair Railings (Add)',unit:'PLF',unitPay:4},
  {key:'screen-picket-railing',category:'Screen Framing',item:'Railing with Pickett',unit:'PLF',unitPay:10},
  {key:'screen-insulated-kick',category:'Screen Framing',item:'Insulated Kick panel @2ft tall',unit:'linear ft',unitPay:5},
  {key:'screen-trim-coil-kick',category:'Screen Framing',item:'Trim coil kick plate',unit:'linear ft',unitPay:5},
  {key:'screen-insulated-trapezoid',category:'Screen Framing',item:'Insulated Trapezoid',unit:'linear ft',unitPay:10},
  {key:'screen-suntex',category:'Screen Framing',item:'Suntex 80/90 (Add)',unit:'PLF',unitPay:10},
  {key:'screen-arch-gable',category:'Screen Framing',item:'Screen Arches/Gables',unit:'PLF',unitPay:35},
  {key:'screen-trap-high',category:'Screen Framing',item:'Screen Traps 10 Ft high or over',unit:'PLF',unitPay:30},
  {key:'screen-under-deck',category:'Screen Framing',item:'Screen Under Decks (regular screen)',unit:'Per sqft',unitPay:2.5},
  {key:'screen-replace-bad-wood',category:'Screen Framing',item:'Replace Bad Wood',unit:'PLF',unitPay:3},
  {key:'screen-wrap-header',category:'Screen Framing',item:'Wrap Header with Aluminum',unit:'PLF',unitPay:3},
  {key:'screen-post-3x3',category:'Screen Framing',item:'Replace Posts 3x3"',unit:'each',unitPay:50},
  {key:'screen-post-4x4',category:'Screen Framing',item:'Replace Posts 4x4"',unit:'each',unitPay:50},
  {key:'screen-post-6x6',category:'Screen Framing',item:'Replace Posts 6x6"',unit:'each',unitPay:50},
  {key:'screen-post-8x8',category:'Screen Framing',item:'Replace Posts 8x8"',unit:'each',unitPay:50},
  {key:'motorized-under-10',category:'Motorized Units',item:'Motorized Unit <10ft width/height',unit:'each',unitPay:300},
  {key:'motorized-16-to-22',category:'Motorized Units',item:'Motorized Unit >16ft but <22ft',unit:'each',unitPay:500},
  {key:'electrical-home-run',category:'Electrical',item:'Home run (connect at panel)',unit:'each',unitPay:160},
  {key:'electrical-110-plug',category:'Electrical',item:'110 Plug (Add)',unit:'each',unitPay:140},
  {key:'electrical-switch',category:'Electrical',item:'Switch (Add)',unit:'each',unitPay:140},
  {key:'electrical-220-plug',category:'Electrical',item:'220 Plug (Add)',unit:'each',unitPay:525},
  {key:'electrical-light',category:'Electrical',item:"Install Customer's Light",unit:'each',unitPay:105},
  {key:'electrical-fan',category:'Electrical',item:"Install Customer's Ceiling Fan",unit:'each',unitPay:210},
  {key:'electrical-gfci',category:'Electrical',item:"Install Outside GFCI's",unit:'each',unitPay:128},
  {key:'custom-underpinning',category:'Custom Extras',item:'Install Underpinning Vinyl',unit:'Per sqft',unitPay:7},
  {key:'custom-mule-hide',category:'Custom Extras',item:'Mule Hide Shingles (10x10\')',unit:'Per square',unitPay:85},
  {key:'custom-roof-shingles',category:'Custom Extras',item:'Shingles Attached to Roof',unit:'Per square',unitPay:85},
  {key:'custom-gutters',category:'Custom Extras',item:'6" House Gutters',unit:'PLF',unitPay:8},
  {key:'custom-footers',category:'Custom Extras',item:'Footers for System',unit:'each',unitPay:50},
  {key:'custom-water-tap',category:'Custom Extras',item:'Water tap for sinks 10\'',unit:'each',unitPay:100},
  {key:'custom-tankless-water-heater',category:'Custom Extras',item:'Tankless Water Heater Install',unit:'each',unitPay:100},
  {key:'custom-demo',category:'Custom Extras',item:'Tear Out / Demo',unit:'per sqft',unitPay:2},
  {key:'custom-stain-paint',category:'Custom Extras',item:'Stain / Paint',unit:'Per sqft',unitPay:4},
  {key:'cover-my-pergola-hercules',category:'Cover My Pergola',item:'Hercules system',unit:'Per sqft',unitPay:4},
  {key:'cover-my-pergola-apollo',category:'Cover My Pergola',item:'Apollo System',unit:'Per sqft',unitPay:3},
  {key:'patio-flat-minimum',category:'Patio Covers',item:'Flat Pan anything under 120sqft',unit:'Minimum',unitPay:500},
  {key:'patio-flat-non-insulated',category:'Patio Covers',item:'Flat Pan / Non-insulated Wheat/White',unit:'Per sqft',unitPay:4},
  {key:'patio-insulated-3',category:'Patio Covers',item:'3" Insulated Cover',unit:'Per sqft',unitPay:8},
  {key:'patio-insulated-6',category:'Patio Covers',item:'6" Insulated Cover',unit:'Per sqft',unitPay:10},
  {key:'patio-fresco',category:'Patio Covers',item:'Fresco patio cover',unit:'Per sqft',unitPay:10},
  {key:'patio-aria',category:'Patio Covers',item:'Aria patio cover',unit:'Per sqft',unitPay:8},
  {key:'patio-sole',category:'Patio Covers',item:'Solé patio cover',unit:'Per sqft',unitPay:12},
  {key:'patio-structural-gutter-beam',category:'Patio Covers',item:'Structural Gutter & Beam 24\'',unit:'Each',unitPay:200},
  {key:'patio-column-10x10',category:'Patio Covers',item:'10x10 Column',unit:'each',unitPay:100},
  {key:'patio-column-8x8',category:'Patio Covers',item:'8x8 Column',unit:'each',unitPay:90},
  {key:'patio-column-6x6',category:'Patio Covers',item:'6x6 Column',unit:'each',unitPay:80},
  {key:'patio-custom-wood',category:'Patio Covers',item:'Custom wood structures',unit:'Per sqft',unitPay:12},
  {key:'patio-gabled-aluminum',category:'Patio Covers',item:'Gabled Aluminum Structure',unit:'Per sqft',unitPay:12},
  {key:'patio-lean-to',category:'Patio Covers',item:'Standard Lean to',unit:'Per sqft',unitPay:8},
  {key:'patio-pt-pergola',category:'Patio Covers',item:'Standard PT Wood Pergola',unit:'Per sqft',unitPay:5},
  {key:'patio-louvered',category:'Patio Covers',item:'Louvered Roof System',unit:'Per sqft',unitPay:8},
  {key:'patio-tv-wall',category:'Patio Covers',item:'TV wall 3" Insulated Panel 4\'wide',unit:'PLF',unitPay:25},
  {key:'patio-privacy-wall',category:'Patio Covers',item:'Privacy Wall 2" tubes 2" spacing',unit:'Sqft length x height',unitPay:3},
  {key:'sunroom-eze-breeze',category:'Sunrooms',item:'Eze Breeze Vinyl 4 Track',unit:'PLF',unitPay:25},
  {key:'sunroom-transom',category:'Sunrooms',item:'Add Transom',unit:'PLF',unitPay:10},
  {key:'sunroom-insulated-picture-door',category:'Sunrooms',item:'Insulated glass - horizontal sliders - Picture window kick panel - W/ door',unit:'PLF',unitPay:25},
  {key:'sunroom-insulated-slider-door',category:'Sunrooms',item:'Insulated glass - horizontal sliders - Insulated Panel kick panel - W/ door',unit:'PLF',unitPay:25},
  {key:'deck-pressure-treated',category:'Decking',item:'Pressure Treated Wood Decks',unit:'Per sqft',unitPay:8},
  {key:'deck-pressure-treated-railing',category:'Decking',item:'Pressure Treated Wood railing',unit:'PLF',unitPay:5},
  {key:'deck-skirting',category:'Decking',item:'Deck Skirting',unit:'Sqft',unitPay:1},
  {key:'deck-trex-enhance',category:'Decking',item:'Trex Enhance',unit:'Per sqft',unitPay:12},
  {key:'deck-composite',category:'Decking',item:'Composite Deck',unit:'Per sqft',unitPay:12},
  {key:'deck-pvc',category:'Decking',item:'PVC Deck',unit:'Per sqft',unitPay:12},
  {key:'deck-picture-frame',category:'Decking',item:'Picture Frame',unit:'PLF',unitPay:5},
  {key:'deck-post-lights',category:'Decking',item:'Post Lights',unit:'Each',unitPay:25},
  {key:'deck-add-drink-rail',category:'Decking',item:'Add Drink Rail',unit:'PLF',unitPay:10},
  {key:'deck-lvp',category:'Decking',item:'LVP Flooring',unit:'Per sqft',unitPay:2},
  {key:'deck-subfloor',category:'Decking',item:'Replace Decking with Subfloor',unit:'Per sqft',unitPay:2},
  {key:'deck-skylights',category:'Decking',item:'Sky Lights',unit:'each',unitPay:200},
  {key:'deck-cable-railing',category:'Decking',item:'Cable Railing',unit:'PLF',unitPay:25},
  {key:'deck-vinyl-railing',category:'Decking',item:'Vinyl Railing',unit:'PLF',unitPay:15},
  {key:'deck-aluminum-railing',category:'Decking',item:'Aluminum Railing',unit:'PLF',unitPay:25},
  {key:'deck-budget-aluminum-railing',category:'Decking',item:'HomeDepot Budget Aluminum Railing',unit:'PLF',unitPay:15},
  {key:'deck-aluminum-underdeck',category:'Decking',item:'Aluminum UnderDecking',unit:'Per sqft',unitPay:6},
  {key:'deck-steel-underdeck',category:'Decking',item:'Steel wood grain UnderDecking',unit:'Per sqft',unitPay:6},
  {key:'deck-tongue-groove-ceiling',category:'Decking',item:'Tongue & Groove Ceiling',unit:'Per sqft',unitPay:3},
  {key:'deck-stair-footers',category:'Decking',item:'Install Footers per code *Stairpad*',unit:'each',unitPay:50},
  {key:'deck-graspable-handrail',category:'Decking',item:'Graspable Handrail',unit:'linear foot',unitPay:3},
  {key:'deck-wrap-post-beams',category:'Decking',item:'Wrap Post and beams',unit:'PLF',unitPay:5},
  {key:'outdoor-concrete-large',category:'Outdoor Living',item:'Concrete > 400sqft',unit:'Per sqft',unitPay:8},
  {key:'outdoor-concrete-small',category:'Outdoor Living',item:'Concrete 400sqft or less',unit:'Per sqft',unitPay:10},
  {key:'outdoor-concrete-steps',category:'Outdoor Living',item:'Concrete Steps 4\' Wide',unit:'each',unitPay:115},
  {key:'outdoor-pavers',category:'Outdoor Living',item:'Pavers',unit:'Per sqft',unitPay:6},
  {key:'outdoor-firepit',category:'Outdoor Living',item:'Firepit',unit:'each',unitPay:345},
  {key:'outdoor-wood-fireplace',category:'Outdoor Living',item:'Custom Wood Burning Fireplace',unit:'Per sqft',unitPay:20},
  {key:'outdoor-electric-fireplace',category:'Outdoor Living',item:'Electric Fireplace Insert',unit:'each',unitPay:310},
  {key:'outdoor-kitchen',category:'Outdoor Living',item:'Outdoor Kitchen Block, Stucco, PVC Deck',unit:'Per sqft',unitPay:10},
  {key:'outdoor-stone-veneer',category:'Outdoor Living',item:'Installing Stacked Stone Veneer',unit:'Per sqft',unitPay:9},
  {key:'outdoor-retaining-wall',category:'Outdoor Living',item:'Retaining Wall',unit:'Per sqft',unitPay:15.5},
  {key:'outdoor-stone-columns',category:'Outdoor Living',item:'Stone Columns 2x2x4',unit:'each',unitPay:155},
  {key:'outdoor-fencing',category:'Outdoor Living',item:'Fencing',unit:'PLF',unitPay:8},
  {key:'outdoor-rosetta-wall',category:'Outdoor Living',item:'Rosetta Out-Cropping retaining wall our Cost',unit:'Per sqft',unitPay:20},
];

export interface SubPayLine {
  rateKey:string;
  category:string;
  item:string;
  unit:string;
  quantity:number;
  unitPay:number;
  total:number;
  source:string;
}

export interface SubPayUnpricedItem {
  category:string;
  item:string;
  unit:string;
  quantity:number;
  reason:string;
}

export interface SubPayHandoffInput {
  materials:readonly MaterialItem[];
  geometry?:{areaSqFt?:number;stairCount?:number;siteConcreteAreas?:readonly {areaSqFt?:number}[]};
  addOns?:{fixtures?:readonly {category?:string;hasLight?:boolean;label?:string}[]};
}

export interface SubPayResult {
  schemaVersion:1;
  messageType:'sns.eztakeoff.sub-pay-v1';
  projectId:string;
  designRevision:number;
  scheduleRevision:number;
  currency:'USD';
  generatedAt:string;
  customer:{name:string;address:string};
  total:number;
  lines:SubPayLine[];
  unmapped:string[];
  unpricedItems:SubPayUnpricedItem[];
  assumptions:string[];
}

const finite=(value:unknown,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const round2=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;
const normalize=(value:unknown)=>String(value??'').toLowerCase().replace(/é/g,'e').replace(/[^a-z0-9]+/g,' ').trim();
const amount=(value:unknown)=>Math.max(0,finite(value));

function addLine(lines:SubPayLine[],key:string,quantity:unknown,source:string,rates:readonly SubPayRate[]=SUB_PAY_RATES){
  const selected=rates.find(item=>item.key===key&&item.active!==false);
  const qty=round2(amount(quantity));
  if(!selected||qty<=0)return;
  lines.push({rateKey:selected.key,category:selected.category,item:selected.item,unit:selected.unit,
    quantity:qty,unitPay:selected.unitPay,total:round2(qty*selected.unitPay),source});
}

function materialQuantity(item:MaterialItem,selected:SubPayRate){
  const quantity=amount(item.quantity); if(quantity<=0)return 0;
  const unit=normalize(item.unit), rateUnit=normalize(selected.unit);
  if(rateUnit.includes('sqft')||rateUnit.includes('sq ft'))
    return unit.includes('sq')||unit.includes('ft')?quantity:0;
  if(rateUnit.includes('plf')||rateUnit.includes('linear'))
    return unit.includes('ft')||unit.includes('lf')||unit.includes('plf')?quantity:0;
  if(rateUnit==='each'||rateUnit.includes('each'))
    return unit.includes('each')||unit==='ea'||unit==='unit'?quantity:0;
  return quantity;
}

function materialRate(item:MaterialItem,rates:readonly SubPayRate[]):string|undefined{
  const text=normalize(`${item.category} ${item.name}`);
  if(text.includes('suntex'))return 'screen-suntex';
  if(text.includes('chair rail'))return 'screen-chair-rail';
  if(text.includes('picket')&&text.includes('rail'))return 'screen-picket-railing';
  if(text.includes('trim coil')&&text.includes('kick'))return 'screen-trim-coil-kick';
  if(text.includes('insulated kick'))return 'screen-insulated-kick';
  if(text.includes('insulated trapezoid'))return 'screen-insulated-trapezoid';
  if(text.includes('screen arch')||text.includes('screen gable'))return 'screen-arch-gable';
  if(text.includes('screen trap')&&text.includes('10'))return 'screen-trap-high';
  if(text.includes('under deck')&&text.includes('screen'))return 'screen-under-deck';
  if(text.includes('replace bad wood'))return 'screen-replace-bad-wood';
  if(text.includes('wrap header'))return 'screen-wrap-header';
  if(text.includes('eze breeze'))return 'sunroom-eze-breeze';
  if(text.includes('transom'))return 'sunroom-transom';
  if(text.includes('insulated glass')&&text.includes('door'))
    return text.includes('picture')?'sunroom-insulated-picture-door':'sunroom-insulated-slider-door';
  if(text.includes('gutter'))return 'custom-gutters';
  if(text.includes('underpinning'))return 'custom-underpinning';
  if(text.includes('mule hide'))return 'custom-mule-hide';
  if(text.includes('shingle'))return 'custom-roof-shingles';
  if(text.includes('water tap'))return 'custom-water-tap';
  if(text.includes('tankless')&&text.includes('water'))return 'custom-tankless-water-heater';
  if(text.includes('tear out')||text.includes('demo'))return 'custom-demo';
  if(text.includes('stain')||text.includes('paint'))return 'custom-stain-paint';
  if(text.includes('tv wall'))return 'patio-tv-wall';
  if(text.includes('privacy wall'))return 'patio-privacy-wall';
  if(text.includes('picture frame'))return 'deck-picture-frame';
  if(text.includes('post light'))return 'deck-post-lights';
  if(text.includes('drink rail'))return 'deck-add-drink-rail';
  if(text.includes('wrap post')||text.includes('wrap beam'))return 'deck-wrap-post-beams';
  if(text.includes('sky light'))return 'deck-skylights';
  if(text.includes('underdeck'))return text.includes('steel')?'deck-steel-underdeck':'deck-aluminum-underdeck';
  if(text.includes('tongue')&&text.includes('groove'))return 'deck-tongue-groove-ceiling';
  if(text.includes('graspable handrail'))return 'deck-graspable-handrail';
  if(text.includes('concrete step'))return 'outdoor-concrete-steps';
  if(text.includes('paver'))return 'outdoor-pavers';
  if(text.includes('firepit'))return 'outdoor-firepit';
  if(text.includes('custom wood')&&text.includes('fireplace'))return 'outdoor-wood-fireplace';
  if(text.includes('electric fireplace'))return 'outdoor-electric-fireplace';
  if(text.includes('outdoor kitchen'))return 'outdoor-kitchen';
  if(text.includes('stacked stone')||text.includes('stone veneer'))return 'outdoor-stone-veneer';
  if(text.includes('retaining wall')&&text.includes('rosetta'))return 'outdoor-rosetta-wall';
  if(text.includes('retaining wall'))return 'outdoor-retaining-wall';
  if(text.includes('stone column'))return 'outdoor-stone-columns';
  if(text.includes('fencing'))return 'outdoor-fencing';
  // Admin-added rows can participate without a code release when their item
  // label is an unambiguous phrase in a generated design-material name. Keep
  // this conservative: require every meaningful label token to be present.
  const ignored=new Set(['add','and','the','with','for','per','system','install','customer']);
  const match=rates.find(row=>{
    if(row.active===false)return false;
    const tokens=normalize(row.item).split(' ').filter(token=>token.length>2&&!ignored.has(token));
    return tokens.length>0&&tokens.every(token=>text.includes(token));
  });
  return match?.key;
}

export function calculateSubPay(project:ConsultationProject,handoff:SubPayHandoffInput,schedule:{revision:number;rates:readonly SubPayRate[]}={revision:SUB_PAY_SCHEDULE_REVISION,rates:SUB_PAY_RATES}):SubPayResult{
  const rates=schedule.rates.length?schedule.rates:SUB_PAY_RATES;
  const add=(key:string,quantity:unknown,source:string)=>addLine(lines,key,quantity,source,rates);
  const lines:SubPayLine[]=[];
  const unmapped:string[]=[];
  const unpricedItems:SubPayUnpricedItem[]=[];
  const addUnpriced=(item:SubPayUnpricedItem)=>{
    if(item.quantity<0||unpricedItems.some(existing=>existing.category===item.category&&existing.item===item.item&&existing.reason===item.reason))return;
    unpricedItems.push({...item,quantity:round2(item.quantity)});
  };
  const assumptions:string[]=[
    'Amounts are subcontractor labor/install pay only; they are not the client sale price, commission, material cost or tax.',
    'Only paysheet rows with an exact unit or a documented design mapping are included. Unmapped selections require staff confirmation before assignment.',
    'The saved design revision and schedule revision must travel with the snapshot so later rate edits cannot change an already-approved job.',
  ];
  const main=buildDeckModel(project.values),lower=buildLowerTierDeckModel(project.values);
  const area=round2(main.area+(lower?.area??0));
  const stairCount=main.stairCount+(lower?.stairCount??0);
  const railRun=round2(main.railingRun+main.stairRailSideCount*(main.stairRunFt??0)+(lower?.railingRun??0)+(lower?.stairRailSideCount??0)*(lower?.stairRunFt??0));
  const decking=normalize(project.values.deckingType);
  const surface=normalize(project.values.deckingSurface);
  if(surface==='subfloor')add('deck-subfloor',area,'derived:deck-area');
  else if(decking.includes('pressure'))add('deck-pressure-treated',area,'derived:deck-area');
  else if(decking.includes('pvc'))add('deck-pvc',area,'derived:deck-area');
  else if(normalize(project.values.deckingMaterial).includes('trex enhance'))add('deck-trex-enhance',area,'derived:deck-area');
  else if(decking||project.values.deckingMaterial)add('deck-composite',area,'derived:deck-area');
  if(railRun>0){
    const rail=normalize(`${project.values.railingType} ${project.values.railingVisualId} ${project.values.railingInfill}`);
    if(rail.includes('cable'))add('deck-cable-railing',railRun,'derived:railing-run');
    else if(rail.includes('vinyl'))add('deck-vinyl-railing',railRun,'derived:railing-run');
    else if(rail.includes('wood')||rail.includes('picket'))add('deck-pressure-treated-railing',railRun,'derived:railing-run');
    else add('deck-aluminum-railing',railRun,'derived:railing-run');
  }
  if(stairCount>0)add('deck-stair-footers',stairCount,'derived:stair-count');

  const coverFamily=normalize(project.coverFamily);
  const coverPanelThickness=Number(project.values.panelThickness??3);
  const width=amount(project.coverWidthFt),projection=amount(project.coverProjectionFt);
  const coverArea=round2(width>0&&projection>0?width*projection:area);
  const deckHeight=Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)));
  const coverPlan=project.coverFamily!=='none'
    ?planRenaissanceCoverWalls(main,project,[(main.minX+main.maxX)/2,(main.minY+main.maxY)/2],deckHeight)
    :null;
  const measuredScreenPlf=round2((coverPlan?.screenRuns??[]).reduce((sum,run)=>sum+run.widthFt,0));
  if(project.coverFamily!=='none'){
    if(coverFamily==='sole'){
      add('patio-sole',coverArea,'derived:cover-area');
    }else if(coverFamily==='fresco')add('patio-fresco',coverArea,'derived:cover-area');
    else if(coverFamily==='aria')add('patio-aria',coverArea,'derived:cover-area');
    else if(project.coverRoofStyle==='gable')add('patio-gabled-aluminum',coverArea,'derived:cover-area');
    else if(['moderno','contempo','classico'].includes(coverFamily))add(coverPanelThickness===6?'patio-insulated-6':'patio-insulated-3',coverArea,'derived:cover-area');
    else {
      const reason=`${project.coverFamily} patio cover has no exact paysheet row; confirm whether it should be paid as flat pan, pergola, or another approved row.`;
      unmapped.push(reason); addUnpriced({category:'Patio Covers',item:`${project.coverFamily} patio cover`,unit:'Per sqft',quantity:coverArea,reason});
    }
  }
  if(project.values.woodRoofEnabled===true||project.values.woodRoofEnabled==='true')
    add('patio-custom-wood',area,'derived:custom-wood-structure');
  if(project.coverScreenStyle&&project.coverScreenStyle!=='none'){
    if(measuredScreenPlf>0){
      add('screen-framing',measuredScreenPlf,`derived:screen-measured-plf:${project.coverScreenRailTreatment??'integrated-kick'}`);
    }else{
      const reason='Screen/enclosure scope is selected, but no measured active screen run PLF is available yet.';
      unmapped.push(reason);
      addUnpriced({category:'Screen Framing',item:`${project.coverScreenStyle} screen enclosure`,unit:'PLF / scope',quantity:0,reason});
    }
  }
  const concreteAreas=handoff.geometry?.siteConcreteAreas??[];
  const concreteArea=round2(concreteAreas.reduce((sum,item)=>sum+amount(item.areaSqFt),0));
  if(concreteArea>400)add('outdoor-concrete-large',concreteArea,'derived:site-concrete-area');
  else if(concreteArea>0)add('outdoor-concrete-small',concreteArea,'derived:site-concrete-area');

  const fixtures=handoff.addOns?.fixtures??[];
  const fans=fixtures.filter(item=>item.category==='fan').length;
  const canLights=fixtures.filter(item=>item.category==='can-light').length;
  if(fans)add('electrical-fan',fans,'derived:patio-fan-fixtures');
  if(canLights)add('electrical-light',canLights,'derived:can-light-fixtures');
  const otherFixtures=fixtures.filter(item=>item.category!=='fan'&&item.category!=='can-light').length;
  if(otherFixtures){
    const reason=`${otherFixtures} selected lighting/post fixture(s) have no exact paysheet electrical row; confirm whether to pay as customer light, 110 plug, or another row.`;
    unmapped.push(reason);
    fixtures.filter(item=>item.category!=='fan'&&item.category!=='can-light').forEach(item=>addUnpriced({category:'Electrical',item:item.label??'Unpriced electrical fixture',unit:'each',quantity:1,reason}));
  }
  const values=project.values;
  const explicitCounts:[string,string][]=[
    ['homeRunCount','electrical-home-run'],['patioHomeRunCount','electrical-home-run'],
    ['outletCount','electrical-110-plug'],['patioOutletCount','electrical-110-plug'],['woodOutlets','electrical-110-plug'],
    ['switchCount','electrical-switch'],['patioSwitchCount','electrical-switch'],
    ['gfciCount','electrical-gfci'],['outsideGfciCount','electrical-gfci'],
  ];
  for(const [field,key] of explicitCounts){const count=Math.round(amount(values[field]));if(count)add(key,count,`design:${field}`);}

  (handoff.materials??[]).forEach((item,index)=>{
    const key=materialRate(item,rates);
    const category=normalize(item.category),name=normalize(item.name),candidate=category.includes('sunroom')||category.includes('patio cover')||(category.includes('patio')&&!category.includes('fan')&&!category.includes('light'))||category.includes('custom extra')||category.includes('outdoor living')||category.includes('electrical')||(
      category.includes('decking')&&/(picture frame|drink rail|wrap post|wrap beam|skirting|underdeck|ceiling|railing|post light|sky light|subfloor|lvp)/.test(name));
    if(!key){
      if(candidate)addUnpriced({category:item.category,item:item.name,unit:item.unit,quantity:amount(item.quantity),reason:'This design item has no exact active row in the owner paysheet.'});
      return;
    }
    // Derived base deck/cover/rail rows own their area. Do not double-pay a
    // low-level stock row that merely describes that same base assembly.
    if(category==='decking'&&(name.includes('trex')||name.includes('composite deck')||name.includes('pvc deck')||name.includes('pressure treated wood deck')||name.includes('aluminum railing')||name.includes('vinyl railing')))return;
    if(category.includes('patio cover')&&!name.includes('tv wall')&&!name.includes('privacy wall'))return;
    const selected=rates.find(row=>row.key===key&&row.active!==false);
    if(!selected){addUnpriced({category:item.category,item:item.name,unit:item.unit,quantity:amount(item.quantity),reason:'The design mapping exists but this rate is not active in the current owner schedule.'});return;}
    const quantity=materialQuantity(item,selected);
    if(quantity>0)add(key,quantity,`material:${index}:${item.name}`);
    else if(candidate)addUnpriced({category:item.category,item:item.name,unit:item.unit,quantity:amount(item.quantity),reason:`The paysheet row exists but its unit does not match this design quantity (${item.unit}).`});
  });

  // Avoid silently presenting an empty result for a design whose primary
  // scope has not yet reached a supported pay row.
  if(!lines.length)unmapped.push('No paysheet rows matched this design revision. Confirm the installation scope before assigning a subcontractor.');
  return {
    schemaVersion:1,messageType:'sns.eztakeoff.sub-pay-v1',projectId:project.id,
    designRevision:project.revision,scheduleRevision:schedule.revision,currency:'USD',
    generatedAt:new Date().toISOString(),customer:{name:project.client.name,address:project.client.address},
    total:round2(lines.reduce((sum,line)=>sum+line.total,0)),lines,
    unmapped:Array.from(new Set(unmapped)),unpricedItems,assumptions,
  };
}

/** Stable staff-to-Estimator payload. No client review or presentation reads this. */
export function createSubPayHandoff(project:ConsultationProject,result:SubPayResult){
  return {
    schemaVersion:1 as const,messageType:'sns.eztakeoff.sub-pay-v1' as const,
    projectId:result.projectId,designRevision:result.designRevision,
    scheduleRevision:result.scheduleRevision,currency:'USD' as const,
    generatedAt:result.generatedAt,customer:result.customer,total:result.total,
    lines:result.lines,unmapped:result.unmapped,unpricedItems:result.unpricedItems,assumptions:result.assumptions,
    estimator:{quoteId:null,externalEstimateId:project.estimatingResponse?.externalEstimateId??null},
    visibility:'staff-and-assigned-subcontractor-only' as const,
  };
}
