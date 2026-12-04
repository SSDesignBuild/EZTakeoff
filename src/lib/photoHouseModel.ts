import type { DeckModel } from './deckModel';
import {HOUSE_SIDINGS,type HouseSiding} from './houseContext';
import { isExcludedPhotoPoint, photoHomography, validatePhotoExclusions, validatePhotoQuad, type PhotoExclusion, type PhotoPoint } from './housePhotoFacade';
import { proposeVisibleFacade, suggestFacadeCorners, type PhotoPixels } from './housePhotoSuggestions';

type Box={left:number;right:number;top:number;bottom:number};
export type SidePhoto={end:'left'|'right';farEave:PhotoPoint;farBase:PhotoPoint};
export type PhotoHouse={
 version:1; photoDigest?:string; edge:number; quad:PhotoPoint[]; width:number; height:number; depth:number;
 peak:number; rise:number; roof:'gable-end'|'ridge-parallel'|'hip'|'flat'; siding:string;
 sidingStyle?:HouseSiding; roofColor?:string; roofMaterial?:'shingle'|'metal'; stonePlinthFt?:number; entrySteps?:number; exclusions:PhotoExclusion[];
 /** Existing objects that remain in front of the new design in the source camera. */
 foregroundObjects?:PhotoExclusion[];
 trimColor?:string; eaveOverhangFt?:number; gutters?:boolean; downspouts?:number[];
 sections:{end:number;keep:boolean;depthFt?:number;frontOffsetFt?:number}[]; openings:{kind:'door'|'window';box:Box;keep:boolean}[];
 sidePhoto?:SidePhoto; scaleSource?:import('./housePhotoScale').PhotoScaleSource; attachmentStation?:number; photoAspect?:number;
};
export function sidePhotoQuad(front:PhotoPoint[],side:SidePhoto){
 if(side?.end!=='left'&&side?.end!=='right')throw Error('Choose the left or right end of the outlined wall.');
 const corners=side.end==='left'?[side.farEave,front[0],front[3],side.farBase]:[front[1],side.farEave,side.farBase,front[2]];
 const quad=validatePhotoQuad(corners);
 photoHomography(quad);
 return quad;
}
export function setMeasuredSide(h:PhotoHouse,side:SidePhoto,depthFt:number):PhotoHouse{
 sidePhotoQuad(h.quad,side);
 if(!between(depthFt,1,160))throw Error('Enter a measured side length from 1 to 160 feet.');
 const index=side.end==='left'?0:h.sections.length-1;
 if(!h.sections[index].keep)throw Error('Keep the adjoining wall section before tracing this side.');
 if(h.sections.length===1)return {...h,depth:depthFt,sidePhoto:side,sections:[{end:1,keep:true}]};
 return {...h,sidePhoto:side,sections:h.sections.map((section,i)=>i===index?{...section,depthFt}:section)};
}
export function visibleSide(h:PhotoHouse){
 if(!h.sidePhoto)return null;
 const section=h.sections[h.sidePhoto.end==='left'?0:h.sections.length-1];
 if(!section.keep)return null;
 return {end:h.sidePhoto.end,depth:section.depthFt??h.depth,quad:sidePhotoQuad(h.quad,h.sidePhoto)};
}
const between=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const rounded=(n:number)=>Math.round(n*10)/10;
export function readPhotoHouse(raw:unknown):PhotoHouse|null{
 try{
  const h=typeof raw==='string'?JSON.parse(raw):raw;
  if(h?.version!==1||!Number.isInteger(h.edge)||h.edge<0||!between(h.width,3,250)||!between(h.height,3,60)||!between(h.depth,1,160)||!between(h.peak,.02,.98)||!between(h.rise,0,40)||!/^#[0-9a-f]{6}$/i.test(h.siding))return null;
  if(!Array.isArray(h.sections)||!h.sections.length||h.sections.length>16||h.sections.at(-1)?.end!==1)return null;
  let prev=0;
  for(const s of h.sections){if(typeof s?.keep!=='boolean'||!between(s.end,prev+.01999,1)||(s.depthFt!==undefined&&!between(s.depthFt,1,160))||(s.frontOffsetFt!==undefined&&!between(s.frontOffsetFt,0,40)))return null;prev=s.end;}
  if(!Array.isArray(h.openings)||h.openings.length>12||!h.openings.every((o:PhotoHouse['openings'][number])=>o&&['door','window'].includes(o.kind)&&typeof o.keep==='boolean'&&o.box&&between(o.box.left,0,1)&&between(o.box.right,o.box.left+.001,1)&&between(o.box.top,0,1)&&between(o.box.bottom,o.box.top+.001,1)))return null;
  if(!['gable-end','ridge-parallel','hip','flat'].includes(h.roof))return null;
  if(h.sidingStyle!==undefined&&!HOUSE_SIDINGS.includes(h.sidingStyle))return null;
  if(h.roofColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(h.roofColor))return null;
  if(h.trimColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(h.trimColor))return null;
  if(h.roofMaterial!==undefined&&!['shingle','metal'].includes(h.roofMaterial))return null;
  if(h.eaveOverhangFt!==undefined&&!between(h.eaveOverhangFt,0,4))return null;
  if(h.gutters!==undefined&&typeof h.gutters!=='boolean')return null;
  if(h.downspouts!==undefined&&(!Array.isArray(h.downspouts)||h.downspouts.length>12||!h.downspouts.every((v:unknown)=>between(v,0,1))))return null;
  if(h.stonePlinthFt!==undefined&&!between(h.stonePlinthFt,0,4))return null;
  if(h.entrySteps!==undefined&&(!Number.isInteger(h.entrySteps)||h.entrySteps<0||h.entrySteps>6))return null;
  if(h.photoDigest!==undefined&&!/^[a-f0-9]{64}$/.test(h.photoDigest))return null;
  if(h.photoAspect!==undefined&&!between(h.photoAspect,.02,50))return null;
  if(h.attachmentStation!==undefined&&!between(h.attachmentStation,0,1))return null;
  if(h.scaleSource!==undefined&&!['brick','door','windows','drawing','assumed','entered'].includes(h.scaleSource))return null;
  const exclusions=validatePhotoExclusions(h.exclusions);
  if(exclusions.length>12)return null;
  const foregroundObjects=validatePhotoExclusions(h.foregroundObjects);
  if(foregroundObjects.length>12||foregroundObjects.some(e=>e.kind==='Protected area'))return null;
  const quad=validatePhotoQuad(h.quad);
  if(h.sidePhoto!==undefined){
   const side=sidePhotoQuad(quad,h.sidePhoto),left=h.sidePhoto.end==='left';
   return {...h,quad,exclusions,...(h.foregroundObjects===undefined?{}:{foregroundObjects}),sidePhoto:{end:h.sidePhoto.end,farEave:side[left?0:1],farBase:side[left?3:2]}};
  }
  return {...h,quad,exclusions,...(h.foregroundObjects===undefined?{}:{foregroundObjects})};
 }catch{return null;}
}

// Find a pair of continuous sloping roof edges above the eave. Weak or
// one-sided evidence leaves the roof flat pending a rep's correction.
function findGable(p:PhotoPixels,q:PhotoPoint[],widthFt:number){
 const left=q[0].x*(p.width-1),right=q[1].x*(p.width-1),span=right-left;
 const yLeft=q[0].y*(p.height-1),yRight=q[1].y*(p.height-1);
 let best=22,peak=.5,rise=0;
 const color=(x:number,y:number,c:number)=>p.data[(Math.max(0,Math.min(p.height-1,Math.round(y)))*p.width+Math.max(0,Math.min(p.width-1,Math.round(x))))*4+c];
 for(let at=.18;at<=.83;at+=.025){
  const eave=yLeft+(yRight-yLeft)*at;
  for(let dy=5;dy<Math.min(eave-1,span*.65);dy+=2){
   const apex=eave-dy;
   const score=(start:number,end:number,y1:number,y2:number)=>{
    const differences:number[]=[];
    for(let j=1;j<=24;j++){const t=j/25,x=left+(start+(end-start)*t)*span,y=y1+(y2-y1)*t;
     let d=0;for(let c=0;c<3;c++)d+=(color(x,y-2,c)+color(x,y-4,c)-color(x,y+2,c)-color(x,y+4,c))/6;
     differences.push(d);
    }
    differences.sort((a,b)=>a-b);
    const median=differences[12],hits=differences.filter(d=>d*Math.sign(median)>18).length;
    return hits>=16?median*hits/24:0;
   };
   const a=score(0,at,yLeft,apex),b=score(at,1,apex,yRight);
   const support=a*b>0?Math.min(Math.abs(a),Math.abs(b)):0;
   if(support>best){best=support;peak=at;rise=rounded(Math.min(40,dy/span*widthFt));}
  }
 }
 let parallelScore=15,parallelRise=0;
 for(let dy=Math.max(5,Math.round(span*.045));dy<Math.min(yLeft-p.height*.07,yRight-p.height*.07,span*.45);dy+=2){
  const contrasts:number[]=[];
  for(let i=0;i<35;i++){
   const u=.12+.76*i/34,x=left+u*span,y=yLeft+(yRight-yLeft)*u-dy;
   let d=0;for(let c=0;c<3;c++)d+=(color(x,y-3,c)+color(x,y-6,c)-color(x,y+3,c)-color(x,y+6,c))/6;
   contrasts.push(d);
  }
  contrasts.sort((a,b)=>a-b);const m=contrasts[17];
  const strength=Math.abs(m)*contrasts.filter(d=>d*Math.sign(m)>15).length/35;
  if(strength>parallelScore){parallelScore=strength;parallelRise=rounded(Math.min(40,dy/span*widthFt));}
 }
 if(rise>widthFt*.055&&best>parallelScore*1.05)return {peak,rise,roof:'gable-end' as const};
 return {peak:.5,rise:parallelRise,roof:parallelRise?'ridge-parallel' as const:'flat' as const};
}

// Compare a continuous roof edge against a level ridge. Trees and chimneys can
// make individual edge samples unreliable, so require a whole-roof improvement.
function roofAppearance(p:PhotoPixels,q:PhotoPoint[],profile:ReturnType<typeof findGable>,widthFt:number){
 if(profile.roof!=='ridge-parallel'||profile.rise<=0)return {roof:profile.roof,roofMaterial:'shingle' as const,roofColor:'#535657',stonePlinthFt:0};
 const span=(q[1].x-q[0].x)*p.width,dy=profile.rise/widthFt*span;
 const color=(x:number,y:number)=>{const i=(Math.max(0,Math.min(p.height-1,Math.round(y)))*p.width+
  Math.max(0,Math.min(p.width-1,Math.round(x))))*4;return [p.data[i],p.data[i+1],p.data[i+2]];};
 const average=(x:number,y:number)=>{const sum=[0,0,0];for(let dx=-4;dx<=4;dx+=2)for(let dY=-2;dY<=2;dY+=2){
  const c=color(x+dx,y+dY);for(let j=0;j<3;j++)sum[j]+=c[j];
 }return sum.map(v=>v/15);};
 const eave=(u:number)=>(q[0].y+(q[1].y-q[0].y)*u)*p.height;
 const at=(u:number)=>(q[0].x+(q[1].x-q[0].x)*u)*p.width;
 const middle=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 const tones:Array<number[]> = [];for(let u=.25;u<=.75;u+=.025)tones.push(average(at(u),eave(u)-20));
 const tone=[0,1,2].map(i=>middle(tones.map(c=>c[i])));
 const roofColor='#'+tone.map(v=>Math.max(25,Math.min(220,Math.round(v))).toString(16).padStart(2,'0')).join('');
 const luminance=(c:number[])=>.21*c[0]+.72*c[1]+.07*c[2];
 const distance=(a:number[],b:number[])=>Math.hypot(...[0,1,2].map(i=>(a[i]-b[i])*.7));
 const scoreCache=new Map<string,number>();
 const sample=(k:number,drop:number)=>{
  const u=k/40,y=Math.round(eave(u)-drop),key=k+':'+y;
  const saved=scoreCache.get(key);if(saved!==undefined)return saved;
  const above=average(at(u),y-7),below=average(at(u),y+7);
  const score=Math.max(-100,Math.min(130,luminance(above)-luminance(below)))-distance(below,tone)*.75;
  scoreCache.set(key,score);return score;
 };
 const quality=(drop:(u:number)=>number)=>{
  const scores=Array.from({length:37},(_,i)=>sample(i+2,drop((i+2)/40))).sort((a,b)=>a-b);
  return {mean:scores.reduce((sum,v)=>sum+v,0)/scores.length,median:scores[18],positive:scores.filter(v=>v>8).length};
 };
 let parallel={mean:-Infinity,median:0,positive:0},hip={mean:-Infinity,median:0,positive:0},oneEnd={mean:-Infinity,median:0,positive:0};
 if(dy>=18)for(let drop=dy*.7;drop<=dy*1.3;drop+=3){
  const level=quality(()=>drop);if(level.mean>parallel.mean)parallel=level;
  // A connected roof or trees may obscure one hip end. A coherent slope on
  // either outer quarter can still distinguish it from a level gable ridge.
  for(let cut=.18;cut<=.42;cut+=.03){
   const left=quality(u=>drop*Math.min(1,u/cut));
   const right=quality(u=>drop*Math.min(1,(1-u)/cut));
   if(left.mean>oneEnd.mean)oneEnd=left;
   if(right.mean>oneEnd.mean)oneEnd=right;
  }
  for(let left=.15;left<=.45;left+=.025)for(let right=.55;right<=.85;right+=.025){
   const fitted=quality(u=>drop*Math.min(1,u/left,(1-u)/(1-right)));
   if(fitted.mean>hip.mean)hip=fitted;
  }
 }
 // Cool dark metal with regularly spaced transverse intensity edges is a
 // high-confidence standing-seam cue; ambiguous coverings remain editable.
 const start=Math.floor(at(.2)),end=Math.ceil(at(.8)),edge:number[]=[];
 for(let x=start;x<end;x++){
  const u=(x-at(0))/span;let value=0;
  for(const fraction of [.2,.4,.6])value+=Math.abs(luminance(color(x+2,eave(u)-dy*fraction))-
   luminance(color(x-2,eave(u)-dy*fraction)))/3;
  edge.push(value);
 }
 const edgeMean=edge.reduce((a,b)=>a+b,0)/Math.max(1,edge.length),centered=edge.map(v=>v-edgeMean);
 let periodic=0;
 for(let lag=8;lag<=37;lag++){
  let cross=0,a=0,b=0;for(let i=0;i+lag<centered.length;i++){
   cross+=centered[i]*centered[i+lag];a+=centered[i]*centered[i];b+=centered[i+lag]*centered[i+lag];
  }
  if(a*b>0)periodic=Math.max(periodic,cross/Math.sqrt(a*b));
 }
 const roofMaterial=tone[0]<130&&tone[2]-tone[0]>8&&tone[2]-tone[1]>5&&
  edgeMean>6&&periodic>.16?'metal' as const:'shingle' as const;
 const roof=hip.mean>parallel.mean+3&&hip.median>10&&hip.positive>=20||
  roofMaterial==='metal'&&oneEnd.mean>parallel.mean+2&&oneEnd.median>10&&oneEnd.positive>=20?
  'hip' as const:profile.roof;
 const points=[.08,.16,.24,.32,.6,.68,.76,.84].map(u=>{
  const bottom=(q[3].y+(q[2].y-q[3].y)*u)*p.height,x=at(u);
  return {wall:average(x,bottom-p.height*.10),below:average(x,bottom+p.height*.02)};
 });
 const lightWall=middle(points.map(point=>luminance(point.wall)))>175;
 const warmStone=points.filter(({wall,below})=>luminance(below)<luminance(wall)-35&&
  below[0]-below[1]>7&&below[1]-below[2]>6).length>=5;
 return {roof,roofMaterial,roofColor,stonePlinthFt:lightWall&&warmStone?1.5:0};
}

// Seek four mutually supported edges when the wall covers only the middle of
// the frame. Compare local RGB contrast so similar-brightness siding and sky
// can still define an edge. Rank whole rectangles, not four unrelated peaks.
function visibleWall(p:PhotoPixels):PhotoPoint[]|null{
 const size=100;
 const vertical=new Float32Array(size*size),horizontal=new Float32Array(size*size);
 const rgb=(x:number,y:number)=>4*(Math.round(y*(p.height-1)/size)*p.width+Math.round(x*(p.width-1)/size));
 const difference=(a:number,b:number)=>(Math.abs(p.data[a]-p.data[b])+Math.abs(p.data[a+1]-p.data[b+1])+Math.abs(p.data[a+2]-p.data[b+2]))/3;
 const gray=new Float32Array(101*101);
 for(let y=1;y<100;y++)for(let x=1;x<100;x++){
  let sum=0;
  for(const dx of [-.30,0,.30])for(const dy of [-.30,0,.30]){
   const i=rgb(x+dx,y+dy);sum+=(p.data[i]+2*p.data[i+1]+p.data[i+2])/4;
  }
  gray[y*101+x]=sum/9;
 }
 const luma=(x:number,y:number)=>gray[Math.min(99,Math.max(1,Math.round(y)))*101+Math.round(x)];
 for(let y=1;y<99;y++)for(let x=1;x<99;x++){
  vertical[x*size+y]=Math.min(70,difference(rgb(x-1,y),rgb(x+1,y)));
  horizontal[y*size+x]=Math.min(70,difference(rgb(x,y-1),rgb(x,y+1)));
 }
 // A long eave often survives clutter at the two outside
 // wall corners. Follow its contrast to its ends before looking for the base.
 let eaveScore=0,eave:{y:number;slope:number;left:number;right:number}|null=null;
 for(let y=13;y<=64;y++)for(let slope=-.54;slope<=.541;slope+=.02){
  const contrast=(x:number)=>{const cy=y+(x-50)*slope;return luma(x,cy-1.15)-luma(x,cy+1.15);};
  const samples=Array.from({length:45},(_,i)=>contrast(28+i)).sort((a,b)=>a-b);
  const median=samples[22],direction=Math.sign(median);
  if(Math.abs(median)<20)continue;
  const hit=(x:number)=>contrast(x)*direction>Math.max(12,Math.abs(median)*.32);
  const endpoint=(step:number)=>{
   let misses=0,end=50;
   for(let x=50;x>=4&&x<=96;x+=step){if(hit(x)){end=x;misses=0;}else if(++misses>=4)break;}
   return end;
  };
  const left=endpoint(-1),right=endpoint(1);
  const score=(right-left)*Math.min(65,Math.abs(median))*samples.filter(n=>n*direction>16).length/45;
  if(right-left>35&&score>eaveScore){eaveScore=score;eave={y,slope,left,right};}
 }
 if(eave){
  const {left,right,y,slope}=eave;
  let base=0,baseSlope=0,baseScore=0;
  for(let by=y+14;by<=88;by++)for(let grade=-.40;grade<=.401;grade+=.025){
   if([left,right].some(x=>by+(x-50)*grade<y+(x-50)*slope+10))continue;
   let sum=0,coverage=0;
   for(let x=left+3;x<right-2;x++){const cy=by+(x-50)*grade;const d=Math.abs(luma(x,cy-1.3)-luma(x,cy+1.3));sum+=Math.min(65,d);if(d>15)coverage++;}
   const n=right-left-5,score=sum/n*coverage/n;
   if(score>baseScore){baseScore=score;base=by;baseSlope=grade;}
  }
  if(baseScore>12){
   const pt=(x:number,cy:number,grade:number)=>({x:x/100,y:(cy+(x-50)*grade)/100});
   const proposal=[pt(left,y,slope),pt(right,y,slope),pt(right,base,baseSlope),pt(left,base,baseSlope)];
   if(proposal.every(point=>point.y>=0&&point.y<=1))return proposal;
  }
 }
 function strongest(grid:Float32Array,posMin:number,posMax:number,start:number,end:number){
  let best=0,at=0;
  for(let pos=posMin;pos<=posMax;pos++){
   let total=0,hits=0;for(let i=start;i<=end;i++){const d=grid[pos*size+i];total+=d;if(d>19)hits++;}
   const n=end-start+1,score=total/n*(hits/n);
   if(score>best){best=score;at=pos;}
  }return {at,score:best};
 }
 let best=0,outline:PhotoPoint[]|null=null;
 for(let top=12;top<=64;top+=2)for(let bottom=Math.max(48,top+18);bottom<=96;bottom+=2){
  const left=strongest(vertical,5,42,top+2,bottom-2),right=strongest(vertical,58,94,top+2,bottom-2);
  if(left.score<12||right.score<12||right.at-left.at<30)continue;
  const t=strongest(horizontal,top,top,left.at+2,right.at-2),b=strongest(horizontal,bottom,bottom,left.at+2,right.at-2);
  if(t.score<11||b.score<8)continue;
  const score=(left.score*right.score*t.score*b.score)**.25*Math.sqrt((right.at-left.at)*(bottom-top)/10000);
  if(score>best){best=score;outline=[{x:left.at/100,y:top/100},{x:right.at/100,y:top/100},{x:right.at/100,y:bottom/100},{x:left.at/100,y:bottom/100}];}
 }
 return outline;
}

export function photoHouseFromPixels(p:PhotoPixels,edge:number,width:number,manual?:PhotoPoint[]):PhotoHouse|null{
 const detected=manual?validatePhotoQuad(manual):suggestFacadeCorners(p);
 const frame=detected&&(detected[2].y>.94||
  detected[0].x<.05&&detected[0].y<.05&&detected[2].x>.95&&detected[2].y>.95);
 const quad=manual?detected:frame||!detected?visibleWall(p):detected;
 if(!quad)return null;
 const w=Math.hypot((quad[1].x-quad[0].x)*p.width,(quad[1].y-quad[0].y)*p.height);
 const h=Math.hypot((quad[3].x-quad[0].x)*p.width,(quad[3].y-quad[0].y)*p.height);
 const height=rounded(Math.max(3,Math.min(60,width*h/w)));
 const proposal=proposeVisibleFacade(p,{edgeIndex:edge,lengthFt:width,heightFt:height,extensionStartFt:0,openings:[]},
  {version:1,edgeIndex:edge,quad,wallLengthFt:width,wallHeightFt:height});
 if(!proposal)return null;
 const profile=findGable(p,quad,width),appearance=roofAppearance(p,quad,profile,width);
 return {version:1,edge,quad,width,height,depth:12,photoAspect:p.width/p.height,...profile,...appearance,siding:proposal.sidingColor??'#d8d5cb',
  sidingStyle:'lap-fiber-cement',
  openings:proposal.openings.map(o=>({kind:o.kind,box:o.box,keep:true})),sections:[{end:1,keep:true}],exclusions:[]};
}

export function retainedSections(h:PhotoHouse){
 let start=0;
 return h.sections.flatMap(s=>{const from=start;start=s.end;return s.keep?[{from,to:s.end,...(s.depthFt!==undefined?{depthFt:s.depthFt}:{}),...(s.frontOffsetFt!==undefined?{frontOffsetFt:s.frontOffsetFt}:{})}]:[];});
}
export function frontOffsetAt(h:PhotoHouse,u:number){
 const section=retainedSections(h).find(s=>u>=s.from-1e-7&&u<=s.to+1e-7);
 return section?.frontOffsetFt??0;
}
export function roofHeight(h:PhotoHouse,u:number){
 return h.height+(['flat','hip'].includes(h.roof)?0:h.rise)*(u<=h.peak?u/h.peak:(1-u)/(1-h.peak));
}
export function splitHouseSection(h:PhotoHouse,at:number):PhotoHouse{
 const i=h.sections.findIndex(s=>s.end>at),start=i>0?h.sections[i-1].end:0;
 if(i<0||at-start<.02||h.sections[i].end-at<.02||h.sections.length>=16)throw Error('Choose a point farther from a section boundary.');
 return {...h,sections:[...h.sections.slice(0,i),{...h.sections[i],end:at},...h.sections.slice(i)]};
}
export function openingMask(h:PhotoHouse,box:Box):PhotoExclusion{
 const f=photoHomography(h.quad),outline=[f(box.left,box.top),f(box.right,box.top),f(box.right,box.bottom),f(box.left,box.bottom)];
 const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y);
 return {kind:'Other obstruction',left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys),outline};
}
export function facadeStation(h:PhotoHouse,p:PhotoPoint){
 const f=photoHomography(h.quad);let u=.5,v=.5;
 for(let i=0;i<10;i++){
  const a=f(u,v),b=f(u+.001,v),c=f(u,v+.001);
  const ux=(b.x-a.x)*1000,uy=(b.y-a.y)*1000,vx=(c.x-a.x)*1000,vy=(c.y-a.y)*1000;
  const det=ux*vy-uy*vx;if(Math.abs(det)<1e-8)break;
  const dx=p.x-a.x,dy=p.y-a.y;
  u+=(dx*vy-dy*vx)/det;v+=(ux*dy-uy*dx)/det;
 }
 if(!between(u,-.001,1.001)||!between(v,-.001,1.001))throw Error('Tap inside the outlined wall.');
 return {x:Math.max(0,Math.min(1,u)),y:Math.max(0,Math.min(1,v))};
}
export function retainedOpenings(h:PhotoHouse){
 const kept=retainedSections(h),project=photoHomography(h.quad);
 const sections:{from:number;to:number}[]=[];
 for(const s of kept){const last=sections[sections.length-1];if(last&&last.to===s.from)last.to=s.to;else sections.push({from:s.from,to:s.to});}
 return h.openings.filter(o=>{
  if(!o.keep||!sections.some(s=>o.box.left>=s.from&&o.box.right<=s.to))return false;
  const offsets=kept.filter(s=>o.box.left<s.to&&o.box.right>s.from).map(s=>s.frontOffsetFt??0);
  if(offsets.some(offset=>Math.abs(offset-offsets[0])>.001))return false;
  // An outlined object that covers the opening suppresses its separate mesh.
  const b=o.box;for(const x of [.1,.5,.9])for(const y of [.1,.5,.9])
   if(isExcludedPhotoPoint(project(b.left+(b.right-b.left)*x,b.top+(b.bottom-b.top)*y),h.exclusions))return false;
  return true;
 });
}
export function housePlacement(h:PhotoHouse,model:DeckModel){
 const edge=model.edgeSegments.find(e=>e.index===h.edge);
 if(!edge)return null;
 const dx=edge.end.x-edge.start.x,dy=edge.end.y-edge.start.y,length=Math.hypot(dx,dy);
 if(length<.01)return null;
 const winding=model.points.reduce((sum,p,i)=>{const q=model.points[(i+1)%model.points.length];return sum+p.x*q.y-q.x*p.y;},0);
 const ux=dx/length,uy=dy/length,side=winding>=0?1:-1;
 const station=(h.attachmentStation??.5)*h.width;
 const anchorDepth=frontOffsetAt(h,h.attachmentStation??.5);
 const x=(edge.start.x+edge.end.x)/2-ux*station-side*uy*anchorDepth,y=(edge.start.y+edge.end.y)/2-uy*station+side*ux*anchorDepth;
 const point=(u:number,depth:number)=>({x:x+ux*u*h.width+side*uy*depth,y:y+uy*u*h.width-side*ux*depth});
 return {x,y,angle:-Math.atan2(uy,ux),depthSign:-side,point,footprints:retainedSections(h).map(({from,to,depthFt=h.depth,frontOffsetFt=0})=>[point(from,frontOffsetFt),point(to,frontOffsetFt),point(to,frontOffsetFt+depthFt),point(from,frontOffsetFt+depthFt)])};
}
