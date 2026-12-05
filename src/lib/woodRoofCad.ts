import {cadScheduleText} from './cadScheduleText';
import {planWoodRoof,woodScheduleKey,type WoodValues,type WoodSolid,type WoodPoint,type WoodRoofPlan} from './woodRoofModel';
import {CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,dimension,text,rect,wrapped,poly,line,cadFeet,type CadLayer,type CadPoint,type ConstructionDrawingSet,type ConstructionSheet} from './constructionCadScene';
import {readWoodLayers} from './woodRoofLayers';
import {woodRoomSetbacks} from './woodPartialRoom';
import {woodRunEntry,type WoodGableOpening} from './woodRoofCoordination';
import {screenRunPieces,screenEntriesForRun,screenEndReceivers} from './screenWallScope';
import {wallChairRail,wallTreatment,wallKickHeightFt,wallUprights} from './enclosurePerimeter';
import {dolceScreenStyleSetout,planDolceScreenProfile} from './renaissanceDetailGeometry';
import {eliteWallSections} from './eliteSunroomStudio';
import {sunroomMainTopFt,sunroomUprightMembers,sunroomWindowOpenings,sunroomKickHeightFt} from './sunroomSectionGeometry';
const layer=(p:WoodSolid):CadLayer=>p.kind==='footing'?'FOOTINGS':p.kind==='sheathing'||p.kind==='roof-cover'||p.kind==='roof-panel'?'DECKING':p.kind==='purlin'||p.kind==='roof-blocking'?'FINISH_SUPPORT':(p.kind==='post'||p.kind==='king-post')?'POSTS':p.kind==='beam'||p.kind==='ridge'||p.kind==='transfer-beam'?'BEAMS':p.kind==='rafter'?'JOISTS':p.kind==='gable-detail'?'RIMS':'OUTLINE';
const scales=[12,16,24,32,48,64,96,128,192];
function sheet(id:string,title:string,scale:number):ConstructionSheet{
 const s:ConstructionSheet={id,title,scale,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,entities:[]};
 rect(s,24,24,1176,744,'TITLE');rect(s,24,704,1176,64,'TITLE');
 text(s,40,51,title,Math.min(19,1120/(Math.max(1,title.length)*.6)),'TITLE',true);text(s,40,71,'WOOD ROOF | FRAMING AND ASSEMBLY DETAILS',10,'TITLE',true);
 text(s,40,727,'S&S DESIGN BUILD / EZTAKEOFF',14,'TITLE',true);text(s,40,747,'Dimensions in feet and inches. Refer to member and connection schedules.',10);
 text(s,1176,728,id,14,'TITLE',true,'right');text(s,1176,747,`${scale===1?'Schedule / NTS':`Scale 1:${scale}`} | 17 x 11 in`,10,'TITLE',false,'right');return s;
}
const chooseScale=(w:number,h:number)=>scales.find(n=>864*w/n<=1030&&864*h/n<=490)??384;
export function buildWoodRoofReviewDrawings(values:WoodValues,model?:WoodRoofPlan,contextIssues:string[]=[]):ConstructionDrawingSet{
 const m=model??planWoodRoof(values),sheets:ConstructionSheet[]=[];const parts=m.parts.filter(p=>['post','beam','ridge','transfer-beam','king-post','rafter','ledger','roof-blocking','purlin','gable-infill','gable-detail','existing-bearing','brace','rake-backing','ceiling-backing'].includes(p.kind));const issues=[...new Set([...m.issues,...contextIssues])];
 const nails=m.sheathingFasteners.length?m.sheathingFasteners:m.proposedSheathingFasteners;const proposedNails=!m.sheathingFasteners.length&&nails.length>0;
 const project=(v:WoodPoint,axis:'plan'|'front'|'side'):CadPoint=>axis==='plan'?{x:v[0],y:v[2]}:axis==='front'?{x:v[0],y:-v[1]}:{x:v[2],y:-v[1]};
 function draw(id:string,title:string,axis:'plan'|'front'|'side',selected:WoodSolid[],withFootprint=false,openings:WoodGableOpening[]=[]){
  if(!selected.length)return;let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
  for(const outline of [...selected.map(solid=>solid.vertices),...openings.map(opening=>opening.outline)])for(const v of outline){const p=project(v,axis);loX=Math.min(loX,p.x);hiX=Math.max(hiX,p.x);loY=Math.min(loY,p.y);hiY=Math.max(hiY,p.y);}
  const scale=chooseScale(hiX-loX,hiY-loY),f=864/scale;
  const s=sheet(id,title,scale),map=(p:CadPoint):CadPoint=>({x:90+(p.x-loX)*f,y:125+(p.y-loY)*f});
  // Project every actual solid edge, deduplicating coincident projected edges
  // per part. These are coordination wireframes, not hidden-line/shop drawings.
  for(const p of selected){if(axis==='plan'&&['roof-panel','roof-cover','polycarbonate','sheathing','ceiling','soffit'].includes(p.kind)){const q=p.vertices.map(v=>project(v,axis)),a=Math.min(...q.map(v=>v.x)),b=Math.max(...q.map(v=>v.x)),c=Math.min(...q.map(v=>v.y)),d=Math.max(...q.map(v=>v.y));s.entities.push({type:'polyline',points:[map({x:a,y:c}),map({x:b,y:c}),map({x:b,y:d}),map({x:a,y:d})],closed:true,layer:layer(p),sourcePartId:p.id,graphicRole:'part-outline'});if(id!=='W-SH2'&&(b-a)*f>45&&(d-c)*f>14)text(s,map({x:(a+b)/2,y:(c+d)/2}).x,map({x:(a+b)/2,y:(c+d)/2}).y,p.id.replace(/^WL?-/,''),7,'TAGS',false,'center');continue;}const edges=new Set<string>();for(const face of p.faces)for(let i=0;i<face.length;i++){const a=map(project(p.vertices[face[i]],axis)),b=map(project(p.vertices[face[(i+1)%face.length]],axis));if(Math.hypot(a.x-b.x,a.y-b.y)<1e-6)continue;const key=[`${a.x.toFixed(5)},${a.y.toFixed(5)}`,`${b.x.toFixed(5)},${b.y.toFixed(5)}`].sort().join('/');if(edges.has(key))continue;edges.add(key);s.entities.push({type:'line',a,b,layer:layer(p),sourcePartId:p.id,graphicRole:'part-outline'});}}
  if(id==='W-SH2'){
   for(const nail of nails)s.entities.push({type:'circle',center:map(project(nail.at,'plan')),radius:.85,layer:'HARDWARE',sourceConnectionId:nail.id,sourcePartId:nail.panelId,graphicRole:'connection-location'});
   text(s,40,100,`${nails.length} individual stations | 3/8 in panel-edge inset | ${proposedNails?'Proposed fastening schedule':'supplied current schedule'}`,10);
  }
  if(id==='W-01'){
   const details=[
    {kind:'rafter-bearing',mark:'R',label:'Rafter bearing ties / connectors',sku:m.config.rafterSku,radius:2.2},
    {kind:'beam-post',mark:'B',label:'Beam/post connectors',sku:m.config.beamPostSku,radius:3.4},
    {kind:'post-base',mark:'P',label:'Post bases',sku:m.config.postBaseSku,radius:4.5},
    {kind:'existing-bearing',mark:'E',label:'Existing bearing connections',sku:String(values.woodReceiverHardwareSku??''),radius:3.8},
    {kind:'transfer-bearing',mark:'T',label:'Reviewed transfer bearings',sku:'',radius:3.8},
   ];
   const recorded=m.config.scheduleKey===woodScheduleKey(values)||
    String(values.woodProposalScheduleKey??'')===woodScheduleKey(values);
   const summary=details.flatMap(detail=>{
    const contacts=m.contacts.filter(contact=>contact.kind===detail.kind);
    for(const contact of contacts){
     const center=map(project(contact.at,'plan'));
     s.entities.push({type:'circle',center,radius:detail.radius,layer:'HARDWARE',
      sourceConnectionId:contact.id,graphicRole:'connection-location'});
     if(detail.mark!=='R')text(s,center.x+5,center.y-5,detail.mark,6,'TAGS',true);
    }
    return contacts.length?[detail.mark+' '+detail.label+' ('+contacts.length+')'+
      (recorded&&detail.sku?' '+detail.sku:'')]:[];
   });
   wrapped(s,40,642,summary.join('  |  '),1130,8,9);
  }
  if(withFootprint&&axis==='plan'){for(const roof of m.faces)poly(s,roof.corners.map(v=>map(project(v,axis))),'HIDDEN',true);}
  for(const opening of openings){
   const outline=opening.outline.map(v=>map(project(v,axis)));
   if(opening.infill==='open'||opening.infill==='follow-wall')poly(s,outline,'HIDDEN',true);
   const center=outline.reduce((sum,point)=>({x:sum.x+point.x/outline.length,y:sum.y+point.y/outline.length}),{x:0,y:0});
   const label=opening.id.split(':').slice(1).join(' ').replace(/-/g,' ').toUpperCase();
   const finish=opening.infill==='fixed-glazing'?'fixed window':opening.infill.replace(/-/g,' ');
   text(s,center.x,center.y,`${label} / ${finish}`,8,'TAGS',true,'center');
  }
  dimension(s,map({x:loX,y:hiY}),map({x:hiX,y:hiY}),22);dimension(s,map({x:loX,y:loY}),map({x:loX,y:hiY}),22);
  if(selected.length===1&&selected[0].kind==='rafter'){
   const r=selected[0],bearings=m.contacts.filter(c=>c.kind==='rafter-bearing'&&c.partIds.includes(r.id));
   const ordered=bearings.map(c=>({id:c.id,point:map(project(c.at,axis))})).sort((a,b)=>a.point.x-b.point.x),contactPts=ordered.map(c=>c.point);
   for(let i=0;i<contactPts.length;i++){const pt=contactPts[i];s.entities.push({type:'circle',center:pt,radius:3,layer:'HARDWARE',sourceConnectionId:ordered[i].id,graphicRole:'connection-location'});}
   if(contactPts.length>1){const flat=hiY;dimension(s,{x:contactPts[0].x,y:map({x:loX,y:flat}).y},{x:contactPts[contactPts.length-1].x,y:map({x:loX,y:flat}).y},44);}
   text(s,40,632,`Rafter ${r.id} | modeled long-point stock length ${cadFeet(r.lengthFt*12)}`,11,'TAGS',true);
   text(s,40,648,'Bearing indicators identify measured contact stations; connector and cut specifications are separate.',9);
  }
  if(selected.some(p=>p.kind==='post')&&axis==='plan'){const xs=[...new Set(selected.filter(p=>p.kind==='post').map(p=>Math.round(p.vertices.reduce((n,v)=>n+v[0],0)/p.vertices.length*1e6)/1e6))].sort((a,b)=>a-b);for(let i=1;i<xs.length;i++)dimension(s,map({x:xs[i-1],y:hiY}),map({x:xs[i],y:hiY}),44);}
  text(s,40,663,`Pitch ${m.config.pitch}:12 | ${m.config.postSize} posts | ${m.config.beamPlies}-ply ${m.config.beamSize} | ${m.config.rafterSize} at max ${m.config.spacingIn} in OC`,10);
  text(s,40,681,id==='W-SH2'?'Dot = one proposed nail location. See W-SH1 for panel IDs and cuts. Plan dimensions are horizontal; spacing uses the actual sloped roof surface.':
    id==='W-01'?'Small circles mark rafter bearings. See W-HS for scheduled ties or hangers and fasteners, and W-HC for individual stations.':
    openings.length?'Dashed lines indicate open bays or an opening continuing the adjoining wall. See W-Q for individual panel areas.':
    'Projected solid edges, including obscured members. Plan roof layers show effective coverage boundaries, not supplier seam/fastening details.',9);
  s.views=[{id:id+'-projection',projection:axis==='plan'?'plan':'elevation',axis:axis==='side'?'y':'x',modelOrigin:{x:loX,y:axis==='plan'?loY:-loY},originPaper:{x:90,y:125},pointsPerFt:f,partIds:selected.map(p=>p.id),connectionIds:[...m.contacts.filter(c=>selected.some(p=>c.partIds.includes(p.id))).map(c=>c.id),...(id==='W-SH2'?nails.map(n=>n.id):[])]}];sheets.push(s);
 }
 if(!parts.length&&m.footprint.length>=4){const c=m.config,scale=chooseScale(c.width,c.depth*1.12),f=864/scale,s=sheet('W-A0','Requested attachment / survey setout',scale),at=(x:number,z:number)=>({x:90+(x-c.x)*f,y:130+(z-c.z)*f});poly(s,m.footprint.map(([x,z])=>at(x,z)),'HIDDEN',true);dimension(s,at(c.x,c.z+c.depth),at(c.x+c.width,c.z+c.depth),26);dimension(s,at(c.x,c.z),at(c.x,c.z+c.depth),25);text(s,90,103,`REQUESTED ${c.shape.toUpperCase()} / ${c.mount.toUpperCase()} / ${c.pitch}:12`,11,'TAGS',true);line(s,at(c.x,c.z),at(c.x+c.width,c.z),'CENTER');text(s,90,639,'Dashed rectangle = requested scope; receiving structure not specified.',10,'NOTES',true);wrapped(s,90,659,'Survey existing structural receiving face, roof and bearing elevations, roof members, backing and load path before completing the connection geometry. No substitute framing or quantities.',1090,8.5,11);sheets.push(s);}
 draw('W-01','Roof framing plan','plan',parts,true);draw('W-02','Front framing elevation','front',parts);draw('W-03','Side framing elevation','side',parts);
 const select=(kinds:string[])=>m.parts.filter(p=>kinds.includes(p.kind));
 draw('W-F1','Foundation and post bearing plan','plan',select(['post','footing']),true);
 draw('W-SH1','Sheathing cut and blocking setout','plan',select(['sheathing','roof-blocking','rake-backing']));
 if(nails.length)draw('W-SH2',proposedNails?'Sheathing fastening station plan - proposed schedule':'Sheathing fastening station plan - supplied schedule','plan',select(['sheathing']));
 draw('W-R1','Roof covering setout','plan',select(['roof-panel','roof-cover','polycarbonate']),true);
 draw('W-C1','Ceiling and soffit board setout','plan',select(['ceiling','ceiling-backing','soffit']));
 const finishes=select(['post','beam','ridge','transfer-beam','king-post','rafter','fascia','gutter','gutter-cap','downspout','post-wrap','beam-wrap','ceiling','soffit']);
 if(finishes.length>parts.length||m.config.fascia||m.config.gutter||m.config.ceiling!=='none'||m.config.postWrap!=='none'||m.config.beamWrap!=='none'||m.config.soffit){draw('W-T1','Trim and finish elevation','front',finishes);draw('W-T2','Trim and finish side elevation','side',finishes);}
 for(const [end,axis,suffix] of [['front','front','F'],['rear','front','B'],['left','side','L'],['right','side','R']] as const){
  const panels=select(['gable-infill']).filter(p=>p.id.startsWith('WI-'+end.toUpperCase()+'-'));
  if(!panels.length)continue;
  const features=select(['gable-detail']).filter(p=>p.id.startsWith('WG-'+end.toUpperCase()+'-'));
  draw('W-U'+suffix,`${end[0].toUpperCase()+end.slice(1)} upper opening infill`,axis,[...features,...panels],false,m.coordination.gableOpenings.filter(opening=>opening.end===end));
 }
  const rafters=parts.filter(p=>p.kind==='rafter'),axis=m.config.shape==='gable'?'front':'side';
 const first=rafters[0];if(first)draw('W-04','Rafter bearing cut profile',axis,[first]);
 if(m.config.shape==='gable'&&rafters[1])draw('W-05','Opposite rafter bearing cut profile',axis,[rafters[1]]);
 const q=m.coordination;
 // Detailed measured wall setout, with a separate sheet per bay. Geometry
 // uses the same frame, window/door opening and upright functions as 3D/BOM.
 const coordinationIds:string[]=[];
 const inset=woodRoomSetbacks(values);
 if(inset&&q.runs.length){
  const c=m.config,scale=chooseScale(c.width,c.depth),f=864/scale,s=sheet('W-RM','Inset room setout',scale);
  const at=([x,z]:[number,number])=>({x:100+(x-c.x)*f,y:142+(z-c.z)*f});
  poly(s,m.footprint.map(at),'HIDDEN',true);
  for(const p of m.parts.filter(p=>p.kind==='post')){
   const x=p.vertices.map(v=>v[0]),z=p.vertices.map(v=>v[2]),l=Math.min(...x),r=Math.max(...x),a=Math.min(...z),b=Math.max(...z);
   s.entities.push({type:'polyline',closed:true,points:[at([l,a]),at([r,a]),at([r,b]),at([l,b])],sourcePartId:p.id,layer:'POSTS',graphicRole:'part-outline'});
  }
  for(const run of q.runs){
   const id='WE-'+run.id.toUpperCase(),a=at(run.from),b=at(run.to);
   s.entities.push({type:'line',a,b,sourcePartId:id,layer:'RIMS',graphicRole:'part-outline'});
   text(s,(a.x+b.x)/2+5,(a.y+b.y)/2-5,run.id.replace(':bay-',' '),8,'TAGS');
  }
  for(const corner of q.corners){
   coordinationIds.push(corner.id);
   s.entities.push({type:'polyline',closed:true,points:corner.footprint.map(at),sourcePartId:corner.id,layer:'POSTS',graphicRole:'part-outline'});
  }
  text(s,45,98,'Setbacks from post centerlines    Left '+cadFeet(inset.left*12)+'    Right '+cadFeet(inset.right*12)+'    Front '+cadFeet(inset.front*12),10);
  text(s,45,681,'Heavy lines show the enclosed bays. Refer to each bay elevation for clear sizes and door stations.',9);
  s.views=[{id:'W-RM-plan',projection:'plan',axis:'x',modelOrigin:{x:c.x,y:c.z},originPaper:at([c.x,c.z]),pointsPerFt:f,
   partIds:s.entities.flatMap(e=>e.sourcePartId?[e.sourcePartId]:[]),connectionIds:[]}];
  sheets.push(s);
 }
 for(const [index,r] of q.runs.entries()){
  const L=r.widthFt,h0=r.topFrom-r.bottomY,h1=r.topTo-r.bottomY,H=Math.max(h0,h1),scale=chooseScale(L,H),f=864/scale;
  const s=sheet('W-E'+String(index+1).padStart(2,'0'),`${q.screenRuns.includes(r)?'Screen':'Elite'} ${r.id.replace(':bay-',' bay ')} — measured elevation`,scale);
  const ox=90+(1030-L*f)/2,oy=610,at=(x:number,y:number)=>({x:ox+x*f,y:oy-y*f});
  const prefix='WE-'+r.id.toUpperCase(),head=(x:number)=>h0+(h1-h0)*x/L;
  const outline=(id:string,p:CadPoint[],layer:CadLayer='RIMS')=>{coordinationIds.push(id);s.entities.push({type:'polyline',points:p,closed:true,layer,sourcePartId:id,graphicRole:'part-outline'});};
  const frame=(id:string,a:number,b:number,y0:number,y1:number,y2=y1)=>{if(b-a>1e-7&&Math.min(y1,y2)>y0+1e-7)outline(id,[at(a,y0),at(b,y0),at(b,y2),at(a,y1)]);};
  const centerline=(id:string,a:CadPoint,b:CadPoint,layer:CadLayer='RIMS')=>{coordinationIds.push(id);s.entities.push({type:'line',a,b,layer,sourcePartId:id,graphicRole:'part-outline'});};
  outline(prefix,[at(0,0),at(L,0),at(L,h1),at(0,h0)],'OUTLINE');
  const entry=woodRunEntry(r,q);
  let openings=entry?[entry]:[];
  if(q.screenRuns.includes(r)){
   const layout=screenRunPieces(r,r.bottomY,false,wallUprights(q.project,r.id),screenEntriesForRun(q.project,r,q.screenRuns));
   const station=(p:[number,number])=>Math.hypot(p[0]-r.from[0],p[1]-r.from[1]);
   openings=layout.entries.map(o=>({start:o.startFt,end:o.endFt,height:80/12}));
   for(const j of screenEndReceivers(r,r.bottomY)){const x=station(j.point),w=1/24;frame(prefix+'-RECEIVER-'+j.id,x-w,x+w,0,j.height);}
   const treatment=wallTreatment(q.project,r.id);
   const chairRail=wallChairRail(q.project,r.id);
   for(const [i,p] of layout.pieces.entries()){
    const a=station(p.from),b=station(p.to),id=prefix+'-P'+(i+1);
    const style=dolceScreenStyleSetout(b-a,false,treatment,chairRail,wallKickHeightFt(q.project,r.id));
    outline(id,[at(a,0),at(b,0),at(b,p.topTo-r.bottomY),at(a,p.topFrom-r.bottomY)]);
    const profile=planDolceScreenProfile({...p,bottomFt:r.bottomY,topFromFt:p.topFrom,topToFt:p.topTo,openView:false,
      interiorUprights:p.uprights,screenBottomOffsetFt:style.kickHeightFt});
    profile?.mullions.slice(1,-1).forEach((u,j)=>{
     const x=a+u.alongFt;
     frame(id+'-U'+(j+1),x-1/12,x+1/12,0,head(x-1/12),head(x+1/12));
    });
    const actualKick=profile?.screenBottomOffsetFt??0,railHeight=treatment==='integrated-kick'?actualKick:style.railHeightFt;
    if(actualKick)frame(id+'-KICK',a,b,0,actualKick);
    if(railHeight)frame(id+'-RAIL',a,b,railHeight-.06,railHeight+.06);
    for(const [j,position] of style.picketStationsFt.entries()){
     const x=a+position;
     frame(id+'-PICKET-'+(j+1),x-.0275,x+.0275,.11,2.99);
    }
   }
   layout.jambs.forEach((j,i)=>{const x=station(j.point);centerline(prefix+'-DOOR-JAMB-'+(i+1),at(x,0),at(x,j.height));});
  }else{
   const section=eliteWallSections(q.project,r)[0];if(section){
    const kick=sunroomKickHeightFt(section),headY=sunroomMainTopFt(section);
    const band=(y:number)=>{if(entry&&y<entry.height-1e-7){if(entry.start>1e-7)line(s,at(0,y),at(entry.start,y),'RIMS',1.1);if(entry.end<L-1e-7)line(s,at(entry.end,y),at(L,y),'RIMS',1.1);}else line(s,at(0,y),at(L,y),'RIMS',1.1);};
    if(kick>0)band(kick);
    if(headY<H-1e-7)band(headY);
    for(const [i,u] of sunroomUprightMembers(section).entries()){centerline(prefix+'-U'+(i+1),at(u.stationFt,u.bottomFt),at(u.stationFt,u.topFt));}
    for(const [i,w] of sunroomWindowOpenings(section).entries()){const id=prefix+'-GLAZING-'+(i+1);outline(id,[at(w.start,w.bottomFt),at(w.end,w.bottomFt),at(w.end,w.topRightFt),at(w.start,w.topLeftFt)],'OUTLINE');const left=at(w.start,w.bottomFt),right=at(w.end,w.topRightFt);if(right.x-left.x>46&&left.y-right.y>18)text(s,(left.x+right.x)/2,(left.y+right.y)/2,w.zone+' '+(i+1),7,'TAGS',false,'center');}
   }
  }
  for(const [i,entry] of openings.entries()){if(Math.abs(entry.end-entry.start-6)<.001)line(s,at((entry.start+entry.end)/2,0),at((entry.start+entry.end)/2,entry.height),'STAIRS');outline(prefix+'-DOOR'+(i?i+1:''),[at(entry.start,0),at(entry.end,0),at(entry.end,entry.height),at(entry.start,entry.height)],'STAIRS');const label=at((entry.start+entry.end)/2,entry.height/2);text(s,label.x,label.y,'ENTRY',9,'TAGS',true,'center');text(s,label.x,label.y+13,cadFeet(entry.height*12)+' clear head',7,'TAGS',false,'center');dimension(s,at(entry.start,0),at(entry.end,0),20);dimension(s,at(0,0),at(entry.start,0),20);}
  dimension(s,at(0,0),at(L,0),45);dimension(s,at(0,0),at(0,h0),-32);dimension(s,at(L,0),at(L,h1),32);
  text(s,45,94,`Start X ${cadFeet(r.from[0]*12)} / Y ${cadFeet(r.from[1]*12)} | floor Z ${cadFeet(r.bottomY*12)}`,10);
  text(s,45,681,'Clear opening and modeled members; verify proprietary receiver, window order sizes, anchors, guard and entry details.',9);
  s.views=[{id:s.id+'-bay',projection:'elevation',axis:'station',originPaper:at(0,0),modelOrigin:{x:0,y:0},pointsPerFt:f,partIds:s.entities.flatMap(e=>e.sourcePartId?[e.sourcePartId]:[]),connectionIds:[]}];sheets.push(s);
 }
 if(q.fixtures.length||q.outlets.length){
  const c=m.config,scale=chooseScale(c.width,c.depth),f=864/scale,s=sheet('W-L1','Electrical accessory and support setout',scale),at=(x:number,z:number)=>({x:90+(x-c.x)*f,y:130+(z-c.z)*f});
  poly(s,m.footprint.map(([x,z])=>at(x,z)),'OUTLINE',true);
  for(const p of m.parts.filter(p=>p.kind==='post')){const xs=p.vertices.map(v=>v[0]),zs=p.vertices.map(v=>v[2]);const a=at(Math.min(...xs),Math.min(...zs)),b=at(Math.max(...xs),Math.max(...zs));rect(s,a.x,a.y,b.x-a.x,b.y-a.y,'POSTS');}
  for(const fixture of q.fixtures){const [x,,z]=fixture.position,id=fixture.id,p=at(x,z);coordinationIds.push(id);s.entities.push({type:'circle',center:p,radius:fixture.sizeFt[0]*f/2,layer:'HARDWARE',sourcePartId:id,graphicRole:'part-outline'});text(s,p.x,p.y-10,id.replace('wood-fan-','F').replace('wood-can-light-','L'),8,'TAGS',true,'center');}
  for(const o of q.outlets){const [x,,z]=o.position,p=at(x,z);coordinationIds.push(o.id);s.entities.push({type:'circle',center:p,radius:3,layer:'HARDWARE',sourcePartId:o.id,graphicRole:'part-outline'});const side=x<c.x+c.width/2?1:-1;text(s,p.x+side*11,p.y+13,o.id.replace('wood-outlet-','R'),8,'TAGS',true,side>0?'left':'right');}
  dimension(s,at(c.x,c.z+c.depth),at(c.x+c.width,c.z+c.depth),26);dimension(s,at(c.x,c.z),at(c.x,c.z+c.depth),25);
  text(s,45,98,'F = fan sweep | L = recessed-light cutout | R = receptacle | See electrical station register for exact X/Y/Z.',10);
  text(s,45,681,'Fixture locations and nominal envelopes. Box, support, cavity, weather protection and circuit specifications are separate.',9);sheets.push(s);
  const locations=[...q.fixtures.map(f=>({id:f.id,kind:f.category,pos:f.position,ref:f.label})),...q.outlets.map(o=>({id:o.id,kind:'outlet',pos:o.position,ref:o.postId}))];
  for(let i=0;i<locations.length;i+=18){const s=sheet('W-L'+(2+i/18),'Electrical station register',48);text(s,45,106,'ID / LOCATION',10,'TITLE',true);text(s,350,106,'PLAN X / Y',10,'TITLE',true);text(s,670,106,'ELEVATION',10,'TITLE',true);text(s,850,106,'SUPPORT / PRODUCT',10,'TITLE',true);locations.slice(i,i+18).forEach((r,j)=>{const y=130+29*j;text(s,45,y,r.id,9);text(s,350,y,cadFeet(r.pos[0]*12)+' / '+cadFeet(r.pos[2]*12),9);text(s,670,y,cadFeet(r.pos[1]*12),9);wrapped(s,850,y,r.ref,310,8,10);});sheets.push(s);}
 }
 // Engineer-facing exact contact register and proposal-only schedule. A
 // contact anchor is not a drilled hole, a chosen connector, or a capacity.
 const c=m.config,proposalCurrent=String(values.woodProposalScheduleKey??'')===woodScheduleKey(values),reviewedCurrent=!!(c.approvedRef&&c.species&&c.grade&&String(values.woodDesignLoads??'').trim()&&String(values.woodJurisdiction??'').trim()&&c.scheduleKey===woodScheduleKey(values));
 const hardware=[['post-base',c.postBaseSku,c.postBaseFastener,c.postBaseFasteners],['beam-post',c.beamPostSku,c.beamPostFastener,c.beamPostFasteners],['rafter-bearing',c.rafterSku,c.rafterFastener,c.rafterFasteners],...(m.contacts.some(p=>p.kind==='existing-bearing')?[['existing-bearing',String(values.woodReceiverHardwareSku??''),String(values.woodReceiverFastenerSku??''),Number(values.woodReceiverFasteners??0)] as const]:[])] as const;
 const table=(prefix:string,title:string,headers:string[],widths:number[],data:string[][],caption:string)=>{
  let current:ConstructionSheet|undefined,y=0,page=0;const font=8.5,lead=11;
  const split=(value:string,width:number)=>{const max=Math.floor((width-14)/(.6*font)),rows:string[]=[];let r='';for(let w of String(value).replace(/\s+/g,' ').split(' ')){if(r&&r.length+w.length+1>max){rows.push(r);r='';}while(w.length>max){rows.push(w.slice(0,max));w=w.slice(max);}r+=(r?' ':'')+w;}if(r||!rows.length)rows.push(r);return rows;};
  const start=()=>{current=sheet(prefix+String(++page).padStart(2,'0'),title,1);sheets.push(current);let x=44;headers.forEach((h,i)=>{text(current!,x+6,108,h,9,'TITLE',true);x+=widths[i];});line(current,{x:44,y:118},{x:1180,y:118},'TITLE');wrapped(current,44,676,caption,1130,8.5,10);y=132;};
  for(const row of data){const cells=row.map((v,i)=>split(v,widths[i])),lines=Math.max(...cells.map(a=>a.length));for(let off=0;off<lines;off+=30){const n=Math.min(lines-off,30),h=n*lead+9;if(!current||y+h>652)start();let x=44;cells.forEach((a,i)=>{a.slice(off,off+n).forEach((r,j)=>text(current!,x+6,y+j*lead,r,font,'NOTES'));x+=widths[i];});y+=h;line(current!,{x:44,y:y-12},{x:1180,y:y-12},'HIDDEN');}}
 };
 if(m.edgePlan.edges.length){
  const es=m.edgePlan.edges,points=es.flatMap(e=>[e.from,e.to]),loX=Math.min(...points.map(p=>p[0])),hiX=Math.max(...points.map(p=>p[0])),loZ=Math.min(...points.map(p=>p[2])),hiZ=Math.max(...points.map(p=>p[2])),scale=chooseScale(hiX-loX,hiZ-loZ),f=864/scale;
  const s=sheet('W-R2','Roof edge flashing and drainage setout',scale),at=(p:WoodPoint):CadPoint=>({x:95+(p[0]-loX)*f,y:130+(p[2]-loZ)*f});
  for(const e of es){const a=at(e.from),b=at(e.to);line(s,a,b,e.role==='ridge'?'CENTER':e.role==='eave'?'FOOTINGS':'OUTLINE',e.role==='eave'?1.6:1);const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;const isH=Math.abs(a.y-b.y)<.01;const offset=e.role==='ridge'?-12:isH?(my<130+(hiZ-loZ)*f/2?16:-12):(mx<95+(hiX-loX)*f/2?12:-12);text(s,mx+(isH?0:offset),my+(isH?offset:0),e.id,9,'TAGS',true,isH?'center':offset<0?'right':'left');}
  dimension(s,at([loX,0,hiZ]),at([hiX,0,hiZ]),38);dimension(s,at([loX,0,loZ]),at([loX,0,hiZ]),38);text(s,45,102,'Heavy line: low eave | Center line: ridge | See edge schedule for true sloped lengths and catchment area.',10);
  text(s,45,681,'Horizontal plan dimensions. Sloping trim lengths are listed in the edge schedule; drainage sizing and outlet/discharge specifications separate.',9);sheets.push(s);
  table('W-RE','Roof edge and trim schedule',['EDGE / ROLE','TRUE LENGTH','PLAN CATCHMENT','TRIM / STOCK','CUT / LAP / DETAIL'],[180,140,165,256,395],es.map(e=>[e.id+' / '+e.role,cadFeet(e.lengthFt*12),e.tributaryPlanSqFt?e.tributaryPlanSqFt.toFixed(2)+' sq ft':'—',e.sku?`${e.sku}; ${e.stockPieces??'—'} pieces${e.stockFt?' / '+e.stockFt+' ft stock':''}`:'Product to specify',[e.lapFt!==undefined?`${(e.lapFt*12).toFixed(2)} in lap`:'',e.cutsFt?'Cuts '+e.cutsFt.map(x=>cadFeet(x*12)).join(', '):'',e.closurePieces?`${e.closurePieces} ${e.closureKind} closures`: '',e.detail].filter(Boolean).join(' | ')]),'Lengths follow the modeled roof edge; catchment is horizontal projection for each low eave. Trim detail/source in project status register.');
 }
 if(m.drainage.length){
  const drainageParts=select(['gutter','gutter-cap','downspout','downspout-strap','post']);
  draw('W-D1','Gutter and downspout setout','plan',drainageParts,true);draw('W-D2','Gutter and downspout elevation','front',drainageParts);draw('W-D3','Gutter and downspout side elevation','side',drainageParts);
  table('W-DR','Downspout station and discharge schedule',['ROUTE / SUPPORT','OUTLET X / Y / Z (FT)','DISCHARGE X / Y / Z (FT)','VERTICAL / OFFSET / EXT.','ELBOWS'],[230,245,245,286,130],m.drainage.map(r=>[r.id+' / '+r.supportPostId,r.outlet.map(x=>x.toFixed(3)).join(' / '),r.discharge.map(x=>x.toFixed(3)).join(' / '),cadFeet(r.verticalFt*12)+' / '+cadFeet(r.upperOffsetFt*12)+' / '+cadFeet(r.extensionFt*12),String(r.elbowCount)]),'Coordinates follow model datum. Net straight lengths; fitting sockets and supplier stock are separate.');
 }
 if(m.contacts.length){
  table('W-HS','Connection and fastening schedule',['CONTACT TYPE','LOCATIONS','CANDIDATE CONNECTOR','FASTENER / EACH','PROPOSED TOTAL'],[195,95,285,340,221],hardware.map(([kind,sku,fastener,count])=>{const n=m.contacts.filter(p=>p.kind===kind).length;const current=proposalCurrent||reviewedCurrent;return [kind,String(n),current&&sku?sku:'Not recorded for current design',current&&fastener&&count?`${fastener}; ${count} per location`:'Unresolved',current&&sku&&fastener&&count?`${n} connectors; ${n*count} fasteners`:'Not quantified'];}),'Counts derive from measured contact locations and the selected candidate schedule. Hole patterns are not modeled.');
  table('W-HC','Measured connection coordinate register',['CONNECTION ID','TYPE','MEMBER IDS','PLAN X / Y (ft)','ELEVATION (ft)'],[150,175,460,220,131],m.contacts.map(p=>[p.id,p.kind,p.partIds.join(', '),`${p.at[0].toFixed(4)} / ${p.at[2].toFixed(4)}`,p.at[1].toFixed(4)]),'Coordinates are actual model contact anchors. No manufacturer hole pattern, embedment or structural capacity is inferred.');
 }
 if(nails.length){const d=readWoodLayers(values);table('W-HN','Sheathing fastener proposal basis',['SCHEDULE','CANDIDATE SKU','EDGE / FIELD SPACING','MODELED STATIONS'],[260,365,285,226],[[proposedNails?'Proposed schedule':'Current supplied schedule',d.nailSku,`${d.nailEdgeIn} in / ${d.nailFieldIn} in`,String(nails.length)]],'W-SH2 shows supported nail locations. Spacing is based on the selected schedule and substrate geometry.');}
 if(m.materials.length)table('W-Q','Calculated material quantities',['MATERIAL / ASSEMBLY','QUANTITY','UNIT','CUT / COVERAGE / BASIS'],[430,100,100,506],m.materials.map(r=>[r.name,String(Number(r.quantity.toFixed(4))),r.unit,cadScheduleText([r.stockRecommendation,r.notes].filter(Boolean).join(' | '))]),'Measured takeoff and stated allowances. Unspecified items are not included in these quantities.');
 const grouped=new Map<string,{part:WoodSolid;qty:number}>();for(const p of m.parts.filter(p=>!['roof-cover','underlayment'].includes(p.kind))){const k=[p.kind,p.section,p.lengthFt.toFixed(5),p.description].join('|');const row=grouped.get(k);if(row)row.qty++;else grouped.set(k,{part:p,qty:1});}
 const rows=[...grouped.values()];let page=0;
 for(let start=0;start<rows.length;start+=15){const s=sheet('W-S'+(++page),'Measured member and finish register',48);text(s,45,103,'MEMBER / DESCRIPTION',10,'TITLE',true);text(s,520,103,'SECTION / EFFECTIVE COVERAGE',10,'TITLE',true);text(s,890,103,'QTY',10,'TITLE',true);text(s,960,103,'MODELED LENGTH',10,'TITLE',true);rows.slice(start,start+15).forEach(({part:p,qty},i)=>{const y=125+35*i;wrapped(s,45,y,p.description,460,9,11);wrapped(s,520,y,p.section,350,9,11);text(s,890,y,qty,10);text(s,960,y,cadFeet(p.lengthFt*12),10);});text(s,45,676,'Measured parts, stock lengths and effective coverage. Refer to supplier lap and connection details.',10);sheets.push(s);}
 for(const s of sheets){
  s.entities=s.entities.filter(e=>!(e.type==='text'&&e.layer==='TITLE'&&e.text==='S&S DESIGN BUILD / EZTAKEOFF')&&!(e.type==='text'&&e.text==='Dimensions in feet and inches. Refer to member and connection schedules.'));
  const fit=(v:unknown,n:number)=>String(v??'').replace(/[\r\n]+/g,' ').slice(0,n);
  text(s,40,720,'S&S DESIGN BUILD',12,'TITLE',true);
  text(s,40,736,fit(values.poJobName||'Wood structure',92),9,'TITLE');
  text(s,40,751,fit(values.jobAddress||'Project address not entered',102),8,'TITLE');
  text(s,1176,763,'REV '+fit(values.drawingRevision??'A',18),8,'TITLE',true,'right');
 }
  return {title:'Wood structure drawings',revision:String(values.drawingRevision??'A'),projectMetadata:{jobName:String(values.poJobName??'Wood structure'),address:String(values.jobAddress??'Project address not entered'),phone:String(values.customerPhone??''),revision:String(values.drawingRevision??'A')},sheets,blocks:[],issues,warnings:m.notes,assemblyPartIds:[...new Set([...m.parts.map(p=>p.id),...coordinationIds])],assemblyConnectionIds:[...m.contacts.map(p=>p.id),...nails.map(p=>p.id)],modelFacts:[]};
}
