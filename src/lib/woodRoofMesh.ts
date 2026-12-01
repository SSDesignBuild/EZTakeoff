import {BufferGeometry,Float32BufferAttribute,ShapeUtils,Vector2,Vector3} from 'three';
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

/** Batch static opaque pieces without altering geometry or part attribution. */
export function woodSolidBatches(parts:WoodSolid[]){
 const groups=new Map<string,{parts:WoodSolid[];color:string;metal:boolean;transparent:boolean}>();
 for(const p of parts){const transparent=p.kind==='polycarbonate',metal=p.kind==='roof-panel'||p.kind==='gutter'||p.kind==='downspout',key=transparent?p.id:`wood:${p.color}:${metal}`;let g=groups.get(key);if(!g){g={parts:[],color:p.color,metal,transparent};groups.set(key,g);}g.parts.push(p);}
 return [...groups].map(([key,g])=>{const positions:number[]=[];for(const p of g.parts)for(const t of woodPartTriangles(p))for(const i of t)for(const v of p.vertices[i])positions.push(v);const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();return {key,geometry,color:g.color,metal:g.metal,transparent:g.transparent,partIds:g.parts.map(p=>p.id)};});
}
