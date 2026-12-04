import {photoHomography,type PhotoPoint} from './housePhotoFacade';
import {suggestFacadeOpenings,type PhotoPixels} from './housePhotoSuggestions';
import type {PhotoHouse} from './photoHouseModel';

export type PhotoScaleSource='brick'|'door'|'windows'|'drawing'|'assumed'|'entered';
const rounded=(n:number)=>Math.round(n*10)/10;
const median=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const span=(a:PhotoPoint,b:PhotoPoint,p:PhotoPixels)=>Math.hypot((a.x-b.x)*p.width,(a.y-b.y)*p.height);
export function facadeAspect(p:PhotoPixels,q:PhotoPoint[]){
 return (span(q[0],q[1],p)+span(q[3],q[2],p))/(span(q[0],q[3],p)+span(q[1],q[2],p));
}

// A sequence of regularly spaced horizontal lines also occurs on lap siding.
// Require vertical head joints alternating between the two halves of a brick module.
function wallRaster(p:PhotoPixels,q:PhotoPoint[],aspect:number){
 const map=photoHomography(q);
 const w=Math.max(16,Math.min(650,Math.round(span(q[0],q[1],p)))),h=Math.max(16,Math.min(440,Math.round(w/aspect)));
 const luma=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const pt=map(x/(w-1),y/(h-1)),i=4*(Math.min(p.height-1,Math.max(0,Math.round(pt.y*(p.height-1))))*p.width+Math.min(p.width-1,Math.max(0,Math.round(pt.x*(p.width-1)))));
  luma[y*w+x]=.3*p.data[i]+.59*p.data[i+1]+.11*p.data[i+2];
 }
 return {w,h,luma};
}
function modularBrickHeight({w,h,luma}:ReturnType<typeof wallRaster>,aspect:number){
 const hits:number[]=[];
 for(const left of [.02,.25,.49,.72]){
  const x0=Math.floor(left*w),x1=Math.floor(Math.min(1,left+.23)*w);
  const lines:number[]=[];
  for(let y=2;y<h-2;y++){
   let score=0;
   for(let x=x0;x<x1;x++)if(luma[y*w+x]-(luma[(y-2)*w+x]+luma[(y+2)*w+x])*.5>12)score++;
   if(score<(x1-x0)*.58)continue;
   if(lines.length&&y-lines[lines.length-1]<=2)continue;
   lines.push(y);
  }
  for(let j=0;j+5<lines.length;j++){
   const ys=lines.slice(j,j+6),gaps=ys.slice(1).map((t,i)=>t-ys[i]),pitch=median([...gaps]);
   if(pitch<3||pitch>22||gaps.some(d=>Math.abs(d-pitch)>Math.max(1,pitch*.18)))continue;
   const joints=ys.slice(1).map((t,i)=>{
    const y=Math.round((ys[i]+t)/2),xs:number[]=[];
    for(let x=x0+2;x<x1-2;x++)if(luma[y*w+x]-(luma[y*w+x-2]+luma[y*w+x+2])*.5>16&&(!xs.length||x-xs[xs.length-1]>2))xs.push(x);
    return xs;
   });
   const module=pitch*3*(w/h)/aspect;
   if(joints.some(xs=>xs.length<2||!xs.slice(1).some((x,i)=>Math.abs(x-xs[i]-module)<Math.max(2,module*.22))))continue;
   const aligned=(a:number[],b:number[],shift:number)=>a.filter(x=>b.some(t=>Math.abs(x-t-shift)<Math.max(1,module*.18))).length;
   if(aligned(joints[0],joints[2],0)<1||aligned(joints[1],joints[3],0)<1||
      Math.max(aligned(joints[0],joints[1],module/2),aligned(joints[1],joints[0],module/2))<1)continue;
   hits.push(h/pitch*(8/3)/12);break;
  }
 }
 if(hits.length<2)return null;
 const mid=median(hits);
 return mid>=5&&mid<=35&&hits.filter(t=>Math.abs(t-mid)<mid*.12).length>=2?mid:null;
}

// A light-colored door or a divided-light window can defeat dark-region segmentation.
// Pair long jamb edges only when a sill and header also extend across the opening.
function framedOpenings({w,h,luma}:ReturnType<typeof wallRaster>){
 const sample=(x:number,y:number)=>luma[Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x))];
 const edges:{x:number;top:number;bottom:number;strength:number}[]=[];
 for(let x=2;x<w-2;x++){
  let top=0,last=0,hits=0,total=0;
  function close(){
   if(hits&&last-top>h*.25&&hits/(last-top+1)>.76)edges.push({x,top,bottom:last,strength:total/hits});
   hits=0;total=0;
  }
  for(let y=2;y<h-2;y++){
   const d=Math.abs(sample(x+1,y)-sample(x-1,y));
   if(d>21){if(!hits)top=y;last=y;hits++;total+=Math.min(d,90);}
   else if(hits&&y-last>Math.max(2,h*.025))close();
  }
  close();
 }
 const bands=edges.sort((a,b)=>b.strength-a.strength).filter((a,i,all)=>
  !all.slice(0,i).some(b=>Math.abs(a.x-b.x)<3&&Math.abs(a.top-b.top)<h*.12&&Math.abs(a.bottom-b.bottom)<h*.12)).slice(0,110);
 const wallTone=median(Array.from(luma.filter((_,i)=>i%31===0)));
 const boxes:{box:PhotoHouse['openings'][number]['box'];score:number}[]=[];
 for(const a of bands)for(const b of bands){
  const width=b.x-a.x,t=Math.max(a.top,b.top),z=Math.min(a.bottom,b.bottom),height=z-t;
  if(width<w*.025||width>w*.28||height<h*.24||width/height<.30||width/height>1.8||
   Math.abs(a.top-b.top)>h*.22||Math.abs(a.bottom-b.bottom)>h*.19)continue;
  function crossbar(at:number){
   let best=0,row=at;
   for(let y=Math.max(2,Math.floor(at-h*.055));y<Math.min(h-2,at+h*.055);y++){
    let count=0,total=0;
    for(let x=a.x+1;x<b.x;x+=2){const d=Math.abs(sample(x,y+1)-sample(x,y-1));if(d>16)count++;total+=Math.min(d,90);}
    const n=Math.max(1,Math.ceil((width-1)/2)),score=count/n*total/n;
    if(score>best){best=score;row=y;}
   }
   return {score:best,row};
  }
  const top=crossbar(t),bottom=crossbar(z);
  if(top.score<12||bottom.score<12||top.row>h*.53||bottom.row<h*.45)continue;
  const inside:number[]=[];
  for(let y=top.row+height*.18;y<bottom.row-height*.13;y+=Math.max(1,height/14))
   for(let x=a.x+width*.12;x<b.x-width*.12;x+=Math.max(1,width/15))inside.push(sample(Math.round(x),Math.round(y)));
  const tone=median(inside);
  if(Math.abs(tone-wallTone)<21&&inside[Math.floor(inside.length*.85)]-inside[Math.floor(inside.length*.15)]<72)continue;
  boxes.push({box:{left:a.x/w,right:b.x/w,top:top.row/h,bottom:bottom.row/h},
   score:Math.sqrt(top.score*bottom.score)*Math.cbrt(width*height)*Math.sqrt(a.strength*b.strength)});
 }
 const picked:PhotoHouse['openings'][number]['box'][]=[];
 for(const {box} of boxes.sort((a,b)=>b.score-a.score)){
  if(picked.length===12)break;
  if(!picked.some(b=>Math.min(b.right,box.right)>Math.max(b.left,box.left)&&Math.min(b.bottom,box.bottom)>Math.max(b.top,box.top)))picked.push(box);
 }
 // Adjacent panes and shutters with the same header and sill belong to one opening.
 const merged:typeof picked=[];
 for(const box of picked.sort((a,b)=>a.left-b.left)){
  const previous=merged[merged.length-1];
  if(previous&&box.left-previous.right<.012&&box.left>=previous.right-.002&&Math.abs(previous.top-box.top)<.035&&Math.abs(previous.bottom-box.bottom)<.035){
   previous.right=box.right;previous.top=Math.min(previous.top,box.top);previous.bottom=Math.max(previous.bottom,box.bottom);
  }else merged.push({...box});
 }
 return merged;
}

/** Only propose steps when a detected door has a broad neutral landing and
 * several coherent horizontal tread edges below its sill. Ambiguous grade
 * stays unmodeled and remains editable in the Studio. */
export function visibleEntrySteps(p:PhotoPixels,draft:PhotoHouse,door:PhotoHouse['openings'][number]['box']):number{
 const project=photoHomography(draft.quad),u=(door.left+door.right)/2;
 const sill=project(u,door.bottom),left=project(door.left,door.bottom),right=project(door.right,door.bottom);
 const doorPixels=Math.abs(right.x-left.x)*p.width;
 if(doorPixels<8)return 0;
 const wallPixels=(Math.abs(draft.quad[3].y-draft.quad[0].y)+Math.abs(draft.quad[2].y-draft.quad[1].y))*p.height/2;
 const x0=Math.max(2,Math.round(sill.x*p.width-doorPixels*1.25));
 const x1=Math.min(p.width-3,Math.round(sill.x*p.width+doorPixels*1.25));
 const y0=Math.max(3,Math.round(sill.y*p.height+3));
 const y1=Math.min(p.height-4,Math.round(y0+Math.max(28,wallPixels*.85)));
 if(x1-x0<16||y1-y0<24)return 0;
 const rows:{tone:number;neutral:number}[]=[];
 for(let y=y0;y<=y1;y+=2){let tone=0,neutral=0,n=0;
  for(let x=x0;x<=x1;x+=3){const i=(y*p.width+x)*4,r=p.data[i],g=p.data[i+1],b=p.data[i+2];
   const v=.21*r+.72*g+.07*b;tone+=v;
   if(v>125&&v<225&&Math.max(r,g,b)-Math.min(r,g,b)<43&&r>=g-8&&g>=b-9)neutral++;
   n++;
  }
  rows.push({tone:tone/n,neutral:neutral/n});
 }
 const concrete=rows.filter(row=>row.neutral>.54).length/rows.length;
 if(concrete<.30)return 0;
 let edges=0,last=-10;
 for(let i=2;i<rows.length-2;i++){
  const delta=Math.abs(rows[i+1].tone-rows[i-1].tone);
  if(delta>11&&delta>=Math.abs(rows[i].tone-rows[i-2].tone)&&delta>=Math.abs(rows[i+2].tone-rows[i].tone)&&i-last>=4){edges++;last=i;}
 }
 return edges>=3?3:0;
}

export function scalePhotoDraft(p:PhotoPixels,draft:PhotoHouse):PhotoHouse{
 const aspect=facadeAspect(p,draft.quad),nominalHeight=10,nominalWidth=nominalHeight*aspect;
 const raster=wallRaster(p,draft.quad,aspect);
 const frames=framedOpenings(raster).map(box=>({box}));
 const dark=suggestFacadeOpenings(p,{version:1,edgeIndex:draft.edge,quad:draft.quad,wallHeightFt:nominalHeight,wallLengthFt:nominalWidth},
  {extensionStartFt:0,heightFt:nominalHeight,lengthFt:nominalWidth,openings:[]});
 const proposed=[...frames,...dark.filter(o=>(!frames.length||o.box.left>.04&&o.box.right<.92)&&!frames.some(f=>Math.min(f.box.right,o.box.right)>Math.max(f.box.left,o.box.left)&&Math.min(f.box.bottom,o.box.bottom)>Math.max(f.box.top,o.box.top)))].slice(0,12);
 const doors=proposed.filter(o=>{
  const b=o.box,shape=(b.right-b.left)*aspect/(b.bottom-b.top);
  const left=proposed.find(other=>other.box.right<b.left&&other.box.bottom<b.bottom-.09&&Math.abs(other.box.top-b.top)<.18);
  const right=proposed.find(other=>other.box.left>b.right&&other.box.bottom<b.bottom-.09&&Math.abs(other.box.top-b.top)<.18);
  return b.bottom>.72&&b.bottom-b.top>.38&&shape>.29&&(shape<.88||shape<1.2&&!!left&&!!right);
 });
 const windows=proposed.filter(o=>o.box.bottom<.86&&o.box.top>.08&&o.box.bottom-o.box.top>.13);
 const door=doors.length?median(doors.map(o=>(80/12)/(o.box.bottom-o.box.top))):null;
 const brick=modularBrickHeight(raster,aspect);
 const windowHeights=windows.map(o=>4/(o.box.bottom-o.box.top));
 const repeated=windowHeights.length>=2&&Math.max(...windowHeights)/Math.min(...windowHeights)<1.16?median(windowHeights):null;
 let height=draft.height,source:PhotoScaleSource='drawing';
 for(const [guess,label] of [[brick,'brick'],[door,'door'],[repeated,'windows']] as const){
  if(guess&&guess>=5&&guess<=35&&guess*aspect>=3&&guess*aspect<=250){height=rounded(guess);source=label;break;}
 }
 if(source==='drawing'&&(height<7||height>28)&&aspect*9>=3&&aspect*9<=250){height=9;source='assumed';}
 const width=source==='drawing'?draft.width:rounded(height*aspect);
 const openings=proposed.length?proposed.map(o=>({box:o.box,kind:doors.includes(o)?'door' as const:'window' as const,keep:true})):draft.openings;
 const entrance=openings.find(o=>o.kind==='door')?.box;
 const depth=draft.depth===12&&(draft.roof==='ridge-parallel'||draft.roof==='hip')?rounded(Math.max(12,Math.min(50,width*.55))):draft.depth;
 return {...draft,width,height,depth,rise:rounded(draft.rise*width/draft.width),scaleSource:source,openings,
  ...(entrance&&draft.entrySteps===undefined?{entrySteps:visibleEntrySteps(p,draft,entrance)}:{}),
  ...(entrance?{attachmentStation:(entrance.left+entrance.right)/2}:{})};
}
