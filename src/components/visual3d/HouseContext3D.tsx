import {useMemo,useEffect} from 'react';
import * as THREE from 'three';
import type {DeckModel} from '../../lib/deckModel';
import {readHouseSettings,planHouseWalls,type HouseSiding,type HouseWall} from '../../lib/houseContext';
type Values=Record<string,string|number|boolean>;
function sidingMap(style:HouseSiding,color:string){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d')!;x.fillStyle=color;x.fillRect(0,0,256,256);x.strokeStyle='rgba(0,0,0,.18)';x.lineWidth=3;
 if(style==='brick'){for(let r=0;r<4;r++){const y=r*64;x.beginPath();x.moveTo(0,y);x.lineTo(256,y);x.stroke();for(let j=-1;j<3;j++){const u=j*128+(r%2)*64;x.beginPath();x.moveTo(u,y);x.lineTo(u,y+64);x.stroke();}}}
 else if(style==='board-and-batten'){for(let u=0;u<256;u+=64){x.fillStyle='rgba(0,0,0,.16)';x.fillRect(u,0,7,256);x.fillStyle='rgba(255,255,255,.16)';x.fillRect(u+7,0,4,256);}}
 else if(style!=='stucco'){for(let y=0;y<256;y+=64){x.fillStyle='rgba(0,0,0,.20)';x.fillRect(0,y,256,4);x.fillStyle='rgba(255,255,255,.22)';x.fillRect(0,y+4,256,3);}}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}
function Wall({wall:w,settings:s,center}:{wall:HouseWall;settings:ReturnType<typeof readHouseSettings>;center:[number,number]}){
 const geo=useMemo(()=>{const shape=new THREE.Shape();shape.moveTo(0,0);shape.lineTo(w.lengthFt,0);shape.lineTo(w.lengthFt,w.heightFt);shape.lineTo(0,w.heightFt);shape.closePath();for(const o of w.openings){const p=new THREE.Path(),a=o.stationFt-o.widthFt/2,b=o.stationFt+o.widthFt/2; p.moveTo(a,o.bottomFt);p.lineTo(a,o.bottomFt+o.heightFt);p.lineTo(b,o.bottomFt+o.heightFt);p.lineTo(b,o.bottomFt);p.closePath();shape.holes.push(p);}const g=new THREE.ShapeGeometry(shape);const pos=g.getAttribute('position'),uv=g.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/(s.siding==='brick'?1.33:2),pos.getY(i)/(s.siding==='brick'?1:2));uv.needsUpdate=true;return g;},[w,s.siding]);
 const map=useMemo(()=>sidingMap(s.siding,s.sidingColor),[s.siding,s.sidingColor]);useEffect(()=>()=>geo.dispose(),[geo]);useEffect(()=>()=>map.dispose(),[map]);
 const ux=(w.to[0]-w.from[0])/w.lengthFt,uz=(w.to[1]-w.from[1])/w.lengthFt;const sign=(uz*w.outward[0]-ux*w.outward[1])>0?-1:1;
 // local +Z points toward/out of the facade according to winding.
 const outward=sign,angle=-Math.atan2(uz,ux),run=s.roofDepthFt+s.soffitFt,rise=run*s.roofPitch/12;
 return <group name={'house-context-edge-'+w.edgeIndex} position={[w.from[0]-center[0],0,w.from[1]-center[1]]} rotation={[0,angle,0]}>
 <mesh geometry={geo} receiveShadow castShadow><meshStandardMaterial map={map} side={THREE.DoubleSide} roughness={.92}/></mesh>
 {w.openings.map((o,i)=><group key={i} position={[o.stationFt,o.bottomFt+o.heightFt/2,0]}><mesh><boxGeometry args={[o.widthFt,o.heightFt,.075]}/><meshStandardMaterial color={o.kind==='window'?'#607b90':'#625c53'} metalness={o.kind==='window'?.35:0} roughness={.35}/></mesh>{[-1,1].map(d=><group key={d}><mesh position={[d*o.widthFt/2,0,0]}><boxGeometry args={[.12,o.heightFt+.12,.12]}/><meshStandardMaterial color="#eeeae0"/></mesh><mesh position={[0,d*o.heightFt/2,0]}><boxGeometry args={[o.widthFt+.12,.12,.12]}/><meshStandardMaterial color="#eeeae0"/></mesh></group>)}</group>)}
 {s.soffitFt>0&&<mesh position={[w.lengthFt/2,w.heightFt-.07,-outward*s.soffitFt/2]}><boxGeometry args={[w.lengthFt,.14,s.soffitFt]}/><meshStandardMaterial color={s.soffitColor}/></mesh>}
 <group position={[w.lengthFt/2,w.heightFt+rise/2,outward*(s.roofDepthFt-s.soffitFt)/2]} rotation={[-outward*Math.atan2(rise,run),0,0]}><mesh castShadow><boxGeometry args={[w.lengthFt,.16,Math.hypot(run,rise)]}/><meshStandardMaterial color={s.roofColor} roughness={s.roofMaterial==='metal'?.38:.9} metalness={s.roofMaterial==='metal'?.4:0}/></mesh>{s.roofMaterial==='metal'&&Array.from({length:Math.min(80,Math.ceil(w.lengthFt/1.5))},(_,i)=><mesh key={i} position={[-w.lengthFt/2+(i+.5)*w.lengthFt/Math.min(80,Math.ceil(w.lengthFt/1.5)),.095,0]}><boxGeometry args={[.04,.06,Math.hypot(run,rise)]}/><meshStandardMaterial color={s.roofColor} metalness={.4}/></mesh>)}</group>
 </group>;
}
export function HouseContext3D({model,values,center}:{model:DeckModel;values:Values;center:[number,number]}){const walls=useMemo(()=>planHouseWalls(model,values),[model,values]),settings=readHouseSettings(values);return <group name="concept-measured-house-facades">{walls.map(w=><Wall key={w.edgeIndex} wall={w} settings={settings} center={center}/>)}</group>;}
