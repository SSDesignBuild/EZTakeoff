/* Runs against the actual source using its locked React/TypeScript deps.
 * This is a component markup/model check, not a browser simulation or visual pass. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]),req=require('node:module').createRequire(path.join(root,'package.json'));
const ts=req('typescript'),React=req('react'),{renderToStaticMarkup}=req('react-dom/server'),cache=new Map();
function load(file){let f=path.resolve(root,file);if(f.endsWith('.css'))return{};if(!fs.existsSync(f))f+=fs.existsSync(f+'.ts')?'.ts':'.tsx';if(f.endsWith('.json'))return JSON.parse(fs.readFileSync(f,'utf8'));if(cache.has(f))return cache.get(f).exports;let m={exports:{}};cache.set(f,m);const code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText;new Function('require','module','exports',code)(n=>n.startsWith('.')?load(path.resolve(path.dirname(f),n)):req(n),m,m.exports);return m.exports;}
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'e2e/project.json'),'utf8'))[0];
const {DeckDesigner}=load('src/components/DeckDesigner');
const {ManufacturerCoverPicker}=load('src/components/ConsultationVisualPickers');
const {ConsultationFinishDock}=load('src/components/ConsultationFinishDock');
const {EliteSunroomStudioOptions}=load('src/components/EliteSunroomStudioOptions');
const {buildDeckModel}=load('src/lib/deckModel');
const {getFinishDockTabs}=load('src/lib/consultationFinishDock');
const render=(c,props)=>renderToStaticMarkup(React.createElement(c,props));
const noop=()=>{};
const html=render(DeckDesigner,{values:fixture.values,onValuesChange:noop,allowSiteConcrete:true,requestedMode:'points'});
assert.match(html,/viewBox="0 0 1100 1100" class="deck-canvas"/);assert.equal((html.match(/<circle[^>]+class="deck-point(?: active)?"/g)||[]).length,6);
const walls=render(ManufacturerCoverPicker,{project:fixture,onChange:noop});assert.equal((walls.match(/<label>Wall system<select/g)||[]).length,6);assert.match(walls,/Enclosure sections/);assert.match(walls,/Integrated picket railing/);
const mixed={...fixture,coverWallSections:{'edge-1':{system:'open'},'edge-2':{system:'sunroom'}}};
const elite=render(EliteSunroomStudioOptions,{project:mixed,model:buildDeckModel(mixed.values),onChange:noop});assert.match(elite,/elite-studio-options/);
const stairs={...fixture,kind:'deck',coverFamily:'none',coverScreenStyle:'none',coverWallSections:{},values:{...fixture.values,stairCount:1,stairEdgeIndex:4,stairOffset:2,stairWidth:4,stairFasciaStyle:'straight',stairRailingLeft:true,stairRailingRight:true}};
const tabs=getFinishDockTabs(stairs);assert.ok(tabs.some(t=>t.label==='Stairs'));assert.ok(tabs.some(t=>t.label==='Fascia'));
const finish=render(ConsultationFinishDock,{project:stairs,onChange:noop,onRequestDetails:noop});assert.match(finish,/finish-dock-choice/);assert.match(finish,/>Stairs</);assert.match(finish,/>Fascia</);
assert.equal(buildDeckModel(stairs.values).stairCount,1);
console.log(JSON.stringify({status:'PASS_COMPONENT_FIXTURE',checks:['six SVG points and square viewBox','six independent wall selectors','mixed sunroom editor','stairs fixture and finish tabs','real React rendered finish choices'],limitations:'Server-rendered component markup/model only; no browser, CSS layout, touch, WebGL or visual pass.'},null,2));
