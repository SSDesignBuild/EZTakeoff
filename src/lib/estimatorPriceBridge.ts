import type {EstimateService} from './consultationProject';

export type EstimatorPricePreview={
 lines:EstimateService[];cash:number|null;financed:number|null;financingEnabled:boolean;
 manual:string[];projectId:string;revision:number;
};

/** A delayed iframe reply may only price the account and saved revision that
 * sent it. Check again when the reply arrives, not just before sending. */
export function priceBridgeContextMatches(
 job:{userId:string;projectId:string;revision:number},
 current:{userId:string|null|undefined;projectId:string;revision:number},
):boolean{
 return !!current.userId&&job.userId===current.userId&&
   job.projectId===current.projectId&&job.revision===current.revision;
}

export function studioDisplayedTotal(price:{cash?:number|null;financed?:number|null;
 financingEnabled:boolean;manual?:readonly unknown[]}):number|null{
 if(price.manual?.length)return null;
 return price.financingEnabled?price.financed??null:price.cash??null;
}

const production='https://snsestimating.netlify.app';
const previewHost=/^(?:deploy-preview-[0-9]+|[a-f0-9]{24})--eztakeoff\.netlify\.app$/;
const estimatorPreview=/^https:\/\/[a-z0-9-]+--snsestimating\.netlify\.app$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function estimatorPriceBridgeOrigin(){
 const configured=String(import.meta.env.VITE_ESTIMATOR_WEB_ORIGIN||'');
 if(import.meta.env.DEV&&/^http:\/\/localhost:\d+$/.test(configured))return configured;
 if(previewHost.test(location.hostname)&&estimatorPreview.test(configured))return configured;
 return previewHost.test(location.hostname)?'https://studio-443--snsestimating.netlify.app':production;
}

export function estimatorPriceBridgeUrl(origin:string,nonce:string){
 if(!uuid.test(nonce))throw Error('Invalid pricing challenge.');
 const url=new URL(origin);
 url.searchParams.set('studio-price-bridge','1');
 url.searchParams.set('ez-origin',location.origin);
 url.searchParams.set('nonce',nonce);
 return url.href;
}

const finiteNonnegative=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function parseEstimatorPricePreview(value:unknown,projectId:string,revision:number):EstimatorPricePreview{
 if(!value||typeof value!=='object')throw Error('Estimator returned an invalid pricing preview.');
 const item=value as Record<string,unknown>;
 if(item.projectId!==projectId||item.revision!==revision||!uuid.test(projectId)||
    !Array.isArray(item.lines)||item.lines.length>250||!Array.isArray(item.manual)||item.manual.length>100||
    typeof item.financingEnabled!=='boolean'||
    (item.cash!==null&&!finiteNonnegative(item.cash))||
    (item.financed!==null&&!finiteNonnegative(item.financed)))
  throw Error('Estimator returned pricing for a different design or revision.');
 const lines=item.lines.map((raw:unknown)=>{
  if(!raw||typeof raw!=='object')throw Error('Estimator returned an invalid service line.');
  const line=raw as Record<string,unknown>;
  if(typeof line.name!=='string'||line.name.length>400||typeof line.unit!=='string'||line.unit.length>80||
     !finiteNonnegative(line.quantity)||!finiteNonnegative(line.unitPrice)||!finiteNonnegative(line.total))
   throw Error('Estimator returned an invalid service line.');
  return {name:line.name,unit:line.unit,quantity:line.quantity,unitPrice:line.unitPrice,total:line.total} as EstimateService;
 });
 if(item.manual.some((note:unknown)=>typeof note!=='string'||note.length>600))
  throw Error('Estimator returned an invalid review item.');
 return {lines,cash:item.cash as number|null,financed:item.financed as number|null,
  financingEnabled:item.financingEnabled,manual:item.manual as string[],projectId,revision};
}
