import type {WoodPoint,WoodRoofFace,WoodSolid} from './woodRoofModel';
const EPS=1e-7,INSET=3/8/12;
interface Rect {t0:number;t1:number;s0:number;s1:number}
interface Support extends Rect {id:string;kind:string}
export interface WoodSheathingFastener {id:string;panelId:string;faceId:string;supportIds:string[];at:WoodPoint;t:number;s:number;row:'edge'|'field'}
const minus=(a:WoodPoint,b:WoodPoint)=>a.map((x,i)=>x-b[i]) as WoodPoint;
const dot=(a:WoodPoint,b:WoodPoint)=>a.reduce((n,x,i)=>n+x*b[i],0);
const intervals=(lo:number,hi:number,max:number)=>{if(hi-lo<EPS)return [lo];const n=Math.ceil((hi-lo)/max-EPS);return Array.from({length:n+1},(_,i)=>lo+(hi-lo)*i/n);};
/** Only actual coplanar rectangular top faces are eligible substrate. */
export function sheathingSupports(face:WoodRoofFace,parts:readonly WoodSolid[]):Support[]{
 const [a,b,,e]=face.corners,L=face.lengthFt,S=face.slopeLengthFt;
 const u=minus(b,a).map(x=>x/L) as WoodPoint,v=minus(e,a).map(x=>x/S) as WoodPoint;
 const normal:[number,number,number]=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 return parts.filter(p=>p.kind==='rafter'||p.kind==='roof-blocking'||p.kind==='rake-backing').flatMap(p=>{
  const xy=p.vertices.map(q=>minus(q,a)).filter(q=>Math.abs(dot(q,normal))<EPS).map(q=>({t:dot(q,u),s:dot(q,v)}));
  if(xy.length<4)return [];
  const t0=Math.min(...xy.map(q=>q.t)),t1=Math.max(...xy.map(q=>q.t)),s0=Math.min(...xy.map(q=>q.s)),s1=Math.max(...xy.map(q=>q.s));
  if(t1-t0<EPS||s1-s0<EPS||t1<-EPS||t0>L+EPS||s1<-EPS||s0>S+EPS)return [];
  if(![t0,t1].every(t=>[s0,s1].every(s=>xy.some(q=>Math.hypot(q.t-t,q.s-s)<EPS))))return [];
  return [{id:p.id,kind:p.kind==='rake-backing'&&p.description.startsWith('Fly rafter')?'rafter':p.kind,t0,t1,s0,s1}];
 });
}
export function planSheathingPanelFasteners(panel:Rect,supports:readonly Support[],edgeIn:number,fieldIn:number){
 const {t0,t1,s0,s1}=panel,lo=t0+INSET,hi=t1-INSET,bottom=s0+INSET,top=s1-INSET;
 if(![t0,t1,s0,s1,edgeIn,fieldIn].every(Number.isFinite)||hi<=lo+EPS||top<=bottom+EPS||edgeIn<.5||fieldIn<.5)return {points:[],issue:'Panel dimensions or supplied spacing cannot produce a bounded inset fastener layout.'};
 const points:{t:number;s:number;supportIds:string[];row:'edge'|'field'}[]=[];
 const rows=[lo,...supports.filter(p=>p.kind==='rafter').map(p=>(p.t0+p.t1)/2).filter(t=>t>lo+EPS&&t<hi-EPS),hi].sort((a,b)=>a-b).filter((t,i,a)=>!i||t-a[i-1]>EPS);
 let missing=0;
 const seen=new Set<string>();
 const insert=(t:number,s:number,row:'edge'|'field')=>{
  const key=`${Math.round(t/EPS)},${Math.round(s/EPS)}`;if(seen.has(key))return;seen.add(key);
  const ids=supports.filter(p=>t>=p.t0-EPS&&t<=p.t1+EPS&&s>=p.s0-EPS&&s<=p.s1+EPS).map(p=>p.id);
  if(!ids.length){missing++;return;}
  points.push({t,s,row,supportIds:[...new Set(ids)]});
 };
 // Each side of every sheet gap has an independent inset nail row.
 for(let j=1;j<rows.length;j++)for(const t of intervals(rows[j-1],rows[j],edgeIn/12)){insert(t,bottom,'edge');insert(t,top,'edge');}
 rows.forEach((t,i)=>{const edge=i===0||i===rows.length-1;for(const s of intervals(bottom,top,(edge?edgeIn:fieldIn)/12))insert(t,s,edge?'edge':'field');});
 return missing?{points:[],issue:`${missing} proposed sheathing fastener stations lack modeled top-face bearing; count withheld.`}:{points,issue:null};
}
export function placeSheathingPanelFasteners(face:WoodRoofFace,panelId:string,panel:Rect,supports:readonly Support[],edgeIn:number,fieldIn:number,thicknessFt:number){
 const result=planSheathingPanelFasteners(panel,supports,edgeIn,fieldIn),[a,b,,e]=face.corners;
 const cos=Math.hypot(e[0]-a[0],e[2]-a[2])/face.slopeLengthFt;
 const fasteners:WoodSheathingFastener[]=result.points.map((p,i)=>({id:panelId+'-N'+(i+1),panelId,faceId:face.id,...p,at:a.map((x,k)=>x+(b[k]-x)*p.t/face.lengthFt+(e[k]-x)*p.s/face.slopeLengthFt+(k===1?thicknessFt/cos:0)) as WoodPoint}));
 return {fasteners,issue:result.issue};
}
