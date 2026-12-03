/**
 * Concept routing for A/B-elbow rectangular aluminum downspouts. Both ends
 * of the gutter-to-post offset are supported: an A elbow at the outlet and
 * a B elbow against the face of the closest real cover post. The vertical
 * run uses genuine post coordinates and physical hold-down straps.
 *
 * For an elevated deck, follow the nearest real deck post beneath the
 * elevated fascia; if no deck post exists, do not invent a floating pipe.
 * Final field routing and purchased elbows must be installer-approved.
 */
export type RoutePoint=readonly [number,number,number]; // X/Y/Z feet
export type PostXZ=readonly [number,number];
export interface DownspoutElbow {
  type:'A'|'B';atIndex:number;location:'gutter'|'post'|'deck'|'kickout';
}
export interface DownspoutStrap {
  at:RoutePoint;post:PostXZ;kind:'cover'|'deck'|'skirting';
}
export interface DownspoutLayout {
  points:RoutePoint[];
  elbows:DownspoutElbow[];
  straps:DownspoutStrap[];
  coverPost:PostXZ;
  deckPost:PostXZ|null;
  coverPostPipe:PostXZ;
  lowerPostPipe:PostXZ|null;
  elevated:boolean;
}
const finite=(p:readonly number[])=>p.every(Number.isFinite);
const distance=(a:PostXZ,b:PostXZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function planRenaissanceDownspout(input:{
  outlet:RoutePoint;
  coverPosts:PostXZ[];deckPosts:PostXZ[];
  coverPostWidthFt:number;deckPostWidthFt:number;
  deckHeightFt:number;groundFt?:number;exitDirection?:PostXZ;
  deckOutsideZFt?:number;deckRimDepthFt?:number;skirtingFaceZFt?:number;
  pipeDepthFt?:number;extensionFt?:number;outletDropFt?:number;
}):DownspoutLayout|null{
  const {outlet,coverPosts,deckPosts,deckHeightFt}=input;
  const ground=input.groundFt??0;
  if(!finite(outlet)||!Number.isFinite(deckHeightFt)||!Number.isFinite(ground)||
    !Number.isFinite(input.coverPostWidthFt)||input.coverPostWidthFt<=0||
    !Number.isFinite(input.deckPostWidthFt)||input.deckPostWidthFt<=0||
    !coverPosts.length||outlet[1]<deckHeightFt+1)return null;
  const validCover=coverPosts.filter(finite);
  if(!validCover.length)return null;
  const outletXZ:PostXZ=[outlet[0],outlet[2]];
  const coverPost=validCover.reduce((best,p)=>distance(p,outletXZ)<distance(best,outletXZ)?p:best);
  const elevated=deckHeightFt-ground>1.5;
  const validDeck=deckPosts.filter(finite);
  const skirt=typeof input.skirtingFaceZFt==='number'&&Number.isFinite(input.skirtingFaceZFt);
  if(elevated&&!validDeck.length&&!skirt)return null;
  const deckPost=elevated&&validDeck.length&&!skirt?validDeck.reduce((best,p)=>
    distance(p,coverPost)<distance(best,coverPost)?p:best):null;
  // A long free-spanning jog is not a viable post-mounted route.
  if(deckPost&&distance(deckPost,coverPost)>2.5)return null;
  // 2x3 in rectangular pipe is secured directly to the FRONT face of the
  // cover/deck post, not floating diagonally beside both faces.
  const halfDepth=(input.pipeDepthFt??3/12)/2;
  const face=(post:PostXZ,width:number):PostXZ=>
    [post[0],post[1]+width/2+halfDepth+.015];
  const coverPostPipe=face(coverPost,input.coverPostWidthFt);
  const lowerPostPipe=deckPost?face(deckPost,input.deckPostWidthFt):null;
  const points:RoutePoint[]=[];
  const elbows:DownspoutElbow[]=[];
  const straps:DownspoutStrap[]=[];
  const push=(p:RoutePoint)=>{points.push(p);return points.length-1;};
  push(outlet);
  // The A elbow turns the short outlet drop to the inclined offset.
  const drop=input.outletDropFt??.18;
  const a=push([outlet[0],outlet[1]-drop,outlet[2]]);
  elbows.push({type:'A',atIndex:a,location:'gutter'});
  const upperPostY=Math.max(deckHeightFt+.75,outlet[1]-Math.max(.85,drop+.67));
  // B elbow completes the offset; downstream straight is ON the post face.
  const b=push([coverPostPipe[0],upperPostY,coverPostPipe[1]]);
  elbows.push({type:'B',atIndex:b,location:'post'});
  const exterior=typeof input.deckOutsideZFt==='number'&&Number.isFinite(input.deckOutsideZFt);
  const rimDepth=Math.max(.75,input.deckRimDepthFt??1);
  const clearance=.20+Math.max(0,halfDepth-1.5/12);
  const bypass=exterior&&coverPostPipe[1]<Math.max(input.deckOutsideZFt!,input.skirtingFaceZFt??-Infinity)+clearance-.01;
  const coverBottomY=bypass?deckHeightFt+.55:elevated?deckHeightFt-.38:ground+.53;
  push([coverPostPipe[0],coverBottomY,coverPostPipe[1]]);
  straps.push({at:[coverPostPipe[0],Math.max(deckHeightFt+.4,(upperPostY+deckHeightFt)/2),
    coverPostPipe[1]],post:coverPost,kind:'cover'});
  // A second cover-post strap for tall patio-cover columns.
  if(upperPostY-deckHeightFt>4)straps.push({at:[coverPostPipe[0],
    deckHeightFt+.7,coverPostPipe[1]],post:coverPost,kind:'cover'});
  let exit=coverPostPipe;
  if(bypass){
    // Both deck-crossing endpoints are outside the physical rim. The two
    // bends before crossing keep the pipe above the finished decking.
    const outsideZ=Math.max(input.deckOutsideZFt!,input.skirtingFaceZFt??-Infinity)+clearance;
    const a=points.length-1;elbows.push({type:'A',atIndex:a,location:'deck'});
    const b=push([coverPostPipe[0],deckHeightFt+.23,outsideZ]);elbows.push({type:'B',atIndex:b,location:'deck'});
    exit=[coverPostPipe[0],outsideZ];
    if(elevated&&!skirt&&lowerPostPipe&&deckHeightFt-ground>rimDepth+1.2){
      const c=push([exit[0],deckHeightFt-rimDepth-.30,exit[1]]);elbows.push({type:'A',atIndex:c,location:'deck'});
      const d=push([lowerPostPipe[0],deckHeightFt-rimDepth-.55,lowerPostPipe[1]]);elbows.push({type:'B',atIndex:d,location:'deck'});
      exit=lowerPostPipe;straps.push({at:[exit[0],ground+Math.max(.65,(deckHeightFt-rimDepth-ground)*.5),exit[1]],post:deckPost!,kind:'deck'});
    }else if(skirt&&deckHeightFt-ground>1.5){
      straps.push({at:[exit[0],ground+Math.max(.75,(deckHeightFt-ground)*.45),exit[1]],post:[exit[0],input.skirtingFaceZFt!],kind:'skirting'});
    }
    push([exit[0],ground+.53,exit[1]]);
  }else if(elevated&&skirt){
    // The selected post face is already outside the skirt.
    push([exit[0],ground+.53,exit[1]]);
    straps.push({at:[exit[0],ground+Math.max(.75,(deckHeightFt-ground)*.45),exit[1]],post:[exit[0],input.skirtingFaceZFt!],kind:'skirting'});
  }else if(elevated){
    const next=lowerPostPipe!;
    // Under-deck transition is hidden below the rim, supported by post
    // brackets at both ends; never drop vertically in empty space.
    if(distance(coverPostPipe,next)>.025){
      const jogStart=push([coverPostPipe[0],deckHeightFt-.54,coverPostPipe[1]]);
      elbows.push({type:'A',atIndex:jogStart,location:'deck'});
      const jogEnd=push([next[0],deckHeightFt-.76,next[1]]);
      elbows.push({type:'B',atIndex:jogEnd,location:'deck'});
    }
    exit=next;
    push([exit[0],ground+.53,exit[1]]);
    straps.push({at:[exit[0],ground+Math.max(.8,(deckHeightFt-ground)*.65),exit[1]],
      post:deckPost!,kind:'deck'});
    if(deckHeightFt-ground>6)straps.push({at:[exit[0],ground+1,exit[1]],
      post:deckPost!,kind:'deck'});
  }
  // Outward A/B kick at the ground; the pipe does not disappear into decking.
  const kickDirection=input.exitDirection??[0,1];
  if(!finite(kickDirection))return null;
  const d=Math.hypot(kickDirection[0],kickDirection[1]);
  if(d<.001)return null;
  const dir:PostXZ=[kickDirection[0]/d,kickDirection[1]/d];
  const kickIndex=push([exit[0]+dir[0]*.21,ground+.28,exit[1]+dir[1]*.21]);
  elbows.push({type:'B',atIndex:kickIndex,location:'kickout'});
  push([exit[0]+dir[0]*.8,ground+.14,exit[1]+dir[1]*.8]);
  if(input.extensionFt&&input.extensionFt>0)
    push([exit[0]+dir[0]*(.8+input.extensionFt),ground+.14,exit[1]+dir[1]*(.8+input.extensionFt)]);
  if(points.some(p=>!finite(p)))return null;
  return {points,elbows,straps,coverPost,deckPost,coverPostPipe,lowerPostPipe,elevated};
}

/** Nearest positive-Z deck boundary at the selected post station. */
export function deckFrontExitZ(points:readonly PostXZ[],post:PostXZ):number|null{
 const hits:number[]=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  if(Math.abs(a[0]-b[0])<1e-8)continue;
  const t=(post[0]-a[0])/(b[0]-a[0]);
  if(t<0||t>1)continue;
  const z=a[1]+(b[1]-a[1])*t;
  if(z>=post[1]-1e-6)hits.push(z);
 }
 return hits.length?Math.min(...hits):null;
}
