import {cadFeet,CAD_SHEET_WIDTH,CAD_SHEET_HEIGHT,line,text,dimension,rect,wrapped,type CadLayer,type ConstructionDrawingSet,type ConstructionSheet} from './constructionCadScene';
import {addConstructionScaleBar} from './constructionCadInstaller';
import type {townCountryCover} from './townCountryCover';

export function townCountryDrawings(g:ReturnType<typeof townCountryCover>,job:string):ConstructionDrawingSet{
 const {width,projection,layout,lowSideHeight:low,attachmentHeight:high}=g;
 const revision='A',sheets:ConstructionSheet[]=[];
 const ft=(v:number)=>cadFeet(12*v);
 const create=(id:string,title:string,w:number,h:number)=>{
  const needed=Math.max(12,w*864/690,h*864/420);
  const scale=[12,16,24,32,48,64,96,128,192,256].find(s=>s>=needed)??Math.ceil(needed);
  const sheet:ConstructionSheet={id,title,scale,width:CAD_SHEET_WIDTH,height:CAD_SHEET_HEIGHT,purpose:'cover',entities:[]};
  text(sheet,48,45,'S&S DESIGN BUILD  /  TOWN & COUNTRY',12,'TITLE',true);
  text(sheet,48,78,id+'  /  '+title,20,'TITLE',true);
  text(sheet,48,737,job.slice(0,64),10,'TITLE');
  const unit=864/scale;
  const at=(x:number,y:number)=>({x:112+x*unit,y:166+y*unit});
  const segment=(x0:number,y0:number,x1:number,y1:number,layer:CadLayer)=>line(sheet,at(x0,y0),at(x1,y1),layer);
  addConstructionScaleBar(sheet);sheets.push(sheet);return {sheet,unit,at,segment};
 };
 const plan=create('E101','Roof panel and fan-beam plan',width,projection);
 const elevation=create('E102','Front elevation and post centers',width,Math.max(high,low));
 const side=create('E103','Side elevation and support setout',projection,Math.max(high,low));
 const {sheet,at,unit,segment}=plan;
 rect(sheet,at(0,0).x,at(0,0).y,width*unit,projection*unit);
 let y=140;
 let schedule=sheet, continuation=0;
 const note=(msg:string)=>{
  if(y>653){schedule=create('E101-'+(++continuation),'Roof panel schedule continued',width,projection).sheet;y=140;}
  y=wrapped(schedule,846,y,msg,330,8.5,12)+5;
 };
 note('Front gutter / left and right drip-edge fascia. '+(g.attached?'Rear C-channel at house.':'Freestanding: coordinate the rear support with the project schedule.'));
 note('Rear-to-front panels. Sloped length '+ft(Math.hypot(projection,high-low))+'. Confirm factory end deductions. Fan centers and start stations are measured from the left roof edge.');
 for(const [i,p] of layout.pieces.entries()){
  const x=p.positionIn/12;
  if(i)segment(x,0,x,projection,'HIDDEN');
  const fan=layout.selectedFanOptions.find(b=>b.pieceIndex===i);
  if(fan){
   const axis=fan.centerIn/12;
   segment(axis,0,axis,projection,'BEAMS');
   const edge=fan.placement==='male-offset'?x+p.widthIn/12:x;
   dimension(sheet,at(Math.min(edge,axis),projection),at(Math.max(edge,axis),projection),42,ft(Math.abs(edge-axis))+' '+fan.placement.replace('-offset',' EDGE').toUpperCase());
  }
  const pt=at(x+p.widthIn/24,.7);
  text(sheet,pt.x,pt.y,'P'+(i+1),8,'TAGS',true,'center');
  note('P'+(i+1)+'  '+ft(p.widthIn/12)+'  '+(fan?'Fan beam / '+fan.placement.replace('-offset',' side')+' / axis '+ft(fan.centerIn/12):p.kind==='cut'?'Cut from '+p.panelWidth+' ft stock':'Regular')+' / start '+ft(x));
 }
 for(const row of g.rows){
  segment(g.frontOverhang,row.station,width-g.frontOverhang,row.station,'BEAMS');
  for(const x of row.xs)rect(sheet,at(x-.125,row.station-.125).x,at(x,row.station-.125).y,.25*unit,.25*unit,'POSTS');
 }
 segment(0,projection,width,projection,'HARDWARE');
 const dimensionStations=layout.selectedFanOptions.flatMap(f=>{
  const panel=layout.pieces[f.pieceIndex];
  return [f.centerIn/12,(panel.positionIn+(f.placement==='male-offset'?panel.widthIn:0))/12];
 });
 const stations=[0,...dimensionStations,width].sort((a,b)=>a-b);
 const space=stations.slice(1).map((end,i)=>({start:stations[i],end})).sort((a,b)=>(b.end-b.start)-(a.end-a.start))[0];
 const rear=at(width/2,0),front=at((space.start+space.end)/2,projection);
 text(sheet,rear.x,rear.y-7,g.attached?'REAR HOUSE RECEIVER':'REAR EDGE',8,'TAGS',true,'center');
 text(sheet,front.x,front.y+15,'FRONT GUTTER',8,'TAGS',true,'center');
 for(const x of [0,width]){
  const p=at(x,projection/2);
  sheet.entities.push({type:'text',at:{x:p.x+(x===0?-6:9),y:p.y},text:'DRIP FASCIA',height:8,rotation:-90,layer:'TAGS',align:'center'});
 }
 dimension(sheet,at(0,0),at(width,0),-28,ft(width)+' WIDTH');
 dimension(sheet,at(width,0),at(width,projection),-28,ft(projection)+' PROJECTION');
 const e=elevation, station=g.rows[0].station, drop=(high-low)/projection, roofAt=(z:number)=>high-drop*z;
 const postTop=roofAt(station);
 e.segment(0,0,width,0,'OUTLINE');
 e.segment(0,postTop,width,postTop,'CENTER');
 for(const x of g.rows[0].xs){
  const pt=e.at(x-.125,0);rect(e.sheet,pt.x,pt.y,.25*e.unit,postTop*e.unit,'POSTS');
 }
 for(let i=1;i<g.rows[0].xs.length;i++)dimension(e.sheet,e.at(g.rows[0].xs[i-1],postTop),e.at(g.rows[0].xs[i],postTop),22);
 wrapped(e.sheet,846,140,(g.beamStyle==='atlas'?'Atlas beam':'3 x 3 beam')+' / 3-inch posts. Post centers are dimensioned along the front support. Check individual cuts, bearing and anchors against the approved order.',325,10,15);
 side.segment(0,0,projection,high-low,'OUTLINE');
 side.segment(0,high,projection,high,'CENTER');
 for(const row of g.rows){const a=side.at(row.station-.125,high-roofAt(row.station));rect(side.sheet,a.x,a.y,.25*side.unit,roofAt(row.station)*side.unit,'POSTS');}
 dimension(side.sheet,side.at(station,high),side.at(projection,high),20,ft(g.projectionOverhang)+' FRONT OVERHANG');
 dimension(side.sheet,side.at(0,0),side.at(0,high),30,ft(high)+' REAR HEIGHT');
 dimension(side.sheet,side.at(projection,high-low),side.at(projection,high),-28,ft(low)+' LOW EDGE');
 wrapped(side.sheet,846,140,'Rear to front projection. Verify attachment height, slope and support cuts in the field. The front gutter runs across the low edge.',325,10,15);
 return {title:job||'Town & Country patio cover',revision,sheets,blocks:[],issues:[],warnings:[],modelFacts:[]};
}
