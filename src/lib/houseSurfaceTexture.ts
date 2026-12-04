import * as THREE from 'three';
import type {HouseSiding} from './houseContext';

/** A repeatable material for surfaces the client's photograph cannot show. */
export function houseSurfaceTexture(style:HouseSiding|'shingle'|'metal'|'stone',color:string){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const x=canvas.getContext('2d');if(!x)throw Error('House material preview is unavailable.');
 x.fillStyle=color;x.fillRect(0,0,512,512);
 const hash=(a:number,b:number)=>{const f=Math.sin(a*17.31+b*79.97)*43758.5453;return f-Math.floor(f);};
 const shade=(u:number,v:number,w:number,h:number,seed:number)=>{const d=(hash(seed,23)-.5)*.16;x.fillStyle=d<0?`rgba(0,0,0,${-d})`:`rgba(255,255,255,${d})`;x.fillRect(u,v,w,h);};
 if(style==='brick'){const bw=128,bh=64;for(let row=0;row<8;row++){const y=row*bh;for(let j=-1;j<5;j++){const u=j*bw+(row%2)*bw/2;shade(u,y,bw,bh,row*13+j);x.fillStyle='rgba(221,214,195,.64)';x.fillRect(u,y,4,bh);x.fillRect(u,y,bw,4);x.fillStyle='rgba(0,0,0,.19)';x.fillRect(u+4,y+4,2,bh-4);}}}
 else if(style==='board-and-batten'){for(let u=0;u<512;u+=128){shade(u,0,128,512,u);x.fillStyle='rgba(0,0,0,.19)';x.fillRect(u,0,12,512);x.fillStyle='rgba(255,255,255,.18)';x.fillRect(u+12,0,5,512);}}
 else if(style==='shingle'){for(let r=0;r<8;r++)for(let j=-1;j<5;j++){const u=j*128+(r%2)*64,y=r*64;shade(u,y,128,64,r*17+j);x.fillStyle='rgba(0,0,0,.22)';x.fillRect(u,y,128,5);x.fillRect(u,y,2,64);x.fillStyle='rgba(255,255,255,.12)';x.fillRect(u,y+5,128,2);}}
 else if(style==='metal'){for(let u=0;u<512;u+=192){shade(u,0,192,512,u);x.fillStyle='rgba(255,255,255,.16)';x.fillRect(u+2,0,3,512);x.fillStyle='rgba(0,0,0,.3)';x.fillRect(u+6,0,5,512);x.fillStyle='rgba(255,255,255,.06)';x.fillRect(u+11,0,2,512);}}
 else if(style==='stone'){for(let row=0;row<3;row++){const y=row*171;for(let j=-1;j<6;j++){const u=j*110+(row%2)*55;shade(u,y,110,171,row*17+j);x.fillStyle='rgba(222,214,197,.36)';x.fillRect(u,y,4,171);x.fillRect(u,y,110,4);x.fillStyle='rgba(0,0,0,.13)';x.fillRect(u+4,y+4,2,167);}}}
 else if(style!=='stucco'){for(let y=0;y<512;y+=64){const g=x.createLinearGradient(0,y,0,y+64);g.addColorStop(0,'rgba(0,0,0,.22)');g.addColorStop(.13,'rgba(255,255,255,.13)');g.addColorStop(1,'rgba(0,0,0,.025)');x.fillStyle=g;x.fillRect(0,y,512,64);}}
 const im=x.getImageData(0,0,512,512);for(let y=0;y<512;y++)for(let u=0;u<512;u++){const i=(y*512+u)*4,n=(hash(u,y)-.5)*(style==='shingle'?24:style==='stucco'?18:style==='brick'?14:5);for(let j=0;j<3;j++)im.data[i+j]+=n;}x.putImageData(im,0,0);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;
 return texture;
}
