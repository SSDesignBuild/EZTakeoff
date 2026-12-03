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
const {planHouseWalls,houseWallPlanReference}=load('src/lib/houseContext');
const render=(c,props)=>renderToStaticMarkup(React.createElement(c,props));
const noop=()=>{};
const html=render(DeckDesigner,{values:fixture.values,onValuesChange:noop,allowSiteConcrete:true,requestedMode:'points'});
const houseValues={...fixture.values,houseContextEnabled:true,attachment:'siding',houseEdgeIndices:'[0]',houseWallHeightFt:12,houseRoofDepthFt:8,houseOpenings:JSON.stringify({0:[{kind:'door',stationFt:7,widthFt:3,bottomFt:0,heightFt:7}]})};
const [houseWall]=planHouseWalls(buildDeckModel(houseValues),houseValues),plan=houseWallPlanReference(houseWall,8,1);
assert.equal(plan.roof.length,4);assert.equal(Math.hypot(plan.roof[3].x-plan.from.x,plan.roof[3].y-plan.from.y),8);
assert.equal(Math.hypot(plan.openings[0].to.x-plan.openings[0].from.x,plan.openings[0].to.y-plan.openings[0].from.y),3);
const houseHtml=render(DeckDesigner,{values:houseValues,onValuesChange:noop,requestedMode:'house'});
assert.match(houseHtml,/aria-label="Existing house wall 1"/);assert.match(houseHtml,/aria-label="House door"/);
assert.match(html,/viewBox="0 0 1100 1100" class="deck-canvas"/);assert.equal((html.match(/<circle[^>]+class="deck-point(?: active)?"/g)||[]).length,6);
const walls=render(ManufacturerCoverPicker,{project:fixture,onChange:noop,section:'screen'});
const wallButtons=[...walls.matchAll(/data-room-section="([^"]+)" aria-pressed="(true|false)"/g)];
assert.equal(new Set(wallButtons.map(button=>button[1])).size,6);
assert.equal(wallButtons.filter(button=>button[2]==='true').length,1);
assert.equal((walls.match(/<label>Wall system<select/g)||[]).length,1);
assert.match(walls,/aria-label="Select screen wall"/);assert.match(walls,/Integrated pickets/);
const mixed={...fixture,coverWallSections:{'edge-1':{system:'open'},'edge-2':{system:'sunroom'}}};
const elite=render(EliteSunroomStudioOptions,{project:mixed,model:buildDeckModel(mixed.values),onChange:noop});assert.match(elite,/elite-studio-options/);
const stairs={...fixture,kind:'deck',coverFamily:'none',coverScreenStyle:'none',coverWallSections:{},values:{...fixture.values,stairCount:1,stairEdgeIndex:4,stairOffset:2,stairWidth:4,stairFasciaStyle:'straight',stairRailingLeft:true,stairRailingRight:true}};
const tabs=getFinishDockTabs(stairs);assert.ok(tabs.some(t=>t.label==='Stairs'));assert.ok(tabs.some(t=>t.label==='Fascia'));
const finish=render(ConsultationFinishDock,{project:stairs,onChange:noop,onRequestDetails:noop});assert.match(finish,/finish-dock-choice/);assert.match(finish,/>Stairs</);assert.match(finish,/>Fascia</);
assert.equal(buildDeckModel(stairs.values).stairCount,1);
const {WoodRoofControls}=load('src/components/WoodRoofControls');
const {planWoodRoof}=load('src/lib/woodRoofModel');
const woodValues={woodRoofEnabled:true,woodRoofShape:'gable',woodRoofMount:'freestanding',woodWidthFt:16,woodDepthFt:12,woodClearHeightFt:10,woodPitch:4,woodRakeFt:0,woodCeiling:'tongue-groove',woodEnclosure:'screen',woodFans:2,woodLights:4,woodOutlets:2};
const woodModel=planWoodRoof(woodValues),woodHTML=render(WoodRoofControls,{values:woodValues,model:woodModel,onValuesChange:noop});
assert.match(woodHTML,/Screen room \/ Elite sunroom/);assert.match(woodHTML,/Electrical fixtures and measured placement/);assert.match(woodHTML,/front:bay-1/);assert.match(woodHTML,/Fan 1[^<]*placed/);assert.match(woodHTML,/data-wood-field="woodEnclosure"/);assert.equal(woodModel.coordination.fixtures.length,6);
console.log(JSON.stringify({status:'PASS_COMPONENT_FIXTURE',checks:['six SVG points and square viewBox','six independent wall selectors','mixed sunroom editor','stairs fixture and finish tabs','real React rendered finish choices'],limitations:'Server-rendered component markup/model only; no browser, CSS layout, touch, WebGL or visual pass.'},null,2));

// Exercise the actual DeckDesigner event closures with controlled hook/DOM
// boundaries. In particular, pointer movement before React commits selection
// must work, and an unrelated/released pointer must not change the footprint.
{
 const slots=[],listeners=new Map(),effects=[],same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 let cursor=0,values={...fixture.values},captured=[],updates=0;
 const hooks={...React,useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},
  useRef(initial){const i=cursor++;return slots[i]??=( {current:initial});},
  useMemo(fn,deps){const i=cursor++,p=slots[i];if(!p||!same(p.deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
  useEffect(fn,deps){const i=cursor++,p=slots[i];if(!p||!same(p.deps,deps)){effects.push(fn);slots[i]={deps};}}};
 const file=path.join(root,'src/components/DeckDesigner.tsx'),m={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','module','exports',code)(n=>n==='react'?hooks:n.startsWith('.')?load(path.resolve(path.dirname(file),n)):req(n),m,m.exports);
 const nodes=(tree,pred)=>Array.isArray(tree)?tree.flatMap(v=>nodes(v,pred)):tree&&typeof tree==='object'&&tree.props?[...(pred(tree)?[tree]:[]),...nodes(tree.props.children,pred)]:[];
 const dom={getScreenCTM:()=>null,getBoundingClientRect:()=>({left:0,top:0,width:1100,height:1100}),setPointerCapture:id=>captured.push(id)};
 const oldWindow=global.window;global.window={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
 const original=JSON.parse(values.deckShape),event=(id,x=12,y=8,extra={})=>({pointerId:id,button:0,isPrimary:true,clientX:50+x*40,clientY:50+y*40,preventDefault(){},stopPropagation(){},...extra});
 function draw(){cursor=0;effects.length=0;const tree=m.exports.DeckDesigner({values,onValuesChange:fn=>{values=fn(values);updates++;},requestedMode:'points',allowSiteConcrete:true});const svg=nodes(tree,n=>n.type==='svg'&&n.props.className==='deck-canvas')[0];svg.ref.current=dom;effects.forEach(fn=>fn());return {svg,points:nodes(svg,n=>n.type==='circle'&&n.props.className?.split(' ').includes('deck-point'))};}
 function shape(x){const a=JSON.parse(values.deckShape);assert.equal(a.length,6);assert.ok(Math.abs(a[3].x-x)<1e-6);assert.ok(Math.abs(a[3].y-8)<1e-6);a.forEach((p,i)=>{if(i!==3)assert.deepEqual(p,original[i]);});}
 try{
  let ui=draw();assert.equal(ui.points.length,6);assert.equal(ui.points[3].props.style.touchAction,'none');
  ui.points[3].props.onPointerDown(event(7,10));assert.deepEqual(captured,[7]);
  ui.svg.props.onPointerMove(event(7,11));shape(11); // same render, before state flush
  ui=draw();assert.match(ui.points[3].props.className,/active/);ui.svg.props.onPointerMove(event(7,12));shape(12);
  let count=updates;ui.svg.props.onPointerMove(event(8,13));assert.equal(updates,count);
  listeners.get('pointercancel')(event(7));ui.svg.props.onPointerMove(event(7,13));assert.equal(updates,count);shape(12);
  ui=draw();ui.points[3].props.onPointerDown(event(8,12,8,{isPrimary:false}));ui.svg.props.onPointerMove(event(8,13));assert.equal(updates,count);
  ui.points[3].props.onPointerDown(event(9,12));ui.svg.props.onLostPointerCapture(event(9,12,8,{target:{},currentTarget:dom}));ui.svg.props.onPointerMove(event(9,13));shape(13);
  count=updates;ui.svg.props.onLostPointerCapture(event(9,13,8,{target:dom,currentTarget:dom}));ui.svg.props.onPointerMove(event(9,14));assert.equal(updates,count);
  console.log('PASS actual point handlers: capture, same-render movement, isolated saved corner, unrelated pointer, cancellation and lost capture (controlled DOM, not native touch).');
 }finally{global.window=oldWindow;}
}
