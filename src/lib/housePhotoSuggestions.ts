import {photoHomography,isExcludedPhotoPoint,type FacadeCalibration,type PhotoPoint} from './housePhotoFacade';
import type {HouseOpening,HouseWall} from './houseContext';
export type PhotoPixels={width:number;height:number;data:Uint8ClampedArray};
export type OpeningSuggestion=HouseOpening&{box:{left:number;top:number;right:number;bottom:number}};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const sample=(p:PhotoPixels,x:number,y:number)=>{const i=(clamp(Math.round(y),0,p.height-1)*p.width+clamp(Math.round(x),0,p.width-1))*4;return .2126*p.data[i]+.7152*p.data[i+1]+.0722*p.data[i+2];};
function valid(p:PhotoPixels){if(!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<32||p.height<32||p.width*p.height>1600000||p.data.length!==p.width*p.height*4)throw Error('Invalid or undersized photo for visible-facade suggestions.');}
/** Conservative edge-based proposal, not a neural reconstruction or measurement.
 * Only nearly front-on facades with four long, high-contrast edges qualify. */
export function suggestFacadeCorners(p:PhotoPixels):PhotoPoint[]|null{
 valid(p);const {width:w,height:h}=p;const strongest=(axis:'x'|'y',from:number,to:number)=>{const len=axis==='x'?w:h,cross=axis==='x'?h:w;let best={index:-1,score:0,coverage:0};for(let i=Math.max(2,Math.round(from*len));i<Math.min(len-2,Math.round(to*len));i++){let sum=0,n=0,high=0;for(let j=Math.floor(cross*.17);j<cross*.83;j+=2){const d=axis==='x'?Math.abs(sample(p,i+1,j)-sample(p,i-1,j)):Math.abs(sample(p,j,i+1)-sample(p,j,i-1));sum+=Math.min(d,90);n++;if(d>=24)high++;}const coverage=high/Math.max(n,1),score=sum/Math.max(n,1);if(coverage>=.52&&score>best.score)best={index:i,score,coverage};}return best;};
 const l=strongest('x',.015,.36),r=strongest('x',.64,.985),t=strongest('y',.015,.36),b=strongest('y',.64,.985);
 if([l,r,t,b].some(q=>q.index<0||q.score<27)||r.index-l.index<w*.34||b.index-t.index<h*.34)return null;
 return [{x:l.index/(w-1),y:t.index/(h-1)},{x:r.index/(w-1),y:t.index/(h-1)},{x:r.index/(w-1),y:b.index/(h-1)},{x:l.index/(w-1),y:b.index/(h-1)}];
}
/** Find compact dark rectangular regions in the calibrated visible facade.
 * They are suggestions only; door/window identity and dimensions need review.
 * Excluded areas are ignored. No hidden openings or other walls are invented. */
export function suggestFacadeOpenings(p:PhotoPixels,cal:FacadeCalibration,wall:Pick<HouseWall,'lengthFt'|'heightFt'|'extensionStartFt'|'openings'>):OpeningSuggestion[]{
 valid(p);if(!(wall.lengthFt>=3&&wall.lengthFt<=250&&wall.heightFt>=8&&wall.heightFt<=35))return [];
 const w=Math.min(400,Math.max(96,Math.round(280*wall.lengthFt/Math.max(wall.lengthFt,wall.heightFt)))),h=Math.min(400,Math.max(96,Math.round(w*wall.heightFt/wall.lengthFt)));const values=new Float32Array(w*h),mask=new Uint8Array(w*h),visible:number[]=[];const map=photoHomography(cal.quad);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=map((x+.5)/w,(y+.5)/h),i=y*w+x;values[i]=sample(p,q.x*(p.width-1),q.y*(p.height-1));if(!isExcludedPhotoPoint(q,cal.exclusions??[])){mask[i]=1;visible.push(values[i]);}}
 visible.sort((a,b)=>a-b);const median=visible[Math.floor(visible.length*.55)]??0,threshold=median-Math.max(26,median*.22);if(threshold<10)return [];
 const dark=mask.map((v,i)=>v&&values[i]<threshold?1:0),out:OpeningSuggestion[]=[];const stack:number[]=[];for(let i=0;i<dark.length;i++){if(!dark[i])continue;let minX=w,maxX=0,minY=h,maxY=0,n=0;dark[i]=0;stack.push(i);while(stack.length){const j=stack.pop()!,x=j%w,y=Math.floor(j/w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);n++;for(const k of [x>0?j-1:-1,x<w-1?j+1:-1,y>0?j-w:-1,y<h-1?j+w:-1])if(k>=0&&dark[k]){dark[k]=0;stack.push(k);}}
 const bw=maxX-minX+1,bh=maxY-minY+1;if(n<35||n/(bw*bh)<.72||minX<2||minY<2||maxX>=w-2||maxY>=h-1)continue;const widthFt=bw/w*wall.lengthFt,heightFt=bh/h*wall.heightFt,bottomFt=(1-(maxY+1)/h)*wall.heightFt,stationFt=(minX+bw/2)/w*wall.lengthFt-wall.extensionStartFt;
 if(widthFt<1||widthFt>10||heightFt<1.2||heightFt>9||heightFt/widthFt>3.5||widthFt/heightFt>4||bottomFt+heightFt>wall.heightFt-.05)continue;
 const kind=heightFt>=5&&bottomFt<=3?'door':'window';const snap=(x:number)=>Math.round(x*4)/4;const item:OpeningSuggestion={kind,stationFt:snap(stationFt),widthFt:snap(widthFt),bottomFt:snap(bottomFt),heightFt:snap(heightFt),box:{left:minX/w,top:minY/h,right:(maxX+1)/w,bottom:(maxY+1)/h}};
 // PlanHouseWalls returns stations including extension. Compare in the same coordinates.
 if(wall.openings.some(o=>Math.abs(item.stationFt+wall.extensionStartFt-o.stationFt)<(item.widthFt+o.widthFt)/2+.05&&item.bottomFt<o.bottomFt+o.heightFt+.05&&item.bottomFt+item.heightFt>o.bottomFt-.05))continue;
 if(item.stationFt+wall.extensionStartFt-item.widthFt/2<.05||item.stationFt+wall.extensionStartFt+item.widthFt/2>wall.lengthFt-.05||item.bottomFt+item.heightFt>wall.heightFt-.05)continue;
 out.push(item);if(out.length>=12)break;
 }
 return out.sort((a,b)=>a.stationFt-b.stationFt);
}
export async function readPhotoPixels(url:string):Promise<PhotoPixels>{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error('House photograph cannot be read.'));img.src=url;});const scale=Math.min(1,720/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Photo analysis is unavailable.');ctx.drawImage(img,0,0,canvas.width,canvas.height);return {width:canvas.width,height:canvas.height,data:ctx.getImageData(0,0,canvas.width,canvas.height).data};}

/** Produce one editable visible-facade proposal from measured dimensions.
 * No unseen roof, elevation, depth or opening is inferred. */
export function proposeVisibleFacade(p:PhotoPixels,wall:Pick<HouseWall,'edgeIndex'|'lengthFt'|'heightFt'|'extensionStartFt'|'openings'>,existing?:FacadeCalibration|null){
 valid(p);const quad=existing?.quad??suggestFacadeCorners(p);if(!quad)return null;
 const calibration:FacadeCalibration={version:1,edgeIndex:wall.edgeIndex,quad,wallLengthFt:wall.lengthFt,wallHeightFt:wall.heightFt,...(existing?.exclusions?.length?{exclusions:existing.exclusions}:{})};
 const openings=suggestFacadeOpenings(p,calibration,wall),map=photoHomography(quad);
 const channels:number[][]=[[],[],[]];for(let y=2;y<30;y++)for(let x=2;x<46;x++){const u=x/48,v=y/32,q=map(u,v);if(isExcludedPhotoPoint(q,calibration.exclusions??[])||openings.some(o=>u>=o.box.left&&u<=o.box.right&&v>=o.box.top&&v<=o.box.bottom))continue;const i=(Math.round(clamp(q.y,0,1)*(p.height-1))*p.width+Math.round(clamp(q.x,0,1)*(p.width-1)))*4;if(p.data[i+3]<250)continue;for(let c=0;c<3;c++)channels[c].push(p.data[i+c]);}
 const sidingColor=channels[0].length>10?'#'+channels.map(a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)].toString(16).padStart(2,'0');}).join(''):null;
 return {calibration,openings,sidingColor};
}
