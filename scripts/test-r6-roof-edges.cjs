const assert=require('node:assert/strict'),load=require('./load-project-ts.cjs');
const {planWoodRoof,woodScheduleKey}=load('src/lib/woodRoofModel');
const {trimStockCuts}=load('src/lib/woodRoofEdges');
const {buildWoodRoofReviewDrawings}=load('src/lib/woodRoofCad');
const {engineeringReviewSet,projectStatusRegister}=load('src/lib/constructionEngineeringReview');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const base={woodRoofEnabled:true,woodRoofShape:'gable',woodWidthFt:20,woodDepthFt:18,woodPitch:4,woodEaveFt:1,woodRakeFt:0,woodRoofMount:'freestanding',woodRoofCover:'metal',woodMetalProfile:'MasterRib-29',woodMasterRibRidgeLapIn:6};
let count=0,edges=0,cuts=0;
for(const shape of ['gable','lean-to'])for(const pitch of [3,4,8,12])for(const cover of ['metal','shingles','membrane','polycarbonate'])for(const profile of ['MasterRib-29','PBR-26']){
 const v={...base,woodRoofShape:shape,woodPitch:pitch,woodRoofCover:cover,woodMetalProfile:profile},m=planWoodRoof(v),p=m.edgePlan;
 assert.equal(p.edges.length,shape==='gable'?7:4);assert.equal(p.edges.filter(e=>e.role==='ridge').length,shape==='gable'?1:0);assert.equal(new Set(p.edges.map(e=>e.id)).size,p.edges.length);
 near(p.edges.reduce((s,e)=>s+e.tributaryPlanSqFt,0),m.areaSqFt/Math.hypot(1,pitch/12));
 for(const e of p.edges){near(e.lengthFt,Math.hypot(...e.from.map((x,i)=>x-e.to[i])));if(e.role==='rake')near(e.lengthFt,e.horizontalFt*Math.hypot(1,pitch/12));if(e.cutsFt){near(e.cutsFt.reduce((a,b)=>a+b,0)-(e.cutsFt.length-1)*(e.lapFt??0),e.lengthFt);assert.ok(e.cutsFt.every(x=>x>0&&x<=e.stockFt+1e-7));assert.equal(e.stockPieces,e.cutsFt.length);cuts+=e.stockPieces;}}
 if(cover!=='metal'||profile!=='MasterRib-29')assert.equal(p.materials.length,0);
 edges+=p.edges.length;count++;
}
assert.deepEqual(trimStockCuts(10,10,1/3),[10]);assert.equal(trimStockCuts(10,10,10),undefined);assert.equal(trimStockCuts(-1,10,0),undefined);assert.equal(trimStockCuts(20,10,0).length,2);
const m=planWoodRoof(base),r=m.edgePlan.edges.find(e=>e.role==='ridge');assert.equal(r.sku,'PF01 14 in ridge cap');assert.equal(r.stockPieces,2);assert.equal(r.closurePieces,12);near(r.cutsFt[0],10.5);near(r.cutsFt[1],8);
const noLap=planWoodRoof({...base,woodMasterRibRidgeLapIn:0});assert.equal(noLap.edgePlan.edges.find(e=>e.role==='ridge').stockPieces,undefined);assert.ok(noLap.issues.some(x=>x.includes('lap is unspecified')));
const small=planWoodRoof({...base,woodDepthFt:8,woodMasterRibRidgeLapIn:0});assert.equal(small.edgePlan.edges.find(e=>e.role==='ridge').stockPieces,1);
const wall=planWoodRoof({...base,woodRoofShape:'lean-to',woodRoofMount:'wall'});assert.equal(wall.edgePlan.edges.find(e=>e.role==='end-wall').sku,'PF08 end wall');
assert.notEqual(woodScheduleKey(base),woodScheduleKey({...base,woodMasterRibRidgeLapIn:4}));
const cad=engineeringReviewSet(buildWoodRoofReviewDrawings(base,m),base);assert.ok(cad.sheets.find(s=>s.id==='W-R2'));assert.ok(cad.sheets.find(s=>s.id==='W-RE01'));assert.ok(cad.sheets.flatMap(s=>s.entities).some(e=>e.type==='text'&&e.text.includes('PF01')));assert.ok(projectStatusRegister(cad,base,true).sheets.length);
if(process.env.R6_EDGE_EVIDENCE){const fs=require('node:fs'),path=require('node:path'),{constructionVectorPdf,constructionDxf}=load('src/lib/constructionCadExport');const out=process.env.R6_EDGE_EVIDENCE;fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'roof-edge.pdf'),constructionVectorPdf(cad));fs.writeFileSync(path.join(out,'roof-edge.dxf'),constructionDxf(cad));fs.writeFileSync(path.join(out,'roof-edge.json'),JSON.stringify({sheets:cad.sheets.map(s=>({id:s.id,title:s.title})),edges:m.edgePlan.edges},null,2));}
console.log(`PASS ${count} roof edge configurations; ${edges} unique measured edges, ${cuts} stock cuts with exact coverage, catchment, MasterRib profile/lap isolation and shared CAD schedule.`);
