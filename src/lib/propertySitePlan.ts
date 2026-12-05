import type {ConsultationProject} from './consultationProject';
import type {DeckPoint} from './types';
import {buildDeckModel,buildLowerTierDeckModel} from './deckModel';
import {planStairFootprints} from './stairPlanGeometry';
import {planSiteConcrete,siteConcreteStairLandings} from './siteConcrete';
import {planRenaissanceCoverWalls} from './renaissanceCoverWallLayout';
import {planStudioWoodRoof} from './studioWoodRoof';
import {segmentInWoodSurface} from './studioWoodRoof';
import {housePlacement,readPhotoHouse} from './photoHouseModel';
export type SitePoint=DeckPoint;
export type SiteSource={kind:'county-gis'|'survey'|'manual';name:string;date:string;reference:string;parcelId:string;address:string};
export type SitePlan={version:1;boundary:SitePoint[];source:SiteSource;origin?:[number,number];placement:{x:number;y:number;degrees:number};rules:Record<string,{feet:number;reference:string}>;house?:SitePoint[];houseLookupDismissed?:boolean;houseReference?:string};
export type SiteFeature={id:string;label:string;points:SitePoint[];kind:'deck'|'stairs'|'roof'|'concrete'};
const EPS=1e-7;
const cross=(a:SitePoint,b:SitePoint,c:SitePoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const distance=(a:SitePoint,b:SitePoint)=>Math.hypot(a.x-b.x,a.y-b.y);
export const edges=(p:readonly SitePoint[])=>p.map((a,i)=>[a,p[(i+1)%p.length]] as const);
const area=(p:readonly SitePoint[])=>Math.abs(edges(p).reduce((s,[a,b])=>s+a.x*b.y-a.y*b.x,0)/2);
const nearSeg=(p:SitePoint,a:SitePoint,b:SitePoint)=>{const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;const t=d>0?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/d)):0;const q={x:a.x+t*dx,y:a.y+t*dy};return {distance:distance(p,q),point:q};};
const on=(a:SitePoint,b:SitePoint,p:SitePoint)=>nearSeg(p,a,b).distance<EPS;
export function segmentsMeet(a:SitePoint,b:SitePoint,c:SitePoint,d:SitePoint){return (((cross(a,b,c)>EPS&&cross(a,b,d)<-EPS)||(cross(a,b,c)<-EPS&&cross(a,b,d)>EPS))&&((cross(c,d,a)>EPS&&cross(c,d,b)<-EPS)||(cross(c,d,a)<-EPS&&cross(c,d,b)>EPS)))||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);}
export function validateBoundary(raw:unknown):SitePoint[]{if(!Array.isArray(raw)||raw.length<3||raw.length>1025)throw Error('Choose a simple parcel or surveyed polygon with 3–1024 vertices.');const pts=raw.map(p=>{if(!p||typeof p.x!=='number'||typeof p.y!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.max(Math.abs(p.x),Math.abs(p.y))>100000)throw Error('Invalid boundary coordinate. Use local feet or WGS84 GeoJSON.');return {x:p.x,y:p.y};});if(distance(pts[0],pts[pts.length-1])<EPS)pts.pop();if(pts.length<3||area(pts)<.1||edges(pts).some(([a,b])=>distance(a,b)<EPS))throw Error('Parcel ring has zero area or duplicate adjacent vertices.');const e=edges(pts);for(let i=0;i<e.length;i++)for(let j=i+1;j<e.length;j++)if(j!==i+1&&!(i===0&&j===e.length-1)&&segmentsMeet(...e[i],...e[j]))throw Error('Self-intersecting parcel rings are not supported.');return pts;}
/** WGS84 ECEF -> local east/south feet, for a single parcel. Horizontal plan distances, not survey coordinates. */
export function wgs84ToLocal(lon:number,lat:number,origin:[number,number]):SitePoint{const rad=Math.PI/180;const e2=.0066943799901413165,a=6378137;const xyz=(l:number,p:number)=>{l*=rad;p*=rad;const N=a/Math.sqrt(1-e2*Math.sin(p)**2);return [N*Math.cos(p)*Math.cos(l),N*Math.cos(p)*Math.sin(l),N*(1-e2)*Math.sin(p)];};const q=xyz(lon,lat),o=xyz(...origin),d=q.map((v,i)=>v-o[i]),L=origin[0]*rad,P=origin[1]*rad;return {x:(-Math.sin(L)*d[0]+Math.cos(L)*d[1])/.3048,y:(Math.sin(P)*Math.cos(L)*d[0]+Math.sin(P)*Math.sin(L)*d[1]-Math.cos(P)*d[2])/.3048};}
const txt=(v:unknown,max=180)=>typeof v==='string'||typeof v==='number'?String(v).slice(0,max):'';
export type ParcelChoice={feature:unknown;label:string;id:string;address:string};
function parcelSiteAddress(p:Record<string,unknown>){
 const formatted=txt(p.SITE_ADDR??p.SITUS_ADDRESS??p.ADDRESS??p.address??p.PROPERTY_ADDRESS??p.PROP_ADDR??p.STREET_ADDRESS??p.SITUS??p.PROPADDR??p.SITEADDRESS??p.SITUSADDR??p.SITEADDRESS1);
 if(formatted)return formatted;
 const street=txt(p.STREETADDRESS??p.FormattedLocation??p.PropAddr).trim();
 if(!street)return '';
 const city=txt(p.LocationCity??p.PropCity??p.CITY).trim();
 const zip=txt(p.LocationZip??p.PropZip??p.ZIP).trim();
 const suppliedState=txt(p.LocationState??p.PropState??p.SITE_STATE).trim();
 const state=suppliedState||(/^3(?:7\d|8[0-5])\d{2}(?:-\d{4})?$/.test(zip)?'TN':'');
 return [street,city,state,zip].filter(Boolean).join(' ');
}
export function parcelChoices(input:unknown,query=''):ParcelChoice[]{
 const obj=input as any;
 const features=obj?.type==='FeatureCollection'?obj.features:obj?.type==='Feature'?[obj]:obj?.type==='Polygon'?[{geometry:obj,properties:{}}]:[];
 if(!Array.isArray(features)||features.length>200000)throw Error('Import a GeoJSON FeatureCollection for one county or smaller area.');
 const q=query.trim().toLowerCase(),matches:ParcelChoice[]=[];
 for(let i=0;i<features.length&&matches.length<50;i++){
  const f=features[i];
  if(f?.geometry?.type!=='Polygon'&&f?.geometry?.type!=='MultiPolygon')continue;
  const p=f.properties??{},id=txt(p.GISLINK??p.PARCELID??p.ParcelID??p.ParID??p.parcel_id??p.PIN??f.id??i),address=parcelSiteAddress(p);
  if(q&&!id.toLowerCase().includes(q)&&!address.toLowerCase().includes(q))continue;
  matches.push({feature:f,label:[address,id].filter(Boolean).join(' · '),id,address});
 }return matches;
}
export function importParcel(choice:ParcelChoice,source:SiteSource):SitePlan{const g=(choice.feature as any)?.geometry;const rings=g?.type==='MultiPolygon'?(g.coordinates?.length===1?g.coordinates[0]:null):g?.coordinates;if(!Array.isArray(rings)||rings.length!==1)throw Error('Select one contiguous parcel without holes; use a surveyed boundary for complex lots.');const ring=rings[0];if(!Array.isArray(ring)||ring.length<4||ring.length>1025||!ring.every((p:any)=>Array.isArray(p)&&typeof p[0]==='number'&&typeof p[1]==='number'&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85))throw Error('Expected WGS84 longitude/latitude GeoJSON (EPSG:4326).');const origin=[ring[0][0],ring[0][1]] as [number,number];const boundary=validateBoundary(ring.map((p:number[])=>wgs84ToLocal(p[0],p[1],origin)));if(Math.max(...boundary.map(p=>Math.hypot(p.x,p.y)))>10000)throw Error('Parcel extent is too large for local plan measurement; select a smaller survey area.');return {version:1,boundary,origin,source:{...source,parcelId:choice.id,address:choice.address||source.address},placement:{x:boundary.reduce((n,p)=>n+p.x,0)/boundary.length,y:boundary.reduce((n,p)=>n+p.y,0)/boundary.length,degrees:0},rules:{}};}
export function parseSitePlan(raw:unknown):SitePlan|null{try{const s=typeof raw==='string'?JSON.parse(raw):raw as any;if(s?.version!==1||!s.source||!['county-gis','survey','manual'].includes(s.source.kind))return null;const boundary=validateBoundary(s.boundary);if(!s.placement||!['x','y','degrees'].every(k=>typeof s.placement[k]==='number'&&Number.isFinite(s.placement[k])))return null;const rules:SitePlan['rules']={};for(const [k,v] of Object.entries(s.rules??{})){const r=v as any;if(/^\d+$/.test(k)&&Number(k)<boundary.length&&typeof r.feet==='number'&&Number.isFinite(r.feet)&&r.feet>=0&&r.feet<=10000&&typeof r.reference==='string'&&r.reference.trim())rules[k]={feet:r.feet,reference:r.reference.slice(0,250)};}if(Math.abs(s.placement.x)>100000||Math.abs(s.placement.y)>100000)return null;const source:SiteSource={kind:s.source.kind,name:txt(s.source.name),date:txt(s.source.date,30),reference:txt(s.source.reference,250),parcelId:txt(s.source.parcelId),address:txt(s.source.address)};if(!source.name.trim()||!source.reference.trim()||!source.date.trim())return null;const house=s.house?validateBoundary(s.house):undefined;const origin=Array.isArray(s.origin)&&s.origin.length===2&&s.origin.every((x:unknown)=>typeof x==='number'&&Number.isFinite(x))&&Math.abs(s.origin[0])<=180&&Math.abs(s.origin[1])<=85?s.origin as [number,number]:undefined;return {version:1,boundary,source,origin,house,...(s.houseLookupDismissed===true?{houseLookupDismissed:true}:{}),houseReference:house&&typeof s.houseReference==='string'?txt(s.houseReference,400):undefined,placement:{x:s.placement.x,y:s.placement.y,degrees:s.placement.degrees%360},rules};}catch{return null;}}
export function transformSitePoint(p:SitePoint,t:SitePlan['placement']):SitePoint{const r=t.degrees*Math.PI/180;return {x:t.x+p.x*Math.cos(r)-p.y*Math.sin(r),y:t.y+p.x*Math.sin(r)+p.y*Math.cos(r)};}
export function sitePointOnDrawing(p:SitePoint,t:SitePlan['placement']):SitePoint{
 const x=p.x-t.x,y=p.y-t.y,r=t.degrees*Math.PI/180;
 return {x:x*Math.cos(r)+y*Math.sin(r),y:y*Math.cos(r)-x*Math.sin(r)};
}
/** Center the selected deck attachment edge on a mapped facade, with the deck outside the house. */
export function alignDesignToHouse(deck:SitePoint[],deckEdge:number,house:SitePoint[],wall:number):SitePlan['placement'] {
 const edge=(polygon:SitePoint[],index:number)=>{
  if(!Number.isInteger(index)||index<0||index>=polygon.length||polygon.length<3)throw Error('Select a mapped wall and a deck attachment edge.');
  const a=polygon[index],b=polygon[(index+1)%polygon.length];
  if(Math.hypot(b.x-a.x,b.y-a.y)<.1)throw Error('The selected wall is too short.');
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle:Math.atan2(b.y-a.y,b.x-a.x)};
 };
 const winding=(points:SitePoint[])=>Math.sign(edges(points).reduce((sum,[a,b])=>sum+a.x*b.y-b.x*a.y,0));
 const source=edge(deck,deckEdge),target=edge(house,wall);
 const turn=target.angle-source.angle+(winding(deck)===winding(house)?Math.PI:0);
 const degrees=Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI;
 const center=transformSitePoint(source,{x:0,y:0,degrees});
 return {x:target.x-center.x,y:target.y-center.y,degrees};
}
/** Keep existing buildings separate from proposed work in the setback schedule. */
export function photoHouseOnSite(project:ConsultationProject,site:SitePlan){
 const house=readPhotoHouse(project.values.housePhotoModel);
 const placed=house&&housePlacement(house,buildDeckModel(project.values));
 return placed?.footprints.map(polygon=>polygon.map(p=>transformSitePoint(p,site.placement)))??[];
}
export function designSiteFeatures(project:ConsultationProject){const values=project.values,main=buildDeckModel(values),lower=buildLowerTierDeckModel(values),features:SiteFeature[]=[],issues:string[]=[];const add=(id:string,label:string,kind:SiteFeature['kind'],points:SitePoint[])=>{if(points.length>=3)features.push({id,label,kind,points});};[main,...(lower?[lower]:[])].forEach((m,i)=>{add('deck-'+i,i?'Lower deck':'Main deck','deck',m.points);for(const s of planStairFootprints(m))add('stair-'+i+'-'+s.sourceIndex,'Stairs '+(s.sourceIndex+1),'stairs',s.corners);});const concrete=planSiteConcrete(values);for(const a of concrete.areas)add('concrete-'+a.id,a.name,'concrete',a.points);if(values.stairLandingSurface==='bare-ground')for(const a of siteConcreteStairLandings(values))add(a.id,a.name,'concrete',a.points);if(!concrete.canQuantify)issues.push('Concrete layout needs review; not all drawn areas may be included.');if(project.coverFamily!=='none'){const c=planRenaissanceCoverWalls(main,project,[0,0],Math.max(.35,Math.min(26,Number(values.deckHeight??5))));const x=c.xMid-c.plan.roofWidthFt/2,y=c.theoreticalBack-c.plan.rearOverhangFt,w=c.plan.roofWidthFt,d=c.plan.roofProjectionFt;add('renaissance-roof','Aluminum roof projection','roof',[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}]);if(c.issues.length)issues.push('Aluminum roof/enclosure has design review items.');}const wood=planStudioWoodRoof(project);if(wood){if(wood.model?.faces.length)for(const f of wood.model.faces)add(f.id,'Wood roof projection','roof',f.corners.map(v=>({x:v[0],y:v[2]})));else issues.push('Wood roof projection unresolved: footprint review incomplete.');}return {features,issues};}
function clearance(a:SitePoint,b:SitePoint,p:SitePoint,q:SitePoint){if(segmentsMeet(a,b,p,q)){const endpoint=[p,q].find(v=>on(a,b,v))??[a,b].find(v=>on(p,q,v));if(endpoint)return {distance:0,from:endpoint,to:endpoint};const dx=b.x-a.x,dy=b.y-a.y,ex=q.x-p.x,ey=q.y-p.y,den=dx*ey-dy*ex,t=Math.abs(den)>EPS?((p.x-a.x)*ey-(p.y-a.y)*ex)/den:0;const at={x:a.x+t*dx,y:a.y+t*dy};return {distance:0,from:at,to:at};}const c=[{...nearSeg(p,a,b),from:p},{...nearSeg(q,a,b),from:q},{...nearSeg(a,p,q),from:a,reverse:true},{...nearSeg(b,p,q),from:b,reverse:true}].sort((a,b)=>a.distance-b.distance)[0];return {distance:c.distance,from:'reverse'in c?c.point:c.from,to:'reverse'in c?c.from:c.point};}
export function analyzeSitePlan(plan:SitePlan,features:readonly SiteFeature[]){const placed=features.map(f=>({...f,points:f.points.map(p=>transformSitePoint(p,plan.placement))}));const outside=placed.filter(f=>edges(f.points).some(([a,b])=>!segmentInWoodSurface(plan.boundary,a,b)));const boundary=edges(plan.boundary).map(([a,b],i)=>{let best:{distance:number;from:SitePoint;to:SitePoint;feature:string}|null=null;for(const f of placed){for(const [p,q] of edges(f.points)){const d=clearance(a,b,p,q);if(!best||d.distance<best.distance)best={...d,feature:f.label};}}const rule=plan.rules[String(i)];return {index:i,a,b,length:distance(a,b),clearance:best,rule,status:!best?'unmeasured':outside.length?'outside':!rule?'rule-not-entered':best.distance+EPS<rule.feet?'below-rule':'meets-entered-distance'};});return {placed,outside:outside.map(f=>f.label),boundary,areaSqFt:area(plan.boundary)};}
