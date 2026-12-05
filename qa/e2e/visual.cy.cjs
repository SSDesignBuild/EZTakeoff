/* Real Cypress E2E tests against compiled dist. Synthetic fixture only. */
const fixture=require('./project.json');
const {cases}=require('../contract.cjs');
const fixtureRep='8b5cbe8e-a5fe-4ac9-a39d-59fe5818965d';
const KEY='sns-consultation-projects-v1:'+fixtureRep;
beforeEach(()=>{
 cy.intercept('GET','**/auth/v1/user',{id:fixtureRep,email:'qa@example.invalid'});
 cy.intercept({method:'GET',pathname:'/rest/v1/profiles',middleware:true},req=>{
  req.reply([{id:fixtureRep,role:'sales_rep'}]);
 });
 cy.on('window:before:load',win=>win.sessionStorage.setItem('sns-estimator-cloud-session-v1',JSON.stringify({access_token:'synthetic-only',refresh_token:'fixture-refresh',expires_at:Date.now()+3600000,user:{id:fixtureRep}})));
});
const svg='svg.deck-canvas',canvas='.consultation-3d-frame canvas';
const clone=x=>JSON.parse(JSON.stringify(x));
// Observe contexts requested by the application; never request a WebGL context
// from a test assertion. A premature getContext can permanently choose the
// wrong context attributes before React Three Fiber configures its renderer.
let contexts=new WeakMap();
const frames=new Map();
function observeContexts(win){
 contexts=new WeakMap();frames.clear();
 const proto=win.HTMLCanvasElement.prototype,original=proto.getContext;
 proto.getContext=function(type,...args){
  const gl=original.call(this,type,...args);
  if(type==='webgl2'&&gl)contexts.set(this,gl);
  return gl;
 };
 return contexts;
}
function changedPixels(a,b){
 if(a.length!==b.length)throw Error('Frame sample size changed');
 let changed=0;for(let i=0;i<a.length;i+=4){
  if(Math.max(a[i+3],b[i+3])<=20)continue;
  if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))>14)changed++;
 }return changed;
}
function waitForVisibleScene(){
 cy.get(canvas,{timeout:20000}).should($canvas=>{
  const surface=$canvas[0],gl=contexts.get(surface);
  expect(gl,'application-owned WebGL2 context').to.exist;
  expect(gl.isContextLost(),'WebGL context remains available').to.equal(false);
  const size=32,pixels=new Uint8Array(size*size*4);
  gl.readPixels(Math.floor((surface.width-size)/2),Math.floor((surface.height-size)/2),size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let visible=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>32)visible++;
  expect(visible,'opaque rendered pixels near the center of the Studio scene').to.be.greaterThan(128);
 });
 cy.window().then(win=>new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
}
function seed(mode){const data=clone(fixture);if(mode==='stairs'||mode==='lighting'||mode==='house'||mode==='wood'){
 Object.assign(data[0],{kind:'deck',coverFamily:'none',coverScreenStyle:'none',coverWallSections:{}});
 Object.assign(data[0].values,{stairCount:1,stairEdgeIndex:4,stairOffset:2,stairWidth:4,stairFasciaStyle:'straight',stairRailingLeft:true,stairRailingRight:true});
 if(mode==='lighting')Object.assign(data[0].values,{stairRiserStyle:'fascia',railingVisualId:'tt-ire-modern',railingPostSize:'3x3',lightingPostFixture:'none',lightingPostCapFixture:'none',lightingStairFixture:'none',lightingDeckFixture:'none',lightingPostPattern:'all',lightingPostCapPattern:'all',lightingStairPattern:'all',lightingStairPerRiser:1});
 if(mode==='wood')Object.assign(data[0].values,{stairCount:0,woodRoofEnabled:true,woodBase:'ground',woodOriginX:20,woodOriginZ:0,woodBaseY:0,woodWidthFt:16,woodDepthFt:12,woodClearHeightFt:10,woodRakeFt:0,woodRoofShape:'gable',woodRoofMount:'freestanding',woodRoofCover:'metal',woodPitch:4,woodCeiling:'tongue-groove',woodGableEnd:'queen-king-post',woodEnclosure:'none',woodFans:2,woodLights:4,woodOutlets:2});
 if(mode==='house')Object.assign(data[0].values,{attachment:'siding',houseEdgeIndices:'[0,5]',houseWallHeightFt:14,houseContextEnabled:true,houseSiding:'brick',houseRoofMaterial:'metal',houseOpenings:JSON.stringify({0:[{kind:'door',stationFt:7,widthFt:3,bottomFt:5,heightFt:6.5}]})});
 }return data;}
function open(stage,w,h,mode='room'){
 cy.viewport(w,h);
 cy.visit('/consultation/qa-L?stage='+stage,{onBeforeLoad(win){observeContexts(win);win.localStorage.setItem(KEY,JSON.stringify(seed(mode)));}});
 cy.get('.studio-workspace').should('exist');
}
const exactButton=label=>cy.contains('button',new RegExp('^'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')).should('be.enabled').scrollIntoView().click();
const setTime=(selector,hour)=>cy.get(selector).then($input=>{
 const input=$input[0],win=input.ownerDocument.defaultView;
 const setter=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set;
 setter.call(input,String(hour));
 input.dispatchEvent(new win.Event('input',{bubbles:true}));
 input.dispatchEvent(new win.Event('change',{bubbles:true}));
});
const featureTab={
 'Screen room':'screen','Sunroom':'sunroom','Gates':'gates','Wood roof':'wood',
 'House context':'house','Privacy wall':'privacy','Lighting & add-ons':'add-ons',
};
const featureAction={
 'Screen room':'Add screen room','Sunroom':'Add sunroom','Gates':'Add gate',
 'Wood roof':'Add wood roof','House context':'Add house context',
 'Privacy wall':'Add privacy wall','Lighting & add-ons':'Add lighting & fans',
};
const menuItem=label=>cy.get('body').then($body=>{
 const tab=$body.find(`.finish-dock-tabs [data-tab-id="${featureTab[label]}"]`);
 if(tab.length)return cy.wrap(tab).scrollIntoView().should('be.visible').click();
 return cy.get('.finish-dock-add-menu').contains('[role="menuitem"]',featureAction[label]??label)
  .scrollIntoView().should('be.visible').click();
});
const openFeature=label=>{
 cy.get('.finish-dock-add-button').scrollIntoView().click();
 return menuItem(label);
};
const houseContext=()=>cy.get('.house-context-settings').should('be.visible');
const saved=win=>JSON.parse(win.localStorage.getItem(KEY)||'[]').find(p=>p.id==='qa-L');
const readSaved=fn=>cy.window().should(win=>fn(saved(win)));
const studioStage=index=>cy.get('body').then($body=>{
 const projectMenu=$body.find('.studio-project-menu');
 if(projectMenu.length&&!projectMenu.is('[open]'))cy.contains('.studio-project-menu > summary','Project').click();
 cy.get('.consultation-step-nav:visible button').eq(index).click();
});
const saveRoom=()=>cy.contains('.room-config-actions button',/^Save changes$/).should('be.enabled').click();
function frameMetrics($svg,portrait){const el=$svg[0],r=el.getBoundingClientRect(),win=el.ownerDocument.defaultView;
 expect(el.querySelectorAll('.deck-point').length).eq(6);expect(r.width).greaterThan(100);expect(r.height).greaterThan(100);
 expect(Math.abs(r.width-r.height),'square drawing grid').lessThan(3);expect(r.left).at.least(-2);expect(r.right).at.most(win.innerWidth+2);
 expect(el.ownerDocument.documentElement.scrollWidth,'page horizontal overflow').at.most(win.innerWidth+2);
 if(portrait){expect(r.top).at.least(-2);expect(r.bottom).at.most(win.innerHeight+2);}
}
function pixels(c){const small=c.ownerDocument.createElement('canvas');small.width=small.height=192;const ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(c,0,0,192,192);const d=ctx.getImageData(0,0,192,192).data,colors=new Set();let visible=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>20){visible++;colors.add([d[i]>>4,d[i+1]>>4,d[i+2]>>4].join(','));}}return {visible,colors:colors.size,data:d};}
function render(name,alias,previous,selector=canvas,captureTop=false){
 let last=null,stableSince=0,capture=null;
 cy.get(selector,{timeout:60000}).scrollIntoView({duration:0});
 if(captureTop)cy.scrollTo('top',{duration:0,ensureScrollable:false});
 // Re-query after scroll and Suspense/React mounts. All measurements come
 // from the app-owned context, with its real drawing buffer configuration.
 cy.get(selector,{timeout:60000}).should($c=>{
  const c=$c[0],gl=contexts.get(c);
  if(captureTop){
   const doc=c.ownerDocument,win=doc.defaultView,box=c.getBoundingClientRect();
   expect(win.scrollY,'viewport captured at page top').eq(0);
   expect(box.top,'canvas starts in the capture').at.least(0);
   expect(box.bottom,'canvas ends in the capture').at.most(win.innerHeight);
   expect(doc.elementFromPoint(box.x+box.width/2,box.y+box.height/2),'model is unobscured').eq(c);
  }
  expect(gl,'application initialized WebGL2').to.exist;
  expect(gl.isContextLost(),'WebGL context lost').eq(false);
  expect(gl.getContextAttributes()?.preserveDrawingBuffer,'app drawing buffer preservation').eq(true);
  expect(c.width,'canvas width').greaterThan(100);expect(c.height,'canvas height').greaterThan(100);
  const p=pixels(c);
  expect(p.visible,'nontransparent WebGL pixels').greaterThan(400);
  expect(p.colors,'quantized rendered colors').greaterThan(5);
  const now=Date.now();
  if(!last||changedPixels(last.data,p.data)>3){last=p;stableSince=now;}
  expect(now-stableSince,'stable rendered frame duration (ms)').at.least(600);
  if(previous){const before=frames.get(previous);expect(before,'previous stable rendered frame').to.exist;expect(changedPixels(before.data,p.data),'changed rendered pixels').greaterThan(7);}
  capture=p;
 }).then(()=>{if(alias)frames.set(alias,capture);cy.log(name+': '+capture.visible+' visible pixels, '+capture.colors+' quantized colors');});
 cy.screenshot(name,{capture:'viewport',overwrite:true});
}
function wallSystemField(){return cy.contains('#studio-detail-options label','Wall system').find('select').scrollIntoView();}
function chooseFinish(key,color,material){
 let prior;cy.window().then(w=>{prior=saved(w).values[key];});
 cy.contains('.finish-dock-choice strong',new RegExp('^'+color+'$')).parents('button.finish-dock-choice').should('be.enabled').should($b=>expect($b.attr('aria-pressed'),'distinct finish choice').eq('false')).click();
 readSaved(p=>{expect(p.values[key],key+' saved selected material').eq(material);expect(p.values[key]).not.eq(prior);});
}
// Derive test coordinates from the actual SVG transform and known fixture
// stations, not a pixel offset subject to viewport scale/scroll and snapping.
function targetPoint(root,x,y){
 const points=root.querySelectorAll('.deck-point'),a=points[0],b=points[1];
 const scale=(Number(b.getAttribute('cx'))-Number(a.getAttribute('cx')))/18;
 const p=root.createSVGPoint();p.x=Number(a.getAttribute('cx'))+x*scale;p.y=Number(a.getAttribute('cy'))+y*scale;
 return p.matrixTransform(root.getScreenCTM());
}
function dispatchTouch(el,type,p,id=7){const w=el.ownerDocument.defaultView;el.dispatchEvent(new w.PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,isPrimary:true,button:type==='pointermove'?-1:0,buttons:type==='pointerup'||type==='pointercancel'?0:1,clientX:p.x,clientY:p.y}));}
function frameCadSheet(){
 const sheet=()=>cy.get('.cad-sheet-preview:visible svg[data-construction-cad]').last();
 sheet().then($svg=>$svg[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 sheet().should($svg=>{
  const svg=$svg[0],box=svg.getBoundingClientRect(),doc=svg.ownerDocument;
  expect(box.top,'sheet title clears the sticky controls').to.be.at.least(89);
  expect(box.bottom,'sheet footer is in view').to.be.at.most(doc.defaultView.innerHeight);
  expect(svg.contains(doc.elementFromPoint(box.left+box.width/2,box.top+12)),'sheet title is unobscured').to.equal(true);
 });
}
describe('EZTakeoff browser release gate',()=>{

 it(cases[0],()=>{open('layout',390,844);cy.get(svg).scrollIntoView().should($el=>frameMetrics($el,true));cy.screenshot('portrait',{capture:'viewport',overwrite:true});});
 it(cases[1],()=>{open('layout',844,390);cy.get(svg).scrollIntoView().should($el=>frameMetrics($el,false));cy.screenshot('landscape',{capture:'viewport',overwrite:true});});
 it(cases[2],()=>{
  open('layout',390,844);cy.get(svg).scrollIntoView({duration:0});
  cy.contains('.tag','Mode: points').should('exist');let before;
  cy.window().then(w=>{before=JSON.parse(saved(w).values.deckShape);expect(before[3]).deep.eq({x:10,y:8});});
  cy.get(svg+' .deck-point').eq(3).should($p=>expect($p.css('pointer-events'),'editable corner').eq('auto')).then($point=>{const p=$point[0];dispatchTouch(p,'pointerdown',targetPoint(p.ownerSVGElement,10,8));});
  cy.get(svg+' .deck-point').eq(3).should('have.class','active');
  const verifyShape=x=>readSaved(p=>{const a=JSON.parse(p.values.deckShape);expect(a,'six saved corners').length(6);expect(a[3].x,'dragged corner x').closeTo(x,1/24);expect(a[3].y,'dragged corner y').closeTo(8,1/24);a.forEach((v,i)=>{if(i!==3)expect(v,'unchanged corner '+(i+1)).deep.eq(before[i]);});});
  for(const x of [11,12]){cy.get(svg).then($el=>{const e=$el[0];dispatchTouch(e,'pointermove',targetPoint(e,x,8));});verifyShape(x);}
  cy.get(svg).then($el=>{const e=$el[0];dispatchTouch(e,'pointerup',targetPoint(e,12,8));});
  // A subsequent move without a down must not continue the completed gesture.
  cy.get(svg).then($el=>{const e=$el[0];dispatchTouch(e,'pointermove',targetPoint(e,13,8));});cy.wait(150);verifyShape(12);
  cy.screenshot('touch-drag',{capture:'viewport',overwrite:true});
  const empty=seed('room');empty[0].values.deckShape='[]';
  cy.visit('/consultation/qa-L?stage=layout',{onBeforeLoad(w){w.localStorage.setItem(KEY,JSON.stringify(empty));}});
  const gesture=(type,x,y)=>cy.get(svg).then($el=>{const root=$el[0],point=root.createSVGPoint();point.x=x;point.y=y;dispatchTouch(root,type,point.matrixTransform(root.getScreenCTM()));});
  gesture('pointerdown',260,260);gesture('pointerup',260,260);
  gesture('pointerdown',500,260);gesture('pointermove',650,260);
  cy.get('.preview-distance-label').should('be.visible');
  gesture('pointerup',650,260);cy.contains('.drawing-hint','Last segment').should('exist');
  readSaved(project=>expect(JSON.parse(project.values.deckShape)).length(2));
  gesture('pointerdown',650,500);gesture('pointercancel',650,500);
  readSaved(project=>expect(JSON.parse(project.values.deckShape)).length(2));
 });
 it(cases[3],()=>{open('options',1440,950);render('desktop-webgl');});
 it(cases[4],()=>{
  open('options',1440,950);cy.get('.finish-dock-add-button').click();menuItem('Screen room');
  const pick=()=>cy.get('[aria-label="Select screen wall"] button');
  pick().should('have.length',6);
  const editWall=id=>cy.get(`[aria-label="Select screen wall"] [data-room-section="${id}"]`).click();
  editWall('edge-1');wallSystemField().select('open');
  editWall('edge-2');wallSystemField().select('sunroom');
  editWall('edge-1');wallSystemField().should('have.value','open');
  editWall('edge-2');wallSystemField().should('have.value','sunroom');
  readSaved(p=>expect(p.coverWallSections?.['edge-2']?.system).not.eq('sunroom'));
  saveRoom();
  readSaved(p=>{
   expect(p.coverWallSections['edge-1'].system).eq('open');
   expect(p.coverWallSections['edge-2'].system).eq('sunroom');
   expect(Object.keys(p.coverWallSections)).to.have.members(['edge-1','edge-2']);
  });
  cy.viewport(390,844);
  render('mixed-wall-sections',null,null,canvas,true);
  cy.get('.room-config-actions').should('be.visible');
  cy.viewport(960,922);
  cy.get('.finish-dock-add-button').click();menuItem('Sunroom');
  cy.get('.elite-studio-options').should('be.visible');
  cy.get('.elite-studio-options select').first().should('have.css','-webkit-text-fill-color','rgb(24, 50, 48)');
  cy.scrollTo('top',{duration:0,ensureScrollable:false});
  cy.screenshot('sunroom-editor',{capture:'viewport',overwrite:true});
 });
 it(cases[5],()=>{open('options',1440,950,'stairs');render('fascia-before','beforeFascia');exactButton('Fascia');chooseFinish('fasciaMaterial','Dark Hickory','TimberTech Vintage - Dark Hickory');render('fascia-changed','afterFascia','beforeFascia');exactButton('Stairs');exactButton('Side fascia');chooseFinish('stairFasciaMaterial','Boardwalk','TimberTech Landmark - Boardwalk');render('stair-fascia-changed',null,'afterFascia');});
 it(cases[6],()=>{
  open('options',1440,950,'lighting');
  setTime('input[aria-label="Time of day"]',19.5);
  cy.get('.consultation-3d-frame').should('have.class','studio-evening').and('have.attr','data-time-hour','19.5');
  render('lighting-evening-off','noLamps');
  cy.get('.finish-dock-add-button').scrollIntoView().click();menuItem('Lighting & add-ons');
  exactButton('Post lights');chooseFinish('lightingPostFixture','TimberTech Small Accent Light','tt-small-accent');render('lighting-post','postLamps','noLamps');
  exactButton('Post caps');chooseFinish('lightingPostCapFixture','TimberTech 3″ IRE Post Cap Light','tt-ire-post-cap');render('lighting-cap','capLamps','postLamps');
  exactButton('Riser lights');chooseFinish('lightingStairFixture','TimberTech Recessed LED Riser Light','tt-recessed-riser');render('lighting-riser','riserLamps','capLamps');
  exactButton('Deck lights');chooseFinish('lightingDeckFixture','TimberTech In-Deck Light','tt-in-deck');render('lighting-deck','allLamps','riserLamps');
  setTime('input[aria-label="Time of day"]',14);
  cy.get('.consultation-3d-frame').should('not.have.class','studio-evening').and('have.attr','data-time-hour','14');
  readSaved(p=>{expect(p.values.lightingPostFixture).eq('tt-small-accent');expect(p.values.lightingPostCapFixture).eq('tt-ire-post-cap');expect(p.values.lightingStairFixture).eq('tt-recessed-riser');expect(p.values.lightingDeckFixture).eq('tt-in-deck');});
  render('lighting-day-off',null,'allLamps');
 });
 it(cases[7],()=>{
  open('layout',1440,950,'house');
  houseContext().contains('label','Show house in 3D').find('input').should('be.checked');
  houseContext().contains('label','Siding').find('select').scrollIntoView().select('vinyl');
  houseContext().contains('label','Siding color').find('input').scrollIntoView().should('be.visible');
  houseContext().contains('label','Soffit color').find('input').scrollIntoView().should('be.visible');
  cy.get('.house-context-settings .room-carousel-track').should($track=>{
   const following=$track.closest('.house-context-settings').find('.consultation-option-card')[0];
   expect(following.getBoundingClientRect().top,'demolition controls follow the house cards').greaterThan($track[0].getBoundingClientRect().bottom);
  });
  readSaved(p=>{expect(p.values.houseSiding).eq('vinyl');expect(JSON.parse(p.values.houseEdgeIndices)).deep.eq([0,5]);});
  studioStage(2);render('house-context');
  exactButton('Main deck');cy.get('select[aria-label="Decking collection"]').select('Trex Enhance Naturals');
  chooseFinish('deckingMaterial','Foggy Wharf','Trex Enhance Naturals - Foggy Wharf');
  cy.contains('.finish-dock-choice strong','Foggy Wharf').parents('button').should('contain.text','approximate 3D');
  render('trex-catalog');
  cy.viewport(390,844);
  openFeature('Gates');
  const editor=()=>cy.get('#studio-detail-options .deck-gate-editor');
  for(let i=0;i<2;i++)editor().contains('button',/^\+ Add gate$/).scrollIntoView().click();
  const secondGate=()=>editor().find('[aria-label="Gate settings"] [data-card-title="Gate 2"]');
  editor().find('[aria-label="Show Gate 2"]').scrollIntoView().click().should('have.attr','aria-current','true');
  secondGate().contains('label','Gate location').find('select').scrollIntoView().select('edge');
  readSaved(p=>expect(JSON.parse(p.values.deckGateEntries).map(gate=>gate.placement)).deep.eq(['stairs','edge']));
 });
 it(cases[8],()=>{
  open('options',1440,950,'wood');render('wood-frame','woodFrame');
  cy.get('.finish-dock-add-button').click();menuItem('Wood roof');
  cy.get('.finish-dock-add-button').click();menuItem('Screen room');
  const enclosure=()=>cy.get('#studio-detail-options select[data-wood-field="woodEnclosure"]');
  enclosure().select('screen');
  cy.get('[aria-label="Select screen wall"] button').should('have.length.at.least',2);
  cy.get('#studio-detail-options .wood-setting-groups input[type="checkbox"]').should('not.exist');
  cy.contains('label','Screen / railing arrangement').find('select').select('integrated-kick');
  cy.get('#studio-detail-options select[data-wood-opening^="front:"]').should('have.length',4);
  cy.get('#studio-detail-options select[data-wood-opening="front:left:1"]').scrollIntoView().select('screen');
  cy.get('#studio-detail-options select[data-wood-opening="front:left:2"]').scrollIntoView().select('fixed-glazing');
  saveRoom();
  readSaved(p=>{
   expect(Object.values(JSON.parse(p.values.woodScreenWallOptions)).some(wall=>wall.treatment==='integrated-kick')).eq(true);
   expect(JSON.parse(p.values.woodGableOpeningFinishes)).deep.eq({'front:left:1':'screen','front:left:2':'fixed-glazing'});
  });
  cy.get('[aria-label="Show Room footprint"]').scrollIntoView().click().should('have.attr','aria-current','true');
  const insetField=id=>cy.get(`[data-card-title="Room footprint"] [data-wood-field="${id}"]`).then(el=>{
   el[0].scrollIntoView({block:'center',inline:'nearest'});return el;
  }).should(el=>{
   const r=el[0].getBoundingClientRect();
   expect(el[0].ownerDocument.elementFromPoint(r.left+r.width/2,r.top+r.height/2),'center of '+id+' is reachable').eq(el[0]);
  });
  insetField('woodRoomLeftInsetFt').clear({scrollBehavior:'center'}).type('2',{scrollBehavior:'center'}).blur();
  insetField('woodRoomFrontInsetFt').clear({scrollBehavior:'center'}).type('3',{scrollBehavior:'center'}).blur();
  saveRoom();
  readSaved(p=>{expect(p.values.woodRoomLeftInsetFt).eq(2);expect(p.values.woodRoomFrontInsetFt).eq(3);});
  render('wood-screen','woodScreen','woodFrame');
  enclosure().scrollIntoView().select('sunroom');saveRoom();readSaved(p=>expect(p.values.woodEnclosure).eq('sunroom'));
  cy.contains('.finish-dock-tabs [role="tab"]','Sunroom').should('have.attr','aria-selected','true');
  cy.get('#studio-detail-options .elite-studio-options h3').contains(/^Sunrooms$/).should('be.visible');
  cy.get('#studio-detail-options select[data-wood-opening="front:left:1"]').should('have.value','screen');
  cy.contains('Configure the measured wood structure screen walls.').should('not.exist');
  render('wood-elite','woodElite','woodScreen');
  setTime('input[aria-label="Time of day"]',19.5);cy.get('.consultation-3d-frame').should('have.class','studio-evening');
  render('wood-evening',null,'woodElite');
 });
 it(cases[9],()=>{
  open('options',1440,950,'wood');render('wood-services-before','woodBare');
  cy.get('.finish-dock-add-button').click();menuItem('Wood roof');
  const field=id=>cy.get(`#studio-detail-options [data-wood-field="${id}"]`).scrollIntoView();
  cy.get('[aria-label="Wood roof settings"] .room-carousel-track').find('[data-room-group]').should('have.length.at.least',6);
  field('woodKneeBraces').check();field('woodGutter').check();field('woodGutterDownspouts').select('both');
  field('woodCeilingBacking').check();
  readSaved(p=>{expect(p.values.woodKneeBraces).eq(true);expect(p.values.woodGutter).eq(true);expect(p.values.woodGutterDownspouts).eq('both');expect(p.values.woodCeilingBacking).eq(true);});
  render('wood-services-after',null,'woodBare');
  cy.viewport(390,844);
  cy.contains('.finish-dock-tabs [role="tab"]','Lighting').scrollIntoView().click();
  exactButton('Ceiling fans');
  cy.get('[aria-label="Patio fan quantity"]').scrollIntoView().clear().should('have.value','').type('1').blur();
  readSaved(p=>expect(p.values.woodFans).eq(1));
  cy.document().should(doc=>expect(doc.documentElement.scrollWidth).at.most(392));
 });
 it(cases[10],()=>{
  open('layout',1440,950,'house');const panel=()=>cy.get('.property-site-plan');
  cy.get('svg.deck-canvas g[aria-label="Existing house wall 1"]').should('exist').find('[aria-label="House door"]').should('exist');
  panel().contains('button','Survey / measured lot').scrollIntoView().click();
  panel().contains('label','Provider').find('input').clear().type('Synthetic survey');
  panel().contains('label','Source reference').find('input').clear().type('Synthetic QA only');
  panel().contains('label','Data or survey date').find('input').type('2026-12-01');
  panel().find('textarea').clear().type(JSON.stringify([{x:0,y:0},{x:80,y:0},{x:80,y:120},{x:0,y:120}]),{parseSpecialCharSequences:false});
  panel().contains('button','Use surveyed / measured boundary').click();
  const field=label=>panel().contains('label',label).find('input');
  field('East offset').clear().type('20');field('South offset').clear().type('30');
  readSaved(p=>{const a=JSON.parse(p.values.propertySitePlan);expect(a.placement.x).eq(20);expect(a.placement.y).eq(30);expect(a.source.kind).eq('survey');expect(a.boundary.length).eq(4);});
  panel().find('svg[aria-label^="Property plan"]').should('be.visible');panel().find('tbody tr').should('have.length',4);
  panel().find('svg[aria-label^="Property plan"]').scrollIntoView();cy.screenshot('site-plan-placement',{capture:'viewport',overwrite:true});
  field('Required distance').clear().type('100');field('Jurisdiction / rule reference').clear().type('Synthetic rule (not a real jurisdiction)');panel().contains('button','Set entered rule').click();
  readSaved(p=>expect(JSON.parse(p.values.propertySitePlan).rules['0'].feet).eq(100));panel().find('tbody tr').first().should('contain.text','below rule');
  panel().find('tbody').scrollIntoView();cy.screenshot('site-plan-rule',{capture:'viewport',overwrite:true});
  const mc=seed('house');mc[0].client.address='319 Test St, Clarksville, TN';
  cy.intercept('GET','**/PublicParcels/MapServer/0/query*',{
   type:'FeatureCollection',features:[{type:'Feature',properties:{GISLINK:'QA-MC-1',PropertyAddress:'319 TEST ST',PropertyCity:'CLARKSVILLE',LAST_UPDATE:'12/4/2026 1:00:00 PM'},
    geometry:{type:'Polygon',coordinates:[[[-87.3,36.5],[-87.299,36.5],[-87.299,36.499],[-87.3,36.499],[-87.3,36.5]]]}}],
  }).as('montgomeryParcel');
  cy.intercept('GET','**/USA_Structures_View/FeatureServer/0/query*',{type:'FeatureCollection',features:[]});
  cy.visit('/consultation/qa-L?stage=layout',{onBeforeLoad(w){w.localStorage.setItem(KEY,JSON.stringify(mc));}});
  cy.wait('@montgomeryParcel');
  readSaved(p=>{const site=JSON.parse(p.values.propertySitePlan);expect(site.source.name).eq('Montgomery County Assessor · Public Parcels');expect(site.source.parcelId).eq('QA-MC-1');expect(site.boundary).to.have.length(4);});
  panel().find('svg[aria-label^="Property plan"]').scrollIntoView();
  cy.screenshot('site-plan-montgomery',{capture:'viewport',overwrite:true});
 });
 it(cases[11],()=>{
  open('photo',1440,950,'house');
  // A synthetic house-like photo with a strongly contrasting existing deck;
  // no real property photo is copied into the test fixture or QA artifacts.
  cy.window().then(async w=>{const c=w.document.createElement('canvas');c.width=960;c.height=480;const ctx=c.getContext('2d');ctx.fillStyle='#d4cbbc';ctx.fillRect(0,0,960,480);ctx.fillStyle='#4e7185';ctx.fillRect(100,90,200,120);ctx.fillStyle='#a2613d';ctx.fillRect(230,215,500,170);ctx.fillStyle='#f5f2ea';for(let y=10;y<200;y+=26)ctx.fillRect(0,y,960,3);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));return Cypress.Buffer.from(await blob.arrayBuffer());}).then(contents=>cy.get('input[type="file"][accept="image/png,image/jpeg,image/webp"]').selectFile({contents,fileName:'synthetic-property.png',mimeType:'image/png'},{force:true}));
  cy.get('img[alt="Client\'s house"]').should('be.visible');studioStage(1);
  const image=()=>houseContext().find('img[alt^="Private property photograph"]');
  const clickPhoto=(u,v)=>image().scrollIntoView().should($img=>expect($img[0].naturalWidth).greaterThan(0)).then($img=>cy.wrap($img).click(Math.round($img[0].clientWidth*u),Math.round($img[0].clientHeight*v)));
  [[.05,.05],[.95,.05],[.95,.95],[.05,.95]].forEach(([u,v])=>clickPhoto(u,v));
  exactButton('Apply to measured 3D wall');readSaved(p=>expect(JSON.parse(p.values.housePhotoFacade).quad.length).eq(4));
  exactButton('Mark existing items to exclude');clickPhoto(.23,.44);clickPhoto(.77,.81);
  readSaved(p=>{const f=JSON.parse(p.values.housePhotoFacade);expect(f.exclusions.length).eq(1);expect(f.exclusions[0].kind).eq('Existing deck');expect(f.exclusions[0].left).closeTo(.23,.02);});
  image().scrollIntoView();cy.screenshot('facade-exclusion-editor',{capture:'viewport',overwrite:true});
  studioStage(2);render('facade-masked','maskedFacade');
  openFeature('House context');
  image().should('be.visible');
  exactButton('Restore item 1');readSaved(p=>expect(JSON.parse(p.values.housePhotoFacade).exclusions).deep.eq([]));
  render('facade-restored',null,'maskedFacade');
  studioStage(0);
  cy.window().then(async w=>{
   const c=w.document.createElement('canvas');c.width=360;c.height=240;const g=c.getContext('2d');
   g.fillStyle='#364650';g.fillRect(0,0,360,240);g.fillStyle='#cdc3b4';g.fillRect(35,24,290,192);
   g.fillStyle='#252525';g.fillRect(215,75,45,50);
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));return Cypress.Buffer.from(await blob.arrayBuffer());
  }).then(contents=>cy.get('input[type="file"][accept="image/png,image/jpeg,image/webp"]').selectFile({contents,fileName:'synthetic-window.png',mimeType:'image/png'},{force:true}));
  readSaved(p=>expect(p.values.housePhotoFacade).eq(''));
  studioStage(1);image().should('be.visible');
  exactButton('Generate visible house facade');cy.contains('button',/^Apply facade and [1-9]/).click();
  readSaved(p=>{const openings=JSON.parse(p.values.houseOpenings);expect(openings[0].some(o=>o.kind==='window'&&o.measurement==='photo-inferred')).eq(true);expect(openings[0].some(o=>o.kind==='door')).eq(true);});
 });
 it(cases[12],()=>{
  const rep='8b5cbe8e-a5fe-4ac9-a39d-59fe5818965d',id='e4d465a1-97ca-4a6a-8648-25b0a684b265',quote='26eee519-638e-4019-8985-89e46aaaa6af';
  const contact={id:'qa-lead',name:'Synthetic Lead',address1:'1 Example Road',city:'La Vergne',state:'TN',postal_code:'37086',email:'qa@example.invalid',phone:'555-0100'};
  let savedDesign, targetedReads=0, leadFailures=0, imageUploads=0, imageStateReads=0, repairChecks=0;
  cy.intercept('POST','**/storage/v1/object/sns-design-private/'+id+'/revision-1.png',req=>{
   expect(req.headers.authorization).eq('Bearer synthetic-only');
   expect(req.headers['content-type']).eq('image/png');
   expect(req.headers['x-upsert']).eq('false');
   const png=Cypress.Buffer.from(req.body);
   expect([...png.subarray(0,8)]).deep.eq([137,80,78,71,13,10,26,10]);
   expect(png.readUInt32BE(16)).to.be.greaterThan(600);
   expect(png.length).to.be.greaterThan(5000);
   imageUploads++;req.reply({statusCode:200,body:{}});
  });
  cy.intercept('POST','**/auth/v1/**',{access_token:'synthetic-only',refresh_token:'synthetic-only',expires_in:3600,user:{id:rep,email:'qa@example.invalid'}});
  cy.intercept('**/rest/v1/**',req=>{
   expect(req.headers.authorization).eq('Bearer synthetic-only');
   const u=new URL(req.url);
   if(u.pathname.endsWith('/sns_ghl_customer_quickfill_v404')){
    expect(req.body.p_limit).eq(12);
    if(leadFailures++===0)return req.reply({statusCode:503,body:{message:'Synthetic connection error'}});
    return req.reply(contact.name.toLowerCase().includes(req.body.p_search.toLowerCase())?[contact]:[]);
   }
   if(u.pathname.endsWith('/sns_contact_quote_choices_v440')){
    expect(req.body.p_contact_id).eq('qa-lead');return req.reply([{id:quote,status:'draft',created_at:'2026-11-23T12:00:00Z',updated_at:'2026-11-23T12:00:00Z',cash_price:1234.56,financing_price:null}]);}
   if(u.pathname.endsWith('/sns_my_quote_ids_v404'))return req.reply([quote]);
   if(u.pathname.endsWith('/quotes')){
    if(u.searchParams.get('id')==='eq.'+quote&&!u.searchParams.has('ghl_contact_id'))return req.reply([{id:quote,ghl_contact_id:contact.id,customer_name:contact.name,customer_email:contact.email,customer_phone:contact.phone,address:contact.address1,status:'sent'}]);
    expect(u.searchParams.get('ghl_contact_id')).eq('eq.qa-lead');expect(u.searchParams.get('or')).includes('owner_id.eq.'+rep);return req.reply([{id:quote,status:'Draft',created_at:'2026-11-23T12:00:00Z',updated_at:'2026-11-23T12:00:00Z',cash_price:1234.56,financing_price:null}]);
   }
   if(u.pathname.endsWith('/sns_sold_job_image_repair_v1')){
    expect(req.method).eq('POST');expect(req.body).deep.eq({p_design:id,p_revision:1});
    req.alias='soldImageRepairCheck';repairChecks++;
    if(repairChecks===1)return req.reply({statusCode:404,body:{code:'PGRST202',message:'Function absent from the schema cache'}});
    // This sent quote already has its immutable PNG.
    return req.reply({statusCode:200,body:'false',headers:{'content-type':'application/json'}});
   }
   if(u.pathname.endsWith('/sns_design_image_state_v1')){
    imageStateReads++;expect(req.body).deep.eq({p_design:id,p_revision:1});return req.reply({body:JSON.stringify(imageUploads?'ready':'pending'),headers:{'content-type':'application/json'}});
   }
   if(u.pathname.endsWith('/sns_read_design_price_v1'))return req.reply({schemaVersion:1,projectId:id,requestRevision:savedDesign.design_json.revision,externalEstimateId:quote,quotedAt:savedDesign.design_json.updatedAt,financingEnabled:true,services:[{name:'Synthetic deck installation',unit:'sq ft',quantity:32,unitPrice:24,total:768}],tiers:[
    {id:'tier5',name:'5%',currency:'USD',scope:'Saved Estimator cash quote',price:1234.56,financingPrice:1391.82},
    {id:'tier7_5',name:'7.5%',currency:'USD',scope:'Offered Estimator cash quote',price:1294.19,financingPrice:1473.68}
   ]});
   expect(u.pathname).to.match(/\/quote_designs$/);
   if(u.searchParams.has('id')){
    targetedReads++;
    expect(u.searchParams.get('limit')).eq('1');
    return req.reply(u.searchParams.get('id')==='eq.'+id&&savedDesign?[savedDesign]:[]);
   }
   if(req.method==='POST'){savedDesign={...req.body,current_revision:1};expect(savedDesign.owner_id).eq(rep);expect(savedDesign.quote_id).eq(quote);expect(savedDesign.design_json.ghlContactId).eq(contact.id);}
   return req.reply(savedDesign?[savedDesign]:[]);
  });
  cy.visit('/consultation/'+id+'?stage=photo',{onBeforeLoad(w){w.sessionStorage.clear();w.localStorage.setItem(KEY,JSON.stringify([{...fixture[0],id}]));}});
  cy.contains('h1','Sign in to EZTakeoff').should('be.visible');cy.contains(contact.name).should('not.exist');
  cy.get('form[aria-label="EZTakeoff sign-in"]').within(()=>{
   cy.get('input[type=email]').type('qa@example.invalid');cy.get('input[type=password]').type('fixture-only',{log:false});
   cy.contains('button','Sign in').click();
  });
  exactButton('Choose a GoHighLevel lead');
  exactButton('Retry lead lookup');
  cy.contains('.estimator-lead-results button',contact.name).should('be.visible').scrollIntoView();
  cy.screenshot('estimator-lead-picker',{capture:'viewport',overwrite:true});
  cy.contains('label','Search Estimator leads').find('input').type('Unmatched lead');
  cy.contains('No matching leads.').should('be.visible');
  cy.contains('label','Search Estimator leads').find('input').clear().type('Synthetic');
  cy.contains('.estimator-lead-results button',contact.name).click();
  cy.contains('label','Property address').find('input').should('have.value','1 Example Road, La Vergne, TN 37086');
  cy.get('.studio-save-sync > summary').click();
  cy.contains('label','Estimator quote for this lead').find('select').select(quote);
  cy.contains('.stored-estimator-price','Cash price · $1,234.56').should('be.visible').scrollIntoView();
  cy.screenshot('estimator-quote-price',{capture:'viewport',overwrite:true});
  exactButton('Save this design to secure cloud');cy.contains('and its job design image are saved.',{timeout:45000}).should('exist');
  cy.then(()=>{expect(imageUploads).eq(1);expect(savedDesign.design_json.client.email).eq(contact.email);expect(savedDesign.design_json.estimateHandoff.projectId).eq(id);});
  cy.contains('a','Staff link to saved design').should('have.attr','href','/consultation/from-estimator/'+id);
  cy.visit('/consultation/from-estimator/'+id,{onBeforeLoad(w){w.localStorage.removeItem(KEY);w.sessionStorage.clear();}});
  cy.contains('h1','Sign in to EZTakeoff').should('be.visible');cy.contains(contact.name).should('not.exist');
  cy.then(()=>expect(targetedReads).eq(0));
  cy.get('form[aria-label="EZTakeoff sign-in"]').within(()=>{
   cy.get('input[type=email]').type('qa@example.invalid');cy.get('input[type=password]').type('fixture-only',{log:false});
   cy.contains('button','Sign in').click();
  });
  cy.contains('.consultation-project-row',contact.name).click();
  cy.wait('@soldImageRepairCheck').its('response.statusCode').should('eq',404);
  cy.location('pathname').should('eq','/consultation/'+id);
  cy.window().should(w=>{const project=JSON.parse(w.localStorage.getItem(KEY)).find(p=>p.id===id);expect(project.ghlContactId).eq(contact.id);expect(project.estimatingResponse.externalEstimateId).eq(quote);expect(project.estimatingResponse.tiers[0].price).eq(1234.56);});
  cy.window().then(w=>expect(JSON.parse(w.sessionStorage.getItem('sns-cloud-loaded-versions:'+fixtureRep))[id]).eq(1));
  studioStage(3);cy.contains('section[aria-label="Estimator estimate"]','Synthetic deck installation').should('contain.text','$768.00');cy.get('.studio-estimator-exchange > summary').click();
  cy.get('.consultation-pricing-tiers,.consultation-tier,.consultation-accepted-scope').should('not.exist');
  cy.get('section[aria-label="Estimator estimate"] .studio-estimate-total strong').should('have.length',2)
   .first().should('have.text','Total');
  cy.get('section[aria-label="Estimator estimate"] .studio-estimate-total strong').last().should('have.text','$1,391.82');
  cy.get('section[aria-label="Estimator estimate"]').scrollIntoView();cy.screenshot('estimator-offered-tiers',{capture:'viewport',overwrite:true});
  cy.window().should(w=>{
   const pricing=JSON.parse(w.localStorage.getItem(KEY)).find(p=>p.id===id).estimatingResponse;
   expect(pricing.selectedTierId).eq('tier5');expect(pricing.financingEnabled).eq(true);expect(pricing.tiers[1].financingPrice).eq(1473.68);
  });
  cy.visit('/consultation/from-estimator/'+quote);
  cy.contains('This design is unavailable to this Estimator account.').should('be.visible');
  cy.contains(contact.name).should('not.exist');
  cy.then(()=>{expect(targetedReads).eq(2);expect(repairChecks).eq(1);expect(imageStateReads).eq(1);expect(imageUploads).eq(1);});
  cy.visit('/consultation?quoteId='+quote);
  cy.contains('h2',contact.name).should('be.visible');
  cy.contains('a','Open saved design').should('have.attr','href','/consultation/from-estimator/'+id).click();
  cy.contains('.consultation-project-row',contact.name).click();
  cy.wait('@soldImageRepairCheck').its('response.statusCode').should('eq',200);
  cy.location('pathname').should('eq','/consultation/'+id);
  cy.window().should(w=>{
   const reopened=JSON.parse(w.localStorage.getItem(KEY)).find(p=>p.id===id);
   expect(reopened.ghlContactId).eq(contact.id);expect(reopened.estimatingResponse.externalEstimateId).eq(quote);
  });
  cy.then(()=>{expect(targetedReads).eq(3);expect(repairChecks).eq(2);expect(imageStateReads).eq(1);expect(imageUploads).eq(1);});
  cy.visit('/consultation?quoteId='+quote);
  cy.contains('button','Create a design for this quote').click();
  cy.window().should(w=>{
   const created=JSON.parse(w.localStorage.getItem(KEY)).find(p=>p.pendingEstimatorQuoteId===quote);
   expect(created.ghlContactId).eq(contact.id);expect(created.client.email).eq(contact.email);expect(created.client.address).eq(contact.address1);
  });
 });
 it(cases[13],()=>{
  const data=seed('room');
  data[0].values.attachment='siding';
  data[0].values.houseEdgeIndices='[0]';
  cy.viewport(1280,900);
  cy.visit('/consultation/qa-L?stage=photo',{onBeforeLoad(win){observeContexts(win);win.localStorage.setItem(KEY,JSON.stringify(data));}});
  cy.get('.studio-workspace').should('exist');
  const scenes=[];
  const photoInput=()=>cy.get('input[type=file][accept="image/png,image/jpeg,image/webp"]');
  let previousPhoto='',continueDecode,decodeStub;
  function checkMountedFacade(selector,expectedRelief){
   cy.get(selector).should(el=>{
    const mesh=scenes.map(s=>s.getObjectByName('calibrated-front-wall'))
     .find(m=>m?.__r3f.root.getState().gl.domElement===el[0]);
    expect(mesh?.material.map,'photographed front in the mounted design').to.exist;
    const pos=mesh.geometry.getAttribute('position');
    let min=Infinity,max=-Infinity;
    for(let i=0;i<pos.count;i++){min=Math.min(min,pos.getZ(i));max=Math.max(max,pos.getZ(i));}
    if(expectedRelief){expect(pos.count).greaterThan(1000);expect(max-min).greaterThan(.02);}
    else expect(max-min).eq(0);
   });
  }
  function checkMountedArchitecture(selector){
   cy.get(selector).should(el=>{
    const scene=scenes.find(s=>s.getObjectByName('textured-house-roof')?.__r3f.root.getState().gl.domElement===el[0]);
    expect(scene,'mounted house scene').to.exist;
    const roof=scene.getObjectByName('textured-house-roof'),walls=scene.getObjectByName('material-sided-house-walls');
    expect(roof?.material.map,'roof material texture').to.exist;
    expect(walls?.material.map,'unseen wall material texture').to.exist;
    expect(roof.geometry.getAttribute('uv').count,'textured roof coordinates').eq(roof.geometry.getAttribute('position').count);
    expect(walls.geometry.getAttribute('uv').count,'textured wall coordinates').eq(walls.geometry.getAttribute('position').count);
    expect(scene.getObjectByName('house-roof-fascia'),'physical eave and rake trim').to.exist;
    expect(scene.getObjectByName('opening-side-reveal'),'recessed opening return').to.exist;
   });
  }
  cy.window().then(async w=>{
   // Three.js' observation hook supplies actual mounted meshes without changing the shipped renderer.
   w.__THREE_DEVTOOLS__=new w.EventTarget();
   w.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)scenes.push(e.detail);});
   const c=w.document.createElement('canvas');c.width=360;c.height=240;const g=c.getContext('2d');
   g.fillStyle='#6c98b0';g.fillRect(0,0,360,240);g.fillStyle='#525550';
   g.beginPath();g.moveTo(30,63);g.lineTo(180,9);g.lineTo(330,63);g.fill();
   g.fillStyle='#ded3be';g.fillRect(30,63,300,147);g.fillStyle='#282f34';g.fillRect(80,95,40,52);g.fillRect(224,104,36,96);
   const photoBytes=async()=>Cypress.Buffer.from(await (await new Promise(resolve=>c.toBlob(resolve,'image/png'))).arrayBuffer());
   const previous=await photoBytes();
   g.fillStyle='#ee0793';g.fillRect(134,105,46,26);
   g.fillStyle='#16d136';g.fillRect(338,98,14,70);
   return {previous,current:await photoBytes()};
  }).then(({previous,current})=>{
   cy.wrap(current,{log:false}).as('newHouseBytes');
   photoInput().selectFile({contents:previous,fileName:'previous-house.png',mimeType:'image/png'},{force:true});
  });
  cy.contains('button','Build my house').should('be.enabled');
  cy.get('img[alt="Client\'s house"]').then(el=>{previousPhoto=el[0].src;});
  // A failed replacement must leave the previous private source usable.
  photoInput().selectFile({contents:Cypress.Buffer.from('not-a-photo'),fileName:'invalid.png',mimeType:'image/png'},{force:true});
  cy.get('.consultation-photo-drop [role="alert"]').should('be.visible');
  cy.get('img[alt="Client\'s house"]').should(el=>expect(el[0].src).eq(previousPhoto));
  cy.window().then(w=>{
   const bitmap=w.createImageBitmap.bind(w);
   decodeStub=cy.stub(w,'createImageBitmap').callsFake((input,...args)=>{
    if(input?.name!=='replacement-facade.png')return bitmap(input,...args);
    return new w.Promise((ok,fail)=>{continueDecode=()=>bitmap(input,...args).then(ok,fail);});
   });
  });
  cy.get('@newHouseBytes').then(contents=>photoInput().selectFile({contents,fileName:'replacement-facade.png',mimeType:'image/png'},{force:true}));
  photoInput().should('be.disabled');
  cy.get('.photo-house-builder').should('not.exist');
  cy.then(()=>{expect(continueDecode).to.be.a('function');decodeStub.restore();continueDecode();});
  cy.get('img[alt="Client\'s house"]').should(el=>expect(el[0].src).not.eq(previousPhoto));
  const img='.photo-house-source img';
  const tap=(x,y)=>cy.get(img).scrollIntoView().then(el=>cy.wrap(el).click(el.width()*x,el.height()*y));
  const disclosure=()=>cy.contains('button','Adjust house or remove an object');
  const adjust=()=>{disclosure().should('have.attr','aria-expanded','false');disclosure().click();
   disclosure().should('have.attr','aria-expanded','true');cy.get('.photo-house-edit-fields').should('be.visible');};
  cy.contains('button','Build my house').should('be.enabled');cy.get('.photo-house-edit-fields').should('not.exist');
  adjust();
  cy.get('.photo-house-source .house-boundary').first().should(el=>{
   const corners=el[0].points;
   expect(corners.numberOfItems,'detected facade corners').eq(4);
   for(let i=0;i<4;i++){expect(corners.getItem(i).x).within(0,100);expect(corners.getItem(i).y).within(0,100);}
  });
  cy.contains('label','Wall section 1').find('input').should('be.checked');
  cy.contains('.photo-house-builder button',/^Build my house$/).should('be.enabled');
  cy.get('.photo-house-preview canvas').should('be.visible').should(el=>{
   const gl=contexts.get(el[0]);expect(gl,'house preview WebGL').to.exist;
   const rgba=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   let marked=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]>120&&rgba[i]>rgba[i+1]*1.6&&rgba[i+2]>rgba[i+1]*1.4&&rgba[i+3]>180)marked++;
   expect(marked,'photographed color patch visible on the rendered house').greaterThan(20);
  });
  cy.get('.photo-house-views').scrollIntoView();cy.screenshot('photo-house-draft',{capture:'viewport',overwrite:true});
  exactButton('Mark a window');tap(.39,.46);tap(.49,.54);
  checkMountedArchitecture('.photo-house-preview canvas');
  exactButton('Split a house section');tap(.65,.5);cy.contains('label','Wall section 2').find('input').uncheck();
  exactButton('Outline an item to leave out');cy.contains('label','Item to leave out').find('select').select('Existing deck');tap(.16,.7);tap(.45,.71);tap(.39,.84);tap(.19,.86);
  exactButton('Close outline and leave out');cy.contains('button','Restore existing deck 1').should('exist');
  cy.intercept('GET','https://huggingface.co/g-ronimo/lama/**',{statusCode:503,body:''}).as('offlineRemoval');
  exactButton('Use house in Studio');
  cy.contains('.consultation-step-nav button[aria-current="step"]','Draw the design').should('be.visible');
  readSaved(p=>{const h=JSON.parse(p.values.housePhotoModel);expect(h.rise).greaterThan(0);expect(h.sections.map(s=>s.keep)).deep.eq([true,false]);expect(h.exclusions[0].outline.length).eq(4);});
  cy.wait('@offlineRemoval');cy.contains('The removal model was unavailable.').should('exist');
  studioStage(2);
  render('photo-house-edited');
  studioStage(1);cy.get('g[aria-label^="Existing house wall"]').should('exist');
  studioStage(0);adjust();cy.contains('label','Wall section 2').find('input').should('not.be.checked').check();
  exactButton('Restore existing deck 1');exactButton('Use house in Studio');
  readSaved(p=>{const h=JSON.parse(p.values.housePhotoModel);expect(h.sections.every(s=>s.keep)).eq(true);expect(h.exclusions).deep.eq([]);});
  studioStage(0);adjust();
  exactButton('Trace a visible side wall');
  cy.contains('label','Measured side length (ft)').find('input').type('16');
  tap(.99,.32);tap(.99,.78);
  cy.contains('Side wall added.').should('be.visible');
  cy.get('.photo-house-preview canvas').should(el=>{
   const gl=contexts.get(el[0]);
   const rgba=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   let green=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i+1]>100&&rgba[i+1]>1.5*Math.max(rgba[i],rgba[i+2])&&rgba[i+3]>180)green++;
   expect(green,'marker on the calibrated side wall').greaterThan(20);
  });
  render('photo-measured-side',null,null,'.photo-house-builder[aria-label="House from photo"] canvas');
  exactButton('Use house in Studio');
  readSaved(p=>{const h=JSON.parse(p.values.housePhotoModel);expect(h.sidePhoto.end).eq('right');expect(h.sections.at(-1).depthFt).eq(16);});
  studioStage(0);adjust();exactButton('Remove side-wall photo');exactButton('Use house in Studio');
  readSaved(p=>{const h=JSON.parse(p.values.housePhotoModel);expect(h.sidePhoto).eq(undefined);expect(h.sections.at(-1).depthFt).eq(16);});
  studioStage(2);
  checkMountedFacade(canvas,false);
  // Restore a small, known depth field for the synthetic fixture. Model inference is a separate check.
  cy.window().then(async win=>{
   const request=operation=>new Promise((resolve,reject)=>{operation.onsuccess=()=>resolve(operation.result);operation.onerror=()=>reject(operation.error);});
   const db=await request(win.indexedDB.open('sns-consultation-media:'+fixtureRep,1));
   try{
    const blob=await request(db.transaction('home-photos').objectStore('home-photos').get('qa-L'));
    const hash=await win.crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    const digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    const width=42,height=28,depth=Uint8Array.from({length:width*height},(_,i)=>{
     const x=(i%width)/(width-1),y=Math.floor(i/width)/(height-1);
     return Math.round(70+65*x+50*Math.exp(-((x-.52)**2+(y-.6)**2)/.012));
    });
    const tx=db.transaction('home-photos','readwrite');
    tx.objectStore('home-photos').put({width,height,depth,aspect:1.5,digest},['qa-L','depth']);
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
   }finally{db.close();}
  });
  studioStage(0);cy.get('.photo-source-depth > summary').click();cy.contains('Saved preview restored.').should('exist');
  const surface='[aria-label="Interactive photo depth surface"] canvas';
  render('photo-depth-front','photoDepthFront',null,surface);
  exactButton('View from right');render('photo-depth-orbit',null,'photoDepthFront',surface);
  exactButton('Build my house');
  cy.get('.photo-house-edit-fields').should('be.visible');
  cy.contains('.consultation-step-nav button[aria-current="step"]','Property').should('be.visible');
  exactButton('Use house in Studio');
  cy.contains('.consultation-step-nav button[aria-current="step"]','Draw the design').should('be.visible');
  studioStage(2);checkMountedFacade(canvas,true);checkMountedArchitecture(canvas);
  render('photo-depth-studio');
  studioStage(3);exactButton('Present design');
  cy.get('dialog [data-photo-view="calibrated"]').should('exist');
  exactButton('Orbit view');checkMountedFacade('dialog '+canvas,true);exactButton('House photo view');
  cy.get('dialog [data-photo-view="calibrated"] canvas').should(el=>{
   const photo=scenes.map(scene=>scene.getObjectByName('photographed-property-context')).find(mesh=>mesh?.__r3f.root.getState().gl.domElement===el[0]);
   expect(photo?.material.uniforms.photo.value,'calibrated source photograph present').to.exist;
  });
  render('photo-aligned-presentation',null,null,'dialog '+canvas);
  exactButton('Close presentation');studioStage(0);
  cy.window().then(async win=>{
   const replacement=win.document.createElement('canvas');replacement.width=80;replacement.height=60;
   const ctx=replacement.getContext('2d');ctx.fillStyle='#42494a';ctx.fillRect(0,0,80,60);
   const blob=await new Promise(resolve=>replacement.toBlob(resolve,'image/png'));
   return Cypress.Buffer.from(await blob.arrayBuffer());
  }).then(contents=>cy.get('input[type=file][accept="image/png,image/jpeg,image/webp"]').selectFile({contents,fileName:'replacement.png',mimeType:'image/png'},{force:true}));
  cy.get('.photo-source-depth > summary').click();cy.contains('button','Generate 3D photo preview').should('exist');cy.get(surface).should('not.exist');
 });
 it(cases[14],()=>{
  const project=seed('stairs')[0],id='qa-cover-cad',now='2026-12-02T00:00:00.000Z';
  project.kind='covered-deck';
  Object.assign(project,{coverFamily:'Moderno',coverFraming:'standard',coverMount:'wall-attached',coverRoofStyle:'studio',coverWidthFt:16,coverProjectionFt:11,coverSideOverhangFt:1,coverFrontOverhangFt:1,coverHeightFt:9,coverScreenStyle:'none',coverDoorEnabled:false,estimatingResponse:null});
  project.values={...project.values,deckShape:JSON.stringify([{x:0,y:0},{x:18,y:0},{x:18,y:12},{x:0,y:12}]),deckHeight:5,
   panelWidth:4,fanBeamCount:2,fanBeamSelections:'[]',patioFanCount:2,patioFanAttachment:'panel',
   stairCount:1,stairEdgeIndex:2,stairOffset:6,stairWidth:4,stairRailingLeft:true,stairRailingRight:true,stairProposalVisible:true};
  const snapshot={schemaVersion:1,id,createdAt:now,updatedAt:now,copyRevision:1,sourceProjectId:project.id,sourceRevision:project.revision,title:project.title,
   project,values:{...project.values,poJobName:project.title,customerName:'',jobAddress:'',customerPhone:'',customerEmail:''}};
  cy.viewport(1440,950);
  cy.visit('/service/decks?studioTakeoff='+id,{onBeforeLoad(win){win.localStorage.setItem('sns-studio-takeoff-v1:'+id+':'+fixtureRep,JSON.stringify(snapshot));}});
  cy.get('.construction-cad-panel').should('be.visible');
  cy.get('[data-sheet-id="C101"]').should('exist').click();
  cy.get('[data-testid="construction-cad-sheet"]').scrollIntoView().should('contain.text','PROPOSED SUPPORT BEAM');
  frameCadSheet();cy.screenshot('crew-overview-support',{capture:'viewport',overwrite:true});
  for(const [sheetId,screenshotName] of [['E101','crew-e101'],['E102','crew-e102'],['E103','crew-e103']]){
   cy.get(`[data-sheet-id="${sheetId}"]`).should('exist').click().should('have.attr','aria-current','page');
   cy.get('[data-testid="construction-cad-sheet"] svg').scrollIntoView().should($svg=>{
    expect($svg[0].querySelectorAll('text,line,polyline,polygon,circle').length,'rendered CAD geometry and labels').greaterThan(10);
    if(sheetId==='E101'){
     const labels=[...$svg[0].querySelectorAll('text')].map(e=>e.textContent).join(' ');
     expect(labels).to.include('PANEL MODULE SCHEDULE');
     expect(labels).to.include('FAN BEAM');
     expect(labels).to.include('1 FT INSET');
     expect($svg[0].querySelectorAll('[data-part-id^="E-PANEL-"]').length).to.be.greaterThan(3);
     expect($svg[0].querySelectorAll('line[data-part-id^="E-FAN-BEAM-"]').length).to.equal(2);
    }
   });
   frameCadSheet();cy.screenshot(screenshotName,{capture:'viewport',overwrite:true});
  }
 });
 it('patio fan-beam panel layout',()=>{
  cy.viewport(1440,950);cy.visit('/service/patio-covers');
  cy.contains('label','Width (ft)').find('input').scrollIntoView().clear().type('19.5');
  cy.contains('label','Fan beam count').find('input').scrollIntoView().clear().type('2');
  cy.get('.patio-sheet-svg').scrollIntoView().should('be.visible');
  cy.get('.patio-sheet-svg [data-panel-kind="fan-beam"]').should('have.length',2);
  cy.get('.patio-sheet-svg [data-panel-kind="cut"]').should($panels=>expect($panels.length).at.least(2));
  cy.get('.patio-sheet-svg [data-panel-kind]').each($group=>{
   const panel=$group[0],rect=panel.querySelector('rect'),label=panel.querySelector('text');
    const panelBox=rect.getBoundingClientRect(),labelBox=label.getBoundingClientRect();
    expect(labelBox.left,'panel label stays inside its module').at.least(panelBox.left-1);
    expect(labelBox.right,'panel label stays inside its module').at.most(panelBox.right+1);
    expect(labelBox.top,'panel label starts inside its module').at.least(panelBox.top-1);
    expect(labelBox.bottom,'panel label ends inside its module').at.most(panelBox.bottom+1);
   expect(label.textContent).to.contain(panel.getAttribute('data-panel-kind')==='cut'?'cut panel':panel.getAttribute('data-panel-kind')==='fan-beam'?'fan beam':'standard panel');
  });
  cy.get('.patio-sheet-svg .patio-post-label').each($label=>{
   const svg=$label[0].ownerSVGElement;
   expect(svg,'post callout belongs to the patio plan').to.exist;
   const gutterLabel=svg.querySelector('.patio-gutter-label');
   const widthDimension=svg.querySelector('.patio-width-label');
   expect(gutterLabel,'patio plan includes its gutter label').to.exist;
   expect(widthDimension,'patio plan includes its width dimension').to.exist;
   const box=$label[0].getBoundingClientRect();
   const gutter=gutterLabel.getBoundingClientRect();
   const widthLabel=widthDimension.getBoundingClientRect();
   const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
   expect(overlaps(box,gutter),'post callout clears gutter label').to.equal(false);
   expect(overlaps(box,widthLabel),'post callout clears overall width dimension').to.equal(false);
  });
  cy.screenshot('patio-fan-panels',{capture:'viewport',overwrite:true});
 });
 it(cases[16],()=>{
  const project=seed('room')[0];
  Object.assign(project,{kind:'covered-deck',coverFamily:'Moderno',coverScreenStyle:'dolce-standard',
   coverDoorEnabled:true,coverDoorSide:'front',coverWallSections:{},
   coverPrivacyWallGaps:{front:2,left:0,right:0,rear:0},
   coverPrivacyMount:{front:'center',left:'center',right:'center',rear:'center'},
   coverWallDoors:{front:{enabled:true,positionInches:72,model:'A-100',finish:'match',hinge:'left',swing:'out',pet:'none'}}});
  project.values={...project.values,deckShape:JSON.stringify([{x:0,y:0},{x:18,y:0},{x:18,y:12},{x:0,y:12}]),deckHeight:5,stairCount:0};
  cy.viewport(1440,950);
  cy.visit('/consultation/qa-L?stage=options',{onBeforeLoad(w){observeContexts(w);w.localStorage.setItem(KEY,JSON.stringify([project]));}});
  cy.get('.studio-workspace').should('exist');
  cy.get('.finish-dock-add-button').click();menuItem('Privacy wall');
  cy.get('[data-wall-id="front"]').within(()=>cy.contains('label','Privacy panel mounting').find('select').select('outside'));
  readSaved(p=>expect(p.coverPrivacyMount.front).eq('outside'));
  cy.contains('button',/^Clear PCA entry on /).should('be.visible').click();
  readSaved(p=>expect(p.coverWallDoors.front.enabled).eq(false));
  cy.get('.finish-dock-add-button').click();menuItem('Screen room');
  cy.contains('[aria-label="Select screen wall"] button',/^Right$/).click();
  cy.get('[data-wall-id^="right"]').first().within(()=>{
   cy.contains('label','Include a screen door').find('input').scrollIntoView().check();
   const station=()=>cy.contains('label','Door center from wall start (in)').find('input').scrollIntoView();
   // Cypress type focuses the field itself; a separate click lets its runner steal focus.
   station().type('{selectall}60{enter}');
   station().should('have.value','60');
   cy.contains('label','PCA single-leaf door model').find('select').scrollIntoView().select('A-500');
   cy.contains('label','Door finish').find('select').scrollIntoView().select('Bronze');
  });
  saveRoom();
  readSaved(p=>{const [id,door]=Object.entries(p.coverWallDoors).find(([key,value])=>key.startsWith('right')&&value.enabled);expect(id).to.be.a('string');expect(door.positionInches).eq(60);expect(door.model).eq('A-500');expect(door.finish).eq('Bronze');});
  waitForVisibleScene();
  cy.get('[data-room-group="door"] .room-card-content').scrollTo('top');
  cy.get('[data-wall-id^="right"]').first().within(()=>
   cy.contains('label','Door center from wall start (in)').find('input').should('have.value','60'));
  cy.screenshot('per-wall-privacy-door-editor',{capture:'viewport',overwrite:true});
 });
});

describe('Property drawing and client presentation',()=>{
 it('rotated parcel on the editable drawing',()=>{
  const data=seed('house'),site={version:1,boundary:[{x:-10,y:-10},{x:60,y:-10},{x:60,y:60},{x:-10,y:60}],
   source:{kind:'survey',name:'Synthetic survey',date:'2026-12-02',reference:'QA',parcelId:'TEST',address:''},
   placement:{x:16,y:22,degrees:31},rules:{}};
  data[0].values.propertySitePlan=JSON.stringify(site);
  cy.viewport(1280,900);
  cy.visit('/consultation/qa-L?stage=layout',{onBeforeLoad(w){w.localStorage.setItem(KEY,JSON.stringify(data));}});
  const boundary=svg+' polygon[aria-label="Property boundary"]';
  let before;
  cy.get(boundary).should('be.visible').then($p=>{
   const [a,b]=Array.from($p[0].points);
   expect(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,'inverse plan rotation').closeTo(-31,.02);
   before=$p.attr('points');
  });
  exactButton('Fit design');cy.get(boundary).should($p=>expect($p.attr('points')).not.eq(before));
  exactButton('Fit property');cy.get(boundary).should($p=>expect($p.attr('points')).eq(before));
  cy.get(svg).scrollIntoView();cy.screenshot('rotated-property-drawing',{capture:'viewport',overwrite:true});
 });
 it('in-person presentation lighting and saved image',()=>{
  open('render',1280,900,'house');
  exactButton('Present design');
  const modal='dialog.client-presentation[open]',frame=modal+' canvas';
  cy.get(modal).should('be.visible');
  render('client-presentation-day','clientDay',null,frame);
  setTime(modal+' input[aria-label="Presentation time of day"]',19.5);
  cy.get(modal+' [data-time-hour]').should('have.attr','data-time-hour','19.5');
  render('client-presentation-evening',null,'clientDay',frame);
  cy.get(modal).contains('button','Fit design').click();
  cy.get(modal).contains('button','Save image').should('be.enabled').click();
  cy.get(modal).contains('Presentation image saved.').should('be.visible');
  cy.window().then(w=>{
   const filename='EZTakeoff-design-'+saved(w).revision+'-730PM.png';
   cy.readFile(Cypress.config('downloadsFolder')+'/'+filename,null,{timeout:30000}).should(data=>{
    expect(Array.from(data.subarray(0,8))).deep.eq([137,80,78,71,13,10,26,10]);
    expect(data.length,'rendered PNG byte length').greaterThan(10000);
   });
  });
  cy.focused().should('have.text','Save image');
  cy.get(modal).contains('button','Save day + evening').click();
  cy.get(modal).contains('Day and evening images saved.').should('be.visible');
  cy.window().then(w=>{
   const prefix=Cypress.config('downloadsFolder')+'/EZTakeoff-design-'+saved(w).revision+'-';
   let day;
   cy.readFile(prefix+'day.png',null,{timeout:30000}).then(bytes=>{
    expect(bytes.length,'day image bytes').greaterThan(10000);day=bytes;
   });
   cy.readFile(prefix+'evening.png',null,{timeout:30000}).should(bytes=>{
    expect(bytes.length,'evening image bytes').greaterThan(10000);
    expect(bytes.equals(day),'distinct light and shadow output').eq(false);
   });
  });
  cy.press(Cypress.Keyboard.Keys.ESC);cy.get(modal).should('not.exist');
  cy.focused().should('have.text','Present design');
 });
 it('18 x 12 Town and Country centered moved and paired CAD',()=>{
  cy.viewport(1440,950);cy.visit('/service/patio-covers');
  function setNumber(label,value){cy.contains('label',label).find('input').scrollIntoView().clear().type(String(value)).blur();}
  const sheets=()=>cy.contains('summary','Town & Country installation drawings').parent();
  setNumber('Width (ft)',18); setNumber('Projection (ft)',12); setNumber('Fan beam count',1);
  cy.contains('label','Projection overhang (ft)').find('select').scrollIntoView().select('1');
  const panels='.patio-sheet-svg [data-panel-kind]';
  cy.get(panels).should($p=>expect([...$p].map(p=>Number(p.dataset.panelWidthIn))).deep.equal([48,48,24,48,48]));
  cy.get(panels+'[data-panel-kind="fan-beam"]').should('have.attr','aria-label','2 ft fan beam, center');
  cy.contains('button','← Slot').click();
  cy.get(panels+'[data-panel-kind="fan-beam"]').should('have.attr','aria-label','4 ft fan beam, male side');
  cy.contains('summary','Town & Country installation drawings').click();
  sheets().find('.cad-sheet-preview').scrollIntoView().should('contain.text','MALE EDGE').and('contain.text','Front gutter');
  frameCadSheet();cy.screenshot('patio-18x12-moved-e101',{capture:'viewport',overwrite:true});
  sheets().find('select').select('1');
  sheets().find('.cad-sheet-preview').scrollIntoView().should('contain.text','Atlas beam');
  frameCadSheet();cy.screenshot('patio-18x12-posts-e102',{capture:'viewport',overwrite:true});
  sheets().find('select').select('2');
  sheets().find('.cad-sheet-preview').scrollIntoView().should('contain.text',`1'-0" FRONT OVERHANG`);
  frameCadSheet();cy.screenshot('patio-18x12-setout-e103',{capture:'viewport',overwrite:true});
  setNumber('Fan beam count',2);
  cy.get(panels+'[data-panel-kind="fan-beam"]').should('have.length',2);
  sheets().find('select').select('0');
  sheets().find('.cad-sheet-preview svg text').should($t=>expect([...$t].filter(t=>t.textContent.includes('Fan beam /'))).to.have.length(2));
  sheets().find('.cad-sheet-preview').scrollIntoView();
  frameCadSheet();cy.screenshot('patio-18x12-paired-e101',{capture:'viewport',overwrite:true});
 });
});

describe('Client-ready workspace entry',()=>{
 it('workspace selection and mobile project library',()=>{
  cy.viewport(1440,950);cy.visit('/');
  cy.get('a[aria-label="EZTakeoff home"] img').should($logo=>{
   expect($logo[0].naturalWidth,'loaded gold wordmark').to.equal(720);
   expect($logo[0].naturalHeight).to.equal(87);
  });
  cy.get('link[rel="icon"]').should('have.attr','href','/brand/icon-32.png?v=gold');
  cy.get('link[rel="apple-touch-icon"]').should('have.attr','href','/brand/icon-180.png?v=gold');
  cy.get('link[rel="manifest"]').should('have.attr','href','/manifest.webmanifest');
  cy.request('/manifest.webmanifest').its('body').then(body=>{
   const manifest=typeof body==='string'?JSON.parse(body):body;
   expect(manifest).to.include({name:'EZTakeoff',start_url:'/',display:'standalone'});
   expect(manifest.icons.map(icon=>[icon.sizes,icon.purpose])).to.deep.equal([['192x192','any'],['512x512','any'],['512x512','maskable']]);
   manifest.icons.forEach(icon=>cy.request(icon.src).its('headers.content-type').should('match',/^image\/png\b/));
  });
  [32,180,192,512].forEach(size=>{
   cy.request('/brand/icon-'+size+'.png').its('headers.content-type').should('match',/^image\/png\b/);
  });
  cy.get('.workspace-choice.sales-choice').should('be.visible');
  cy.get('.workspace-choice').should('have.length',2);
  cy.screenshot('workspace-entry',{capture:'viewport',overwrite:true});
  cy.viewport(390,844);cy.get('[aria-label="Workspace menu"]').click();
  cy.get('.workspace-header-menu--workspace').should('be.visible');
  cy.get('.workspace-chooser').click('topRight');cy.get('.workspace-header-menu').should('not.exist');
  cy.get('[aria-label="Workspace menu"]').click();cy.contains('button','Light view').click();
  cy.get('html').should('have.attr','data-theme','light');
  cy.get('[aria-label="Workspace menu"]').click();cy.contains('button','Dark view').click();
  cy.get('html').should('have.attr','data-theme','dark');
  cy.get('.sales-choice').click();cy.url().should('include','/consultation');
  cy.document().should(doc=>expect(doc.documentElement.scrollWidth).at.most(392));
  cy.screenshot('mobile-library-dark',{capture:'viewport',overwrite:true});
  cy.get('a[aria-label="EZTakeoff home"]').click();
  cy.location('pathname').should('eq','/');
 });
});

describe('Exact drawing and compact Studio controls',()=>{
 it(cases[21],()=>{
  const data=seed('room');data[0].values.deckShape='[]';
  cy.viewport(1280,900);
  cy.visit('/consultation/qa-L?stage=layout',{onBeforeLoad(win){observeContexts(win);win.localStorage.setItem(KEY,JSON.stringify(data));}});
  cy.get(svg).scrollIntoView().then($svg=>{
   const root=$svg[0],p=root.createSVGPoint();p.x=260;p.y=260;
   const screen=p.matrixTransform(root.getScreenCTM());
   dispatchTouch(root,'pointerdown',screen);dispatchTouch(root,'pointerup',screen);
  });
  readSaved(p=>expect(JSON.parse(p.values.deckShape)).length(1));
  cy.get(svg).focus().trigger('keydown',{key:'Enter'});
  cy.get('[aria-label="Exact deck start X"]').should('be.visible').clear().type('6 in');
  cy.get('[aria-label="Exact deck start Y"]').clear().type('0');
  exactButton('Set P1 location');
  readSaved(p=>expect(JSON.parse(p.values.deckShape)[0]).deep.eq({x:.5,y:0}));
  cy.get('[aria-label="Exact first side direction"]').select('east');
  cy.get('[aria-label="Exact deck side length"]').type('10 ft 6 in{enter}');
  readSaved(p=>expect(JSON.parse(p.values.deckShape)[1]).deep.eq({x:11,y:0}));
  cy.get('[aria-label="Exact next side turn"]').select('right');
  cy.get('[aria-label="Exact deck side length"]').type('8 ft{enter}');
  readSaved(p=>expect(JSON.parse(p.values.deckShape)[2]).deep.eq({x:11,y:8}));
  cy.get('[aria-label="Exact deck side length"]').should('have.value','').type('{enter}');
  readSaved(p=>expect(JSON.parse(p.values.deckShape)).deep.eq([
   {x:.5,y:0},{x:11,y:0},{x:11,y:8},{x:.5,y:8},
  ]));
  cy.get(svg+' polygon.deck-polygon').should('exist');
  cy.contains('.deck-designer-card .tag','Mode: points').should('exist');
  cy.get(svg).scrollIntoView();cy.screenshot('exact-deck-keyboard',{capture:'viewport',overwrite:true});
 });
 it(cases[22],()=>{
  const data=seed('room');data[0].values.siteConcreteAreas=JSON.stringify([{
   id:'qa-patio',name:'Synthetic patio',points:[{x:24,y:0},{x:30,y:0},{x:30,y:8},{x:24,y:8}],
   thicknessIn:4,elevationFt:.055,wireMesh:true,fiberMesh:true,gravelBaseIn:4,mixPsi:4000,
  }]);
  cy.viewport(1280,900);
  cy.visit('/consultation/qa-L?stage=options',{onBeforeLoad(win){observeContexts(win);win.localStorage.setItem(KEY,JSON.stringify(data));}});
  cy.get('.studio-scene-time').should('be.visible').should($group=>{
   expect($group[0].getBoundingClientRect().height,'one compact time row').lessThan(55);
  });
  const clickOutside=()=>cy.get('.studio-scene-time output').scrollIntoView().click();
  cy.get('.studio-project-menu > summary').click();
  cy.get('.studio-project-menu').should('have.attr','open');clickOutside();
  cy.get('.studio-project-menu').should('not.have.attr','open');
  cy.get('.studio-view-menu > summary').click();
  cy.get('.studio-view-menu').should('have.attr','open');clickOutside();
  cy.get('.studio-view-menu').should('not.have.attr','open');
  cy.get('.finish-dock-add-button').click();
  cy.get('.finish-dock-add-menu').should('be.visible');clickOutside();
  cy.get('.finish-dock-add-menu').should('not.exist');
  cy.get('.studio-save-sync > summary').scrollIntoView().click();
  cy.get('.studio-save-sync').should('have.attr','open');clickOutside();
  cy.get('.studio-save-sync').should('not.have.attr','open');
  setTime('.studio-scene-time input[aria-label="Time of day"]',19.5);
  cy.get('.studio-scene-time input').should('have.value','19.5');
  cy.get('.studio-scene-time output').should('have.text','7:30 PM');
  cy.get('.finish-dock-tabs [data-tab-id="concrete"]').should('have.length',1).scrollIntoView().click();
  cy.get('.finish-dock-tabs [role="tab"]').filter((_,tab)=>tab.textContent.includes('Concrete')).should('have.length',1);
  cy.get('[role="group"][aria-label="Concrete finish selection"] button').should('have.length',4);
  cy.get('[role="group"][aria-label="Concrete finish selection"]').contains('button',/^Border$/).click().should('have.attr','aria-pressed','true');
  cy.get('.finish-dock-tabs [data-tab-id="concrete"]').should('have.attr','aria-selected','true');
  const visibleBorderImages=images=>[...images].filter(img=>{
   const rect=img.getBoundingClientRect(),view=img.ownerDocument.defaultView;
   return !!view&&rect.width>0&&rect.height>0&&rect.right>0&&rect.left<view.innerWidth&&
    rect.bottom>0&&rect.top<view.innerHeight;
  });
  cy.get('.consultation-finish-dock .finish-dock-choice img').should($images=>{
   const visible=visibleBorderImages($images);
   expect(visible.length,'Sika thumbnails in the visible carousel').to.be.at.least(4);
   visible.forEach(img=>{
    expect(img.complete,img.currentSrc+' loaded').eq(true);
    expect(img.naturalWidth,img.currentSrc+' decoded width').to.be.greaterThan(0);
   });
  }).then($images=>Promise.all(visibleBorderImages($images).map(img=>img.decode())));
  cy.window().then(win=>new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
  cy.screenshot('compact-time-concrete',{capture:'viewport',overwrite:true});
 });
});

// Pure utilities are exported for Node regression checks; Cypress still runs every case above.
module.exports={observeContexts,changedPixels,targetPoint,dispatchTouch};
