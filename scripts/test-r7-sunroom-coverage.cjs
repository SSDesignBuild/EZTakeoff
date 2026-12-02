/* Shared Elite Add-A-Room Admin/Sales contract, November 24 2026.
   No browser or internet, source PDFs remain private. */
const assert=require('node:assert/strict'),fs=require('node:fs'),
  path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){
 let full=path.resolve(root,file);
 if(!fs.existsSync(full))full+='.ts';
 if(full.endsWith('.json'))return JSON.parse(fs.readFileSync(full,'utf8'));
 if(cache.has(full))return cache.get(full).exports;
 const mod={exports:{}};cache.set(full,mod);
 const js=ts.transpileModule(fs.readFileSync(full,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
 }).outputText;
 new Function('require','module','exports',js)((n)=>
  n.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(full),n))):require(n),mod,mod.exports);
 return mod.exports;
}
const g=load('src/lib/sunroomSectionGeometry');
const {createSunroomSection}=load('src/lib/sectioning');
const {calculateEstimate}=load('src/lib/estimate');
const base=createSunroomSection(0,{width:12,height:10,kickHeight:2,kickSection:'picture-window',mainSection:'horizontal-sliders',transomType:'picture-window',leftTransomHeight:2,rightTransomHeight:2,doorType:'none',uprights:2});
for(const [mode,counts] of Object.entries({'main-only':[3,2,2],'main-kick':[3,3,2],'main-transom':[3,2,3],all:[3,3,3]})){
 const s={...base,uprightMode:mode};const o=g.sunroomWindowOpenings(s);assert.deepEqual(['main','kick','transom'].map(z=>o.filter(w=>w.zone===z).length),counts,mode);
 assert.ok(o.every(w=>w.end-w.start<=6+1e-7));
 const member=g.sunroomUprightMembers(s);assert.equal(member.filter(u=>Math.abs(u.stationFt-4)<1e-6)[0].bottomFt,mode==='all'||mode==='main-kick'?0:2);
 assert.equal(member.filter(u=>Math.abs(u.stationFt-4)<1e-6)[0].topFt,mode==='all'||mode==='main-transom'?10:8);
 const centered=member.filter(u=>Math.abs(u.stationFt-6)<1e-6);assert.equal(centered.length,mode==='main-only'?2:mode==='all'?0:1);
}
const short={...base,width:5,uprightMode:'main-only'};assert.equal(g.sunroomZoneBays(short,'kick').length,1);assert.equal(g.sunroomZoneBays(short,'transom').length,1);
const long={...base,width:19,uprights:0,uprightMode:'main-only'};assert.ok(g.sunroomWindowOpenings(long).every(w=>w.end-w.start<=6));
const tall={...base,height:13};assert.ok(g.sunroomOversizeWindows(tall).length>0);const est=calculateEstimate('sunrooms',{sunroomSections:JSON.stringify([tall]),roomSystem:'3-thermal',buildMode:'existing-structure'});assert.ok(est.materials.some(m=>m.category==='Sunroom windows - design hold'));
console.log('R7 sunroom coverage: all four modes, separate centered width-limit dividers, short/long wall and oversize-height order hold passed.');
