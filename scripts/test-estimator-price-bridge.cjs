const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

async function main(){
 global.location=new URL('https://eztakeoff.netlify.app/consultation');
 const source=fs.readFileSync('src/lib/estimatorPriceBridge.ts','utf8')
  .replaceAll('import.meta.env.VITE_ESTIMATOR_WEB_ORIGIN',"''")
  .replaceAll('import.meta.env.DEV','false');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const bridge=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const nonce='11111111-1111-4111-8111-111111111111';
 assert.equal(bridge.estimatorPriceBridgeOrigin(),'https://snsestimating.netlify.app');
 global.location=new URL('https://deploy-preview-47--eztakeoff.netlify.app/consultation');
 assert.equal(bridge.estimatorPriceBridgeOrigin(),'https://studio-443--snsestimating.netlify.app');
 global.location=new URL('https://eztakeoff.netlify.app/consultation');
 const target=new URL(bridge.estimatorPriceBridgeUrl(bridge.estimatorPriceBridgeOrigin(),nonce));
 assert.equal(target.origin,'https://snsestimating.netlify.app');
 assert.equal(target.searchParams.get('ez-origin'),'https://eztakeoff.netlify.app');
 assert.equal(target.searchParams.get('nonce'),nonce);
 const base={projectId:'22222222-2222-4222-8222-222222222222',revision:7,
  cash:1000,financed:1200,financingEnabled:true,manual:[],
  lines:[{name:'Deck',unit:'sq ft',quantity:20,unitPrice:50,total:1000}]};
 assert.equal(bridge.parseEstimatorPricePreview(base,base.projectId,7).lines[0].total,1000);
 assert.throws(()=>bridge.parseEstimatorPricePreview({...base,revision:6},base.projectId,7),/different design/);
 assert.throws(()=>bridge.parseEstimatorPricePreview({...base,lines:[{...base.lines[0],total:NaN}]},base.projectId,7),/invalid service/);
 assert.throws(()=>bridge.parseEstimatorPricePreview({...base,manual:['x'.repeat(601)]},base.projectId,7),/invalid review/);
 const job={userId:'staff-A',projectId:base.projectId,revision:7};
 const same={userId:'staff-A',projectId:base.projectId,revision:7};
 assert.equal(bridge.priceBridgeContextMatches(job,same),true);
 assert.equal(bridge.priceBridgeContextMatches(job,{...same,userId:'staff-B'}),false,
  'A delayed price for the previous account must be discarded');
 assert.equal(bridge.priceBridgeContextMatches(job,{...same,projectId:'33333333-3333-4333-8333-333333333333'}),false,
  'A delayed price for the previous project must be discarded');
 assert.equal(bridge.priceBridgeContextMatches(job,{...same,revision:8}),false,
  'A delayed price for the previous design revision must be discarded');
 assert.equal(bridge.studioDisplayedTotal({cash:1000,financed:1200,financingEnabled:false,manual:[]}),1000);
 assert.equal(bridge.studioDisplayedTotal({cash:1000,financed:1200,financingEnabled:true,manual:[]}),1200);
 assert.equal(bridge.studioDisplayedTotal({cash:1000,financed:null,financingEnabled:true,manual:[]}),null);
 assert.equal(bridge.studioDisplayedTotal({cash:1000,financed:1200,financingEnabled:true,manual:['Unpriced footing']}),null);
 console.log('Estimator price bridge origin, nonce, revision and payload checks passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
