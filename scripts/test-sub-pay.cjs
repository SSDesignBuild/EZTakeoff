const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
  const full=path.resolve(__dirname,'..',file.endsWith('.ts')||file.endsWith('.json')?file:file+'.ts');
  if(full.endsWith('.json'))return JSON.parse(fs.readFileSync(full,'utf8'));
  if(cache.has(full))return cache.get(full).exports;
  const mod={exports:{}}; cache.set(full,mod);
  const js=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true
  }}).outputText;
  new Function('require','module','exports',js)((name)=>name.startsWith('.')?load(path.resolve(path.dirname(full),name)):require(name),mod,mod.exports);
  return mod.exports;
}
const {makeConsultationProject}=load('src/lib/consultationProject');
const {createEstimateHandoff}=load('src/lib/estimatingBridge');
const {SUB_PAY_RATES,SUB_PAY_SCHEDULE_REVISION,calculateSubPay,createSubPayHandoff}=load('src/lib/subPay');
const panel=fs.readFileSync(path.resolve(__dirname,'../src/components/SubPayAdminPanel.tsx'),'utf8');
const settings=fs.readFileSync(path.resolve(__dirname,'../src/components/ConstructionPreferencesDialog.tsx'),'utf8');
const migration=fs.readFileSync(path.resolve(__dirname,'../supabase/migrations/20261204100000_sub_pay_schedule_revision2.sql'),'utf8');

assert.equal(SUB_PAY_SCHEDULE_REVISION,2);
assert.ok(SUB_PAY_RATES.length>=80,'The complete owner paysheet should be versioned, not just a sample');
assert.equal(SUB_PAY_RATES.find(row=>row.key==='electrical-fan').unitPay,210);
assert.equal(SUB_PAY_RATES.find(row=>row.key==='patio-insulated-3').unitPay,8);
assert.equal(SUB_PAY_RATES.find(row=>row.key==='deck-add-drink-rail').unitPay,10);
assert.equal(SUB_PAY_RATES.find(row=>row.key==='deck-aluminum-railing').unitPay,25);
assert.equal(SUB_PAY_RATES.find(row=>row.key==='deck-wrap-post-beams').unitPay,5);
assert.equal(SUB_PAY_RATES.find(row=>row.key==='deck-composite').unitPay,12);
assert.ok(panel.includes('saveSubPaySchedule')&&panel.includes('Deactivate'),'Master admin must be able to edit, add and deactivate schedule rows');
assert.ok(settings.includes('sergio@snsdesignbuild.com')&&settings.includes('SubPayAdminPanel'),'Master admin UI must be gated to the approved Sergio account in settings');
assert.ok(migration.includes('pending_sub_pay_admins')&&migration.includes('ez_save_sub_pay_schedule'),'Database schedule editor must be staff/private and revisioned');

const base=makeConsultationProject('00000000-0000-4000-8000-000000000001');
const baseResult=calculateSubPay(base,createEstimateHandoff(base));
const deck=baseResult.lines.find(row=>row.rateKey==='deck-composite');
assert.ok(deck&&deck.quantity>0,'Default composite deck must produce an internal sub-pay row');
assert.equal(deck.total,Math.round(deck.quantity*12*100)/100);
assert.equal(baseResult.messageType,'sns.eztakeoff.sub-pay-v1');
assert.equal(baseResult.designRevision,base.revision);
assert.equal(baseResult.scheduleRevision,2);
assert.ok(Array.isArray(baseResult.unpricedItems));
const editedSchedule={revision:99,rates:SUB_PAY_RATES.map(row=>row.key==='deck-composite'?{...row,unitPay:13}:row)};
const editedResult=calculateSubPay(base,createEstimateHandoff(base),editedSchedule);
assert.equal(editedResult.scheduleRevision,99);
assert.equal(editedResult.lines.find(row=>row.rateKey==='deck-composite').unitPay,13,'Admin schedule edits must flow into the calculator');
const customSchedule={revision:100,rates:[...SUB_PAY_RATES,{key:'custom-water-feature',category:'Custom Extras',item:'Water Feature',unit:'each',unitPay:77,active:true}]};
const customHandoff={...createEstimateHandoff(base),materials:[...createEstimateHandoff(base).materials,{name:'Water Feature',category:'Custom Extras',quantity:2,unit:'each',stockRecommendation:'Owner custom scope'}]};
const customResult=calculateSubPay(base,customHandoff,customSchedule);
assert.equal(customResult.lines.find(row=>row.rateKey==='custom-water-feature').total,154,'Admin-added item labels must map into future design material rows');

const covered={...base,kind:'covered-deck',coverFamily:'Classico',coverWidthFt:12,coverProjectionFt:10,
  coverRoofStyle:'studio',values:{...base.values,patioFanCount:1}};
const coveredResult=calculateSubPay(covered,createEstimateHandoff(covered));
const cover=coveredResult.lines.find(row=>row.rateKey==='patio-insulated-3');
assert.ok(cover,'Supported Renaissance cover should map to the approved insulated-cover row');
assert.equal(cover.quantity,120);
assert.equal(cover.total,960);
const sixCover={...covered,values:{...covered.values,panelThickness:6}};
const sixResult=calculateSubPay(sixCover,createEstimateHandoff(sixCover));
assert.equal(sixResult.lines.find(row=>row.rateKey==='patio-insulated-6').total,1200);
const fan=coveredResult.lines.find(row=>row.rateKey==='electrical-fan');
assert.ok(fan&&fan.quantity===1&&fan.total===210,'Selected patio fan must map to the paysheet electrical fan row');
const screen={...base,kind:'covered-deck',coverFamily:'Moderno',coverWidthFt:12,coverProjectionFt:10,coverScreenStyle:'dolce-standard'};
const screenResult=calculateSubPay(screen,createEstimateHandoff(screen));
assert.ok(screenResult.unpricedItems.some(row=>row.category==='Screen Framing'),'Unmapped enclosure work must be listed for owner pricing instead of silently omitted');
const sole={...base,kind:'covered-deck',coverFamily:'Solé',coverWidthFt:12,coverProjectionFt:10};
assert.ok(calculateSubPay(sole,createEstimateHandoff(sole)).unpricedItems.some(row=>row.category==='Motorized Units'),'Out-of-bracket motorized work must be listed for owner pricing');

const handoff=createSubPayHandoff(covered,coveredResult);
assert.equal(handoff.messageType,'sns.eztakeoff.sub-pay-v1');
assert.equal(handoff.visibility,'staff-and-assigned-subcontractor-only');
assert.equal('photoPresent' in handoff,false,'Private pay handoff must not include property photo data');
assert.equal('design_json' in handoff,false,'Private pay handoff must not expose cloud storage records');
assert.ok(Array.isArray(handoff.lines)&&handoff.total===coveredResult.total);
if(process.env.SHOW_UNPRICED==='1'){
  const variants={
    fresco:{...base,kind:'covered-deck',coverFamily:'Fresco',coverWidthFt:12,coverProjectionFt:10,coverRoofStyle:'studio'},
    aria:{...base,kind:'covered-deck',coverFamily:'Aria',coverWidthFt:12,coverProjectionFt:10,coverRoofStyle:'studio'},
    wood:{...base,values:{...base.values,woodRoofEnabled:true}},
    screen:{...base,kind:'covered-deck',coverFamily:'Moderno',coverWidthFt:12,coverProjectionFt:10,coverScreenStyle:'dolce-standard',coverWallSections:{front:'screen',left:'screen',right:'screen',rear:'screen'}}
  };
  const report={base:baseResult.unpricedItems,covered:coveredResult.unpricedItems};
  for(const [name,variant] of Object.entries(variants))report[name]=calculateSubPay(variant,createEstimateHandoff(variant)).unpricedItems;
  console.log(JSON.stringify(report,null,2));
}
console.log('PASS private sub-pay schedule, derived cover/deck/fan pay, exact revision handoff, and client-data exclusion');

