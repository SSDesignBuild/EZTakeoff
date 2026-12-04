import type {HouseDepth} from '../../lib/houseDepth';
import {useMemo,useEffect,useState} from 'react';
import {readFacadeCalibration,rectifyFacade} from '../../lib/housePhotoFacade';
import {readPhotoHouse,housePlacement} from '../../lib/photoHouseModel';
import {PhotoHouse3D} from './PhotoHouse3D';
import * as THREE from 'three';
import type {DeckModel} from '../../lib/deckModel';
import {readHouseSettings,planHouseWalls,type HouseSiding,type HouseWall} from '../../lib/houseContext';
type Values=Record<string,string|number|boolean>;
function tileTexture(style:HouseSiding|'shingle',color:string){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d')!;x.fillStyle=color;x.fillRect(0,0,512,512);const hash=(a:number,b:number)=>{const f=Math.sin(a*17.31+b*79.97)*43758.5453;return f-Math.floor(f);};
 const shade=(u:number,v:number,w:number,h:number,seed:number)=>{const d=(hash(seed,23)-.5)*.16;x.fillStyle=d<0?`rgba(0,0,0,${-d})`:`rgba(255,255,255,${d})`;x.fillRect(u,v,w,h);};
 if(style==='brick'){const bw=128,bh=64;for(let row=0;row<8;row++){const y=row*bh;for(let j=-1;j<5;j++){const u=j*bw+(row%2)*bw/2;shade(u,y,bw,bh,row*13+j);x.fillStyle='rgba(221,214,195,.64)';x.fillRect(u,y,4,bh);x.fillRect(u,y,bw,4);x.fillStyle='rgba(0,0,0,.19)';x.fillRect(u+4,y+4,2,bh-4);}}}
 else if(style==='board-and-batten'){for(let u=0;u<512;u+=128){shade(u,0,128,512,u);x.fillStyle='rgba(0,0,0,.19)';x.fillRect(u,0,12,512);x.fillStyle='rgba(255,255,255,.18)';x.fillRect(u+12,0,5,512);}}
 else if(style==='shingle'){for(let r=0;r<8;r++)for(let j=-1;j<5;j++){const u=j*128+(r%2)*64,y=r*64;shade(u,y,128,64,r*17+j);x.fillStyle='rgba(0,0,0,.22)';x.fillRect(u,y,128,5);x.fillRect(u,y,2,64);x.fillStyle='rgba(255,255,255,.12)';x.fillRect(u,y+5,128,2);}}
 else if(style!=='stucco'){for(let y=0;y<512;y+=64){const g=x.createLinearGradient(0,y,0,y+64);g.addColorStop(0,'rgba(0,0,0,.22)');g.addColorStop(.13,'rgba(255,255,255,.13)');g.addColorStop(1,'rgba(0,0,0,.025)');x.fillStyle=g;x.fillRect(0,y,512,64);}}
 const im=x.getImageData(0,0,512,512);for(let y=0;y<512;y++)for(let u=0;u<512;u++){const i=(y*512+u)*4,n=(hash(u,y)-.5)*(style==='shingle'?24:style==='stucco'?18:style==='brick'?14:5);for(let j=0;j<3;j++)im.data[i+j]+=n;}x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;}
function Wall({wall:w,settings:s,center,photoUrl,facade}:{wall:HouseWall;settings:ReturnType<typeof readHouseSettings>;center:[number,number];photoUrl:string|null;facade:unknown}){
 const map=useMemo(()=>tileTexture(s.siding,s.sidingColor),[s.siding,s.sidingColor]);useEffect(()=>()=>map.dispose(),[map]);
 const calibration=useMemo(()=>readFacadeCalibration(facade,w),[facade,w]);
 const [photo,setPhoto]=useState<{key:string;texture:THREE.Texture}|null>(null);const photoKey=photoUrl&&calibration?photoUrl+JSON.stringify(calibration)+s.siding+s.sidingColor:'';
 useEffect(()=>{let alive=true;let t:THREE.Texture|null=null;if(photoUrl&&calibration){const img=new Image();img.onload=()=>{if(!alive)return;try{t=new THREE.CanvasTexture(rectifyFacade(img,calibration,{canvas:map.image as HTMLCanvasElement,widthFt:s.siding==='brick'?32/12:4,heightFt:s.siding==='brick'?21.333/12:4}));t.colorSpace=THREE.SRGBColorSpace;setPhoto({key:photoKey,texture:t});}catch{setPhoto(null);}};img.onerror=()=>{if(alive)setPhoto(null);};img.src=photoUrl;}return()=>{alive=false;t?.dispose();};},[photoKey]);
 const photoMap=photo?.key===photoKey?photo.texture:null;
 const geo=useMemo(()=>{const shape=new THREE.Shape();shape.moveTo(0,0);shape.lineTo(w.lengthFt,0);shape.lineTo(w.lengthFt,w.heightFt);shape.lineTo(0,w.heightFt);shape.closePath();for(const o of w.openings){const p=new THREE.Path(),a=o.stationFt-o.widthFt/2,b=o.stationFt+o.widthFt/2; p.moveTo(a,o.bottomFt);p.lineTo(a,o.bottomFt+o.heightFt);p.lineTo(b,o.bottomFt+o.heightFt);p.lineTo(b,o.bottomFt);p.closePath();shape.holes.push(p);}const g=new THREE.ShapeGeometry(shape);const pos=g.getAttribute('position'),uv=g.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/(photoMap?w.lengthFt:s.siding==='brick'?32/12:4),pos.getY(i)/(photoMap?w.heightFt:s.siding==='brick'?21.333/12:4));uv.needsUpdate=true;return g;},[w,s.siding,!!photoMap]);
 useEffect(()=>()=>geo.dispose(),[geo]);
 const ux=(w.to[0]-w.from[0])/w.lengthFt,uz=(w.to[1]-w.from[1])/w.lengthFt;const sign=(uz*w.outward[0]-ux*w.outward[1])>0?-1:1;
 // local +Z points toward/out of the facade according to winding.
 const outward=sign,angle=-Math.atan2(uz,ux),run=s.roofDepthFt+s.soffitFt,rise=run*s.roofPitch/12;
 const roofMap=useMemo(()=>{const t=tileTexture('shingle',s.roofColor);t.repeat.set(w.lengthFt/(4*13.125/12),Math.hypot(run,rise)/(8*5.625/12));return t;},[w.lengthFt,run,rise,s.roofColor]);useEffect(()=>()=>roofMap.dispose(),[roofMap]);
 return <group name={'house-context-edge-'+w.edgeIndex} position={[w.from[0]-center[0],0,w.from[1]-center[1]]} rotation={[0,angle,0]}>
 <mesh geometry={geo} receiveShadow castShadow><meshStandardMaterial map={photoMap??map} side={THREE.DoubleSide} roughness={.92}/></mesh>
 {w.openings.map((o,i)=><group key={i} position={[o.stationFt,o.bottomFt+o.heightFt/2,0]}><mesh><boxGeometry args={[o.widthFt,o.heightFt,.075]}/><meshStandardMaterial color={o.kind==='window'?'#607b90':'#625c53'} metalness={o.kind==='window'?.35:0} roughness={.35}/></mesh>{[-1,1].map(d=><group key={d}><mesh position={[d*o.widthFt/2,0,0]}><boxGeometry args={[.12,o.heightFt+.12,.12]}/><meshStandardMaterial color="#eeeae0"/></mesh><mesh position={[0,d*o.heightFt/2,0]}><boxGeometry args={[o.widthFt+.12,.12,.12]}/><meshStandardMaterial color="#eeeae0"/></mesh></group>)}{o.kind==='window'?<mesh position={[0,0,-outward*.06]}><boxGeometry args={[.055,o.heightFt,.12]}/><meshStandardMaterial color="#eeeae0"/></mesh>:<><mesh position={[0,o.heightFt*.15,-outward*.065]}><boxGeometry args={[o.widthFt*.76,o.heightFt*.55,.025]}/><meshStandardMaterial color="#586c7c" roughness={.32}/></mesh><mesh position={[o.widthFt*.35,-.1,-outward*.09]}><sphereGeometry args={[.075,10,8]}/><meshStandardMaterial color="#b9af91" metalness={.8}/></mesh></>}</group>)}
 {s.soffitFt>0&&<mesh position={[w.lengthFt/2,w.heightFt-s.fasciaIn/12+.04,-outward*s.soffitFt/2]}><boxGeometry args={[w.lengthFt,.14,s.soffitFt]}/><meshStandardMaterial color={s.soffitColor}/></mesh>}
 <mesh position={[w.lengthFt/2,w.heightFt-s.fasciaIn/24,-outward*s.soffitFt]} castShadow><boxGeometry args={[w.lengthFt,s.fasciaIn/12,.065]}/><meshStandardMaterial color={s.soffitColor} roughness={.55}/></mesh>
 <group position={[w.lengthFt/2,w.heightFt+rise/2,outward*(s.roofDepthFt-s.soffitFt)/2]} rotation={[-outward*Math.atan2(rise,run),0,0]}><mesh castShadow><boxGeometry args={[w.lengthFt,.16,Math.hypot(run,rise)]}/><meshStandardMaterial color={s.roofMaterial==='metal'?s.roofColor:'#ffffff'} map={s.roofMaterial==='shingle'?roofMap:null} roughness={s.roofMaterial==='metal'?.38:.9} metalness={s.roofMaterial==='metal'?.4:0}/></mesh>{s.roofMaterial==='metal'&&Array.from({length:Math.min(80,Math.ceil(w.lengthFt/1.5))},(_,i)=><mesh key={i} position={[-w.lengthFt/2+(i+.5)*w.lengthFt/Math.min(80,Math.ceil(w.lengthFt/1.5)),.095,0]}><boxGeometry args={[.04,.06,Math.hypot(run,rise)]}/><meshStandardMaterial color={s.roofColor} metalness={.4}/></mesh>)}</group>
 </group>;
}
export function HouseContext3D({model,values,center,photoUrl=null,depth,repairUrl}:{repairUrl?:string|null;model:DeckModel;values:Values;center:[number,number];photoUrl?:string|null;depth?:HouseDepth|null}){
 const walls=useMemo(()=>planHouseWalls(model,values),[model,values]),settings=readHouseSettings(values);
 const house=useMemo(()=>readPhotoHouse(values.housePhotoModel),[values.housePhotoModel]);
 const placement=house&&housePlacement(house,model);
 return <group name="concept-measured-house-facades">
  {house&&placement&&<group position={[placement.x-center[0],0,placement.y-center[1]]} rotation={[0,placement.angle,0]}>
   <PhotoHouse3D house={house} photoUrl={photoUrl} repairUrl={repairUrl} depthSign={placement.depthSign} depth={depth}/>
  </group>}
  {walls.filter(w=>!placement||w.edgeIndex!==house?.edge).map(w=><Wall key={w.edgeIndex} wall={w} settings={settings} center={center} photoUrl={photoUrl} facade={values.housePhotoFacade}/>)}
 </group>;
}
