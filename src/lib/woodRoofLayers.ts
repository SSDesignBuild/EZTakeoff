import {woodKStyleProfile} from './woodKStyleProfile';
import {readWoodDrainage} from './woodRoofServices';
import type {MaterialItem} from './types';
import {sheathingSupports,placeSheathingPanelFasteners,type WoodSheathingFastener} from './woodSheathingFasteners';
import type {WoodPartKind,WoodPoint,WoodRoofFace,WoodSolid,WoodValues} from './woodRoofModel';
import {UNION_PROFILES,UNION_SIGNATURE_200,type UnionProfile,type UnionColor,type WoodRoofCover} from './woodRoofCatalog';

// All dimensions in feet except explicit In properties. These are measured
// layout quantities, not a substitute for an approved structural assembly.
const EPS=1e-8, GAP=1/96;
const num=(v:unknown,d:number,min:number,max:number)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
const str=(v:unknown,d='')=>String(v??d).trim();
export function readWoodLayers(v:WoodValues){
 const sheet=String(v.woodSheathingIn??'0.4375');
 const defaultCeilingDrop=v.woodCeilingPlane==='sloped'||v.woodCeiling==='tongue-groove'||v.woodCeiling==='vinyl-beadboard'?0:2;
 return {sheathingIn:[.4375,.5,.625,.75].includes(Number(sheet))?Number(sheet):.4375,
  sheetSku:str(v.woodSheathingSku,'APA rated roof sheathing (confirm span rating)'),
  blockingDepthIn:num(v.woodBlockingDepthIn,3.5,1.5,11.25),
  nailSku:str(v.woodSheathingNailSku),nailEdgeIn:num(v.woodSheathingNailEdgeIn,0,0,12),nailFieldIn:num(v.woodSheathingNailFieldIn,0,0,24),
  roofColor:str(v.woodShingleColor,'Charcoal'),membraneColor:str(v.woodMembraneColor,'#535357'),
  polySystem:str(v.woodPolySystem,'Hercules')==='Apollo'?'Apollo':'Hercules',polyColor:str(v.woodPolyColor,'Clear'),polyWidthIn:num(v.woodApolloCoverageIn,0,0,96),polyThicknessMm:num(v.woodApolloThicknessMm,0,0,32),polyMaxSpacingIn:num(v.woodPolySupportSpacingIn,19,6,36),polySupportWidthIn:num(v.woodPolySupportWidthIn,1.5,1.5,5.5),polySupportDepthIn:num(v.woodPolySupportDepthIn,1.5,1.5,5.5),
  ceilingPlane:v.woodCeilingPlane==='sloped'?'sloped' as const:'flat' as const,
  ceilingFaceIn:num(v.woodCeilingFaceIn,5.5,1,16),ceilingThicknessIn:num(v.woodCeilingThicknessIn,.75,.25,1.5),ceilingColor:str(v.woodCeilingColor,'#c4a276'),ceilingDirection:v.woodCeilingDirection==='up-slope'?'up-slope' as const:'cross-slope' as const,ceilingDropIn:num(v.woodCeilingDropIn,defaultCeilingDrop,0,18),
  fasciaHeightIn:num(v.woodTrimFasciaIn,7.25,3.5,14),fasciaThicknessIn:num(v.woodTrimFasciaThicknessIn,.75,.25,2),trimColor:str(v.woodTrimColor,'#f4f2eb'),
  wrapThicknessIn:num(v.woodWrapThicknessIn,.75,.018,1.5),wrapColor:str(v.woodWrapColor,'#f4f2eb'),
  soffitMaterial:v.woodSoffitMaterial==='pvc'?'pvc' as const:'vinyl' as const,soffitFaceIn:num(v.woodSoffitFaceIn,12,3,24),soffitThicknessIn:num(v.woodSoffitThicknessIn,.375,.125,.75),
  masterRibRidgeLapIn:num(v.woodMasterRibRidgeLapIn,0,0,23.99),
  rakeBacking:v.woodRakeBacking===true||v.woodRakeBacking==='true',rakeSpacingIn:num(v.woodRakeSpacingIn,24,12,48),rakeDepthIn:num(v.woodRakeDepthIn,3.5,3.5,11.25),ceilingBacking:v.woodCeilingBacking===true||v.woodCeilingBacking==='true',ceilingBackingDepthIn:num(v.woodCeilingBackingDepthIn,1.5,.75,5.5),ceilingHangerSpacingIn:num(v.woodCeilingHangerSpacingIn,48,12,96),
  gutterProfile:v.woodGutterProfile==='half-round'?'half-round' as const:'k-style' as const,
  gutterDiaIn:num(v.woodGutterDiaIn,6,4,8),gutterThicknessIn:num(v.woodGutterThicknessIn,.032,.02,.05),
  footingDiameterIn:num(v.woodFootingDiameterIn,0,0,48),footingDepthIn:num(v.woodFootingDepthIn,0,0,72),
  finishFastenerSku:str(v.woodFinishFastenerSku),finishFastenersPerPart:Math.floor(num(v.woodFinishFastenersPerPart,0,0,1000)),
 };
}
interface Frame {shape:'lean-to'|'gable';cover:WoodRoofCover;metalProfile:UnionProfile;metalColor:UnionColor;ceiling:string;postWrap:string;beamWrap:string;fascia:boolean;soffit:boolean;gutter:boolean;gableEnd:string;clearHeight:number;baseY:number;x:number;z:number;width:number;depth:number;eave:number;rake:number;eaveStart:number;eaveEnd:number;rakeStart:number;rakeEnd:number;pitch:number;base:string;mount:string;}
const pt=(p:WoodPoint)=>p.slice() as WoodPoint;
const mix=(a:WoodPoint,b:WoodPoint,t:number)=>a.map((x,i)=>x+(b[i]-x)*t) as WoodPoint;
function prism(a:WoodPoint[],b:WoodPoint[]){const n=a.length;return {vertices:[...a,...b],faces:[Array.from({length:n},(_,i)=>n-i-1),Array.from({length:n},(_,i)=>n+i),...a.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])]};}
function box(a:WoodPoint,b:WoodPoint){const ring=(y:number):WoodPoint[]=>[[a[0],y,a[2]],[b[0],y,a[2]],[b[0],y,b[2]],[a[0],y,b[2]]];return prism(ring(a[1]),ring(b[1]));}
const bounds=(p:WoodSolid)=>({lo:[0,1,2].map(i=>Math.min(...p.vertices.map(v=>v[i]))) as WoodPoint,hi:[0,1,2].map(i=>Math.max(...p.vertices.map(v=>v[i]))) as WoodPoint});
const fmt=(v:number)=>(v*12).toFixed(3)+' in';
const cuts=(end:number,step:number)=>{const count=Math.ceil(end/step-EPS);return [...Array.from({length:count},(_,i)=>i*step),end];};
const atIntervals=(lo:number,hi:number,max:number)=>{if(hi<lo+EPS)return [lo];const n=Math.max(1,Math.ceil((hi-lo)/max-EPS));return Array.from({length:n+1},(_,i)=>lo+(hi-lo)*i/n);};
/** Select panel joints at measured framing stations, not arbitrary 8 ft cuts.
 * Rake strips outside framing are explicitly blocked from procurement. */
export function sheathingJoints(length:number,stations:number[],offset:boolean){
 const interior=stations.filter(x=>x>EPS&&x<length-EPS).sort((a,b)=>a-b);const result=[0];let start=0;
 while(length-start>8+EPS){const limit=start+(offset&&result.length===1?4:8);const possible=interior.filter(x=>x>start+EPS&&x<=limit+EPS);const next=possible[possible.length-1];if(next===undefined)return null;result.push(next);start=next;}
 result.push(length);return result;
}
// MasterRib major and minor ribs traced from the manufacturer published profile
// FL9555.6-R5 p4. 9 in pitch and .75 in major height are dimensioned; intermediate
// horizontal trace stations and minor ribs are approximate, not die geometry.
const MASTER_TRACE:[[number,number],...[number,number][]]=[[0,.75],[.20,.75],[.35,.63],[.50,.63],[.92,0],[2.45,0],[2.72,.14],[3.48,.14],[3.75,0],[5.25,0],[5.52,.14],[6.28,.14],[6.55,0],[8.08,0],[8.50,.63],[8.65,.63],[8.80,.75],[9,.75]];
function nominalRibProfile(profile:UnionProfile,width:number){const spec=UNION_PROFILES[profile],pitch=spec.ribPitchIn;
 const trace=profile.startsWith('MasterRib')?MASTER_TRACE:[[0,spec.ribHeightIn],[.25,spec.ribHeightIn],[.65,0],[pitch-.65,0],[pitch-.25,spec.ribHeightIn],[pitch,spec.ribHeightIn]];
 const points:[number,number][]=[];const total=width*12;
 for(let offset=0;offset<total-EPS;offset+=pitch){for(let j=0;j<trace.length-1;j++){const [x,h]=trace[j],[nx,nh]=trace[j+1],u=offset+x,next=offset+nx;if(u>=total-EPS)break;if(!points.length||u-points[points.length-1][0]>EPS)points.push([u,h]);if(next>=total-EPS){points.push([total,h+(nh-h)*(total-u)/(next-u)]);break;}}}
 return points.map(([x,h])=>[x/12,h/12] as [number,number]);
}
/** Sloped boards follow the rafter faces. Flat boards finish at the lowest
 * eave beam underside, including its wrap and any specified reveal. */
export function woodCeilingSurface(c:Frame,faces:WoodRoofFace[],frameParts:WoodSolid[],d:ReturnType<typeof readWoodLayers>){
 if(c.ceiling==='none'||!faces.length)return null;
 const axis=c.shape==='gable'?0:2,slope=c.pitch/12,cos=1/Math.hypot(1,slope),th=d.ceilingThicknessIn/12;
 const roofAt=(u:number)=>{const face=faces.find(f=>u>=Math.min(f.corners[0][axis],f.corners[3][axis])-EPS&&u<=Math.max(f.corners[0][axis],f.corners[3][axis])+EPS);if(!face)return NaN;const [a,,,b]=face.corners;return a[1]+(b[1]-a[1])*(u-a[axis])/(b[axis]-a[axis]);};
 const clearance=Math.max(0,...frameParts.filter(p=>p.kind==='rafter').map(p=>({'2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25}[p.section]??0)/12/cos));
 const verticalThickness=d.ceilingPlane==='sloped'?th/cos:th;
 const beamUnderside=Math.min(...frameParts.filter(p=>p.kind==='beam').map(p=>bounds(p).lo[1]));
 const wrap=c.beamWrap==='none'?0:(c.beamWrap==='coil'?Math.min(d.wrapThicknessIn,.032):d.wrapThicknessIn)/12;
 const flatBottom=(Number.isFinite(beamUnderside)?beamUnderside:c.baseY+c.clearHeight)-wrap-d.ceilingDropIn/12;
 const topAt=(x:number,z:number)=>d.ceilingPlane==='sloped'?roofAt(axis===0?x:z)-clearance-d.ceilingDropIn/12:flatBottom+th;
 const bottomAt=(x:number,z:number)=>topAt(x,z)-verticalThickness;
 return {topAt,bottomAt,axis,verticalThickness,clearance};
}
export function addWoodRoofLayers(values:WoodValues,c:Frame,faces:WoodRoofFace[],frameParts:WoodSolid[],schedule:boolean,proposal=false,ceilingStops:WoodSolid[]=[]){
 const d=readWoodLayers(values),parts:WoodSolid[]=[],materials:MaterialItem[]=[],issues:string[]=[],notes:string[]=[];const sheathingFasteners:WoodSheathingFastener[]=[];let roofPanelCount=0,blockingConflicts=0,fastenerIssues=0;
 const counters=new Map<string,number>();
 const add=(kind:WoodPartKind,description:string,solid:ReturnType<typeof prism>,lengthFt:number,section:string,color:string,areaSqFt?:number)=>{
  const n=(counters.get(kind)??0)+1;counters.set(kind,n);const p:WoodSolid={id:`WL-${kind.toUpperCase()}-${String(n).padStart(4,'0')}`,kind,description,...solid,lengthFt,section,color,areaSqFt};parts.push(p);return p;
 };
 const row=(name:string,category:string,quantity:number,unit:string,stockRecommendation:string,detail?:string,color?:string)=>{if(quantity>EPS)materials.push({name,category:'Wood roof / '+category,quantity,unit,stockRecommendation,notes:detail,color});};
 const framed=frameParts.filter(p=>p.kind==='rafter');const alongAxis=c.shape==='gable'?2:0,alongOrigin=c.shape==='gable'?c.z:c.x;
 const baseStations=[...new Set(framed.map(p=>{const b=bounds(p);return Math.round(((b.lo[alongAxis]+b.hi[alongAxis])/2-alongOrigin+c.rakeStart)*1e8)/1e8;}))].sort((a,b)=>a-b);
 const frameLength=c.shape==='gable'?c.depth:c.width;
 const cos=1/Math.hypot(1,c.pitch/12);const sh=d.sheathingIn/12;
 const addBox=(k:WoodPartKind,name:string,a:WoodPoint,b:WoodPoint,len:number,section:string,color:string)=>add(k,name,box(a,b),len,section,color);
 const alongBox=(kind:WoodPartKind,name:string,a:WoodPoint,b:WoodPoint,width:number,height:number,color:string,section:string)=>{
  // horizontal or sloped longitudinal member, with plumb ends
  const dx=b[0]-a[0],dz=b[2]-a[2],horizontal=Math.hypot(dx,dz);if(horizontal<EPS)return;
  const nx=-dz/horizontal*width/2,nz=dx/horizontal*width/2;
  const ring=(h:number):WoodPoint[]=>[[a[0]+nx,a[1]+h,a[2]+nz],[b[0]+nx,b[1]+h,b[2]+nz],[b[0]-nx,b[1]+h,b[2]-nz],[a[0]-nx,a[1]+h,a[2]-nz]];
  return add(kind,name,prism(ring(-height),ring(0)),Math.hypot(horizontal,b[1]-a[1]),section,color);
 };
 for(const face of faces){const L=face.lengthFt,S=face.slopeLengthFt,[a,b,,e]=face.corners;
  // vertical offset equals normal thickness / cos; keeps the same plan edges.
  const p=(t:number,s:number,h=0):WoodPoint=>{const q=mix(a,b,t/L);return [q[0]+(e[0]-a[0])*s/S,q[1]+(e[1]-a[1])*s/S+h/cos,q[2]+(e[2]-a[2])*s/S];};
  const slab=(k:WoodPartKind,name:string,t0:number,t1:number,s0:number,s1:number,low:number,high:number,color:string,sec:string)=>{
   const ring=(h:number)=>[p(t0,s0,h),p(t1,s0,h),p(t1,s1,h),p(t0,s1,h)];return add(k,name,prism(ring(low),ring(high)),Math.max(t1-t0,s1-s0),sec,color,(t1-t0)*(s1-s0));};
  const rakeReady=c.rake< EPS||(d.rakeBacking&&[c.rakeStart,c.rakeEnd].every(n=>n<EPS||n>=1.5/12)&&d.rakeDepthIn<=Math.min(...framed.map(p=>p.section==='2x6'?5.5:p.section==='2x8'?7.25:p.section==='2x10'?9.25:11.25)));
  const stationSet=rakeReady&&c.rake>EPS?[...(c.rakeStart>EPS?[.75/12]:[]),...baseStations,...(c.rakeEnd>EPS?[L-.75/12]:[])]:baseStations;
  if(c.rake>EPS&&rakeReady){
   // Ladder frame with flush sheathing bearing. The fly members run in the
   // slope direction; rungs fill the actual clear gap, never over the rafters.
   for(const t of [...(c.rakeStart>EPS?[0]:[]),...(c.rakeEnd>EPS?[L-1.5/12]:[])]){const solid=slab('rake-backing','Fly rafter — ladder-frame member',t,t+1.5/12,0,S,-d.rakeDepthIn/12,0,'#bd986a',`1.5 x ${d.rakeDepthIn} in actual`);solid.lengthFt=S;}
   const gaps:[[number,number],[number,number]]=[[1.5/12,baseStations[0]-.75/12],[baseStations[baseStations.length-1]+.75/12,L-1.5/12]];
   const rowEdges=cuts(S,4);for(const [lo,hi] of gaps){if(hi-lo<=EPS)continue;for(const station of atIntervals(0,S,d.rakeSpacingIn/12)){const s0=Math.max(0,Math.min(S-1.5/12,station-.75/12)),s1=s0+1.5/12;
    // The sheathing edge-block row already occupies this same bearing strip.
    if(c.cover!=='polycarbonate'&&rowEdges.some(e=>Math.abs(Math.max(0,Math.min(S-1.5/12,e-.75/12))-s0)<1.5/12-EPS))continue;
    const solid=slab('rake-backing','Ladder-frame lookout block',lo,hi,s0,s1,-d.rakeDepthIn/12,0,'#bd986a',`1.5 x ${d.rakeDepthIn} in actual`);solid.lengthFt=hi-lo;}}
  }
  let roofTop=0;
  if(c.cover!=='polycarbonate'){
   const panels:{id:string;t0:number;t1:number;s0:number;s1:number}[]=[];
   const rows=cuts(S,4);for(let r=0;r<rows.length-1;r++){
    const js=sheathingJoints(L,stationSet,r%2===1);if(!js){fastenerIssues++;issues.push(`${face.id}: no supported sheathing joint within the 8 ft sheet length.`);continue;}
    const lo=rows[r]+(r?GAP/2:0),hi=rows[r+1]-(r<rows.length-2?GAP/2:0);
    for(let j=0;j<js.length-1;j++){const t0=js[j]+(j?GAP/2:0),t1=js[j+1]-(j<js.length-2?GAP/2:0);if(t1-t0<EPS||hi-lo<EPS){fastenerIssues++;issues.push(`${face.id}: degenerate sheathing cut after panel gaps; review roof layout.`);continue;}
     const panel=slab('sheathing',`${d.sheetSku||'Roof sheathing'} cut`,t0,t1,lo,hi,0,sh,'#b9aa8f',`${d.sheathingIn} in; ${fmt(t1-t0)} x ${fmt(hi-lo)}`);
     panels.push({id:panel.id,t0,t1,s0:lo,s1:hi});
    }
   }
   // Edge blocks at actual sheathing row boundaries. Both end rows included;
   // gable ridge blocking stops at the existing ridge structure. Measured
   // lengths, not an engineering assertion of required blocking depth.
   const blockDepth=d.blockingDepthIn/12,thick=1.5/12;
   for(const s of rows){const s0=Math.max(0,Math.min(S-thick,s-thick/2)),s1=s0+thick;for(let j=1;j<stationSet.length;j++){
    const t0=stationSet[j-1]+.75/12,t1=stationSet[j]-.75/12;if(t1-t0<EPS)continue;
    const solid=slab('roof-blocking','Sheathing edge blocking',t0,t1,s0,s1,-blockDepth,0,'#bb986a',`1-1/2 x ${d.blockingDepthIn} in`);solid.lengthFt=t1-t0;const bb=bounds(solid);if(frameParts.some(p=>{if(p.kind!=='beam'&&p.kind!=='ridge'&&p.kind!=='ledger'&&p.kind!=='existing-bearing')return false;const b=bounds(p);return b.lo.every((v,i)=>Math.min(b.hi[i],bb.hi[i])-Math.max(v,bb.lo[i])>EPS);})) {parts.pop();blockingConflicts++;}
   }}
   if((schedule||proposal)&&d.nailSku&&d.nailEdgeIn>0&&d.nailFieldIn>0&&rakeReady){
    const supports=sheathingSupports(face,[...frameParts,...parts]);
    for(const panel of panels){const result=placeSheathingPanelFasteners(face,panel.id,panel,supports,d.nailEdgeIn,d.nailFieldIn,sh);if(result.issue){fastenerIssues++;issues.push(panel.id+': '+result.issue);}else sheathingFasteners.push(...result.fasteners);}
   }
   roofTop=sh;
   // Underlayment coverage only; selected roll laps and starter details must be
   // confirmed. Keep a distinct layer for section and 3D inspection.
   const plies=c.cover==='shingles'&&c.pitch<4?2:1;
   for(let i=0;i<plies;i++)slab('underlayment',c.cover==='membrane'?'Self-adhered base coverage':'Roof deck protection coverage',0,L,0,S,roofTop+i*.001,roofTop+(i+1)*.001,'#53504c','Net sloped coverage; thickness display allowance');
   roofTop+=plies*.001;
   if(c.cover==='metal'){
    const spec=UNION_PROFILES[c.metalProfile],cover=spec.coverageIn/12,count=Math.ceil(L/cover-EPS);
    for(let j=0;j<count;j++){const from=j*cover,to=Math.min(L,from+cover);if(to-from<EPS)continue;const profile=nominalRibProfile(c.metalProfile,to-from),thickness=(spec.gauge===29?.0142:.0187)/12;
     const section=profile.map(([t,h])=>[from+t,roofTop+h] as [number,number]);const outline=[...section,...section.slice().reverse().map(([t,h])=>[t,h-thickness] as [number,number])];const ring=(s:number)=>outline.map(([t,h])=>p(t,s,h));
     add('roof-panel',`${spec.name} ${spec.gauge} ga nominal rib profile`,prism(ring(0),ring(S)),S,`${fmt(to-from)} effective coverage`,UNION_SIGNATURE_200[c.metalColor],(to-from)*S);roofPanelCount++;
    }
   }else if(c.cover==='shingles'){
    const exposure=5.625/12,nominalWidth=39.375/12,courseCount=Math.ceil(S/exposure-EPS),color=({'Charcoal':'#414348','Weathered Wood':'#756e61','Pewter Gray':'#7c8084','Barkwood':'#655346'} as Record<string,string>)[d.roofColor]??'#414348';
    const reverse=e[1]<a[1]; // lay exposed courses from low to high
    for(let k=0;k<courseCount;k++){const q0=k*exposure,q1=Math.min(S,q0+exposure),s0=reverse?S-q1:q0,s1=reverse?S-q0:q1;const tJ=[0,...Array.from({length:Math.ceil(L/nominalWidth)+1},(_,j)=>j*nominalWidth+(k%4)*nominalWidth/4).filter(t=>t>EPS&&t<L-EPS),L];for(let j=1;j<tJ.length;j++){
      // Shingle exposed face geometry is kept distinct from purchase coverage.
      const shade=(j*13+k*7)%5,base=parseInt(color.slice(1),16),rgb=[(base>>16)&255,(base>>8)&255,base&255].map(x=>Math.max(0,Math.min(255,x+(shade-2)*4)).toString(16).padStart(2,'0')).join('');
      slab('roof-cover','Timberline HDZ exposed course',tJ[j-1],tJ[j],s0,s1,roofTop,roofTop+.009,'#'+rgb,'Nominal 5-5/8 in exposure');
    }}
   }else slab('roof-cover','LIBERTY granulated cap surface',0,L,0,S,roofTop,roofTop+.005,d.membraneColor,'Net cap surface');
  }else{
   const herc=d.polySystem==='Hercules',max=Math.min(d.polyMaxSpacingIn,herc?36:24)/12,minPitch=herc?.25:.5;
   if(c.pitch<minPitch-EPS)issues.push(`${d.polySystem}: roof pitch below manufacturer recommendation ${minPitch}:12.`);
   const pw=d.polySupportWidthIn/12,ph=d.polySupportDepthIn/12;roofTop=ph;const ss=atIntervals(pw/2,S-pw/2,max);
   for(const s of ss){const part=slab('purlin','Polycarbonate support purlin',0,L,s-pw/2,s+pw/2,0,ph,'#bf9869',`${d.polySupportWidthIn} x ${d.polySupportDepthIn} in actual`);part.lengthFt=L;}
   const width=(herc?23.625:d.polyWidthIn)/12,thickness=(herc?8:d.polyThicknessMm)/304.8;
   if(width<=EPS||thickness<=EPS){issues.push('Apollo panel effective installed width and thickness must be confirmed from selected supplier order. No invented panel cut count.');}
   else{
    const count=herc?Math.round(L/width):Math.ceil(L/width-EPS);
    if(herc&&(count<1||Math.abs(L-count*width)>1/192)){issues.push(`${face.id}: Hercules panels cannot be ripped in width. Roof coverage ${fmt(L)} does not match ${count} x 23-5/8 in; adjust framing and supplier edge profile allowance.`);}
    else{const color=d.polyColor==='Bronze'?'#957f61':d.polyColor==='Ice White'?'#e1e7e8':'#b4d3dc';for(let j=0;j<count;j++){const t0=j*width,t1=Math.min(L,(j+1)*width);slab('polycarbonate',`${d.polySystem} multiwall panel coverage`,t0,t1,0,S,ph,ph+thickness,color,`${fmt(t1-t0)} coverage / ${herc?8:d.polyThicknessMm} mm`);roofPanelCount++;}
     row(`${d.polySystem} panel cuts — ${d.polyColor}`,'polycarbonate',count,'panels',fmt(S)+' each',`Face ${face.id}. No width rip of Hercules panels; order matching stock/custom lengths and exact proprietary connectors.`);
     row(`${d.polySystem} longitudinal seam coverage`,'polycarbonate',Math.max(0,count-1)*S,'lin ft','Net internal seams','Supplier connectors/edge closures, flute tape, clips and approved screws remain required.');
    }
   }
   if(c.shape==='gable')issues.push('Polycarbonate gable ridge closure and expansion details must be confirmed with the selected system supplier.');
   issues.push('Polycarbonate support/panel connector, thermal expansion, end closures and project load schedule require supplier review; coverage is not a certified kit BOM.');
  }
  // Fascia follows each measured roof edge. Vertical plumb fascia, not a
  // world-space rectangular color panel. Gable ridge is not a fascia edge.
  const ft=d.fasciaThicknessIn/12,requestedFascia=d.fasciaHeightIn/12;
  const rafterDepth=Math.max(0,...framed.map(r=>({'2x6':5.5,'2x8':7.25,'2x10':9.25,'2x12':11.25}[r.section]??0)/12));
  const fh=c.soffit?Math.max(requestedFascia,(rafterDepth+roofTop)/cos):requestedFascia;
  if(fh>requestedFascia+EPS)notes.push('Fascia cut depth increased to '+fmt(fh)+' to enclose the selected rafter tails and roof layers.');
  const edgeYs=[a[1],e[1]];const highEnd=edgeYs[0]>edgeYs[1]?0:1;const eaves=c.shape==='gable'||c.mount!=='freestanding'?[1-highEnd]:[0,1];
  if(c.fascia){for(const k of eaves){const s=k*S,pa=p(0,s,roofTop),pb=p(L,s,roofTop);const sign=k?1:-1,ds=(e[0]-a[0])/S,dz=(e[2]-a[2])/S;const h=Math.hypot(ds,dz);for(const q of [pa,pb]){q[0]+=sign*ds/h*ft/2;q[2]+=sign*dz/h*ft/2;}alongBox('fascia','Eave fascia',pa,pb,ft,fh,d.trimColor,fmt(ft)+' x '+fmt(fh));}
   for(const t of [0,L]){const pa=p(t,0,roofTop),pb=p(t,S,roofTop),dir=t===0?-1:1;pa[alongAxis]+=dir*ft/2;pb[alongAxis]+=dir*ft/2;alongBox('fascia','Rake fascia',pa,pb,ft,fh,d.trimColor,fmt(ft)+' x '+fmt(fh));}
  }
  if(c.soffit&&c.eave>EPS){const faceWidth=d.soffitFaceIn/12;for(const k of eaves){
   const start=c.shape==='gable'?a[0]<c.x+c.width/2-EPS:k===0;
   const overhang=start?c.eaveStart:c.eaveEnd;if(overhang<EPS)continue;
   const depth=Math.min(S,overhang/cos);const s=k*S,inward=k===0?1:-1,inner=s+inward*depth,y=Math.min(p(0,s,roofTop)[1]-fh,p(0,inner)[1]-rafterDepth/cos);const runs=cuts(L,faceWidth);for(let j=1;j<runs.length;j++){const corners=[p(runs[j-1],s),p(runs[j],s),p(runs[j],s+inward*depth),p(runs[j-1],s+inward*depth)].map(q=>[q[0],y,q[2]] as WoodPoint);const lower=corners.map(q=>[q[0],q[1]-d.soffitThicknessIn/12,q[2]] as WoodPoint);add('soffit',d.soffitMaterial.toUpperCase()+' eave soffit panel cut',prism(lower,corners),overhang,`${fmt(runs[j]-runs[j-1])} face; ${d.soffitThicknessIn} in thick`,d.trimColor,(runs[j]-runs[j-1])*overhang);}
   // Close the end of the horizontal soffit up to the sloping rake fascia.
   if(c.fascia)for(const t of [0,L]){
    const polygon=[p(t,s),p(t,inner),p(t,inner,roofTop),p(t,s,roofTop)];
    polygon[0][1]=polygon[1][1]=y;polygon[2][1]=Math.max(y,polygon[2][1]-fh);polygon[3][1]=Math.max(y,polygon[3][1]-fh);
    const side=polygon.filter((v,i)=>Math.abs(v[1]-polygon[(i+1)%4][1])>EPS||Math.hypot(v[0]-polygon[(i+1)%4][0],v[2]-polygon[(i+1)%4][2])>EPS);
    if(side.length<3)continue;const thickness=d.soffitThicknessIn/12;
    const outer=side.map(q=>{const v=pt(q);v[alongAxis]+=(t===0?-1:1)*thickness;return v;});
    add('soffit',d.soffitMaterial.toUpperCase()+' soffit bird-box return',prism(side,outer),overhang,fmt(thickness)+' return panel',d.trimColor);
   }
  }}
  if(c.gutter){const k=1-highEnd,s=k*S,r=d.gutterDiaIn/24,wall=d.gutterThicknessIn/12,ds=(e[0]-a[0])/S,dz=(e[2]-a[2])/S,h=Math.hypot(ds,dz),sign=k?1:-1,nx=sign*ds/h,nz=sign*dz/h;
   const drain=readWoodDrainage(values),grade=drain.gradeInPerFt/12;
   const profile=woodKStyleProfile(d.gutterDiaIn,d.gutterThicknessIn);
   const outlets=drain.outlets==='both'?[0,L]:drain.outlets==='center-and-left'?[0,L/2]:drain.outlets==='center-and-right'?[L/2,L]:drain.outlets==='center'?[L/2]:drain.outlets==='left'?[0]:drain.outlets==='right'?[L]:[];
   const highPoints=outlets.slice(1).map((end,i)=>(outlets[i]+end)/2);
   const stops=[...new Set([0,...outlets,...highPoints,L])].sort((a,b)=>a-b);
   const distance=(t:number)=>outlets.length?Math.min(...outlets.map(x=>Math.abs(t-x))):0;
   const high=Math.max(...stops.map(distance));
   const ring=(t:number)=>{const q=p(t,s,roofTop);q[1]-=.06+(high-distance(t))*grade;
    if(d.gutterProfile==='k-style')return profile.section.map(([u,y])=>[q[0]+nx*(ft+u),q[1]-profile.backHeightFt+y,q[2]+nz*(ft+u)] as WoodPoint);
    q[0]+=nx*(r+ft);q[2]+=nz*(r+ft);const point=(rr:number,theta:number):WoodPoint=>[q[0]+nx*rr*Math.cos(theta),q[1]-rr*Math.sin(theta),q[2]+nz*rr*Math.cos(theta)];return [...Array.from({length:17},(_,i)=>point(r,i*Math.PI/16)),...Array.from({length:17},(_,i)=>point(r-wall,(16-i)*Math.PI/16))];};
   const name=d.gutterProfile==='k-style'?'K-style gutter':'Half-round gutter';
   const station=(outlet:number)=>outlet===0?drain.insetIn/12:outlet===L?L-drain.insetIn/12:outlet;
   for(let i=1;i<stops.length;i++){const start=stops[i-1],end=stops[i];
    const trough=add('gutter',name+' trough',prism(ring(start),ring(end)),(end-start)*Math.hypot(1,outlets.length?grade:0),d.gutterDiaIn+' in nominal '+d.gutterProfile,d.trimColor);
    const at=outlets.find(x=>x===start||(x===L&&end===L));
    trough.gutterSetout={eave:face.id,startFt:start,lengthFt:L,outletFt:at===undefined?undefined:station(at)-start};
   }
   for(const t of [0,L]){const profileRing=ring(t);
    // End plate spans the trough mouth. Stop the K profile at the rolled lip's outermost corner.
    const outline=profileRing.slice(0,d.gutterProfile==='k-style'?profile.endPlateStations:profileRing.length/2);
    const outer=outline.map(q=>{const v=pt(q);v[alongAxis]+=(t===0?-1:1)*wall;return v;});
    add('gutter-cap',name+(t===0?' left':' right')+' end cap',prism(outline,outer),d.gutterDiaIn/12,d.gutterDiaIn+' in nominal '+d.gutterProfile,d.trimColor);
   }
  }
 }
 // Subtract actual bearings from each finish face so an end cap, cheek or
 // underside never passes through a post or enters its beam seat.
 type Extent={lo:WoodPoint;hi:WoodPoint};
 const transverse=c.shape==='gable'?0:2;
 const occupied:Extent[]=[];
 const postBlocks:Extent[]=[];
 const packBlocks:Extent[]=[];
 let transferPack:Extent|undefined;
 for(const member of frameParts){
  const b=bounds(member);
  if(member.kind==='post'||member.kind==='king-post'){
   if(member.postSeatY!==undefined){
    const cheek=member.vertices.filter(v=>v[1]>member.postSeatY!+EPS);
    if(cheek.length){postBlocks.push({lo:[Math.min(...cheek.map(v=>v[0])),member.postSeatY,Math.min(...cheek.map(v=>v[2]))],hi:pt(b.hi)});
     const upper=postBlocks[postBlocks.length-1];upper.hi[0]=Math.max(...cheek.map(v=>v[0]));upper.hi[2]=Math.max(...cheek.map(v=>v[2]));}
    b.hi[1]=member.postSeatY;
   }postBlocks.push(b);
  }else if(member.kind==='transfer-beam'){
   if(!transferPack)transferPack=b;else{transferPack.lo[2]=Math.min(transferPack.lo[2],b.lo[2]);transferPack.hi[2]=Math.max(transferPack.hi[2],b.hi[2]);}
  }else if(member.kind==='beam'||member.kind==='ridge'){
   const prior=packBlocks.find(g=>Math.abs(g.lo[1]-b.lo[1])<EPS&&Math.abs(g.hi[1]-b.hi[1])<EPS&&Math.abs(g.hi[transverse]-b.lo[transverse])<EPS&&Math.abs(g.lo[alongAxis]-b.lo[alongAxis])<EPS&&Math.abs(g.hi[alongAxis]-b.hi[alongAxis])<EPS);
   if(prior)prior.hi[transverse]=b.hi[transverse];else packBlocks.push(b);
  }else if(member.kind==='ledger'||member.kind==='existing-bearing')occupied.push(b);
 }
 occupied.push(...postBlocks,...packBlocks);
 if(transferPack)occupied.push(transferPack);
 const subtract=(skin:Extent,block:Extent)=>{
  const overlap=skin.lo.map((v,i)=>Math.min(skin.hi[i],block.hi[i])-Math.max(v,block.lo[i]));
  if(overlap.some(n=>n<=EPS))return [skin];
  const remain={lo:pt(skin.lo),hi:pt(skin.hi)},out:Extent[]=[];
  for(const k of [0,1,2]){
   if(block.lo[k]>remain.lo[k]+EPS){const end=pt(remain.hi);end[k]=block.lo[k];out.push({lo:pt(remain.lo),hi:end});remain.lo[k]=end[k];}
   if(block.hi[k]<remain.hi[k]-EPS){const start=pt(remain.lo);start[k]=block.hi[k];out.push({lo:start,hi:pt(remain.hi)});remain.hi[k]=start[k];}
  }return out;
 };
 function skin(b:Extent,axis:number,side:-1|1,kind:'beam-wrap'|'post-wrap',label:string,finish:string){
  const th=(finish==='coil'?Math.min(d.wrapThicknessIn,.032):d.wrapThicknessIn)/12,lo=pt(b.lo),hi=pt(b.hi);
  lo[axis]=side===1?b.hi[axis]:b.lo[axis]-th;hi[axis]=lo[axis]+th;
  // Lap one board around each outside corner. Occupied bearings trim interior laps.
  if(kind==='post-wrap'&&axis===0){lo[2]-=th;hi[2]+=th;}
  if(kind==='beam-wrap'&&label==='beam end cap'){const across=axis===0?2:0;lo[across]-=th;hi[across]+=th;lo[1]-=th;}
  if(kind==='beam-wrap'&&label==='beam underside'){const across=transferPack===b?2:transverse;lo[across]-=th;hi[across]+=th;}
  let pieces:Extent[]=[{lo,hi}];
  for(const block of occupied){pieces=pieces.flatMap(piece=>subtract(piece,block));if(!pieces.length)break;}
  for(const piece of pieces){const dims=piece.lo.map((v,i)=>piece.hi[i]-v),face=dims.filter((_,i)=>i!==axis).sort((n,m)=>m-n);
   addBox(kind,finish.toUpperCase()+' '+label,piece.lo,piece.hi,face[0],fmt(th)+' thick x '+fmt(face[1])+' face',d.wrapColor);occupied.push(piece);
  }
 }
 if(c.postWrap!=='none')for(const b of postBlocks)for(const side of [-1,1] as const){
  skin(b,0,side,'post-wrap','post wrap face',c.postWrap);skin(b,2,side,'post-wrap','post wrap face',c.postWrap);
 }
 if(c.beamWrap!=='none')for(const b of packBlocks){
  for(const side of [-1,1] as const){
   skin(b,transverse,side,'beam-wrap','beam pack wrap face',c.beamWrap);
   if(side===1||c.mount==='freestanding'||c.shape!=='gable')skin(b,alongAxis,side,'beam-wrap','beam end cap',c.beamWrap);
  }skin(b,1,-1,'beam-wrap','beam underside',c.beamWrap);
 }
 if(transferPack&&c.beamWrap!=='none'){for(const side of [-1,1] as const){skin(transferPack,2,side,'beam-wrap','transfer beam wrap face',c.beamWrap);skin(transferPack,0,side,'beam-wrap','beam end cap',c.beamWrap);}skin(transferPack,1,-1,'beam-wrap','beam underside',c.beamWrap);}
 // Sloped ceiling uses the same solid cuts for renderer, takeoff and CAD.
 // Split board slices at post/wrap boundaries; no hidden intersection.
 if(c.ceiling!=='none'&&d.ceilingPlane==='sloped'){
  const surface=woodCeilingSurface(c,faces,frameParts,d)!;
  const axis=surface.axis,along=axis===0?2:0,origin=axis===0?c.x:c.z,span=axis===0?c.width:c.depth,loAlong=along===0?c.x:c.z,hiAlong=loAlong+frameLength;
  // End finish boards at the supporting members. Their depth does not set the finish datum.
  const barriers=frameParts.filter(p=>['post','king-post','beam','ridge','transfer-beam','ledger','existing-bearing'].includes(p.kind)).map(p=>{
    const {lo,hi}=bounds(p);
    const finish=p.kind==='post'?c.postWrap:c.beamWrap;
    const wrap=finish==='none'?0:(finish==='coil'?Math.min(d.wrapThicknessIn,.032):d.wrapThicknessIn)/12;
    return {lo:lo.map((n,i)=>i===1?n:n-wrap),hi:hi.map((n,i)=>i===1?n:n+wrap)};
  });
  const ridge=c.shape==='gable'?span/2:null;
  const zones=ridge===null?[[0,span]]:[[0,ridge],[ridge,span]];
  const point=(u:number,t:number,drop:number):WoodPoint=>{
    const x=axis===0?u:t,z=axis===0?t:u;
    return [x,surface.topAt(x,z)-drop,z];
  };
  const acrossSlope=d.ceilingDirection==='cross-slope';
  for(const [start,end] of zones){
    const cutAxis=acrossSlope?axis:along,runAxis=acrossSlope?along:axis;
    const left=acrossSlope?origin+start:loAlong,right=acrossSlope?origin+end:hiAlong;
    const runStart=acrossSlope?loAlong:origin+start,runEnd=acrossSlope?hiAlong:origin+end;
    const faceStep=d.ceilingFaceIn/12*(acrossSlope?cos:1);
    const sliceEdges=[...cuts(right-left,faceStep).map(n=>n+left),
      ...barriers.flatMap(q=>[q.lo[cutAxis],q.hi[cutAxis]]).filter(n=>n>left+EPS&&n<right-EPS)
    ].sort((a,b)=>a-b).filter((n,i,list)=>!i||n-list[i-1]>EPS);
    for(let i=1;i<sliceEdges.length;i++){
      const a=sliceEdges[i-1],b=sliceEdges[i];
      let runs:number[][]=[[runStart,runEnd]];
      for(const barrier of barriers){
        if(barrier.hi[cutAxis]<=a+EPS||barrier.lo[cutAxis]>=b-EPS)continue;
        const low=Math.max(runStart,barrier.lo[runAxis]),high=Math.min(runEnd,barrier.hi[runAxis]);
        if(high<=low+EPS)continue;
        const elevations=acrossSlope?[point(a,low,0)[1],point(b,high,0)[1]]:[point(low,a,0)[1],point(high,b,0)[1]];
        if(Math.min(...elevations)-surface.verticalThickness>=barrier.hi[1]-EPS||Math.max(...elevations)<=barrier.lo[1]+EPS)continue;
        runs=runs.flatMap(([u,v])=>high<=u||low>=v?[[u,v]]:[[u,Math.min(v,low)],[Math.max(u,high),v]].filter(([l,r])=>r-l>EPS));
      }
      for(const [u,v] of runs){
        const ring=(drop:number)=>acrossSlope?[point(a,u,drop),point(b,u,drop),point(b,v,drop),point(a,v,drop)]:
          [point(u,a,drop),point(v,a,drop),point(v,b,drop),point(u,b,drop)];
        const length=(v-u)/(acrossSlope?1:cos),width=(b-a)/(acrossSlope?cos:1);
        const lower=ring(surface.verticalThickness),upper=ring(0);let solid=prism(lower,upper);
        if(c.ceiling==='tongue-groove'){
         const run=(left:number,right:number)=>{const a=lower[left],b=lower[right],f=Math.min(.2,.0625/12/Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
          const into=(t:number)=>a.map((v,i)=>v+t*(b[i]-v)) as WoodPoint;
          const shoulder=(p:WoodPoint):WoodPoint=>[p[0],p[1]+Math.min(.0625/12,surface.verticalThickness/4),p[2]];
          return [upper[left],upper[right],shoulder(b),into(1-f),into(f),shoulder(a)];};
         solid=acrossSlope?prism(run(0,1),run(3,2)):prism(run(0,3),run(1,2));
        }
        add('ceiling',c.ceiling==='tongue-groove'?'Sloped tongue-and-groove ceiling board':'Sloped vinyl beadboard ceiling panel',
          solid,length,`${fmt(width)} effective face / ${d.ceilingThicknessIn} in`,d.ceilingColor,width*length);
      }
    }
  }
  issues.push('Sloped ceiling finish follows the measured roof planes at the rafter undersides, trimmed at beams and posts. Sloped attachment/backing and fixture box details require project-specific review; flat backing must not be reused.');
 }
 // Cut individual flat ceiling boards around the actual wrapped bearing faces.
 if(c.ceiling!=='none'&&d.ceilingPlane==='flat'){
  const y=woodCeilingSurface(c,faces,frameParts,d)!.topAt(c.x,c.z),th=d.ceilingThicknessIn/12,step=d.ceilingFaceIn/12;
  const ceilingObstacles=[...occupied,...ceilingStops.map(bounds)];
  const widthAxis=(c.shape==='gable')===(d.ceilingDirection==='cross-slope')?0:2;
  const across=widthAxis===0?c.width:c.depth;const slices=cuts(across,step);for(let i=1;i<slices.length;i++){
   const lo:WoodPoint=widthAxis===0?[c.x+slices[i-1],y-th,c.z]:[c.x,y-th,c.z+slices[i-1]],hi:WoodPoint=widthAxis===0?[c.x+slices[i],y,c.z+c.depth]:[c.x+c.width,y,c.z+slices[i]];
   // Leave a tiny visual groove between board faces; exact effective width in BOM.
   hi[widthAxis]-=Math.min(.0625/12,(slices[i]-slices[i-1])*.05);
   let segments:Extent[]=[{lo,hi}];for(const block of ceilingObstacles)segments=segments.flatMap(segment=>subtract(segment,block));
   const longAxis=widthAxis===0?2:0;
   for(const cut of segments)addBox('ceiling',c.ceiling==='tongue-groove'?'Tongue-and-groove ceiling board':'Vinyl beadboard ceiling panel',cut.lo,cut.hi,cut.hi[longAxis]-cut.lo[longAxis],`${fmt(slices[i]-slices[i-1])} effective face / ${d.ceilingThicknessIn} in`,c.ceiling==='vinyl-beadboard'?'#f3f2eb':d.ceilingColor);
  }
  if(d.ceilingBacking){
   const height=d.ceilingBackingDepthIn/12,width=1.5/12,topY=y+height,axis=alongAxis,cross=axis===0?2:0,acrossOrigin=cross===0?c.x:c.z;
   const structural=frameParts.filter(p=>['post','king-post','beam','ridge','transfer-beam','rafter','ledger','existing-bearing'].includes(p.kind)).map(p=>({p,...bounds(p)}));
   {
    const rafterStations=[...new Set(framed.map(p=>{const b=bounds(p);return Math.round((b.lo[axis]+b.hi[axis])/2*1e8)/1e8;}))];
    for(const t of rafterStations){
     const atStation=(p:Extent)=>t+width/2>p.lo[axis]+EPS&&t-width/2<p.hi[axis]-EPS&&topY>p.lo[1]+EPS&&y<p.hi[1]-EPS;
     const conflicts=ceilingObstacles.filter(atStation).map(p=>[p.lo[cross],p.hi[cross]]);
     for(const rafter of structural.filter(p=>p.p.kind==='rafter'&&atStation(p))){
      const face=rafter.p.vertices.slice(0,rafter.p.vertices.length/2);
      const overlaps=face.filter(point=>point[1]>=y&&point[1]<=topY).map(point=>point[cross]);
      face.forEach((a,index)=>{
       const b=face[(index+1)%face.length];
       for(const h of [y,topY])if((a[1]<h&&b[1]>h)||(a[1]>h&&b[1]<h))overlaps.push(a[cross]+(b[cross]-a[cross])*(h-a[1])/(b[1]-a[1]));
      });
      if(overlaps.length)conflicts.push([Math.min(...overlaps),Math.max(...overlaps)]);
     }
     let spans:[[number,number]]|[number,number][]=[[acrossOrigin,acrossOrigin+(cross===0?c.width:c.depth)]];
     for(const [lo,hi] of conflicts)spans=spans.flatMap(([a,b])=>b<=lo||a>=hi?[[a,b]]:[[a,Math.max(a,lo)],[Math.min(b,hi),b]].filter(q=>q[1]-q[0]>EPS) as [number,number][]);
     for(const [a,b] of spans){if(b-a<width)continue;
      const point=(u:number,h:number,v:number):WoodPoint=>axis===0?[v,h,u]:[u,h,v];
      const backing=addBox('ceiling-backing','Flat ceiling backing member',point(a,y,t-width/2),point(b,topY,t+width/2),b-a,`1.5 x ${d.ceilingBackingDepthIn} in actual`,'#b79565');
      // Use actual structural underside intersections, including rafter
      // bearing cuts. Do not infer a hanger where the top member is absent.
      const underside=(u:number)=>{const candidates=structural.filter(q=>q.p.kind!=='post'&&t>=q.lo[axis]-EPS&&t<=q.hi[axis]+EPS&&u>=q.lo[cross]-EPS&&u<=q.hi[cross]+EPS);let lowest=Infinity;for(const q of candidates){if(q.p.kind!=='rafter'){lowest=Math.min(lowest,q.lo[1]);continue;}const vs=q.p.vertices,n=vs.length/2;for(let j=0;j<n;j++){const a=vs[j],b=vs[(j+1)%n],lo=Math.min(a[cross],b[cross]),hi=Math.max(a[cross],b[cross]);if(u<lo-EPS||u>hi+EPS)continue;const h=Math.abs(b[cross]-a[cross])<EPS?Math.min(a[1],b[1]):a[1]+(b[1]-a[1])*(u-a[cross])/(b[cross]-a[cross]);lowest=Math.min(lowest,h);}}return lowest;};
      let hits=0;for(const u of atIntervals(a+width/2,b-width/2,d.ceilingHangerSpacingIn/12)){const u0=u-width/2,u1=u+width/2,h0=underside(u0),h1=underside(u1);if(!Number.isFinite(h0)||!Number.isFinite(h1)||Math.min(h0,h1)<topY-EPS){issues.push(`${backing.id}: ceiling backing station lacks a clear receiving member.`);continue;}const hm=underside(u);if(!Number.isFinite(hm)||Math.abs(hm-(h0+h1)/2)>1/192){issues.push(`${backing.id}: suspension station crosses an underside discontinuity; revise support detail.`);continue;}hits++;if(Math.min(h0,h1)-topY<EPS)continue;
       const low=[point(u0,topY,t-width/2),point(u1,topY,t-width/2),point(u1,topY,t+width/2),point(u0,topY,t+width/2)],high=[point(u0,h0,t-width/2),point(u1,h1,t-width/2),point(u1,h1,t+width/2),point(u0,h0,t+width/2)];add('ceiling-backing','Ceiling suspension blocking proposal',prism(low,high),Math.max(h0,h1)-topY,'1.5 x 1.5 in actual; sloped top cut','#b79565');
      }if(!hits)issues.push(`${backing.id}: no supported suspension station.`);
     }
    }
   }
   issues.push('Ceiling backing and suspension blocking are measured proposals. Confirm attachment, member and fastener schedule, clearances, electrical boxes and ventilation.');
  }else issues.push('Ceiling finish is measured. Select a ceiling backing layout to generate support members and suspension blocking.');
 }
 if(c.gutter)issues.push((d.gutterProfile==='k-style'?'K-style gutter has a 6 in published reference envelope with approximate traced curve stations; other nominal widths are scaled concepts. ':'Half-round gutter is dimensioned for review. ')+'Verify selected supplier profile, drainage area, outlet locations, hanger spacing, stock joints and downspout route before purchasing.');
 if(c.soffit||c.fascia||c.postWrap!=='none'||c.beamWrap!=='none')issues.push('Trim/wrap/soffit dimensions are configured review cuts; confirm closure/support, stock, fastening, and finish compatibility.');
 const group=new Map<string,{part:WoodSolid;qty:number}>();for(const p of parts.filter(p=>!['roof-panel','roof-cover','polycarbonate','underlayment'].includes(p.kind))){const k=[p.description,p.section,p.lengthFt.toFixed(6)].join('|');const g=group.get(k);if(g)g.qty++;else group.set(k,{part:p,qty:1});}
 for(const {part:p,qty} of group.values())row(p.description,p.kind,qty,'cuts',`${p.section}; ${fmt(p.lengthFt)} modeled length`,'Measured cut pieces; stock/offcut quantities separate.',['ceiling','soffit','fascia','gutter','gutter-cap','post-wrap','beam-wrap'].includes(p.kind)?p.color:undefined);
 const totalArea=faces.reduce((n,f)=>n+f.areaSqFt,0);
 if(c.cover==='metal'){for(const f of faces){const spec=UNION_PROFILES[c.metalProfile];row(`${spec.name} ${spec.gauge} ga — ${c.metalColor}`,'metal roofing',Math.ceil(f.lengthFt/(spec.coverageIn/12)-EPS),'panels',`${fmt(f.slopeLengthFt)} slope cut / ${spec.coverageIn} in coverage`,'Confirm supplier end laps, edge cuts, trim and fastener schedule.',c.metalColor);}notes.push('Metal ribs use nominal dimensioned pitch and height; MasterRib follows traced public profile, other nominal rib shapes are not exact roll-forming dies.');}
 if(c.cover==='shingles')row('GAF Timberline HDZ field shingles','roof covering',Math.ceil(totalArea*3/100-EPS),'bundles',`${totalArea.toFixed(2)} sq ft net; 3 bundles/square; no waste allowance`,'Starter, ridge, waste, selected manufacturer instructions and local wind fastening not included.');
 if(c.cover==='membrane')row('GAF LIBERTY cap roof coverage','roof covering',totalArea,'sq ft','Net cap sheet area','Primer, laps, roll size, flashing and exact installation schedule pending.');
 if(blockingConflicts)issues.push(`${blockingConflicts} sheathing blocking stations intersect existing bearing members. Review alternate bearing/blocking detail; conflicting blocks omitted and sheathing fastener count withheld.`);
 if(c.cover!=='polycarbonate'){
  row(c.cover==='membrane'?'GAF LIBERTY base sheet coverage':'Roof underlayment', 'underlayment',totalArea*(c.cover==='shingles'&&c.pitch<4?2:1),'sq ft','Net layered coverage; roll/lap allowance unresolved');
  const valid=!!(d.nailSku&&d.nailEdgeIn>0&&d.nailFieldIn>0&&(c.rake<EPS||(d.rakeBacking&&parts.some(p=>p.kind==='rake-backing')))&&!blockingConflicts&&!fastenerIssues&&sheathingFasteners.length);
  if(schedule&&valid)row(d.nailSku,'reviewed sheathing fasteners',sheathingFasteners.length,'ea',`${d.nailEdgeIn} in edge / ${d.nailFieldIn} in field`,'Individual 3/8 in inset stations on actual modeled support top faces; supplied project-specific schedule only. Verify connector substrate and installation before ordering.');
  else if(proposal&&valid)issues.push(`Proposed sheathing schedule: ${sheathingFasteners.length} measured nail stations for engineering review only. No purchase quantities; confirm project wind, substrate, spacing, nail type and approval.`);
  else {sheathingFasteners.length=0;issues.push('Roof sheathing fastening schedule not supplied/current or bearing/rake support unresolved; nail count withheld.');}
 }
 const finishParts=parts.filter(p=>['ceiling','fascia','soffit','post-wrap','beam-wrap','gutter'].includes(p.kind));
 // No universal per-part screw allowance: a verified schedule may be entered
 // for a single selected finish class; other connection types remain unresolved.
 if(schedule&&d.finishFastenerSku&&d.finishFastenersPerPart>0&&finishParts.length&&new Set(finishParts.map(p=>p.kind)).size===1)row(d.finishFastenerSku,'reviewed finish fasteners',finishParts.length*d.finishFastenersPerPart,'ea',`${d.finishFastenersPerPart} per configured ${finishParts[0].kind} piece`, 'Supplied current schedule only.');
 if(d.footingDiameterIn>0&&d.footingDepthIn>0&&c.base==='ground'){
  const radius=d.footingDiameterIn/24,height=d.footingDepthIn/12;const posts=frameParts.filter(p=>p.kind==='post');for(const post of posts){const b=bounds(post),x=(b.lo[0]+b.hi[0])/2,z=(b.lo[2]+b.hi[2])/2;const ring=(y:number):WoodPoint[]=>Array.from({length:32},(_,i)=>[x+radius*Math.cos(i*Math.PI/16),y,z+radius*Math.sin(i*Math.PI/16)]);add('footing','Configured circular footing',prism(ring(c.baseY-height),ring(c.baseY)),height,`${d.footingDiameterIn} in diameter x ${d.footingDepthIn} in depth`,'#a5a8a9');}
  row('Concrete for '+posts.length+' configured roof footings','foundation',posts.length*Math.PI*radius*radius*height/27,'cu yd','Net volume only','Net footing volume. Soil bearing, frost, reinforcement and anchor specifications separate. No slab/deck foundation included.');
 }
 return {parts,materials,issues,notes,roofPanelCount,sheathingFasteners:schedule?sheathingFasteners:[],proposedSheathingFasteners:!schedule&&proposal?sheathingFasteners:[]};
}
