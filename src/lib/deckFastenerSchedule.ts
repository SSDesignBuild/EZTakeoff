import {straightHanger,straightHangerStock,straightHangerNote,reviewedLusIssue} from './supplierHardware';
type Values=Record<string,string|number|boolean>;
const text=(values:Values,key:string)=>String(values[key]??'').trim();
const count=(values:Values,key:string)=>{const n=Number(values[key]);return Number.isSafeInteger(n)&&n>0?n:0;};

export function deckFastenerSchedule(values:Values){
 const model=text(values,'straightHangerModel'),reference=text(values,'straightHangerReference'),size=text(values,'straightHangerSize');
 const header=text(values,'straightHangerHeaderNail'),joist=text(values,'straightHangerJoistNail');
 const headerCount=count(values,'straightHangerHeaderCount'),joistCount=count(values,'straightHangerJoistCount');
 const nails=values.connectorFastenerChoice!=='approved-screws',started=!!(model||reference||size||header||joist||headerCount||joistCount);
 const complete=nails&&!!(model&&reference&&size&&header&&joist&&headerCount&&joistCount);
 const catalogIssue=complete ? reviewedLusIssue(model,size,header,headerCount,joist,joistCount) : '';
 const flatSpec=text(values,'flatNailerScrewSpec'),flatRef=text(values,'flatNailerDetailRef');
 return {size,model,reference,nailIssue:nails&&started&&!complete?'In Structure & site → Reviewed fastener schedule, enter the straight hanger model, joist size, detail reference and an identified nail and positive whole count for each face.':catalogIssue,
  flatIssue:!!flatSpec!==!!flatRef?'In Structure & site → Reviewed fastener schedule, enter both the flat-nailer screw specification and its detail reference.':'',
  flatSpec:flatSpec&&flatRef?flatSpec+' · '+flatRef:'',
  stockFor:(joistSize:string)=>{
   if(!started)return straightHangerStock(joistSize);
   if(complete&&!catalogIssue&&size===joistSize)return model+' · '+size+' straight face mount, per reviewed detail';
   return 'Confirm straight hanger for '+joistSize+(model?' · entered model '+model:'');
  },
  noteFor:(joistSize:string)=>!started?straightHangerNote(joistSize):complete&&!catalogIssue&&size===joistSize?'Use the project-reviewed model and matching fastener detail.':'Confirm the entered project model, applicable joist size and fastening detail before purchasing.',
  catalogFor:(joistSize:string,end:{angled:boolean;rimIds:string[]})=>{
   if(!nails||started||end.angled)return null;
   const plies=new Set(end.rimIds.map(id=>id.match(/-P([12])-/)?.[1]).filter(Boolean));
   return plies.size===2 ? straightHanger(joistSize) : null;
  },
  nailsFor:(joistSize:string)=>complete&&!catalogIssue&&joistSize===size?[{name:header,quantity:headerCount,face:'header face'},{name:joist,quantity:joistCount,face:'carried joist'}]:[],
 };
}
