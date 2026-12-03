import {CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,poly,line,text,wrapped,dimension,type ConstructionSheet,type CadLayer} from './constructionCadScene';
import {analyzeSitePlan,designSiteFeatures,parseSitePlan,photoHouseOnSite,type SitePoint} from './propertySitePlan';
import type {ConsultationProject} from './consultationProject';

/** One projected model scale. Distances come from the same geometry as the
 * interactive parcel tool; the boundary source is not a certified survey. */
export function buildPropertySitePlanSheets(project:ConsultationProject):ConstructionSheet[]{
 const site=parseSitePlan(project.values.propertySitePlan);if(!site)return [];
 const geometry=designSiteFeatures(project),review=analyzeSitePlan(site,geometry.features);
 const houses=site.house?[site.house]:photoHouseOnSite(project,site);
 const points=[...site.boundary,...houses.flat(),...review.placed.flatMap(p=>p.points)];
 const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
 const need=Math.max(864*(maxX-minX)/760,864*(maxY-minY)/480,12),scale=[12,24,48,60,96,120,240,480,600,1200,2400,4800,12000,24000,48000,96000,192000,384000].find(n=>n>=need)??Math.ceil(need);
 const f=864/scale,at=(p:SitePoint)=>({x:75+(p.x-minX)*f,y:125+(p.y-minY)*f});
 const sheet:ConstructionSheet={id:'SP101',title:'SITE / PROPERTY AND DESIGN PLAN',scale,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};
 poly(sheet,site.boundary.map(at),'OUTLINE',true);
 for(const house of houses)poly(sheet,house.map(at),'HIDDEN',true);
 const layers:Record<string,CadLayer>={deck:'DECKING',stairs:'STAIRS',roof:'HIDDEN',concrete:'LANDING'};
 for(const p of review.placed)poly(sheet,p.points.map(at),layers[p.kind],true);
 const feet=(x:number)=>`${x.toFixed(2)} ft`;
 // Avoid illegible labels on very detailed parcel rings. Every edge remains
 // in the schedule sheets, which also carry the rule reference.
 if(review.boundary.length<=16)for(const r of review.boundary){const mid=at({x:(r.a.x+r.b.x)/2,y:(r.a.y+r.b.y)/2});text(sheet,mid.x,mid.y-7,`L${r.index+1}`,9,'TAGS',true);if(r.clearance&&r.clearance.distance*f>=20)dimension(sheet,at(r.clearance.from),at(r.clearance.to),0,feet(r.clearance.distance));}
 const x=880;text(sheet,x,126,'PROPERTY / PLAN SOURCE',12,'TITLE',true);wrapped(sheet,x,150,site.source.kind.toUpperCase()+': '+site.source.name+' / '+site.source.date,300,10,14);wrapped(sheet,x,211,site.source.reference,300,9,13);wrapped(sheet,x,273,'Parcel: '+(site.source.parcelId||'not entered'),300,10,14);wrapped(sheet,x,325,'Horizontal lot area: '+Math.round(review.areaSqFt).toLocaleString('en-US')+' sq ft. Boundary and entered requirements require jurisdiction and survey verification.',300,10,14);
 wrapped(sheet,x,405,review.outside.length?'Design outside boundary: '+review.outside.join(', '):'No modeled outline outside the imported boundary.',300,10,14);
 wrapped(sheet,x,480,'Outline = parcel. Dashed = roof / existing house. '+(site.house?'House traced from site reference.':houses.length?'House based on reviewed photo geometry.':'')+' See separate lot line schedule.',300,10,14);
 if(geometry.issues.length)wrapped(sheet,x,550,'Unresolved projection: '+geometry.issues.join(' '),300,9,12);
 const bar=[1,2,5,10,20,50,100,200,500,1000,2000,5000].filter(n=>n*f<=180).pop()??1;line(sheet,{x:75,y:635},{x:75+bar*f,y:635},'DIMENSIONS');text(sheet,75,651,`${bar} ft / 1:${scale}`,9,'NOTES');
 const result=[sheet];const pageSize=10;
 for(let start=0;start<review.boundary.length;start+=pageSize){const s:ConstructionSheet={id:`SP${102+start/pageSize}`,title:'SITE / LOT LINE DISTANCE SCHEDULE',scale:1,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};text(s,70,115,'Horizontal distances (feet) / no claim of legal setback approval',12,'TITLE',true);const columns=[70,125,235,350,520,715];['Edge','Length','Clearance','Nearest feature','Entered distance / status','Rule reference'].forEach((v,i)=>text(s,columns[i],147,v,10,'NOTES',true));for(const [i,r] of review.boundary.slice(start,start+pageSize).entries()){const y=175+i*44;line(s,{x:70,y:y+21},{x:1150,y:y+21},'HIDDEN');text(s,columns[0],y,'L'+(r.index+1),10,'TAGS');text(s,columns[1],y,feet(r.length),10);text(s,columns[2],y,r.clearance?feet(r.clearance.distance):'N/A',10);text(s,columns[3],y,(r.clearance?.feature??'N/A').slice(0,26),9);text(s,columns[4],y,(r.rule?feet(r.rule.feet)+' / ':'')+r.status.replace(/-/g,' '),9);wrapped(s,columns[5],y,r.rule?.reference??'Not entered',410,8,10);}result.push(s);}
 return result;
}
