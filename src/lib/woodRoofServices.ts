import {woodKStyleProfile} from './woodKStyleProfile';
import type {MaterialItem} from './types';
import type {WoodContact,WoodPoint,WoodRoofPlan,WoodSolid,WoodValues} from './woodRoofModel';
import { buildDeckModel, buildLowerTierDeckModel } from './deckModel';
import { actualPostWidthFt } from './visualStructure';
import { deckFrontExitZ, planRenaissanceDownspout, type DownspoutLayout, type RoutePoint } from './renaissanceDownspoutRouting';
const EPS=1e-7,ft=(n:number)=>n/12;
const n=(v:unknown,d:number,min:number,max:number)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
const str=(v:unknown)=>String(v??'').trim();
const boxBounds=(p:WoodSolid)=>({lo:[0,1,2].map(i=>Math.min(...p.vertices.map(v=>v[i]))) as WoodPoint,hi:[0,1,2].map(i=>Math.max(...p.vertices.map(v=>v[i]))) as WoodPoint});
const plus=(a:WoodPoint,b:WoodPoint):WoodPoint=>a.map((x,i)=>x+b[i]) as WoodPoint;
const times=(a:WoodPoint,t:number):WoodPoint=>a.map(x=>x*t) as WoodPoint;
const cross=(a:WoodPoint,b:WoodPoint):WoodPoint=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:WoodPoint)=>times(a,1/Math.hypot(...a));
export function readWoodDrainage(v:WoodValues){const selected=String(v.woodGutterDownspouts??'none');return {outlets:['left','right','both','center','center-and-left','center-and-right'].includes(selected)?selected:'none',gradeInPerFt:n(v.woodGutterGrade,0,0,.25),insetIn:n(v.woodOutletInsetIn,6,2,24),pipeDiameterIn:n(v.woodDownspoutDiameterIn,3,2,5),pipeWallIn:n(v.woodDownspoutWallIn,.025,.018,.08),dischargeY:n(v.woodDischargeY,v.woodBase==='deck'?0:n(v.woodBaseY,0,-30,30),-30,30),extensionFt:n(v.woodDischargeRunFt,0,0,12),elbowRadiusIn:n(v.woodDownspoutElbowRadiusIn,4,2,12),pipeSku:str(v.woodDownspoutSku),outletSku:str(v.woodGutterOutletSku),elbowSku:str(v.woodDownspoutElbowSku),hangerSku:str(v.woodGutterHangerSku),hangerSpacingIn:n(v.woodGutterHangerSpacingIn,0,0,48),hangerScrewSku:str(v.woodGutterHangerScrewSku),hangerScrews:Math.floor(n(v.woodGutterHangerScrews,0,0,8)),strapSku:str(v.woodDownspoutStrapSku),strapSpacingIn:n(v.woodDownspoutStrapSpacingIn,0,0,96),strapScrewSku:str(v.woodDownspoutStrapScrewSku),strapScrews:Math.floor(n(v.woodDownspoutStrapScrews,0,0,8))};}
export function readWoodBracing(v:WoodValues){return {enabled:v.woodKneeBraces===true||v.woodKneeBraces==='true',runIn:n(v.woodBraceRunIn,24,12,60),riseIn:n(v.woodBraceRiseIn,24,12,60),faceIn:n(v.woodBraceFaceIn,3.5,1.5,7.5),depthIn:n(v.woodBraceDepthIn,3,1.5,7.5),sku:str(v.woodBraceConnectorSku),fastener:str(v.woodBraceFastenerSku),fastenersEach:Math.floor(n(v.woodBraceFasteners,0,0,40))};}
function prism(a:WoodPoint[],b:WoodPoint[]){const k=a.length;return {vertices:[...a,...b],faces:[Array.from({length:k},(_,i)=>k-1-i),Array.from({length:k},(_,i)=>k+i),...a.map((_,i)=>[i,(i+1)%k,(i+1)%k+k,i+k])]};}
/** Optional, dimensioned knee-brace proposal along the actual beam axis.
 * No structural capacity or fastening pattern is inferred. */
export function planWoodBraces(v:WoodValues,c:WoodRoofPlan['config'],frame:WoodSolid[],contacts:WoodContact[]){
 const q=readWoodBracing(v),parts:WoodSolid[]=[],materials:MaterialItem[]=[],issues:string[]=[],notes:string[]=[];
 if(!q.enabled)return {parts,materials,issues,notes};
 if(c.enclosure!=='none'){issues.push('Knee-brace proposal intersects enclosure head clearance; choose an integrated backing/brace detail. Braces not inserted into window or door openings.');return {parts,materials,issues,notes};}
 const along=c.shape==='gable'?2:0,trans=along===0?2:0,point=(a:number,y:number,b:number):WoodPoint=>along===0?[a,y,b]:[b,y,a],byId=new Map(frame.map(p=>[p.id,p]));
 for(const contact of contacts.filter(p=>p.kind==='beam-post')){const post=byId.get(contact.partIds[0]),beams=contact.partIds.slice(1).map(id=>byId.get(id)).filter((p):p is WoodSolid=>!!p);if(!post||!beams.length)continue;
  const pb=boxBounds(post),bs=beams.map(boxBounds),y=contact.at[1],t=contact.at[trans],width=ft(q.depthIn),face=ft(q.faceIn),rise=ft(q.riseIn),run=ft(q.runIn),lo=Math.min(...bs.map(b=>b.lo[trans])),hi=Math.max(...bs.map(b=>b.hi[trans]));
  if(t-width/2<lo-EPS||t+width/2>hi+EPS||rise+face>y-pb.lo[1]-EPS){issues.push(`${contact.id}: proposed brace section does not fit the actual post/beam bearing width or height.`);continue;}
  for(const sign of [-1,1]){const origin=sign<0?pb.lo[along]:pb.hi[along],end=origin+sign*run;const beamLo=Math.min(...bs.map(b=>b.lo[along])),beamHi=Math.max(...bs.map(b=>b.hi[along]));if(end<beamLo-EPS||end>beamHi+EPS)continue;
   const conflicts=frame.filter(p=>p.kind==='post'&&p.id!==post.id).map(boxBounds).some(b=>b.lo[trans]<t+width/2-EPS&&b.hi[trans]>t-width/2+EPS&&Math.min(end,origin)<b.hi[along]-EPS&&Math.max(end,origin)>b.lo[along]+EPS);if(conflicts){issues.push(`${contact.id}: proposed brace collides with another post.`);continue;}
   // Exact vertical-face and horizontal-seat cuts at both ends of a strip.
   const hyp=Math.hypot(run,rise),offset=face/2*hyp,dy=offset/run,dx=offset/rise;
   if(dy>=rise||dx>=run){issues.push(`${contact.id}: brace section is too large for selected rise/run.`);continue;}
   const poly:[[number,number],[number,number],[number,number],[number,number]]=[[origin,y-rise-dy],[origin,y-rise+dy],[end-sign*dx,y],[end+sign*dx,y]];
   if(parts.some(other=>{const b=boxBounds(other),a0=Math.min(...poly.map(p=>p[0])),a1=Math.max(...poly.map(p=>p[0]));return b.lo[trans]<t+width/2-EPS&&b.hi[trans]>t-width/2+EPS&&b.lo[along]<a1-EPS&&b.hi[along]>a0+EPS;})){issues.push(`${contact.id}: opposing brace ends overlap; reduce brace run or revise layout.`);continue;}
   if(poly.some(([a])=>a<beamLo-EPS||a>beamHi+EPS)){issues.push(`${contact.id}: full brace end cut extends beyond beam.`);continue;}
   const proj=poly.map(([a,h])=>(sign*a*run+h*rise)/hyp),id=`WB-${String(parts.length+1).padStart(3,'0')}`;
   parts.push({id,kind:'brace',description:`Knee brace ${contact.id} ${sign<0?'negative':'positive'} beam direction`,...prism(poly.map(([a,h])=>point(a,h,t-width/2)),poly.map(([a,h])=>point(a,h,t+width/2))),lengthFt:Math.max(...proj)-Math.min(...proj),section:`${q.faceIn} x ${q.depthIn} in actual`,color:'#ad8a60'});
  }
 }
 for(const p of parts)materials.push({name:p.description,category:'Wood roof / brace cuts',quantity:1,unit:'pieces',stockRecommendation:`${p.section}; ${(p.lengthFt*12).toFixed(3)} in longest modeled cut`,notes:p.id+'; candidate end cuts and joinery.'});
 if(parts.length&&q.sku&&q.fastener&&q.fastenersEach){materials.push({name:q.sku,category:'Wood roof / candidate brace connections',quantity:2*parts.length,unit:'ea',stockRecommendation:'One selected connector per modeled brace end',notes:'Verify selected connector and member fit.'},{name:q.fastener,category:'Wood roof / candidate brace fasteners',quantity:2*parts.length*q.fastenersEach,unit:'ea',stockRecommendation:`${q.fastenersEach} each end`,notes:'Selected schedule, not connector capacity.'});}
 if(parts.length)issues.push('Knee brace geometry and selected connector quantities are proposed. Confirm axial/lateral load path, actual end connection and wood grade.');
 return {parts,materials,issues,notes};
}
type PipeRing={center:WoodPoint;direction:WoodPoint};
function rectangularTube(rings:PipeRing[],r:number,wall:number,transverse?:WoodPoint){
 // Rectangular outer and inner rings preserve the lumen in 3D and CAD.
 const count=4,vertices:WoodPoint[]=[],faces:number[][]=[];
 const d0=rings[0].direction,last=rings[rings.length-1].direction;
 const plane=Math.hypot(...cross(d0,last))>EPS?norm(cross(d0,last)):[1,0,0] as WoodPoint;
 const axis=transverse??(Math.abs(plane.reduce((s,x,i)=>s+x*d0[i],0))>.99?[0,0,1] as WoodPoint:plane);
 for(const {center,direction} of rings){
  const across=cross(direction,axis);
  const w=norm(Math.hypot(...across)>EPS?across:cross(direction,[0,1,0])),u=cross(w,direction);
  for(const inset of [0,wall])for(const [x,y] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
   vertices.push(plus(center,plus(times(u,x*(r*2/3-inset)),times(w,y*(r-inset)))));
  }
 }
 const stride=2*count;for(let j=0;j<rings.length-1;j++)for(let i=0;i<count;i++){const k=(i+1)%count,a=j*stride,b=(j+1)*stride;faces.push([a+i,a+k,b+k,b+i],[a+count+i,b+count+i,b+count+k,a+count+k]);}
 for(let i=0;i<count;i++){const k=(i+1)%count,end=(rings.length-1)*stride;faces.push([i,count+i,count+k,k],[end+i,end+k,end+count+k,end+count+i]);}return {vertices,faces};
}
const subtract=(a:WoodPoint,b:WoodPoint)=>plus(a,times(b,-1));
function deckDrainageSections(layout:DownspoutLayout,toWorld:(p:RoutePoint)=>WoodPoint) {
 const points=layout.points.map(toWorld),sections:{rings:PipeRing[];lengthFt:number;elbow?:'A'|'B'}[]=[];
 const incoming=points.slice(1).map((p,i)=>subtract(p,points[i]));
 const lengths=incoming.map(d=>Math.hypot(...d));
 const units=incoming.map((d,i)=>lengths[i]>EPS?times(d,1/lengths[i]):[0,-1,0] as WoodPoint);
 const bends=new Map(layout.elbows.flatMap(elbow=>{
  const i=elbow.atIndex,a=units[i-1],b=units[i];
  if(!a||!b||a.reduce((dot,x,j)=>dot+x*b[j],0)>.995)return [];
  const trim=Math.min(.36,lengths[i-1]*.42,lengths[i]*.42);
  return trim>.012?[[i,{trim,type:elbow.type}] as const]:[];
 }));
 for(let i=0;i<units.length;i++){
  const u=units[i],from=plus(points[i],times(u,bends.get(i)?.trim??0)),end=bends.get(i+1);
  const to=plus(points[i+1],times(u,-(end?.trim??0))),lengthFt=Math.hypot(...subtract(to,from));
  if(lengthFt>EPS)sections.push({rings:[{center:from,direction:u},{center:to,direction:u}],lengthFt});
  if(!end)continue;
  const tip=points[i+1],v=units[i+1],join=plus(tip,times(v,end.trim));
  const rings=Array.from({length:9},(_,k)=>{
   const t=k/8,s=1-t;
   return {center:plus(plus(times(to,s*s),times(tip,2*s*t)),times(join,t*t)),direction:norm(plus(times(u,s),times(v,t)))};
  });
  sections.push({rings,lengthFt:rings.slice(1).reduce((sum,ring,j)=>sum+Math.hypot(...subtract(ring.center,rings[j].center)),0),elbow:end.type});
 }
 return sections;
}
export function planWoodDrainage(v:WoodValues,c:WoodRoofPlan['config'],gutters:WoodSolid[],frame:WoodSolid[]){const q=readWoodDrainage(v),parts:WoodSolid[]=[],materials:MaterialItem[]=[],issues:string[]=[],notes:string[]=[],routes:{id:string;gutterId:string;outlet:WoodPoint;discharge:WoodPoint;verticalFt:number;extensionFt:number;elbowCount:number;upperOffsetFt:number;supportPostId:string}[]=[];
 if(!c.gutter||!gutters.length)return {parts,materials,issues,notes,routes};
 const along=c.shape==='gable'?2:0,across=along===0?2:0,center=(c.shape==='gable'?c.x+c.width/2:c.z+c.depth/2),r=ft(q.pipeDiameterIn)/2,wall=ft(q.pipeWallIn),br=ft(q.elbowRadiusIn);
 const section=`${+(q.pipeDiameterIn*2/3).toFixed(2)} x ${q.pipeDiameterIn} in rectangular`;
 const add=(kind:string,description:string,rings:PipeRing[],lengthFt:number,color:string,transverse?:WoodPoint)=>{const id=`WD-${String(parts.length+1).padStart(3,'0')}`;parts.push({id,kind:'downspout',description,...rectangularTube(rings,r,wall,transverse),lengthFt,section:`${section} / ${kind}`,color});return id;};
 const mat=(name:string,qty:number,unit:string,detail:string)=>{if(qty>EPS)materials.push({name,category:'Wood roof / drainage schedule',quantity:qty,unit,stockRecommendation:detail,notes:'Measured or selected candidate schedule; verify outlet fit, rainfall, substrate, hanger and discharge.'});};
 const spec=(name:string,product:string)=>product?name+' — '+product:name;
 const deck=c.base==='deck'?(v.woodDeckTier==='lower'?buildLowerTierDeckModel(v):buildDeckModel(v)):null;
 const strapMaterials=(id:string,count:number)=>{
  mat(spec('Downspout straps',q.strapSku),count,'ea',id+' / strap locations on supported runs');
  if(q.strapScrews)mat(spec('Downspout strap screws',q.strapScrewSku),count*q.strapScrews,'ea',q.strapScrews+' each strap');
 };
 for(const g of gutters){const b=boxBounds(g),L=b.hi[along]-b.lo[along],setout=g.gutterSetout;
  if(setout?.startFt===0){
   if(q.hangerSpacingIn>=4){const count=Math.ceil(setout.lengthFt/ft(q.hangerSpacingIn))+1;
    mat(spec('Gutter hangers',q.hangerSku),count,'ea',setout.eave+'; maximum '+q.hangerSpacingIn+' in spacing, including both ends');
    if(q.hangerScrews)mat(spec('Gutter hanger screws',q.hangerScrewSku),count*q.hangerScrews,'ea',q.hangerScrews+' per hanger');
    else issues.push('Set screws per hanger under Finishes & drainage for the selected hanger and fascia.');
   }else issues.push('Set gutter hanger spacing under Finishes & drainage using the selected hanger schedule.');
  }
  if(setout?.outletFt===undefined)continue;
  // Each gutter half has its own low end. Use modeled ring vertices rather
  // than nominal roof height, so pitch and gutter section remain coordinated.
  const rings=g.vertices.length/2;const first=g.vertices.slice(0,rings),last=g.vertices.slice(rings);const lowRing=(pts:WoodPoint[])=>Math.min(...pts.map(p=>p[1]));
  const left=first[0][along]<=last[0][along]?first:last,right=left===first?last:first;
  const kStyle=g.description.startsWith('K-style'),flatBottom=kStyle?woodKStyleProfile(n(v.woodGutterDiaIn,6,4,8),n(v.woodGutterThicknessIn,.032,.02,.05)).bottomWidthFt:b.hi[across]-b.lo[across];
  const position=setout.outletFt;
  {if(2*r>flatBottom+EPS){issues.push(`${g.id}: selected downspout depth exceeds gutter width at the outlet seat.`);continue;}const absolute=setout.startFt+position;if(position<0||position>L||absolute<r*2/3||setout.lengthFt-absolute<r*2/3){issues.push(`${g.id}: outlet clearance does not fit gutter length and downspout size.`);continue;}
   const f=position/L,outlet:[number,number,number]=[0,0,0];outlet[along]=b.lo[along]+L*f;outlet[across]=kStyle?((b.lo[across]+b.hi[across])/2<center?b.hi[across]-flatBottom/2:b.lo[across]+flatBottom/2):(b.lo[across]+b.hi[across])/2;outlet[1]=lowRing(left)+(lowRing(right)-lowRing(left))*f;
   const outward:WoodPoint=across===0?[outlet[0]<center?-1:1,0,0]:[0,0,outlet[2]<center?-1:1],down:WoodPoint=[0,-1,0],bend=q.extensionFt>EPS;
   if(bend&&br<=r+EPS){issues.push(`${g.id}: selected elbow radius must exceed pipe radius.`);continue;}
   // Route to an actual eave post, not an unsupported vertical leader at
   // the overhang. The high offset is below the receiving beam; the lower
   // leader is tangent to the outside wrapped post face plus a small gap.
   const candidates=frame.filter(p=>p.kind==='post').map(p=>({...boxBounds(p),id:p.id})).filter(p=>outward[across]>0?p.hi[across]>center:p.lo[across]<center).sort((a,b)=>Math.hypot((a.lo[along]+a.hi[along])/2-outlet[along],(a.lo[across]+a.hi[across])/2-outlet[across])-Math.hypot((b.lo[along]+b.hi[along])/2-outlet[along],(b.lo[across]+b.hi[across])/2-outlet[across]));
   const post=candidates[0];if(!post){issues.push(`${g.id}: no eave post for supported leader; route not modeled.`);continue;}
   const wrap=c.postWrap==='none'?0:ft(c.postWrap==='coil'?Math.min(n(v.woodWrapThicknessIn,.75,.018,1.5),.032):n(v.woodWrapThicknessIn,.75,.018,1.5));
   if(c.base==='deck'){
    const sign=outward[across],inPlane=(x:number,z:number):[number,number]=>along===0?[x,sign*z]:[z,sign*x];
    const postCenter:WoodPoint=times(plus(post.lo,post.hi),.5);
    const localPost=inPlane(postCenter[0],postCenter[2]),localOutlet=inPlane(outlet[0],outlet[2]);
    const edge=deck&&deckFrontExitZ(deck.points.map(p=>inPlane(p.x,p.y)),localPost);
    if(!deck||edge===null||q.dischargeY>c.baseY){issues.push(`${g.id}: locate a measured exterior deck edge and grade before routing the leader.`);continue;}
    const deckOutside=edge+deck.fasciaThicknessFt;
    const skirt=v.skirtingEnabled===true||v.skirtingEnabled==='true';
    const toWorld=([x,y,z]:RoutePoint):WoodPoint=>along===0?[x,y,sign*z]:[sign*z,y,x];
    const blocked=deck.stairPlacements.some(stair=>{
     if(!stair.start||!stair.end)return false;
     const a=inPlane(stair.start.x,stair.start.y),b=inPlane(stair.end.x,stair.end.y);
     if(localPost[0]<Math.min(a[0],b[0])-r||localPost[0]>Math.max(a[0],b[0])+r||Math.abs(a[0]-b[0])<EPS)return false;
     const z=a[1]+(b[1]-a[1])*(localPost[0]-a[0])/(b[0]-a[0]);
     return Math.abs(z-edge)<.25;
    });
    if(blocked){issues.push(`${g.id}: the selected exterior route overlaps a stair opening. Move the outlet to a clear supporting post.`);continue;}
    const layout=planRenaissanceDownspout({
     outlet:[localOutlet[0],outlet[1],localOutlet[1]],coverPosts:[localPost],
     deckPosts:deck.postLocations.map(p=>inPlane(p.x,p.y)),coverPostWidthFt:post.hi[across]-post.lo[across]+2*wrap,
     deckPostWidthFt:actualPostWidthFt(deck.postSize),deckHeightFt:c.baseY,groundFt:q.dischargeY,deckOutsideZFt:deckOutside,
     deckRimDepthFt:Math.max(deck.fasciaFaceFt,Number(deck.joistSize.slice(2))/12),
     ...(skirt?{skirtingFaceZFt:deckOutside+.125}:{}),pipeDepthFt:2*r,extensionFt:q.extensionFt,
     outletDropFt:Math.max(.18,4*r),
    });
    if(!layout){issues.push(`${g.id}: no supported route from the cover post past the deck fascia to grade. Review the outlet and nearby deck post or skirting.`);continue;}
    const pieces=deckDrainageSections(layout,toWorld),straight=pieces.filter(p=>!p.elbow),vertical=straight.filter(p=>Math.abs(p.rings[0].direction[1])>.999);
    const transverse:WoodPoint=along===0?[1,0,0]:[0,0,1],id=`WDR-${routes.length+1}`;
    for(const piece of pieces)add(piece.elbow?piece.elbow+' elbow':'straight',piece.elbow?'Downspout '+piece.elbow+' elbow':'Downspout straight cut',piece.rings,piece.lengthFt,g.color,transverse);
    const verticalFt=vertical.reduce((sum,p)=>sum+p.lengthFt,0),straightLength=straight.reduce((sum,p)=>sum+p.lengthFt,0);
    const upperOffsetFt=straight[1]?.lengthFt??0,elbowCount=pieces.length-straight.length;
    routes.push({id,gutterId:g.id,outlet,discharge:toWorld(layout.points[layout.points.length-1]),verticalFt,extensionFt:q.extensionFt,elbowCount,upperOffsetFt,supportPostId:post.id});
    mat(spec('Gutter outlet for '+section+' downspout',q.outletSku),1,'ea',id);
    mat(spec(section+' downspout measured straight cuts',q.pipeSku),straightLength,'lin ft',id+' / net straight length; socket overlap separate');
    for(const type of ['A','B'])mat(spec(section+' downspout '+type+' elbow',q.elbowSku),pieces.filter(p=>p.elbow===type).length,'ea',id+' / route fittings');
    const maxSpacing=ft(q.strapSpacingIn),strapPoints:WoodPoint[]=[];
    for(const strap of layout.straps){
     const point=toWorld(strap.at);
     const segment=vertical.find(p=>{
      const [a,b]=p.rings.map(ring=>ring.center);
      return Math.hypot(a[0]-point[0],a[2]-point[2])<EPS&&point[1]>=b[1]-EPS&&point[1]<=a[1]+EPS;
     });
     const positions=segment&&maxSpacing>=.5?[...Array(Math.ceil(segment.lengthFt/maxSpacing)+1).keys()].map(i=>{
      const a=segment.rings[0].center,step=Math.ceil(segment.lengthFt/maxSpacing);
      const endClearance=Math.min(.07,segment.lengthFt/4);
      return [point[0],a[1]-endClearance-(segment.lengthFt-2*endClearance)*i/step,point[2]] as WoodPoint;
     }):[point];
     for(const p of positions)if(!strapPoints.some(q=>Math.hypot(...subtract(p,q))<EPS))strapPoints.push(p);
    }
    for(const [i,p] of strapPoints.entries()){
     const toShape=(width:number,y:number,depth:number)=>plus(p,plus(times(transverse,width),plus([0,y,0],times(outward,depth))));
     const inner=r*2/3,outer=inner+.025,back=-r-.025,front=r+.025;
     const band=[[-outer,back],[-inner,back],[-inner,r],[inner,r],[inner,back],[outer,back],[outer,front],[-outer,front]];
     parts.push({id:id+'-STRAP-'+(i+1),kind:'downspout-strap',description:'Post-mounted downspout strap',
      ...prism(band.map(([x,z])=>toShape(x,-.025,z)),band.map(([x,z])=>toShape(x,.025,z))),
      lengthFt:.05,section,color:g.color});
    }
    strapMaterials(id,strapPoints.length);
    continue;
   }
   const target:WoodPoint=[...outlet];target[along]=(post.lo[along]+post.hi[along])/2;target[across]=(outward[across]>0?post.hi[across]:post.lo[across])+outward[across]*(wrap+r+.125/12);
   const offset:WoodPoint=[target[0]-outlet[0],0,target[2]-outlet[2]],d=Math.hypot(...offset),direction=d>EPS?norm(offset):outward;
   if(d<2*br+1e-6||br<=r+EPS){issues.push(`${g.id}: selected upper offset elbows do not fit the actual gutter-to-post distance; select a suitable radius/route.`);continue;}
   if(c.base!=='ground'&&q.dischargeY<c.baseY-EPS){issues.push(`${g.id}: discharge below the deck/slab needs an explicitly reviewed penetration or outside routing; no unsupported leader generated.`);continue;}
   const topY=Math.min(outlet[1]-2*r,post.hi[1]-r-br),upperStart:WoodPoint=[outlet[0],topY,outlet[2]],verticalStart:WoodPoint=[target[0],topY-2*br,target[2]],verticalEnd:WoodPoint=[target[0],q.dischargeY+(bend?br:0),target[2]],len=verticalStart[1]-verticalEnd[1];
   if(len<=2*r||outlet[1]-topY<=EPS){issues.push(`${g.id}: inadequate height for supported offset and discharge.`);continue;}
   const topStraight=outlet[1]-topY,horizontal=d-2*br;
   // Conservative obstruction check of the offset envelope. Avoid crossing
   // another column or the occupied selected post. Exact socket/strap fit
   // and product-specific outlet openings remain reviewable schedule items.
   const hits=frame.filter(p=>p.kind==='post'&&p.id!==post.id).map(boxBounds).some(b=>b.lo[1]<topY+EPS&&b.hi[1]>topY-2*br-EPS&&[0,2].every(i=>b.lo[i]<Math.max(outlet[i],target[i])+r&&b.hi[i]>Math.min(outlet[i],target[i])-r));if(hits){issues.push(`${g.id}: upper offset intersects another support; revise route.`);continue;}
   add('upper vertical','Downspout outlet vertical cut',[{center:outlet,direction:down},{center:upperStart,direction:down}],topStraight,g.color);
   const arc=(start:WoodPoint,a:WoodPoint,b:WoodPoint)=>Array.from({length:13},(_,i)=>{const t=i*Math.PI/24;return {center:plus(start,plus(times(a,br*Math.sin(t)),times(b,br*(1-Math.cos(t))))),direction:plus(times(a,Math.cos(t)),times(b,Math.sin(t)))}});
   const upperArc=arc(upperStart,down,direction),h0=upperArc[upperArc.length-1].center,h1=plus(h0,times(direction,horizontal)),lowerArc=arc(h1,direction,down);
   add('upper 90 degree radius elbow','Downspout upper offset elbow',upperArc,Math.PI*br/2,g.color);add('offset straight','Downspout offset cut',[{center:h0,direction},{center:h1,direction}],horizontal,g.color);add('lower 90 degree radius elbow','Downspout lower offset elbow',lowerArc,Math.PI*br/2,g.color);
   add('vertical','Downspout post-supported vertical cut',[{center:verticalStart,direction:down},{center:verticalEnd,direction:down}],len,g.color);
   let discharge=verticalEnd;
   if(bend){const bendRings=Array.from({length:13},(_,i)=>{const a=i*Math.PI/24;return {center:plus(verticalEnd,plus(times(down,br*Math.sin(a)),times(outward,br*(1-Math.cos(a))))),direction:plus(times(down,Math.cos(a)),times(outward,Math.sin(a)))}});add('90 degree radius elbow','Downspout discharge elbow',bendRings,Math.PI*br/2,g.color);const start=bendRings[bendRings.length-1].center;discharge=plus(start,times(outward,q.extensionFt));add('extension','Downspout discharge extension',[{center:start,direction:outward},{center:discharge,direction:outward}],q.extensionFt,g.color);}
   const id=`WDR-${routes.length+1}`;routes.push({id,gutterId:g.id,outlet,discharge,verticalFt:len+topStraight,extensionFt:q.extensionFt,elbowCount:bend?3:2,upperOffsetFt:horizontal,supportPostId:post.id});mat(spec('Gutter outlet for '+section+' downspout',q.outletSku),1,'ea',id);mat(spec(section+' downspout measured straight cuts',q.pipeSku),len+topStraight+horizontal+q.extensionFt,'lin ft',`${id}; net straight length (socket overlap separate)`);mat(spec(section+' downspout 90 degree elbow',q.elbowSku),bend?3:2,'ea',`${q.elbowRadiusIn} in centerline radius`);
   if(q.strapSpacingIn>=6)strapMaterials(id,Math.ceil(len/ft(q.strapSpacingIn))+1);
  }
 }
 if(routes.length&&q.strapSpacingIn<6)issues.push('Set downspout strap spacing under Finishes & drainage for the selected strap.');
 if(routes.length&&q.strapSpacingIn>=6&&!q.strapScrews)issues.push('Set screws per strap under Finishes & drainage for the post mounting surface.');
 if(q.outlets!=='none'){if(q.gradeInPerFt<=0)issues.push('Gutter grade is zero. Specify intended slope and confirm discharge.');issues.push('Downspout setout follows measured gutter outlets, upper offsets and actual exterior post faces. Confirm outlet hole/fit, actual fitting sockets, strap fit, hydraulic capacity and discharge clearance; net cuts are not stock lengths.');}
 return {parts,materials,issues,notes,routes};}
