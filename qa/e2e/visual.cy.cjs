/* Real Cypress E2E tests against compiled dist. Synthetic fixture only. */
const fixture=require('./project.json');
const {cases}=require('../contract.cjs');
const KEY='sns-consultation-projects-v1';
const svg='svg.deck-canvas',canvas='.consultation-3d-frame canvas';
const clone=x=>JSON.parse(JSON.stringify(x));
function seed(mode){const data=clone(fixture);if(mode==='stairs'){
 Object.assign(data[0],{kind:'deck',coverFamily:'none',coverScreenStyle:'none',coverWallSections:{}});
 Object.assign(data[0].values,{stairCount:1,stairEdgeIndex:4,stairOffset:2,stairWidth:4,stairFasciaStyle:'straight',stairRailingLeft:true,stairRailingRight:true});
 }return data;}
function open(stage,w,h,mode='room'){
 cy.viewport(w,h);
 cy.visit('/consultation/qa-L?stage='+stage,{onBeforeLoad(win){win.localStorage.setItem(KEY,JSON.stringify(seed(mode)));}});
 cy.get('.studio-workspace').should('exist');cy.contains('Synthetic L deck R5 QA').should('exist');
}
const exactButton=label=>cy.contains('button',new RegExp('^'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')).should('be.enabled').scrollIntoView().click();
const saved=win=>JSON.parse(win.localStorage.getItem(KEY)||'[]').find(p=>p.id==='qa-L');
const readSaved=fn=>cy.window().should(win=>fn(saved(win)));
function frameMetrics($svg,portrait){const el=$svg[0],r=el.getBoundingClientRect(),win=el.ownerDocument.defaultView;
 expect(el.querySelectorAll('.deck-point').length).eq(6);expect(r.width).greaterThan(100);expect(r.height).greaterThan(100);
 expect(Math.abs(r.width-r.height),'square drawing grid').lessThan(3);expect(r.left).at.least(-2);expect(r.right).at.most(win.innerWidth+2);
 expect(el.ownerDocument.documentElement.scrollWidth,'page horizontal overflow').at.most(win.innerWidth+2);
 if(portrait){expect(r.top).at.least(-2);expect(r.bottom).at.most(win.innerHeight+2);}
}
function pixels(c){const small=c.ownerDocument.createElement('canvas');small.width=small.height=96;const ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(c,0,0,96,96);const d=ctx.getImageData(0,0,96,96).data,colors=new Set();let visible=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>20){visible++;colors.add([d[i]>>4,d[i+1]>>4,d[i+2]>>4].join(','));}}return {visible,colors:colors.size};}
function render(name,alias,previous){
 cy.get(canvas,{timeout:45000}).scrollIntoView().should($c=>{const c=$c[0];const gl=c.getContext('webgl2');expect(gl,'WebGL2').not.eq(null);expect(gl.isContextLost()).eq(false);expect(c.width).greaterThan(100);expect(c.height).greaterThan(100);const p=pixels(c);expect(p.visible,'nontransparent WebGL pixels').greaterThan(100);expect(p.colors,'quantized rendered colors').greaterThan(5);});
 // Let texture loading and camera settle; then retry against prior capture if changing finish.
 cy.wait(750);
 if(previous)cy.get('@'+previous).then(before=>cy.get(canvas).should($c=>expect($c[0].toDataURL('image/png'),'actual rendered finish change').not.eq(before)));
 if(alias)cy.get(canvas).then($c=>cy.wrap($c[0].toDataURL('image/png'),{log:false}).as(alias));
 cy.screenshot(name,{capture:'viewport',overwrite:true});
}
function fields(){return cy.get('#studio-detail-options label:contains("Wall system")').find('select');}
function chooseFinish(key){let prior;cy.window().then(w=>{prior=saved(w).values[key];});cy.get('.finish-dock-choice[aria-pressed="false"]:not(:disabled):has(img)').should('exist').then($buttons=>{const b=[...$buttons].find(x=>/dark|brown|hickory|espresso/i.test(x.innerText))||$buttons[0];cy.wrap(b).scrollIntoView().click();});readSaved(p=>{expect(p.values[key]).to.be.a('string').and.not.eq(prior);});}
describe('EZTakeoff browser release gate',()=>{
 it(cases[0],()=>{open('layout',390,844);cy.get(svg).scrollIntoView().should($el=>frameMetrics($el,true));cy.screenshot('portrait',{capture:'viewport',overwrite:true});});
 it(cases[1],()=>{open('layout',844,390);cy.get(svg).scrollIntoView().should($el=>frameMetrics($el,false));cy.screenshot('landscape',{capture:'viewport',overwrite:true});});
 it(cases[2],()=>{open('layout',390,844);cy.get(svg).scrollIntoView();let before,x,y,delta;cy.window().then(w=>{before=JSON.parse(saved(w).values.deckShape);});cy.get(svg+' .deck-point').eq(3).then($point=>{const p=$point[0],r=p.getBoundingClientRect(),w=p.ownerDocument.defaultView;x=r.left+r.width/2;y=r.top+r.height/2;delta=Math.min(24,p.ownerSVGElement.getBoundingClientRect().width*.075);p.dispatchEvent(new w.PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:7,isPrimary:true,button:0,buttons:1,clientX:x,clientY:y}));});
 for(const t of [.33,.66,1])cy.get(svg).then($el=>{const e=$el[0],w=e.ownerDocument.defaultView;e.dispatchEvent(new w.PointerEvent('pointermove',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:7,isPrimary:true,buttons:1,clientX:x+delta*t,clientY:y+delta*t}));});
 cy.window().then(w=>w.dispatchEvent(new w.PointerEvent('pointerup',{bubbles:true,pointerId:7,pointerType:'touch',clientX:x+delta,clientY:y+delta})));
 readSaved(p=>{const a=JSON.parse(p.values.deckShape);expect(a).length(6);expect(a[3]).not.deep.eq(before[3]);a.forEach((v,i)=>{if(i!==3)expect(v).deep.eq(before[i]);});});cy.screenshot('touch-drag',{capture:'viewport',overwrite:true});});
 it(cases[3],()=>{open('options',1440,950);render('desktop-webgl');});
 it(cases[4],()=>{open('options',1440,950);exactButton('Edit screen room walls');let initial;fields().should('have.length',6).then($f=>{initial=[...$f].map(s=>s.value);});fields().eq(1).select('open');fields().eq(2).select('sunroom');fields().should($f=>{const a=[...$f].map(s=>s.value);expect(a[1]).eq('open');expect(a[2]).eq('sunroom');a.forEach((v,i)=>{if(i!==1&&i!==2)expect(v).eq(initial[i]);});});readSaved(p=>{expect(p.coverWallSections['edge-1'].system).eq('open');expect(p.coverWallSections['edge-2'].system).eq('sunroom');});render('mixed-wall-sections');exactButton('Edit sunroom walls');cy.get('.elite-studio-options').should('be.visible');cy.screenshot('sunroom-editor',{capture:'viewport',overwrite:true});});
 it(cases[5],()=>{open('options',1440,950,'stairs');render('fascia-before','beforeFascia');exactButton('Fascia');chooseFinish('fasciaMaterial');render('fascia-changed','afterFascia','beforeFascia');exactButton('Stairs');exactButton('Side fascia');chooseFinish('stairFasciaMaterial');render('stair-fascia-changed',null,'afterFascia');});
});
