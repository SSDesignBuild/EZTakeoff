import {buildConstructionAssembly,type ConstructionValues} from './constructionAssembly';
import type {ConsultationProject} from './consultationProject';
import {planConstructionStair} from './constructionStairs';
import {planIntermediateStairProposal,type StairProposalPart} from './stairIntermediateProposal';
import {CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,cadFeet,line,poly,text,dimension,wrapped,type CadPoint,type CadLayer,type ConstructionSheet} from './constructionCadScene';
import type {WoodPoint} from './woodRoofModel';
const scales=[4,8,12,16,24,32,48,64,96,128,192,256];
const layer=(p:StairProposalPart):CadLayer=>p.role==='footing'?'FOOTINGS':p.role==='post'?'POSTS':p.role==='beam-ply'?'BEAMS':'HIDDEN';
const scaleFor=(required:number)=>scales.find(s=>s>=required)??Math.ceil(required/96)*96;
function drawSolid(s:ConstructionSheet,p:StairProposalPart,id:string,at:(v:WoodPoint)=>CadPoint){const seen=new Set<string>();for(const face of p.faces)for(let i=0;i<face.length;i++){const a=at(p.vertices[face[i]]),b=at(p.vertices[face[(i+1)%face.length]]);if(Math.hypot(a.x-b.x,a.y-b.y)<1e-6)continue;const key=[a,b].map(q=>`${q.x.toFixed(6)},${q.y.toFixed(6)}`).sort().join('/');if(seen.has(key))continue;seen.add(key);s.entities.push({type:'line',a,b,layer:layer(p),sourcePartId:id,graphicRole:'part-outline'});}}
/** Separate engineer-submission drawings. Never merge provisional support
 * quantities into the existing purchase schedule or installed part register. */
export function buildStairProposalSheets(values:ConstructionValues,project?:ConsultationProject){
 const assembly=buildConstructionAssembly(values,{project}),sheets:ConstructionSheet[]=[],issues:string[]=[],warnings:string[]=[],partIds:string[]=[];
 for(const tier of assembly.tiers)for(const [i,placement] of tier.deck.stairPlacements.entries()){
  const stair=planConstructionStair(tier.deck,placement,tier.heightFt,tier.values);if(!stair)continue;
  const p=planIntermediateStairProposal(tier.deck,placement,stair,tier.heightFt,tier.values,tier.id==='L');if(!p.stations.length)continue;
  const prefix=`${tier.id}-ST${(placement.sourceIndex??i)+1}`,id=(x:StairProposalPart)=>`${prefix}-${x.id}`;partIds.push(...p.parts.map(id));issues.push(...p.issues.map(x=>`${prefix}: ${x}`));warnings.push(...p.notes.map(x=>`${prefix}: ${x}`));
  const newSheet=(suffix:string,title:string,scale:number):ConstructionSheet=>{const s:ConstructionSheet={id:`EP-${prefix}-${suffix}`,title,scale,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};sheets.push(s);return s;};
  const half=stair.widthFt/2,r=Number.isFinite(p.footingDiaIn)?p.footingDiaIn/24:0;
  const scale=scaleFor(Math.max(864*(stair.runFt+.5)/760,864*(stair.widthFt+2*r)/350)),f=864/scale,s=newSheet('PLAN',`${prefix} / PROPOSED INTERMEDIATE SUPPORT SETOUT`,scale);
  const at=(x:number,z:number)=>({x:86+z*f,y:170+(x+half+r)*f});
  poly(s,[at(-half,0),at(half,0),at(half,stair.runFt),at(-half,stair.runFt)],'STAIRS',true);
  for(const face of stair.stringerStations)line(s,at(face-stair.stringerThicknessFt/2,0),at(face-stair.stringerThicknessFt/2,stair.runFt),'CENTER');
  for(const part of p.parts){if(part.role==='saddle')continue;if(part.role==='footing')s.entities.push({type:'circle',center:at(part.crossFt,part.stationFt),radius:r*f,layer:'FOOTINGS',sourcePartId:id(part),graphicRole:'part-outline'});else drawSolid(s,part,id(part),v=>at(v[0],v[2]));}
  for(const [j,z] of p.stations.entries()){const a=at(-half-r-.1,z);line(s,at(-half-r,z),at(half+r,z),'CENTER');text(s,a.x,a.y-6,`IP${j+1}`,9,'TAGS',true,'center');}
  const base=at(half+r,0),end=at(half+r,stair.runFt);dimension(s,base,end,38);const cuts=[0,...p.stations,stair.runFt];for(let j=1;j<cuts.length;j++)dimension(s,at(half+r,cuts[j-1]),at(half+r,cuts[j]),18);
  dimension(s,at(-half,0),at(half,0),26);text(s,86,132,'TOP / EXISTING DECK',10,'TAGS',true);text(s,at(half+r,stair.runFt).x,132,'LOWER BEARING',10,'TAGS',true,'right');
  let y=117;for(const n of ['All distances are horizontal plan stations from top stringer face.',`Selected sections: 2 plies ${p.beamSize}; ${p.postSize} posts.`,`Proposed round footing: ${p.footingDiaIn} in diameter x ${p.footingDepthIn} in deep.`,`Top center plan coordinates: (${stair.at(0,0).x.toFixed(3)}, ${stair.at(0,0).y.toFixed(3)}) ft.`,`Assumed grade: ${Number.isFinite(p.gradeFt)?cadFeet(p.gradeFt*12):'unresolved'} relative to deck model datum.`,`${p.parts.filter(x=>x.role==='beam-ply').length/2} modeled support row(s) of ${p.stations.length} proposed.`,...(p.issues.length?[`${p.issues.length} unspecified placement item(s): see project status register.`]:[])])y=wrapped(s,920,y,n,258,9,13)+10;
  text(s,86,625,'Footing locations shown to scale. Confirm existing foundation conflicts, utilities, soil, frost, lateral/uplift restraint and actual grade.',8.5);
  text(s,86,644,'See station sections and project status register.',8.5);
  for(const [j,z] of p.stations.entries()){
   const members=p.parts.filter(x=>Math.abs(x.stationFt-z)<1e-6);if(!members.length)continue;
   const minY=Math.min(...members.flatMap(m=>m.vertices.map(v=>v[1]))),crossMin=Math.min(...members.flatMap(m=>m.vertices.map(v=>v[0]))),crossMax=Math.max(...members.flatMap(m=>m.vertices.map(v=>v[0]))),lo=z-Math.max(r,.5),hi=z+Math.max(r,.5);
   const section=stair.stringerProfile;const clip=(q:{stationFt:number;elevationFt:number}[],bound:number,keep:boolean)=>q.flatMap((a,i)=>{const b=q[(i+1)%q.length],A=keep?a.stationFt>=bound:a.stationFt<=bound,B=keep?b.stationFt>=bound:b.stationFt<=bound;const out=A?[a]:[];if(A!==B){const t=(bound-a.stationFt)/(b.stationFt-a.stationFt);out.push({stationFt:bound,elevationFt:a.elevationFt+(b.elevationFt-a.elevationFt)*t});}return out;});
   const cut=clip(clip(section,lo,true),hi,false);const maxY=Math.max(...members.flatMap(m=>m.vertices.map(v=>v[1])),...cut.map(p=>p.elevationFt));
   const sc=scaleFor(Math.max(864*(crossMax-crossMin)/430,864*(hi-lo)/300,864*(maxY-minY)/380)),k=864/sc,d=newSheet(`IP${j+1}`,`${prefix} / IP${j+1} PROPOSED BEARING AND FOUNDATION`,sc);
   const trans=(v:WoodPoint)=>({x:92+(v[0]-crossMin)*k,y:165+(maxY-v[1])*k}),side=(v:WoodPoint)=>({x:630+(v[2]-lo)*k,y:165+(maxY-v[1])*k});
   text(d,92,128,'TRANSVERSE / LOOKING DOWN FLIGHT',11,'TITLE',true);text(d,630,128,'LONGITUDINAL / STRINGER CONTACT',11,'TITLE',true);
   for(const m of members){drawSolid(d,m,id(m),trans);if(m.crossFt<=0||m.role==='beam-ply')drawSolid(d,m,id(m),side);}
   if(cut.length>2)poly(d,cut.map(q=>side([0,q.elevationFt,q.stationFt])),'STAIRS',true);
   const posts=members.filter(m=>m.role==='post'),beam=members.find(m=>m.role==='beam-ply')!,beamBottom=Math.min(...beam.vertices.map(v=>v[1])),beamTop=Math.max(...beam.vertices.map(v=>v[1]));
   const beamStart=Math.min(...beam.vertices.map(v=>v[0])),beamEnd=Math.max(...beam.vertices.map(v=>v[0]));
   dimension(d,trans([crossMin,minY,0]),trans([crossMax,minY,0]),24);dimension(d,trans([posts[0].crossFt,p.gradeFt,0]),trans([posts[1].crossFt,p.gradeFt,0]),-18);dimension(d,trans([beamStart,beamTop,0]),trans([beamEnd,beamTop,0]),-16);dimension(d,trans([posts[0].crossFt,p.gradeFt,0]),trans([posts[0].crossFt,beamBottom,0]),-18);dimension(d,side([0,minY,z+r]),side([0,p.gradeFt,z+r]),18);
   dimension(d,side([0,beamBottom,z+.125]),side([0,beamTop,z+.125]),-17);line(d,trans([crossMin-.12,p.gradeFt,0]),trans([crossMax+.12,p.gradeFt,0]),'HIDDEN');
   const vol=members.filter(m=>m.role==='footing').reduce((n,m)=>n+(m.volumeCuFt??0),0),saddles=members.filter(m=>m.role==='saddle');
   text(d,92,590,`PROPOSED MEMBER REGISTER / IP${j+1} / station ${cadFeet(z*12)}`,10,'TITLE',true);
   wrapped(d,92,607,`2 x ${p.beamSize} @ ${cadFeet(beam.lengthFt*12)} | 2 x ${p.postSize} @ ${cadFeet(posts[0].lengthFt*12)} | 2 x ${p.footingDiaIn} in dia x ${p.footingDepthIn} in deep (${vol.toFixed(3)} cu ft net concrete).`,1090,9,12);
   wrapped(d,92,636,`${saddles.length} sloped bearing envelopes at actual stringers; material, connector, post base stand-off, bracing and footing capacity specifications not included.`,1090,8.5,11);
  }
 }
 return {sheets,issues,warnings,partIds};
}
