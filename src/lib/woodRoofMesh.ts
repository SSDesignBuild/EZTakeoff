import {BufferGeometry,ClampToEdgeWrapping,DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,RGBAFormat,ShapeUtils,SRGBColorSpace,UnsignedByteType,Vector2,Vector3} from 'three';
import type {WoodSolid} from './woodRoofModel';
/** Triangulate each planar face in its own coordinate system, retaining
 * concave bearing-seat cuts. A triangle fan would fill in the notches. */
export function woodPartTriangles(part:WoodSolid):number[][]{
 const vertices=part.vertices.map(v=>new Vector3(...v));const triangles:number[][]=[];
 for(const face of part.faces){if(face.length<3)continue;const origin=vertices[face[0]],n=new Vector3();for(let i=0;i<face.length;i++)n.add(new Vector3().crossVectors(vertices[face[i]].clone().sub(origin),vertices[face[(i+1)%face.length]].clone().sub(origin)));if(n.lengthSq()<1e-14)continue;n.normalize();
 const u=vertices[face[1]].clone().sub(origin).normalize(),v=new Vector3().crossVectors(n,u).normalize();const polygon=face.map(i=>{const p=vertices[i].clone().sub(origin);return new Vector2(p.dot(u),p.dot(v));});
 for(const t of ShapeUtils.triangulateShape(polygon,[])){const ids=t.map(i=>face[i]);const normal=new Vector3().crossVectors(vertices[ids[1]].clone().sub(vertices[ids[0]]),vertices[ids[2]].clone().sub(vertices[ids[0]]));if(normal.dot(n)<0)[ids[1],ids[2]]=[ids[2],ids[1]];triangles.push(ids);}}
 const volume=triangles.reduce((n,[a,b,c])=>n+vertices[a].dot(new Vector3().crossVectors(vertices[b],vertices[c]))/6,0);if(volume<0)for(const t of triangles)[t[1],t[2]]=[t[2],t[1]];return triangles;
}
export function woodSolidGeometry(part:WoodSolid){const g=new BufferGeometry(),positions=woodPartTriangles(part).flatMap(t=>t.flatMap(i=>part.vertices[i]));g.setAttribute('position',new Float32BufferAttribute(positions,3));g.computeVertexNormals();g.computeBoundingSphere();return g;}

/** Physical member UVs follow the long axis. A small per-ply phase preserves
 * visual separation without moving structural geometry or introducing gaps. */
const ceilingBoard=(p:WoodSolid)=>p.kind==='ceiling'&&p.description.toLowerCase().includes('tongue-and-groove');
const grainPart=(p:WoodSolid)=>ceilingBoard(p)||['post','beam','ridge','transfer-beam','king-post','rafter','ledger','roof-blocking','brace','gable-detail','ceiling-backing','rake-backing'].includes(p.kind)||((p.kind==='post-wrap'||p.kind==='beam-wrap')&&p.description.startsWith('CEDAR'));

export function woodGrainTexture(boardFace=false){
 const width=512,height=128,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++){
  const edge=Math.min(y,height-1-y)/(height-1);
  // The grain map gives the measured reveal a readable shadow at viewing distance.
  const reveal=boardFace?108*Math.max(0,1-edge/.056)**1.4:0;
  for(let x=0;x<width;x++){
   const t=y+1.7*Math.sin(x/73)+.9*Math.sin(x/19);
   const grain=boardFace?17*Math.sin(t*.24)+7*Math.sin(t*.077+x*.013):0;
   const tone=Math.round(231+10*Math.sin(t*.36)+6*Math.sin(t*2.1+x*.01)+3*Math.sin(x*79+y*31)+grain-reveal);
   const index=(y*width+x)*4;
   data[index]=data[index+1]=data[index+2]=Math.max(boardFace?96:194,Math.min(255,tone));
   data[index+3]=255;
  }
 }
 const texture=new DataTexture(data,width,height,RGBAFormat,UnsignedByteType);
 texture.wrapS=RepeatWrapping;
 texture.wrapT=boardFace?ClampToEdgeWrapping:RepeatWrapping;
 texture.colorSpace=SRGBColorSpace;
 texture.anisotropy=4;
 texture.generateMipmaps=true;
 texture.minFilter=LinearMipmapLinearFilter;
 texture.magFilter=LinearFilter;
 texture.needsUpdate=true;
 return texture;
}

/** Batch static opaque pieces without altering geometry or part attribution. */
export function woodSolidBatches(parts:WoodSolid[]){
 const groups=new Map<string,{parts:WoodSolid[];color:string;metal:boolean;transparent:boolean;opacity:number;grain:boolean;boardFace:boolean}>();
 for(const p of parts){
  const transparent=p.kind==='polycarbonate'||(p.kind==='gable-infill'&&['screen','fixed-glazing'].includes(p.section));
  const opacity=p.kind==='gable-infill'&&p.section==='fixed-glazing'?.26:p.kind==='polycarbonate'?.78:transparent?.58:1;
  const metal=['gutter-cap','roof-panel','gutter','downspout','downspout-strap'].includes(p.kind);
  const grain=grainPart(p),boardFace=ceilingBoard(p);
  const key=transparent?p.id:`wood:${p.color}:${metal}:${grain}:${boardFace}`;
  let group=groups.get(key);
  if(!group){group={parts:[],color:p.color,metal,transparent,opacity,grain,boardFace};groups.set(key,group);}
  group.parts.push(p);
 }
 return [...groups].map(([key,{parts,...appearance}])=>{
  const positions:number[]=[],uvs:number[]=[],tones:number[]=[];
  for(const part of parts){
   const low=[0,1,2].map(i=>Math.min(...part.vertices.map(v=>v[i])));
   const extent=[0,1,2].map(i=>Math.max(...part.vertices.map(v=>v[i]))-low[i]);
   const phase=(Number(part.id.match(/\d+$/)?.[0]??0)*.381966)%1;
   let axis=extent.indexOf(Math.max(...extent));
   if(appearance.boardFace){
    // A sloped board is a profile extruded from vertex 0 to vertex 6.
    // Flat boards use the measured run length, including segments cut at posts.
    const run=part.vertices.length===12?part.vertices[6].map((v,i)=>Math.abs(v-part.vertices[0][i])):extent.map(value=>-Math.abs(value-part.lengthFt));
    axis=run[0]>=run[2]?0:2;
   }
   const others=[0,1,2].filter(i=>i!==axis);
   const boardTone=.96+.065*Math.sin(Math.round(low[2-axis]*768)*.456234);
   for(const triangle of woodPartTriangles(part)){
    const [a,b,c]=triangle.map(i=>new Vector3(...part.vertices[i]));
    const normal=b.sub(a).cross(c.sub(a));
    const cross=[Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)];
    const side=appearance.boardFace?2-axis:cross[others[0]]>cross[others[1]]?others[1]:others[0];
    for(const i of triangle){
     const point=part.vertices[i];
     positions.push(...point);
     uvs.push(point[axis]/4+phase,appearance.boardFace?(point[side]-low[side])/Math.max(extent[side],Number.EPSILON):point[side]*2+phase);
     if(appearance.boardFace)tones.push(boardTone,boardTone,boardTone);
    }
   }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  if(appearance.boardFace)geometry.setAttribute('color',new Float32BufferAttribute(tones,3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return {key,geometry,...appearance,partIds:parts.map(p=>p.id)};
 });
}
