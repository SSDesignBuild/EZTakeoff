type Values=Record<string,string|number|boolean>;
const text=(values:Values,key:string)=>String(values[key]??'').trim();
const count=(values:Values,key:string)=>{const n=Number(values[key]);return Number.isSafeInteger(n)&&n>0?n:0;};

export function deckFastenerSchedule(values:Values){
 const model=text(values,'straightHangerModel'),reference=text(values,'straightHangerReference'),size=text(values,'straightHangerSize');
 const header=text(values,'straightHangerHeaderNail'),joist=text(values,'straightHangerJoistNail');
 const headerCount=count(values,'straightHangerHeaderCount'),joistCount=count(values,'straightHangerJoistCount');
 const nails=values.connectorFastenerChoice!=='approved-screws',started=!!(model||reference||size||header||joist||headerCount||joistCount);
 const complete=nails&&!!(model&&reference&&size&&header&&joist&&headerCount&&joistCount);
 const flatSpec=text(values,'flatNailerScrewSpec'),flatRef=text(values,'flatNailerDetailRef');
 return {size,model,reference,nailIssue:nails&&started&&!complete?'In Structure & site → Reviewed fastener schedule, enter the straight hanger model, joist size, detail reference and an identified nail and positive whole count for each face.':'',
  flatIssue:!!flatSpec!==!!flatRef?'In Structure & site → Reviewed fastener schedule, enter both the flat-nailer screw specification and its detail reference.':'',
  flatSpec:flatSpec&&flatRef?flatSpec+' · '+flatRef:'',
  nailsFor:(joistSize:string)=>complete&&joistSize===size?[{name:header,quantity:headerCount,face:'header face'},{name:joist,quantity:joistCount,face:'carried joist'}]:[],
 };
}
