import {Matrix4,Vector3} from 'three';
import {housePlacement,type PhotoHouse} from './photoHouseModel';
import type {DeckModel} from './deckModel';

/** Fit the photographed plane exactly. A single view leaves camera intrinsics ambiguous;
 * use the two orthogonal vanishing directions when stable and a normal field of view otherwise. */
export function matchedPhotoCamera(h:PhotoHouse,model:DeckModel,center:[number,number],viewAspect:number){
 const placement=housePlacement(h,model),aspect=h.photoAspect;
 if(!placement||!aspect||viewAspect<=0)return null;
 const [a,b,c,d]=h.quad;
 const x1=b.x-c.x,x2=d.x-c.x,y1=b.y-c.y,y2=d.y-c.y,dx=a.x-b.x+c.x-d.x,dy=a.y-b.y+c.y-d.y;
 const det=x1*y2-x2*y1;
 if(Math.abs(det)<1e-8)return null;
 const g=(dx*y2-x2*dy)/det,k=(x1*dy-dx*y1)/det;
 const xu=(b.x-.5)*(1+g)-(a.x-.5),xv=(d.x-.5)*(1+k)-(a.x-.5);
 const yu=(b.y-.5)*(1+g)-(a.y-.5),yv=(d.y-.5)*(1+k)-(a.y-.5);
 const f2=Math.abs(g*k)>1e-5?-(xu*xv+yu*yv/(aspect*aspect))/(g*k):0;
 const focalSource=Number.isFinite(f2)&&f2>.25&&f2<9?'vanishing-estimate':'fallback';
 const fx=focalSource==='vanishing-estimate'?Math.sqrt(f2):1.05,fy=fx*aspect;
 const ray=(p:typeof a)=>new Vector3((p.x-.5)/fx,(.5-p.y)/fy,-1);
 const topLeft=ray(a),right=ray(b).multiplyScalar(1+g).sub(topLeft).divideScalar(h.width);
 const down=ray(d).multiplyScalar(1+k).sub(topLeft).divideScalar(h.height);
 const scale=1/Math.sqrt(right.length()*down.length());
 const outward=down.clone().cross(right).normalize().multiplyScalar(-placement.depthSign);
 const bottomLeft=topLeft.addScaledVector(down,h.height).multiplyScalar(scale);
 const worldFromWall=new Matrix4().makeRotationY(placement.angle).setPosition(placement.x-center[0],0,placement.y-center[1]);
 const view=new Matrix4().makeBasis(right.multiplyScalar(scale),down.multiplyScalar(-scale),outward).setPosition(bottomLeft).multiply(worldFromWall.invert());
 const fitX=Math.min(1,aspect/viewAspect),fitY=Math.min(1,viewAspect/aspect);
 const near=.04,far=2000;
 const projection=new Matrix4().set(2*fx*fitX,0,0,0,0,2*fy*fitY,0,0,0,0,-(far+near)/(far-near),-2*far*near/(far-near),0,0,-1,0);
 // The traced wall plane registers to its quad even when focal length falls
 // back. Neither path independently verifies the projection of objects away
 // from that plane, such as a deck projection or roof ridge.
 return {view,projection,fitX,fitY,focalSource,focalLengthNormalized:fx,
  offPlaneRegistration:'unverified' as const};
}

// A portrait presentation may letterbox a wide property photo. Export the photographed
// frame at its original aspect so the client's image has no screen-shaped margins.
export function photoCanvasForExport(source:HTMLCanvasElement){
 const aspect=Number(source.closest<HTMLElement>('[data-photo-view="calibrated"]')?.dataset.photoAspect);
 if(!aspect||!Number.isFinite(aspect))return source;
 const width=Math.min(source.width,Math.round(source.height*aspect)),height=Math.min(source.height,Math.round(source.width/aspect));
 const out=document.createElement('canvas');out.width=width;out.height=height;
 const ctx=out.getContext('2d');
 if(!ctx)return source;
 ctx.drawImage(source,(source.width-width)/2,(source.height-height)/2,width,height,0,0,width,height);
 return out;
}
